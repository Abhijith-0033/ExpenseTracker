import AsyncStorage from '@react-native-async-storage/async-storage';
import type { SQLiteDatabase } from 'expo-sqlite';
import { getDatabase, initDatabase } from '../database';
import { getSupabaseClient, isSupabaseConfigured } from '../supabase/client';
import {
  SQLITE_SYNC_TABLES,
  TABLE_SPEC_MAP,
  TABLES_BY_LAYER,
  TableSyncSpec,
} from './tableRegistry';
import { computeLedgerAdjustments, recomputeDerivedAggregates, TxBalanceLike } from './balanceReconciler';
import { deterministicSeedUuid } from './uuid';
import {
  computeTopologicalPushOrder,
  getBlockingFailedParent,
  isForeignKeyViolationError,
  isUniqueViolationError,
  withSyncRetry,
} from './syncHardening';

const BATCH_SIZE = 200;
const PULL_PAGE_SIZE = 500;
const LAST_SYNCED_KEY = '@gastos_sync_last_at_ms_v1';
const INITIAL_SYNC_USER_KEY = '@gastos_sync_initialized_user_v1';

// Non-device-specific AsyncStorage preference keys synced via user_settings
const SYNCED_PREF_KEYS = [
  '@gastos_salary_day_v1',
  '@gastos_theme_config_v1',
  'onboarding_complete_v1',
];

export interface SyncStatusSnapshot {
  isSyncing: boolean;
  lastSyncedAtMs: number;
  pendingCount: number;
  lastError: string | null;
}

export interface SyncRunLogRow {
  id: number;
  started_at_ms: number;
  finished_at_ms: number;
  status: string;
  pushed: number;
  pulled: number;
  errors_json: string | null;
}

let inFlightSyncPromise: Promise<SyncStatusSnapshot> | null = null;
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let lastSyncError: string | null = null;
let onDataChangedCallback: (() => void) | null = null;

export function setSyncRefreshCallback(cb: (() => void) | null): void {
  onDataChangedCallback = cb;
}

export function scheduleDebouncedSync(delayMs: number = 3000): void {
  if (!isSupabaseConfigured()) return;
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    runSyncNow().catch(() => {});
  }, delayMs);
}

export async function getPendingOutboxCount(): Promise<number> {
  try {
    await initDatabase();
    const db = getDatabase();
    const row = await db.getFirstAsync<{ count: number }>(
      'SELECT COUNT(*) as count FROM sync_outbox'
    );
    return row?.count ?? 0;
  } catch {
    return 0;
  }
}

export async function getSyncStatus(): Promise<SyncStatusSnapshot> {
  const [lastRaw, pendingCount] = await Promise.all([
    AsyncStorage.getItem(LAST_SYNCED_KEY).catch(() => null),
    getPendingOutboxCount(),
  ]);
  return {
    isSyncing: Boolean(inFlightSyncPromise),
    lastSyncedAtMs: lastRaw ? parseInt(lastRaw, 10) || 0 : 0,
    pendingCount,
    lastError: lastSyncError,
  };
}

export async function getRecentSyncLogs(limit: number = 20): Promise<SyncRunLogRow[]> {
  try {
    await initDatabase();
    const db = getDatabase();
    return await db.getAllAsync<SyncRunLogRow>(
      'SELECT * FROM sync_logs ORDER BY started_at_ms DESC LIMIT ?',
      [limit]
    );
  } catch {
    return [];
  }
}

async function recordSyncLog(
  db: SQLiteDatabase,
  startedAt: number,
  status: string,
  pushed: number,
  pulled: number,
  errors: string[]
): Promise<void> {
  try {
    await db.runAsync(
      `INSERT INTO sync_logs (started_at_ms, finished_at_ms, status, pushed, pulled, errors_json)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [startedAt, Date.now(), status, pushed, pulled, errors.length > 0 ? JSON.stringify(errors) : null]
    );
    // Keep only latest 20 sync logs
    await db.runAsync(
      `DELETE FROM sync_logs WHERE id NOT IN (SELECT id FROM sync_logs ORDER BY started_at_ms DESC LIMIT 20)`
    );
  } catch {}
}

// ── FK / Polymorphic / JSON-ID Translation Helpers ──────────────────────────

async function lookupSyncId(
  db: SQLiteDatabase,
  refTable: string,
  localId: number | null | undefined
): Promise<string | null> {
  if (localId === null || localId === undefined) return null;
  const spec = TABLE_SPEC_MAP[refTable];
  if (!spec) return null;
  const row = await db.getFirstAsync<{ sync_id: string }>(
    `SELECT sync_id FROM "${refTable}" WHERE "${spec.pkCol}" = ? LIMIT 1`,
    [localId]
  );
  return row?.sync_id || null;
}

async function lookupLocalId(
  db: SQLiteDatabase,
  refTable: string,
  syncId: string | null | undefined
): Promise<number | null> {
  if (!syncId) return null;
  const spec = TABLE_SPEC_MAP[refTable];
  if (!spec) return null;
  const row = await db.getFirstAsync<any>(
    `SELECT "${spec.pkCol}" as pk FROM "${refTable}" WHERE sync_id = ? LIMIT 1`,
    [syncId]
  );
  return row?.pk ?? null;
}

async function serializeLocalRowForRemote(
  db: SQLiteDatabase,
  spec: TableSyncSpec,
  row: any,
  userId: string
): Promise<Record<string, any>> {
  const out: Record<string, any> = {
    sync_id: row.sync_id,
    user_id: userId,
    updated_at_ms: row.updated_at_ms ?? Date.now(),
    deleted_at_ms: null,
  };

  for (const col of Object.keys(spec.columns)) {
    out[col] = row[col] !== undefined ? row[col] : null;
  }

  for (const fk of spec.foreignKeys) {
    out[fk.remoteCol] = await lookupSyncId(db, fk.refTable, row[fk.localCol]);
  }

  for (const pfk of spec.polymorphicFks ?? []) {
    const refTable = pfk.map[String(row[pfk.typeCol] ?? '')];
    out[pfk.remoteIdCol] = refTable ? await lookupSyncId(db, refTable, row[pfk.localIdCol]) : null;
  }

  for (const jarr of spec.jsonIdArrayCols ?? []) {
    let ids: number[] = [];
    try {
      const parsed = JSON.parse(String(row[jarr.localCol] ?? '[]'));
      if (Array.isArray(parsed)) ids = parsed.filter((n) => typeof n === 'number');
    } catch {}
    const syncIds: string[] = [];
    for (const id of ids) {
      const sid = await lookupSyncId(db, jarr.refTable, id);
      if (sid) syncIds.push(sid);
    }
    out[jarr.remoteCol] = syncIds;
  }

  return out;
}

async function deserializeRemoteRowForLocal(
  db: SQLiteDatabase,
  spec: TableSyncSpec,
  remote: Record<string, any>,
  opts: { includePass2: boolean }
): Promise<Record<string, any>> {
  const local: Record<string, any> = {
    sync_id: remote.sync_id,
    updated_at_ms: remote.updated_at_ms ?? Date.now(),
  };

  for (const col of Object.keys(spec.columns)) {
    const val = remote[col] !== undefined ? remote[col] : null;
    if (val === null && spec.requiredDefaults && col in spec.requiredDefaults) {
      local[col] = spec.requiredDefaults[col];
    } else {
      local[col] = val;
    }
  }

  for (const fk of spec.foreignKeys) {
    if (fk.pass2 && !opts.includePass2) {
      local[fk.localCol] = null;
      continue;
    }
    local[fk.localCol] = await lookupLocalId(db, fk.refTable, remote[fk.remoteCol]);
  }

  for (const pfk of spec.polymorphicFks ?? []) {
    const refTable = pfk.map[String(remote[pfk.typeCol] ?? '')];
    local[pfk.localIdCol] = refTable ? await lookupLocalId(db, refTable, remote[pfk.remoteIdCol]) : null;
  }

  for (const jarr of spec.jsonIdArrayCols ?? []) {
    const remoteArr = Array.isArray(remote[jarr.remoteCol]) ? remote[jarr.remoteCol] : [];
    const localIds: number[] = [];
    for (const sid of remoteArr) {
      const lid = await lookupLocalId(db, jarr.refTable, String(sid));
      if (lid !== null) localIds.push(lid);
    }
    local[jarr.localCol] = JSON.stringify(localIds);
  }

  return local;
}

/**
 * Checks if a remote row collides on any natural UNIQUE key (or singleton) with an existing local row.
 * If matched, aligns local sync_id to remote sync_id so UNIQUE constraints never throw.
 */
async function findLocalRowBySyncOrNaturalKey(
  db: SQLiteDatabase,
  spec: TableSyncSpec,
  localMapped: Record<string, any>
): Promise<any | null> {
  const bySync = await db.getFirstAsync<any>(
    `SELECT * FROM "${spec.name}" WHERE sync_id = ? LIMIT 1`,
    [localMapped.sync_id]
  );
  if (bySync) return bySync;

  if (spec.singleton) {
    const single = await db.getFirstAsync<any>(`SELECT * FROM "${spec.name}" LIMIT 1`);
    if (single) return single;
  }

  for (const uk of spec.naturalUniqueKeys ?? []) {
    const clauses: string[] = [];
    const params: any[] = [];
    let valid = true;
    for (const col of uk) {
      const mappedCol =
        spec.foreignKeys.find((f) => f.remoteCol === col)?.localCol ?? col;
      const val = localMapped[mappedCol];
      if (val === null || val === undefined) {
        valid = false;
        break;
      }
      clauses.push(`"${mappedCol}" = ?`);
      params.push(val);
    }
    if (!valid || clauses.length === 0) continue;
    const matched = await db.getFirstAsync<any>(
      `SELECT * FROM "${spec.name}" WHERE ${clauses.join(' AND ')} LIMIT 1`,
      params
    );
    if (matched) return matched;
  }

  return null;
}

// ── Core Push / Pull / Initial Sync ─────────────────────────────────────────

/**
 * Checks whether the cloud has REAL user activity (transactions).
 * Default seed categories/accounts created by opening the web app MUST NOT
 * trigger a local wipe of an existing Android device's real data!
 */
async function checkIsCloudEmpty(userId: string): Promise<{ empty: boolean; error?: string }> {
  const supabase = getSupabaseClient();
  if (!supabase) return { empty: false, error: 'Supabase not configured' };

  const { count, error } = await supabase
    .from('transactions')
    .select('sync_id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .is('deleted_at_ms', null);
  if (error) {
    return { empty: false, error: error.message };
  }
  return { empty: (count ?? 0) === 0 };
}

async function getLocalTransactionCount(db: SQLiteDatabase): Promise<number> {
  try {
    const row = await db.getFirstAsync<{ count: number }>('SELECT COUNT(*) as count FROM transactions');
    return row?.count ?? 0;
  } catch {
    return 0;
  }
}

async function enqueueAllLocalRowsForUpload(db: SQLiteDatabase): Promise<void> {
  const now = Date.now();
  for (const spec of SQLITE_SYNC_TABLES) {
    const rows = await db.getAllAsync<{ sync_id: string }>(
      `SELECT sync_id FROM "${spec.name}" WHERE sync_id IS NOT NULL AND sync_id != ''`
    );
    for (const r of rows) {
      await db.runAsync(
        `INSERT INTO sync_outbox (table_name, row_sync_id, op, queued_at_ms, attempts, last_error)
         VALUES (?, ?, 'upsert', ?, 0, NULL)
         ON CONFLICT(table_name, row_sync_id) DO NOTHING`,
        [spec.name, r.sync_id, now]
      );
    }
  }
}

async function pushUserSettings(userId: string): Promise<{ pushed: number; error?: string }> {
  const supabase = getSupabaseClient();
  if (!supabase) return { pushed: 0 };
  const rows: any[] = [];
  for (const key of SYNCED_PREF_KEYS) {
    const val = await AsyncStorage.getItem(key).catch(() => null);
    if (val === null) continue;
    const syncId = await deterministicSeedUuid('user_settings', `${userId}:${key}`);
    rows.push({
      sync_id: syncId,
      user_id: userId,
      key,
      value_json: val,
      updated_at_ms: Date.now(),
      deleted_at_ms: null,
    });
  }
  if (rows.length > 0) {
    const { error } = await supabase.from('user_settings').upsert(rows, { onConflict: 'sync_id' });
    if (error) return { pushed: 0, error: `push user_settings: ${error.message}` };
    return { pushed: rows.length };
  }
  return { pushed: 0 };
}

async function pullUserSettings(userId: string): Promise<{ pulled: number; error?: string }> {
  const supabase = getSupabaseClient();
  if (!supabase) return { pulled: 0 };
  const { data, error } = await supabase
    .from('user_settings')
    .select('key, value_json, deleted_at_ms')
    .eq('user_id', userId);
  if (error) return { pulled: 0, error: `pull user_settings: ${error.message}` };
  if (!data) return { pulled: 0 };
  for (const row of data) {
    if (row.deleted_at_ms || row.value_json === null) continue;
    await AsyncStorage.setItem(row.key, String(row.value_json)).catch(() => {});
  }
  return { pulled: data.length };
}

async function reconcileUniqueConflictOnPush(
  db: SQLiteDatabase,
  supabase: NonNullable<ReturnType<typeof getSupabaseClient>>,
  spec: TableSyncSpec,
  rowPayload: Record<string, any>,
  localSyncId: string,
  userId: string
): Promise<boolean> {
  const candidateKeys = spec.naturalUniqueKeys ?? [];
  let remoteMatch: { sync_id: string; updated_at_ms: number } | null = null;

  for (const uk of candidateKeys) {
    let q = supabase
      .from(spec.name)
      .select('sync_id, updated_at_ms')
      .eq('user_id', userId)
      .is('deleted_at_ms', null);
    let valid = true;
    for (const col of uk) {
      const val = rowPayload[col];
      if (val === null || val === undefined) {
        valid = false;
        break;
      }
      q = q.eq(col, val);
    }
    if (!valid) continue;
    const { data } = await q.limit(1).maybeSingle();
    if (data?.sync_id) {
      remoteMatch = {
        sync_id: String(data.sync_id),
        updated_at_ms: Number(data.updated_at_ms) || 0,
      };
      break;
    }
  }

  if (!remoteMatch && spec.singleton) {
    const { data } = await supabase
      .from(spec.name)
      .select('sync_id, updated_at_ms')
      .eq('user_id', userId)
      .is('deleted_at_ms', null)
      .limit(1)
      .maybeSingle();
    if (data?.sync_id) {
      remoteMatch = {
        sync_id: String(data.sync_id),
        updated_at_ms: Number(data.updated_at_ms) || 0,
      };
    }
  }

  if (!remoteMatch) return false;

  // If local row is newer than remote, push local values onto the existing remote sync_id.
  const localTs = Number(rowPayload.updated_at_ms) || 0;
  if (localTs > remoteMatch.updated_at_ms) {
    const mergedPayload = { ...rowPayload, sync_id: remoteMatch.sync_id };
    const { error: updErr } = await supabase
      .from(spec.name)
      .upsert(mergedPayload, { onConflict: 'sync_id' });
    if (updErr) return false;
  }

  // Align local sync_id to remote sync_id with triggers suppressed & clear stale outbox entry.
  await db.runAsync('UPDATE sync_control SET is_applying_remote = 1 WHERE id = 1');
  try {
    const otherLocal = await db.getFirstAsync<{ pk: any }>(
      `SELECT "${spec.pkCol}" as pk FROM "${spec.name}" WHERE sync_id = ? LIMIT 1`,
      [remoteMatch.sync_id]
    );
    if (otherLocal) {
      // Remote sync_id already exists locally too -> drop duplicate local row.
      await db.runAsync(`DELETE FROM "${spec.name}" WHERE sync_id = ?`, [localSyncId]);
    } else {
      await db.runAsync(
        `UPDATE "${spec.name}" SET sync_id = ? WHERE sync_id = ?`,
        [remoteMatch.sync_id, localSyncId]
      );
    }
    await db.runAsync(
      `DELETE FROM sync_outbox WHERE table_name = ? AND row_sync_id = ?`,
      [spec.name, localSyncId]
    );
  } finally {
    await db.runAsync('UPDATE sync_control SET is_applying_remote = 0 WHERE id = 1');
  }
  return true;
}

async function pushPendingChanges(db: SQLiteDatabase, userId: string): Promise<{ pushed: number; errors: string[] }> {
  const supabase = getSupabaseClient();
  if (!supabase) return { pushed: 0, errors: ['Supabase not configured'] };

  let pushed = 0;
  const errors: string[] = [];
  const failedTables = new Set<string>();
  const isolatedOrphans: string[] = [];

  // Push in strict topological order across ALL foreignKeys (including pass2 FKs)
  const orderedSpecs = computeTopologicalPushOrder(SQLITE_SYNC_TABLES);

  for (const spec of orderedSpecs) {
    if (spec.isVirtualSettings) continue;

    // Transitive parent-failure gating: if any parent failed or was skipped, defer this child too.
    const blockingParent = getBlockingFailedParent(spec, failedTables);
    if (blockingParent) {
      const pendingCount = await db.getFirstAsync<{ count: number }>(
        `SELECT COUNT(*) as count FROM sync_outbox WHERE table_name = ?`,
        [spec.name]
      );
      if ((pendingCount?.count ?? 0) > 0) {
        failedTables.add(spec.name);
        errors.push(`push ${spec.name}: deferred because parent "${blockingParent}" failed`);
      }
      continue;
    }

    const outboxItems = await db.getAllAsync<{ row_sync_id: string; op: 'upsert' | 'delete' }>(
      `SELECT row_sync_id, op FROM sync_outbox WHERE table_name = ? ORDER BY queued_at_ms ASC`,
      [spec.name]
    );
    if (outboxItems.length === 0) continue;

    const upserts = outboxItems.filter((i) => i.op === 'upsert');
    const deletes = outboxItems.filter((i) => i.op === 'delete');
    let tableHadBlockingFailure = false;

    // 1. Upserts in batches
    for (let i = 0; i < upserts.length; i += BATCH_SIZE) {
      const batch = upserts.slice(i, i + BATCH_SIZE);
      const payload: Record<string, any>[] = [];
      const missingSyncIds: string[] = [];

      for (const item of batch) {
        const localRow = await db.getFirstAsync<any>(
          `SELECT * FROM "${spec.name}" WHERE sync_id = ? LIMIT 1`,
          [item.row_sync_id]
        );
        if (!localRow) {
          missingSyncIds.push(item.row_sync_id);
          continue;
        }
        payload.push(await serializeLocalRowForRemote(db, spec, localRow, userId));
      }

      const acked: string[] = [...missingSyncIds];
      if (payload.length > 0) {
        const { error } = await withSyncRetry(() =>
          supabase.from(spec.name).upsert(payload, { onConflict: 'sync_id' })
        );
        if (!error) {
          pushed += payload.length;
          acked.push(...payload.map((p) => p.sync_id));
        } else if (isUniqueViolationError(error) || isForeignKeyViolationError(error)) {
          // Fall back to row-by-row push so valid rows succeed while unique conflicts reconcile
          // and orphan rows (23503) are isolated instead of blocking the entire batch.
          for (const rowPayload of payload) {
            const { error: rowErr } = await withSyncRetry(() =>
              supabase.from(spec.name).upsert(rowPayload, { onConflict: 'sync_id' })
            );
            if (!rowErr) {
              pushed += 1;
              acked.push(rowPayload.sync_id);
              continue;
            }
            if (isUniqueViolationError(rowErr)) {
              const resolved = await reconcileUniqueConflictOnPush(
                db,
                supabase,
                spec,
                rowPayload,
                rowPayload.sync_id,
                userId
              );
              if (resolved) {
                pushed += 1;
                continue;
              }
            }
            if (isForeignKeyViolationError(rowErr)) {
              const reason = `23503 orphan: ${rowErr.message}`;
              isolatedOrphans.push(`${spec.name}(${rowPayload.sync_id}): ${reason}`);
              await db.runAsync(
                `UPDATE sync_outbox SET attempts = attempts + 1, last_error = ? WHERE table_name = ? AND row_sync_id = ?`,
                [reason, spec.name, rowPayload.sync_id]
              );
              errors.push(`orphan ${spec.name} (${rowPayload.sync_id}): ${rowErr.message}`);
              continue;
            }
            tableHadBlockingFailure = true;
            errors.push(`push ${spec.name}: ${rowErr.message}`);
          }
        } else {
          tableHadBlockingFailure = true;
          errors.push(`push ${spec.name}: ${error.message}`);
        }
      }

      if (acked.length > 0) {
        const ph = acked.map(() => '?').join(',');
        await db.runAsync(
          `DELETE FROM sync_outbox WHERE table_name = ? AND row_sync_id IN (${ph})`,
          [spec.name, ...acked]
        );
      }
    }

    if (tableHadBlockingFailure) {
      failedTables.add(spec.name);
    }

    // 2. Soft-delete tombstones in batches
    const now = Date.now();
    for (let i = 0; i < deletes.length; i += BATCH_SIZE) {
      const batchIds = deletes.slice(i, i + BATCH_SIZE).map((d) => d.row_sync_id);
      const { error } = await withSyncRetry(() =>
        supabase
          .from(spec.name)
          .update({ deleted_at_ms: now, updated_at_ms: now })
          .eq('user_id', userId)
          .in('sync_id', batchIds)
      );
      if (error) {
        errors.push(`delete ${spec.name}: ${error.message}`);
        continue;
      }
      pushed += batchIds.length;
      const ph = batchIds.map(() => '?').join(',');
      await db.runAsync(
        `DELETE FROM sync_outbox WHERE table_name = ? AND row_sync_id IN (${ph})`,
        [spec.name, ...batchIds]
      );
    }
  }

  if (isolatedOrphans.length > 0) {
    console.warn(`[SyncEngine] Isolated ${isolatedOrphans.length} orphan row(s) on push due to 23503:`, isolatedOrphans);
  }

  const settingsPush = await pushUserSettings(userId);
  pushed += settingsPush.pushed;
  if (settingsPush.error) errors.push(settingsPush.error);
  return { pushed, errors };
}

async function pullRemoteChanges(db: SQLiteDatabase, userId: string): Promise<{ pulled: number; errors: string[] }> {
  const supabase = getSupabaseClient();
  if (!supabase) return { pulled: 0, errors: ['Supabase not configured'] };

  let pulled = 0;
  const errors: string[] = [];
  const pass2Queue: { spec: TableSyncSpec; remote: Record<string, any> }[] = [];
  const affectedGoals = new Set<number>();
  const affectedFunds = new Set<number>();
  const affectedInvestments = new Set<number>();

  // If local outbox still has pending account/tx writes, preserve local balances & use ledger deltas.
  const pendingLedgerRow = await db.getFirstAsync<{ count: number }>(
    `SELECT COUNT(*) as count FROM sync_outbox WHERE table_name IN ('accounts', 'transactions')`
  );
  const hasPendingLedgerWrites = (pendingLedgerRow?.count ?? 0) > 0;
  let accountsFullReplaced = false;

  await db.runAsync('UPDATE sync_control SET is_applying_remote = 1 WHERE id = 1');

  try {
    for (const layerTables of TABLES_BY_LAYER) {
      for (const spec of layerTables) {
        if (spec.isVirtualSettings) continue;

        try {
          const cursorRow = await db.getFirstAsync<{ last_server_ts_ms: number; last_sync_id: string }>(
            'SELECT last_server_ts_ms, last_sync_id FROM sync_state WHERE table_name = ?',
            [spec.name]
          );
          const isFullPull = !(cursorRow && cursorRow.last_server_ts_ms > 0);
          if (spec.name === 'accounts' && isFullPull && !hasPendingLedgerWrites) {
            accountsFullReplaced = true;
          }

          let cursorTs = cursorRow?.last_server_ts_ms ?? 0;
          let cursorSyncId = cursorRow?.last_sync_id ?? '';
          let maxTsSeen = cursorTs;
          let maxSyncIdSeen = cursorSyncId;
          let tableFetchFailed = false;
          let skippedOrphans = 0;

          // Keyset pagination loop (handles > 500 rows cleanly with zero skipped ties & no infinite loops)
          while (true) {
            let query = supabase
              .from(spec.name)
              .select('*')
              .eq('user_id', userId);

            if (cursorTs > 0 && cursorSyncId) {
              query = query.or(
                `server_updated_at_ms.gt.${cursorTs},and(server_updated_at_ms.eq.${cursorTs},sync_id.gt.${cursorSyncId})`
              );
            } else if (cursorTs > 0) {
              query = query.gt('server_updated_at_ms', cursorTs);
            } else {
              query = query.gte('server_updated_at_ms', 0);
            }

            const { data, error } = await query
              .order('server_updated_at_ms', { ascending: true })
              .order('sync_id', { ascending: true })
              .limit(PULL_PAGE_SIZE);

            if (error) {
              errors.push(`pull ${spec.name}: ${error.message}`);
              tableFetchFailed = true;
              break;
            }
            if (!data || data.length === 0) break;

            const prevCursorTs = cursorTs;
            const prevCursorSyncId = cursorSyncId;

            for (const remote of data) {
              const remoteServerTs = Number(remote.server_updated_at_ms) || 0;
              if (
                remoteServerTs > maxTsSeen ||
                (remoteServerTs === maxTsSeen && String(remote.sync_id) > maxSyncIdSeen)
              ) {
                maxTsSeen = remoteServerTs;
                maxSyncIdSeen = String(remote.sync_id);
              }

              try {
                if (remote.deleted_at_ms) {
                  // Remote soft-delete -> apply local delete + ledger delta reversal (only on incremental pulls)
                  if (spec.name === 'transactions' && !accountsFullReplaced) {
                    const existingTx = await db.getFirstAsync<TxBalanceLike>(
                      'SELECT amount, category, subcategory, account_id FROM transactions WHERE sync_id = ?',
                      [remote.sync_id]
                    );
                    if (existingTx) {
                      for (const adj of computeLedgerAdjustments(existingTx, null)) {
                        await db.runAsync('UPDATE accounts SET balance = balance + ? WHERE id = ?', [
                          adj.delta,
                          adj.accountId,
                        ]);
                      }
                    }
                  }
                  await db.runAsync(`DELETE FROM "${spec.name}" WHERE sync_id = ?`, [remote.sync_id]);
                  pulled++;
                  continue;
                }

                const localMapped = await deserializeRemoteRowForLocal(db, spec, remote, {
                  includePass2: false,
                });

                // Skip orphaned historical rows whose required NOT NULL FK parent no longer exists
                const missingReqFk = (spec.requiredFkCols ?? []).find(
                  (col) => localMapped[col] === null || localMapped[col] === undefined
                );
                if (missingReqFk) {
                  skippedOrphans++;
                  continue;
                }

                const existing = await findLocalRowBySyncOrNaturalKey(db, spec, localMapped);

                // Last-Write-Wins check (remote wins if newer or equal)
                const remoteClientTs = Number(remote.updated_at_ms) || 0;
                const localClientTs = Number(existing?.updated_at_ms) || 0;
                if (existing && existing.sync_id === remote.sync_id && localClientTs > remoteClientTs) {
                  continue;
                }

                if (existing) {
                  // On incremental pulls or when local ledger writes are pending, preserve local accounts.balance
                  // (ledger-delta reconciler handles balance changes). On full resync without pending writes,
                  // overwrite balance verbatim from cloud and skip transaction ledger deltas to prevent double-counting.
                  const colsToUpdate = Object.keys(localMapped).filter((c) => {
                    if (spec.name === 'accounts' && c === 'balance' && !accountsFullReplaced) {
                      return false;
                    }
                    return true;
                  });

                  if (spec.name === 'transactions' && !accountsFullReplaced) {
                    const beforeTx: TxBalanceLike = {
                      amount: existing.amount,
                      category: existing.category,
                      subcategory: existing.subcategory,
                      account_id: existing.account_id,
                    };
                    const afterTx: TxBalanceLike = {
                      amount: localMapped.amount,
                      category: localMapped.category,
                      subcategory: localMapped.subcategory,
                      account_id: localMapped.account_id,
                    };
                    for (const adj of computeLedgerAdjustments(beforeTx, afterTx)) {
                      await db.runAsync('UPDATE accounts SET balance = balance + ? WHERE id = ?', [
                        adj.delta,
                        adj.accountId,
                      ]);
                    }
                  }

                  const setClause = colsToUpdate.map((c) => `"${c}" = ?`).join(', ');
                  const vals = colsToUpdate.map((c) => (localMapped[c] === undefined ? null : localMapped[c]));
                  await db.runAsync(
                    `UPDATE "${spec.name}" SET ${setClause} WHERE "${spec.pkCol}" = ?`,
                    [...vals, existing[spec.pkCol]]
                  );
                  if (existing.sync_id && existing.sync_id !== localMapped.sync_id) {
                    // Clean up stale outbox entry for the replaced local sync_id
                    await db.runAsync(
                      `DELETE FROM sync_outbox WHERE table_name = ? AND row_sync_id = ?`,
                      [spec.name, existing.sync_id]
                    );
                  }
                } else {
                  const cols = Object.keys(localMapped);
                  const placeholders = cols.map(() => '?').join(', ');
                  const colNames = cols.map((c) => `"${c}"`).join(', ');
                  await db.runAsync(
                    `INSERT INTO "${spec.name}" (${colNames}) VALUES (${placeholders})`,
                    cols.map((c) => (localMapped[c] === undefined ? null : localMapped[c]))
                  );

                  // Only add tx delta on incremental pulls; full resync already wrote final cloud accounts.balance!
                  if (spec.name === 'transactions' && localMapped.account_id && !accountsFullReplaced) {
                    const afterTx: TxBalanceLike = {
                      amount: localMapped.amount,
                      category: localMapped.category,
                      subcategory: localMapped.subcategory,
                      account_id: localMapped.account_id,
                    };
                    for (const adj of computeLedgerAdjustments(null, afterTx)) {
                      await db.runAsync('UPDATE accounts SET balance = balance + ? WHERE id = ?', [
                        adj.delta,
                        adj.accountId,
                      ]);
                    }
                  }
                }

                if (spec.foreignKeys.some((f) => f.pass2)) {
                  pass2Queue.push({ spec, remote });
                }
                if (spec.name === 'savings_contributions' && localMapped.goal_id) {
                  affectedGoals.add(Number(localMapped.goal_id));
                } else if (spec.name === 'sinking_fund_contributions' && localMapped.fund_id) {
                  affectedFunds.add(Number(localMapped.fund_id));
                } else if (spec.name === 'investment_transactions' && localMapped.investment_id) {
                  affectedInvestments.add(Number(localMapped.investment_id));
                }
                pulled++;
              } catch (rowErr: any) {
                errors.push(`apply ${spec.name} (${remote.sync_id}): ${rowErr?.message || String(rowErr)}`);
              }
            }

            if (data.length < PULL_PAGE_SIZE) break;
            if (maxTsSeen === prevCursorTs && maxSyncIdSeen === prevCursorSyncId) {
              // Defensive guard against infinite loop on identical cursor
              break;
            }
            cursorTs = maxTsSeen;
            cursorSyncId = maxSyncIdSeen;
          }

          if (skippedOrphans > 0) {
            console.warn(`[SyncEngine] Skipped ${skippedOrphans} orphaned row(s) in ${spec.name} with missing parent FK.`);
          }

          if (!tableFetchFailed) {
            await db.runAsync(
              `INSERT INTO sync_state (table_name, last_server_ts_ms, last_sync_id)
               VALUES (?, ?, ?)
               ON CONFLICT(table_name) DO UPDATE SET
                 last_server_ts_ms = excluded.last_server_ts_ms,
                 last_sync_id = excluded.last_sync_id`,
              [spec.name, maxTsSeen, maxSyncIdSeen]
            );
          }
        } catch (tableErr: any) {
          errors.push(`table ${spec.name}: ${tableErr?.message || String(tableErr)}`);
        }
      }
    }

    // Pass 2: patch nullable circular FKs now that all layers are inserted locally
    for (const { spec, remote } of pass2Queue) {
      try {
        const updates: string[] = [];
        const vals: any[] = [];
        for (const fk of spec.foreignKeys.filter((f) => f.pass2)) {
          const lid = await lookupLocalId(db, fk.refTable, remote[fk.remoteCol]);
          updates.push(`"${fk.localCol}" = ?`);
          vals.push(lid);
        }
        if (updates.length > 0) {
          await db.runAsync(
            `UPDATE "${spec.name}" SET ${updates.join(', ')} WHERE sync_id = ?`,
            [...vals, remote.sync_id]
          );
        }
      } catch (pass2Err: any) {
        errors.push(`pass2 ${spec.name}: ${pass2Err?.message || String(pass2Err)}`);
      }
    }

    // Recompute denormalized aggregates cleanly from ledgers
    await recomputeDerivedAggregates(db, {
      goalIds: affectedGoals,
      sinkingFundIds: affectedFunds,
      investmentIds: affectedInvestments,
    });
  } finally {
    await db.runAsync('UPDATE sync_control SET is_applying_remote = 0 WHERE id = 1');
  }

  const settingsPull = await pullUserSettings(userId);
  pulled += settingsPull.pulled;
  if (settingsPull.error) errors.push(settingsPull.error);
  return { pulled, errors };
}

/**
 * Main sync entrypoint — single-flight mutex prevents overlapping runs.
 */
export async function runSyncNow(): Promise<SyncStatusSnapshot> {
  if (inFlightSyncPromise) return inFlightSyncPromise;

  inFlightSyncPromise = (async () => {
    const startedAt = Date.now();
    const supabase = getSupabaseClient();
    if (!supabase) return getSyncStatus();

    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData.session?.user?.id;
    if (!userId) return getSyncStatus();

    await initDatabase();
    const db = getDatabase();

    let pushed = 0;
    let pulled = 0;
    const errors: string[] = [];

    try {
      // First-login initialization check (authoritative server probe!)
      const initializedFor = await AsyncStorage.getItem(INITIAL_SYNC_USER_KEY);
      if (initializedFor !== userId) {
        const [probe, localTxCount] = await Promise.all([
          checkIsCloudEmpty(userId),
          getLocalTransactionCount(db),
        ]);
        if (probe.error) {
          errors.push(`init probe: ${probe.error}`);
          lastSyncError = probe.error;
          await recordSyncLog(db, startedAt, 'error', 0, 0, errors);
          return getSyncStatus();
        }
        if (probe.empty || localTxCount > 0) {
          // NEVER silently wipe a device that has real local transactions.
          // If cloud only has seed rows or both have data, enqueue local rows to upload/merge safely.
          await enqueueAllLocalRowsForUpload(db);
        } else {
          // Cloud has real transactions and this device is brand-new (0 local transactions) -> clean download
          await wipeLocalUserData();
        }
        await AsyncStorage.setItem(INITIAL_SYNC_USER_KEY, userId);
      }

      const pushRes = await pushPendingChanges(db, userId);
      pushed = pushRes.pushed;
      errors.push(...pushRes.errors);

      const pullRes = await pullRemoteChanges(db, userId);
      pulled = pullRes.pulled;
      errors.push(...pullRes.errors);

      if (errors.length === 0) {
        lastSyncError = null;
        await AsyncStorage.setItem(LAST_SYNCED_KEY, String(Date.now()));
      } else {
        lastSyncError = errors[0];
      }

      await recordSyncLog(db, startedAt, errors.length === 0 ? 'ok' : 'partial', pushed, pulled, errors);
      if (pulled > 0 && onDataChangedCallback) {
        onDataChangedCallback();
      }
    } catch (e: any) {
      const msg = e?.message || String(e);
      lastSyncError = msg;
      errors.push(msg);
      await recordSyncLog(db, startedAt, 'error', pushed, pulled, errors);
    }

    return getSyncStatus();
  })();

  try {
    await inFlightSyncPromise;
  } finally {
    inFlightSyncPromise = null;
  }
  return getSyncStatus();
}

export async function forceFullResync(): Promise<SyncStatusSnapshot> {
  await initDatabase();
  const db = getDatabase();
  await db.runAsync('DELETE FROM sync_state');
  return runSyncNow();
}

export async function flushAndCheckOutboxBeforeSignOut(): Promise<{ pendingCount: number }> {
  try {
    await runSyncNow();
  } catch {}
  const pendingCount = await getPendingOutboxCount();
  return { pendingCount };
}

/**
 * Wipes all local user tables cleanly (with sync triggers suppressed) for sign-out
 * or fresh cloud download.
 */
export async function wipeLocalUserData(): Promise<void> {
  await initDatabase();
  const db = getDatabase();
  await db.runAsync('UPDATE sync_control SET is_applying_remote = 1 WHERE id = 1');
  try {
    // Delete in reverse layer order to satisfy FK constraints cleanly
    for (let layer = 3; layer >= 0; layer--) {
      for (const spec of TABLES_BY_LAYER[layer]) {
        if (spec.isVirtualSettings) continue;
        await db.runAsync(`DELETE FROM "${spec.name}"`);
      }
    }
    await db.runAsync('DELETE FROM sync_outbox');
    await db.runAsync('DELETE FROM sync_state');
    await AsyncStorage.multiRemove([LAST_SYNCED_KEY, INITIAL_SYNC_USER_KEY]);
  } finally {
    await db.runAsync('UPDATE sync_control SET is_applying_remote = 0 WHERE id = 1');
  }
}

// ── Auto-Sync Throttle (AppState / visibilitychange / Reconnect) ────────────

let lastAutoSyncTriggerAtMs = 0;

export function requestThrottledAutoSync(minIntervalMs: number = 15000): void {
  if (!isSupabaseConfigured()) return;
  const now = Date.now();
  if (inFlightSyncPromise || now - lastAutoSyncTriggerAtMs < minIntervalMs) return;
  lastAutoSyncTriggerAtMs = now;
  runSyncNow().catch(() => {});
}

// ── Pending Queue Viewer & Sync Log Controls ────────────────────────────────

export interface PendingOutboxItem {
  id: number;
  table_name: string;
  row_sync_id: string;
  op: 'upsert' | 'delete';
  queued_at_ms: number;
  attempts: number;
  last_error: string | null;
}

export async function getPendingOutboxItems(limit: number = 50): Promise<PendingOutboxItem[]> {
  try {
    await initDatabase();
    const db = getDatabase();
    return await db.getAllAsync<PendingOutboxItem>(
      `SELECT id, table_name, row_sync_id, op, queued_at_ms, attempts, last_error
       FROM sync_outbox ORDER BY queued_at_ms DESC LIMIT ?`,
      [limit]
    );
  } catch {
    return [];
  }
}

export async function retryOutboxItem(tableName: string, rowSyncId: string): Promise<SyncStatusSnapshot> {
  await initDatabase();
  const db = getDatabase();
  await db.runAsync(
    `UPDATE sync_outbox SET attempts = 0, last_error = NULL WHERE table_name = ? AND row_sync_id = ?`,
    [tableName, rowSyncId]
  );
  return runSyncNow();
}

export async function discardOutboxItem(tableName: string, rowSyncId: string): Promise<void> {
  await initDatabase();
  const db = getDatabase();
  await db.runAsync(
    `DELETE FROM sync_outbox WHERE table_name = ? AND row_sync_id = ?`,
    [tableName, rowSyncId]
  );
}

export async function clearSyncLogs(): Promise<void> {
  try {
    await initDatabase();
    const db = getDatabase();
    await db.runAsync('DELETE FROM sync_logs');
  } catch {}
}

// ── Orphaned Historical Records Scanner & Cleanup ───────────────────────────

export interface OrphanGroup {
  table: string;
  fkCol: string;
  refTable: string;
  localIds: number[];
  localSyncIds: string[];
  remoteSyncIds: string[];
}

export interface OrphanScanReport {
  scannedAtMs: number;
  groups: OrphanGroup[];
  totalLocal: number;
  totalRemote: number;
  error?: string;
}

const ORPHAN_AUDIT_SPECS: {
  table: string;
  localFk: string;
  remoteFk: string;
  refTable: string;
}[] = [
  { table: 'debt_history', localFk: 'debt_id', remoteFk: 'debt_sync_id', refTable: 'debts' },
  { table: 'debt_repayments', localFk: 'debt_id', remoteFk: 'debt_sync_id', refTable: 'debt_records' },
  { table: 'expense_book_items', localFk: 'book_id', remoteFk: 'book_sync_id', refTable: 'expense_books' },
  { table: 'scheduled_expense_log', localFk: 'scheduled_expense_id', remoteFk: 'scheduled_expense_sync_id', refTable: 'scheduled_expenses' },
  { table: 'bill_expense_splits', localFk: 'expense_id', remoteFk: 'expense_sync_id', refTable: 'bill_expenses' },
  { table: 'bill_expenses', localFk: 'group_id', remoteFk: 'group_sync_id', refTable: 'bill_groups' },
  { table: 'bill_group_members', localFk: 'group_id', remoteFk: 'group_sync_id', refTable: 'bill_groups' },
  { table: 'savings_contributions', localFk: 'goal_id', remoteFk: 'goal_sync_id', refTable: 'savings_goals' },
  { table: 'category_subcategories', localFk: 'category_id', remoteFk: 'category_sync_id', refTable: 'categories' },
  { table: 'recharge_meta', localFk: 'expense_id', remoteFk: 'expense_sync_id', refTable: 'transactions' },
];

export async function scanOrphanedRecords(): Promise<OrphanScanReport> {
  await initDatabase();
  const db = getDatabase();
  const supabase = getSupabaseClient();
  const sessionData = supabase ? (await supabase.auth.getSession()).data : null;
  const userId = sessionData?.session?.user?.id ?? null;

  const groups: OrphanGroup[] = [];
  let totalLocal = 0;
  let totalRemote = 0;

  for (const check of ORPHAN_AUDIT_SPECS) {
    const spec = TABLE_SPEC_MAP[check.table];
    const refSpec = TABLE_SPEC_MAP[check.refTable];
    if (!spec || !refSpec) continue;

    // Local SQLite scan
    const localOrphans = await db.getAllAsync<{ pk: number; sync_id: string | null }>(
      `SELECT t."${spec.pkCol}" as pk, t.sync_id
       FROM "${check.table}" t
       LEFT JOIN "${check.refTable}" p ON t."${check.localFk}" = p."${refSpec.pkCol}"
       WHERE t."${check.localFk}" IS NOT NULL AND p."${refSpec.pkCol}" IS NULL`
    );

    // Remote Supabase scan (only if authenticated)
    const remoteSyncIds: string[] = [];
    if (supabase && userId) {
      const [{ data: childRows }, { data: parentRows }] = await Promise.all([
        supabase
          .from(check.table)
          .select(`sync_id, ${check.remoteFk}`)
          .eq('user_id', userId)
          .is('deleted_at_ms', null),
        supabase
          .from(check.refTable)
          .select('sync_id')
          .eq('user_id', userId)
          .is('deleted_at_ms', null),
      ]);
      const validParents = new Set((parentRows ?? []).map((p: any) => String(p.sync_id)));
      for (const c of childRows ?? []) {
        const refVal = (c as any)[check.remoteFk];
        if (!refVal || !validParents.has(String(refVal))) {
          remoteSyncIds.push(String((c as any).sync_id));
        }
      }
    }

    if (localOrphans.length > 0 || remoteSyncIds.length > 0) {
      groups.push({
        table: check.table,
        fkCol: check.localFk,
        refTable: check.refTable,
        localIds: localOrphans.map((r) => Number(r.pk)),
        localSyncIds: localOrphans.map((r) => r.sync_id || '').filter(Boolean),
        remoteSyncIds,
      });
      totalLocal += localOrphans.length;
      totalRemote += remoteSyncIds.length;
    }
  }

  return {
    scannedAtMs: Date.now(),
    groups,
    totalLocal,
    totalRemote,
  };
}

export async function deleteOrphanedRecords(
  report: OrphanScanReport
): Promise<{ deletedLocal: number; deletedRemote: number; errors: string[] }> {
  await initDatabase();
  const db = getDatabase();
  const supabase = getSupabaseClient();
  const sessionData = supabase ? (await supabase.auth.getSession()).data : null;
  const userId = sessionData?.session?.user?.id ?? null;

  let deletedLocal = 0;
  let deletedRemote = 0;
  const errors: string[] = [];
  const now = Date.now();

  await db.runAsync('UPDATE sync_control SET is_applying_remote = 1 WHERE id = 1');
  try {
    for (const grp of report.groups) {
      const spec = TABLE_SPEC_MAP[grp.table];
      if (!spec) continue;

      if (grp.localIds.length > 0) {
        const ph = grp.localIds.map(() => '?').join(',');
        await db.runAsync(`DELETE FROM "${grp.table}" WHERE "${spec.pkCol}" IN (${ph})`, grp.localIds);
        deletedLocal += grp.localIds.length;
      }

      if (grp.localSyncIds.length > 0) {
        const ph = grp.localSyncIds.map(() => '?').join(',');
        await db.runAsync(
          `DELETE FROM sync_outbox WHERE table_name = ? AND row_sync_id IN (${ph})`,
          [grp.table, ...grp.localSyncIds]
        );
      }

      if (supabase && userId && grp.remoteSyncIds.length > 0) {
        const { error } = await supabase
          .from(grp.table)
          .update({ deleted_at_ms: now, updated_at_ms: now })
          .eq('user_id', userId)
          .in('sync_id', grp.remoteSyncIds);
        if (error) {
          errors.push(`cloud ${grp.table}: ${error.message}`);
        } else {
          deletedRemote += grp.remoteSyncIds.length;
        }
      }
    }
  } finally {
    await db.runAsync('UPDATE sync_control SET is_applying_remote = 0 WHERE id = 1');
  }

  if ((deletedLocal > 0 || deletedRemote > 0) && onDataChangedCallback) {
    onDataChangedCallback();
  }
  return { deletedLocal, deletedRemote, errors };
}
