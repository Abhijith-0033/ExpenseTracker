-- 06_fresh_v2_reset.sql
-- DESTRUCTIVE CLEAN SLATE SCRIPT — FOR A NEW / EMPTY GASTOS DATABASE ONLY!
-- Drops all existing user data in the `public` Gastos tables AND creates the clean
-- `gastos_v2` reference schema from Review/files/target_schema.sql.
--
-- WARNING:
--   1. Double-check you are connected to your Gastos Supabase project (NOT any other project).
--   2. Back up first if you might ever want historical rows.
--   3. Run manually with psql in autocommit mode:
--        psql "$DATABASE_URL" -f supabase/maintenance/06_fresh_v2_reset.sql
--        psql "$DATABASE_URL" -f Review/files/target_schema.sql

-- Truncate all 50 synced tables in a single cascade (keeps table structures intact for current app builds)
TRUNCATE TABLE
  public.salary_rule_run_items,
  public.bill_settlement_payments,
  public.bill_expense_splits,
  public.expense_book_items,
  public.notification_schedules,
  public.scheduled_expense_log,
  public.salary_cycles,
  public.salary_rule_runs,
  public.sip_plans,
  public.investment_transactions,
  public.tax_deductions,
  public.sinking_fund_contributions,
  public.savings_contributions,
  public.bill_expenses,
  public.scheduled_expenses,
  public.upcoming_bills,
  public.recharge_meta,
  public.salary_rule_items,
  public.bill_group_members,
  public.expense_book_sections,
  public.emi_payments,
  public.emi_fees,
  public.chit_monthly_records,
  public.chit_members,
  public.debt_repayments,
  public.debt_history,
  public.transactions,
  public.category_budgets,
  public.income_source_subcategories,
  public.category_subcategories,
  public.user_settings,
  public.investment_valuations,
  public.data_deletion_log,
  public.growth_events,
  public.onboarding_state,
  public.salary_rule_sets,
  public.salary_profile,
  public.tax_profile,
  public.investments,
  public.sinking_funds,
  public.savings_goals,
  public.bill_groups,
  public.expense_books,
  public.emi_records,
  public.chit_funds,
  public.debts,
  public.debt_records,
  public.income_sources,
  public.categories,
  public.accounts
CASCADE;

-- Verify every table is empty
SELECT table_name, (xpath('/row/cnt/text()', query_to_xml(
  format('SELECT count(*) AS cnt FROM public.%I', table_name), false, true, ''
)))[1]::text::int AS row_count
FROM information_schema.tables
WHERE table_schema = 'public'
ORDER BY table_name;
