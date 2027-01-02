# Supabase Maintenance Scripts (Run Manually with `psql`)

These scripts intentionally live **outside** `supabase/migrations/` because they use `CREATE INDEX CONCURRENTLY`, batched `COMMIT;` inside procedures, or validation steps that **must not** execute inside a migration transaction (`supabase db push`).

## Execution Order (Staging First!)

1. **`00_preflight.sql`** *(read-only)* — Verify `server_encoding = UTF8`, inspect orphan FK counts, date formats, and top queries from `pg_stat_statements`.
2. **`../migrations/002_sync_safety.sql`** *(transactional migration)* — Per-user advisory lock + LWW guard (preserves `OLD` data and bumps `server_updated_at_ms`).
3. **`02_indexes.sql`** *(`psql` autocommit)* — `CREATE [UNIQUE] INDEX CONCURRENTLY` for owner composite uniqueness and FK lookups.
4. **`04_expand_backfill.sql`** *(`psql` autocommit)* — Expand-only `*_paise`, `category_sync_id`, JSONB mirror tables, and batched backfill (`gastos.backfill = 'on'`).
5. **`03_foreign_keys.sql`** *(`psql` autocommit — **LAST**)* — Only run **after**:
   - `00_preflight.sql` shows **0 orphan rows** (or orphans are cleaned).
   - The hardened app build (topological push order, transitive parent-failure gating, retry, and per-row `23503` orphan isolation) is rolled out.
   - *Why:* Older released app builds only handle `23505`, NOT `23503`. A single FK violation rejects an entire 200-row batch indefinitely.

## Rollback

- **`05_rollback.sql`** — Removes all added composite foreign keys and mirror/paise/category triggers without touching original source columns.
