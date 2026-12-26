import type { SQLiteDatabase } from 'expo-sqlite';
import { SQLITE_SYNC_TABLES } from './tableRegistry';
import { deterministicSeedUuid, generateUuidV4 } from './uuid';

const SQLITE_UUID_EXPR =
  "lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))";

const SQLITE_NOW_MS_EXPR = "(CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))";

/**
 * Installs additive SQLite sync schema (v22):
 *  - sync_control (is_applying_remote mutex flag)
 *  - sync_state (per-table server_updated_at_ms cursor)
 *  - sync_outbox (durable change queue populated by triggers)
 *  - sync_logs (ring buffer of last 20 sync runs)
 *  - sync_id + updated_at_ms columns on all 49 user tables
 *  - AFTER INSERT / UPDATE / DELETE triggers capturing every write including 94 hard DELETEs & cascades
 */
export async function installSqliteSyncLayer(db: SQLiteDatabase): Promise<void> {
  // 1. Control & metadata tables
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS sync_control (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      is_applying_remote INTEGER NOT NULL DEFAULT 0
    );
    INSERT OR IGNORE INTO sync_control (id, is_applying_remote) VALUES (1, 0);

    CREATE TABLE IF NOT EXISTS sync_state (
      table_name TEXT PRIMARY KEY,
      last_server_ts_ms INTEGER NOT NULL DEFAULT 0,
      last_sync_id TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS sync_outbox (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      table_name TEXT NOT NULL,
      row_sync_id TEXT NOT NULL,
      op TEXT NOT NULL CHECK (op IN ('upsert', 'delete')),
      queued_at_ms INTEGER NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      last_error TEXT DEFAULT NULL,
      UNIQUE(table_name, row_sync_id)
    );

    CREATE TABLE IF NOT EXISTS sync_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      started_at_ms INTEGER NOT NULL,
      finished_at_ms INTEGER NOT NULL,
      status TEXT NOT NULL,
      pushed INTEGER NOT NULL DEFAULT 0,
      pulled INTEGER NOT NULL DEFAULT 0,
      errors_json TEXT DEFAULT NULL
    );
  `);

  // Ensure triggers don't fire during backfill
  await db.runAsync('UPDATE sync_control SET is_applying_remote = 1 WHERE id = 1');

  try {
    const nowMs = Date.now();

    for (const table of SQLITE_SYNC_TABLES) {
      // Check table exists (protects partial/older DB snapshots)
      const exists = await db.getFirstAsync<{ name: string }>(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?",
        [table.name]
      );
      if (!exists) continue;

      const cols = await db.getAllAsync<{ name: string }>(`PRAGMA table_info("${table.name}");`);
      const colNames = new Set(cols.map((c) => c.name));

      if (!colNames.has('sync_id')) {
        await db.execAsync(`ALTER TABLE "${table.name}" ADD COLUMN sync_id TEXT;`);
      }
      if (!colNames.has('updated_at_ms')) {
        await db.execAsync(`ALTER TABLE "${table.name}" ADD COLUMN updated_at_ms INTEGER;`);
      }

      // Backfill missing sync_id & updated_at_ms deterministically for seeded/system rows
      const missingRows = await db.getAllAsync<any>(
        `SELECT * FROM "${table.name}" WHERE sync_id IS NULL OR sync_id = ''`
      );
      for (const row of missingRows) {
        let syncId: string;
        if (table.name === 'accounts' && Number(row.is_system) === 1 && row.name === 'Investment Portfolio') {
          syncId = await deterministicSeedUuid('accounts', 'system:investment_portfolio');
        } else if (table.name === 'categories' && row.name) {
          syncId = await deterministicSeedUuid('categories', String(row.name));
        } else if (table.name === 'income_sources' && row.name) {
          syncId = await deterministicSeedUuid('income_sources', String(row.name));
        } else if (table.singleton) {
          syncId = await deterministicSeedUuid(table.name, 'singleton');
        } else {
          syncId = generateUuidV4();
        }
        await db.runAsync(
          `UPDATE "${table.name}" SET sync_id = ?, updated_at_ms = COALESCE(updated_at_ms, ?) WHERE "${table.pkCol}" = ?`,
          [syncId, nowMs, row[table.pkCol]]
        );
      }

      // Fill any null updated_at_ms on rows that already had sync_id
      await db.runAsync(
        `UPDATE "${table.name}" SET updated_at_ms = ? WHERE updated_at_ms IS NULL`,
        [nowMs]
      );

      // Unique index on sync_id
      await db.execAsync(
        `CREATE UNIQUE INDEX IF NOT EXISTS "idx_${table.name}_sync_id" ON "${table.name}"(sync_id);`
      );

      // Install AFTER INSERT, AFTER UPDATE, AFTER DELETE triggers
      await db.execAsync(`
        DROP TRIGGER IF EXISTS "trg_sync_ins_${table.name}";
        CREATE TRIGGER "trg_sync_ins_${table.name}"
        AFTER INSERT ON "${table.name}"
        WHEN (SELECT is_applying_remote FROM sync_control WHERE id = 1) = 0
        BEGIN
          UPDATE "${table.name}"
          SET sync_id = COALESCE(NULLIF(sync_id, ''), ${SQLITE_UUID_EXPR}),
              updated_at_ms = ${SQLITE_NOW_MS_EXPR}
          WHERE "${table.pkCol}" = NEW."${table.pkCol}";

          INSERT INTO sync_outbox (table_name, row_sync_id, op, queued_at_ms, attempts, last_error)
          VALUES (
            '${table.name}',
            (SELECT sync_id FROM "${table.name}" WHERE "${table.pkCol}" = NEW."${table.pkCol}"),
            'upsert',
            ${SQLITE_NOW_MS_EXPR},
            0,
            NULL
          )
          ON CONFLICT(table_name, row_sync_id) DO UPDATE SET
            op = 'upsert',
            queued_at_ms = excluded.queued_at_ms,
            attempts = 0,
            last_error = NULL;
        END;

        DROP TRIGGER IF EXISTS "trg_sync_upd_${table.name}";
        CREATE TRIGGER "trg_sync_upd_${table.name}"
        AFTER UPDATE ON "${table.name}"
        WHEN (SELECT is_applying_remote FROM sync_control WHERE id = 1) = 0
          AND NEW.sync_id IS NOT NULL
          AND NEW.sync_id = OLD.sync_id
          AND NEW.updated_at_ms IS OLD.updated_at_ms
        BEGIN
          UPDATE "${table.name}"
          SET updated_at_ms = ${SQLITE_NOW_MS_EXPR}
          WHERE "${table.pkCol}" = NEW."${table.pkCol}";

          INSERT INTO sync_outbox (table_name, row_sync_id, op, queued_at_ms, attempts, last_error)
          VALUES (
            '${table.name}',
            NEW.sync_id,
            'upsert',
            ${SQLITE_NOW_MS_EXPR},
            0,
            NULL
          )
          ON CONFLICT(table_name, row_sync_id) DO UPDATE SET
            op = 'upsert',
            queued_at_ms = excluded.queued_at_ms,
            attempts = 0,
            last_error = NULL;
        END;

        DROP TRIGGER IF EXISTS "trg_sync_del_${table.name}";
        CREATE TRIGGER "trg_sync_del_${table.name}"
        AFTER DELETE ON "${table.name}"
        WHEN (SELECT is_applying_remote FROM sync_control WHERE id = 1) = 0
          AND OLD.sync_id IS NOT NULL
          AND OLD.sync_id != ''
        BEGIN
          INSERT INTO sync_outbox (table_name, row_sync_id, op, queued_at_ms, attempts, last_error)
          VALUES (
            '${table.name}',
            OLD.sync_id,
            'delete',
            ${SQLITE_NOW_MS_EXPR},
            0,
            NULL
          )
          ON CONFLICT(table_name, row_sync_id) DO UPDATE SET
            op = 'delete',
            queued_at_ms = excluded.queued_at_ms,
            attempts = 0,
            last_error = NULL;
        END;
      `);
    }
  } finally {
    await db.runAsync('UPDATE sync_control SET is_applying_remote = 0 WHERE id = 1');
  }
}
