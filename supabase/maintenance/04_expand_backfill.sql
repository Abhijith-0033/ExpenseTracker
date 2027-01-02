-- EXPAND only: adds columns/tables, changes and removes nothing. Run with psql in autocommit mode.
-- BEFORE running: confirm the app ignores unknown columns returned by select('*').
SET lock_timeout = '3s';

-- 1. Exact money (integer paise) kept in step with the old float column
CREATE OR REPLACE FUNCTION public.gastos_fill_paise() RETURNS TRIGGER LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE v double precision := (to_jsonb(NEW)->>TG_ARGV[0])::double precision;
BEGIN
  NEW := jsonb_populate_record(NEW, jsonb_build_object(TG_ARGV[0]||'_paise',
    CASE WHEN v IS NULL OR v IN ('NaN','Infinity','-Infinity') THEN NULL ELSE round(v::numeric*100)::bigint END));
  RETURN NEW;
END $$;
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS amount_paise BIGINT;
DROP TRIGGER IF EXISTS trg_transactions_paise ON public.transactions;
CREATE TRIGGER trg_transactions_paise BEFORE INSERT OR UPDATE ON public.transactions FOR EACH ROW EXECUTE FUNCTION public.gastos_fill_paise('amount');
ALTER TABLE public.debt_repayments ADD COLUMN IF NOT EXISTS amount_paise BIGINT;
DROP TRIGGER IF EXISTS trg_debt_repayments_paise ON public.debt_repayments;
CREATE TRIGGER trg_debt_repayments_paise BEFORE INSERT OR UPDATE ON public.debt_repayments FOR EACH ROW EXECUTE FUNCTION public.gastos_fill_paise('amount');
ALTER TABLE public.debt_history ADD COLUMN IF NOT EXISTS change_amount_paise BIGINT;
DROP TRIGGER IF EXISTS trg_debt_history_paise ON public.debt_history;
CREATE TRIGGER trg_debt_history_paise BEFORE INSERT OR UPDATE ON public.debt_history FOR EACH ROW EXECUTE FUNCTION public.gastos_fill_paise('change_amount');
ALTER TABLE public.savings_contributions ADD COLUMN IF NOT EXISTS amount_paise BIGINT;
DROP TRIGGER IF EXISTS trg_savings_contributions_paise ON public.savings_contributions;
CREATE TRIGGER trg_savings_contributions_paise BEFORE INSERT OR UPDATE ON public.savings_contributions FOR EACH ROW EXECUTE FUNCTION public.gastos_fill_paise('amount');
ALTER TABLE public.sinking_fund_contributions ADD COLUMN IF NOT EXISTS amount_paise BIGINT;
DROP TRIGGER IF EXISTS trg_sinking_fund_contributions_paise ON public.sinking_fund_contributions;
CREATE TRIGGER trg_sinking_fund_contributions_paise BEFORE INSERT OR UPDATE ON public.sinking_fund_contributions FOR EACH ROW EXECUTE FUNCTION public.gastos_fill_paise('amount');
ALTER TABLE public.emi_payments ADD COLUMN IF NOT EXISTS amount_paid_paise BIGINT;
DROP TRIGGER IF EXISTS trg_emi_payments_paise ON public.emi_payments;
CREATE TRIGGER trg_emi_payments_paise BEFORE INSERT OR UPDATE ON public.emi_payments FOR EACH ROW EXECUTE FUNCTION public.gastos_fill_paise('amount_paid');
ALTER TABLE public.bill_expenses ADD COLUMN IF NOT EXISTS amount_paise BIGINT;
DROP TRIGGER IF EXISTS trg_bill_expenses_paise ON public.bill_expenses;
CREATE TRIGGER trg_bill_expenses_paise BEFORE INSERT OR UPDATE ON public.bill_expenses FOR EACH ROW EXECUTE FUNCTION public.gastos_fill_paise('amount');
ALTER TABLE public.bill_expense_splits ADD COLUMN IF NOT EXISTS amount_paise BIGINT;
DROP TRIGGER IF EXISTS trg_bill_expense_splits_paise ON public.bill_expense_splits;
CREATE TRIGGER trg_bill_expense_splits_paise BEFORE INSERT OR UPDATE ON public.bill_expense_splits FOR EACH ROW EXECUTE FUNCTION public.gastos_fill_paise('amount');
ALTER TABLE public.investment_transactions ADD COLUMN IF NOT EXISTS amount_paise BIGINT;
DROP TRIGGER IF EXISTS trg_investment_transactions_paise ON public.investment_transactions;
CREATE TRIGGER trg_investment_transactions_paise BEFORE INSERT OR UPDATE ON public.investment_transactions FOR EACH ROW EXECUTE FUNCTION public.gastos_fill_paise('amount');
ALTER TABLE public.expense_book_items ADD COLUMN IF NOT EXISTS amount_paise BIGINT;
DROP TRIGGER IF EXISTS trg_expense_book_items_paise ON public.expense_book_items;
CREATE TRIGGER trg_expense_book_items_paise BEFORE INSERT OR UPDATE ON public.expense_book_items FOR EACH ROW EXECUTE FUNCTION public.gastos_fill_paise('amount');
ALTER TABLE public.accounts ADD COLUMN IF NOT EXISTS balance_paise BIGINT;
DROP TRIGGER IF EXISTS trg_accounts_paise ON public.accounts;
CREATE TRIGGER trg_accounts_paise BEFORE INSERT OR UPDATE ON public.accounts FOR EACH ROW EXECUTE FUNCTION public.gastos_fill_paise('balance');

-- 2. Category names -> ids (old apps keep writing names; the trigger resolves them)
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS category_sync_id uuid, ADD COLUMN IF NOT EXISTS subcategory_sync_id uuid;
ALTER TABLE public.category_budgets ADD COLUMN IF NOT EXISTS category_sync_id uuid;
ALTER TABLE public.upcoming_bills ADD COLUMN IF NOT EXISTS category_sync_id uuid;
CREATE OR REPLACE FUNCTION public.gastos_fill_category() RETURNS TRIGGER LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  NEW.category_sync_id := (SELECT c.sync_id FROM public.categories c
     WHERE c.user_id = NEW.user_id AND c.name = NEW.category
     ORDER BY (c.deleted_at_ms IS NULL) DESC, c.updated_at_ms DESC LIMIT 1);
  IF TG_TABLE_NAME = 'transactions' THEN
    NEW := jsonb_populate_record(NEW, jsonb_build_object('subcategory_sync_id',
      (SELECT s.sync_id FROM public.category_subcategories s
        WHERE s.user_id = NEW.user_id AND s.category_sync_id = NEW.category_sync_id
          AND s.name = to_jsonb(NEW)->>'subcategory'
        ORDER BY (s.deleted_at_ms IS NULL) DESC, s.updated_at_ms DESC LIMIT 1)));
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_transactions_category ON public.transactions;
CREATE TRIGGER trg_transactions_category BEFORE INSERT OR UPDATE ON public.transactions FOR EACH ROW EXECUTE FUNCTION public.gastos_fill_category();
DROP TRIGGER IF EXISTS trg_category_budgets_category ON public.category_budgets;
CREATE TRIGGER trg_category_budgets_category BEFORE INSERT OR UPDATE ON public.category_budgets FOR EACH ROW EXECUTE FUNCTION public.gastos_fill_category();
DROP TRIGGER IF EXISTS trg_upcoming_bills_category ON public.upcoming_bills;
CREATE TRIGGER trg_upcoming_bills_category BEFORE INSERT OR UPDATE ON public.upcoming_bills FOR EACH ROW EXECUTE FUNCTION public.gastos_fill_category();

-- 3. JSONB arrays -> child tables (server-maintained, read-only to clients)
CREATE TABLE IF NOT EXISTS public.salary_profile_income_sources (
  parent_sync_id uuid NOT NULL REFERENCES public.salary_profile(sync_id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  income_source_sync_id uuid NOT NULL,
  PRIMARY KEY (parent_sync_id, income_source_sync_id)
);
CREATE INDEX IF NOT EXISTS idx_salary_profile_income_sources_user ON public.salary_profile_income_sources(user_id);
ALTER TABLE public.salary_profile_income_sources ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.salary_profile_income_sources FROM anon, authenticated;
GRANT SELECT ON public.salary_profile_income_sources TO authenticated;
DROP POLICY IF EXISTS owner_select ON public.salary_profile_income_sources;
CREATE POLICY owner_select ON public.salary_profile_income_sources FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
CREATE OR REPLACE FUNCTION public.gastos_mirror_salary_profile_income_sources() RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  DELETE FROM public.salary_profile_income_sources WHERE parent_sync_id = NEW.sync_id;
  INSERT INTO public.salary_profile_income_sources (parent_sync_id, user_id, income_source_sync_id)
  SELECT NEW.sync_id, NEW.user_id, e::uuid
    FROM jsonb_array_elements_text(CASE WHEN jsonb_typeof(NEW.income_source_sync_ids)='array' THEN NEW.income_source_sync_ids ELSE '[]'::jsonb END) e
   WHERE e ~* '^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$'
  ON CONFLICT DO NOTHING;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS trg_salary_profile_mirror ON public.salary_profile;
CREATE TRIGGER trg_salary_profile_mirror AFTER INSERT OR UPDATE ON public.salary_profile FOR EACH ROW EXECUTE FUNCTION public.gastos_mirror_salary_profile_income_sources();
CREATE TABLE IF NOT EXISTS public.salary_rule_set_income_categories (
  parent_sync_id uuid NOT NULL REFERENCES public.salary_rule_sets(sync_id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  income_category_sync_id uuid NOT NULL,
  PRIMARY KEY (parent_sync_id, income_category_sync_id)
);
CREATE INDEX IF NOT EXISTS idx_salary_rule_set_income_categories_user ON public.salary_rule_set_income_categories(user_id);
ALTER TABLE public.salary_rule_set_income_categories ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.salary_rule_set_income_categories FROM anon, authenticated;
GRANT SELECT ON public.salary_rule_set_income_categories TO authenticated;
DROP POLICY IF EXISTS owner_select ON public.salary_rule_set_income_categories;
CREATE POLICY owner_select ON public.salary_rule_set_income_categories FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
CREATE OR REPLACE FUNCTION public.gastos_mirror_salary_rule_set_income_categories() RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  DELETE FROM public.salary_rule_set_income_categories WHERE parent_sync_id = NEW.sync_id;
  INSERT INTO public.salary_rule_set_income_categories (parent_sync_id, user_id, income_category_sync_id)
  SELECT NEW.sync_id, NEW.user_id, e::uuid
    FROM jsonb_array_elements_text(CASE WHEN jsonb_typeof(NEW.income_category_sync_ids)='array' THEN NEW.income_category_sync_ids ELSE '[]'::jsonb END) e
   WHERE e ~* '^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$'
  ON CONFLICT DO NOTHING;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS trg_salary_rule_sets_mirror ON public.salary_rule_sets;
CREATE TRIGGER trg_salary_rule_sets_mirror AFTER INSERT OR UPDATE ON public.salary_rule_sets FOR EACH ROW EXECUTE FUNCTION public.gastos_mirror_salary_rule_set_income_categories();

-- 4. Backfill in batches of 2000. server_updated_at_ms is preserved (needs step 01).
CREATE OR REPLACE PROCEDURE public._backfill(t text) LANGUAGE plpgsql AS $$
DECLARE ids uuid[]; last uuid := '00000000-0000-0000-0000-000000000000';
BEGIN
  LOOP
    EXECUTE format('SELECT array_agg(sync_id ORDER BY sync_id) FROM (SELECT sync_id FROM public.%I WHERE sync_id > $1 ORDER BY sync_id LIMIT 2000) q', t) INTO ids USING last;
    EXIT WHEN ids IS NULL;
    PERFORM set_config('gastos.backfill','on',true);
    EXECUTE format('UPDATE public.%I SET sync_id = sync_id WHERE sync_id = ANY($1)', t) USING ids;
    last := ids[array_length(ids,1)];
    COMMIT;
  END LOOP;
END $$;
CALL public._backfill('accounts');
CALL public._backfill('bill_expense_splits');
CALL public._backfill('bill_expenses');
CALL public._backfill('category_budgets');
CALL public._backfill('debt_history');
CALL public._backfill('debt_repayments');
CALL public._backfill('emi_payments');
CALL public._backfill('expense_book_items');
CALL public._backfill('investment_transactions');
CALL public._backfill('salary_profile');
CALL public._backfill('salary_rule_sets');
CALL public._backfill('savings_contributions');
CALL public._backfill('sinking_fund_contributions');
CALL public._backfill('transactions');
CALL public._backfill('upcoming_bills');
DROP PROCEDURE public._backfill(text);

-- 5. Verify: every count should be 0
SELECT 'transactions.amount' chk, count(*) FROM public.transactions WHERE amount IS NOT NULL AND amount_paise IS NULL
UNION ALL
SELECT 'debt_repayments.amount' chk, count(*) FROM public.debt_repayments WHERE amount IS NOT NULL AND amount_paise IS NULL
UNION ALL
SELECT 'debt_history.change_amount' chk, count(*) FROM public.debt_history WHERE change_amount IS NOT NULL AND change_amount_paise IS NULL
UNION ALL
SELECT 'savings_contributions.amount' chk, count(*) FROM public.savings_contributions WHERE amount IS NOT NULL AND amount_paise IS NULL
UNION ALL
SELECT 'sinking_fund_contributions.amount' chk, count(*) FROM public.sinking_fund_contributions WHERE amount IS NOT NULL AND amount_paise IS NULL
UNION ALL
SELECT 'emi_payments.amount_paid' chk, count(*) FROM public.emi_payments WHERE amount_paid IS NOT NULL AND amount_paid_paise IS NULL
UNION ALL
SELECT 'bill_expenses.amount' chk, count(*) FROM public.bill_expenses WHERE amount IS NOT NULL AND amount_paise IS NULL
UNION ALL
SELECT 'bill_expense_splits.amount' chk, count(*) FROM public.bill_expense_splits WHERE amount IS NOT NULL AND amount_paise IS NULL
UNION ALL
SELECT 'investment_transactions.amount' chk, count(*) FROM public.investment_transactions WHERE amount IS NOT NULL AND amount_paise IS NULL
UNION ALL
SELECT 'expense_book_items.amount' chk, count(*) FROM public.expense_book_items WHERE amount IS NOT NULL AND amount_paise IS NULL
UNION ALL
SELECT 'accounts.balance' chk, count(*) FROM public.accounts WHERE balance IS NOT NULL AND balance_paise IS NULL
UNION ALL SELECT 'transactions.category unresolved', count(*) FROM public.transactions WHERE category <> '' AND category_sync_id IS NULL;
