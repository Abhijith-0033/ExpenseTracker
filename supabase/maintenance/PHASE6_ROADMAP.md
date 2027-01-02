# Phase 6 — Future App-Side Normalization Roadmap

Do **not** drop or retype legacy Postgres columns until older installed app builds have been retired. Once Phases 0–5 are live on Supabase and the hardened app build is adopted:

1. **Exact integer paise cutover**
   - Migrate SQLite reads/writes and balance math to [utils/money.ts](../../utils/money.ts) (`rupeesToPaise`, `paiseToRupees`, `addPaise`, `subPaise`, `computeBalanceFromLedger`, `formatPaise`).
   - Switch `SyncEngine` to read/write the `*_paise` columns backfilled by `04_expand_backfill.sql`.
   - Deprecate float columns only after old clients are gone.
2. **Category ID references**
   - Replace name-based `category` / `subcategory` lookups with `category_sync_id` / `subcategory_sync_id` (already populated server-side by `gastos_fill_category()`).
3. **Ledger-derived totals**
   - Add `accounts.opening_balance_paise` and derive `balance_paise`, `savings_goals.current_amount`, `sinking_funds.current_saved`, `expense_books.total_amount`, and investment totals from their ledgers.
4. **Normalize text lists (after inspecting `00_preflight.sql` samples)**
   - Move `expense_books.members`, `expense_book_items.split_among`, `scheduled_expenses.days_of_week`, and `bill_expenses.multi_payer` into proper child tables.
5. **Consolidate overlapping domains**
   - Unify `debts`/`debt_history` and `debt_records`/`debt_repayments` into one debt ledger.
   - Make `emi_fees` the single source of truth instead of duplicating fee columns on `emi_records`.
   - Deduplicate cycle dates between `salary_rule_runs` and `salary_cycles`.
6. **Standardize temporal & boolean types**
   - Convert TEXT dates (`YYYY-MM-DD`) → `DATE`, integer flags (`0`/`1`) → `BOOLEAN`, and mixed `created_at` columns → `TIMESTAMPTZ` / consistent epoch ms.
