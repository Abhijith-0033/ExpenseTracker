-- ============================================================================
-- Gastos Multi-Device Cloud Sync — Supabase Postgres Schema (v1)
-- Generated strictly from services/sync/tableRegistry.ts (49 tables + user_settings)
-- Security: RLS enabled on ALL tables, TO authenticated, (select auth.uid()) = user_id
-- ============================================================================

CREATE OR REPLACE FUNCTION public.gastos_sync_before_write()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.user_id IS DISTINCT FROM OLD.user_id THEN
    RAISE EXCEPTION 'user_id is immutable';
  END IF;
  NEW.server_updated_at_ms := (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT;
  RETURN NEW;
END;
$$;

-- ── accounts (Layer 0) ──
CREATE TABLE IF NOT EXISTS public."accounts" (
  sync_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at_ms BIGINT NOT NULL,
  server_updated_at_ms BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT,
  deleted_at_ms BIGINT DEFAULT NULL,
  "name" TEXT,
  "balance" DOUBLE PRECISION,
  "type" TEXT,
  "purpose" TEXT,
  "exclude_from_main_balance" INTEGER,
  "target_amount" DOUBLE PRECISION,
  "is_system" INTEGER
);

CREATE INDEX IF NOT EXISTS "idx_accounts_sync_cursor" ON public."accounts" (user_id, server_updated_at_ms, sync_id);
CREATE UNIQUE INDEX IF NOT EXISTS "uq_accounts_name_is_system" ON public."accounts" ("user_id", "name", "is_system") WHERE deleted_at_ms IS NULL;
DROP TRIGGER IF EXISTS "trg_accounts_sync_write" ON public."accounts";
CREATE TRIGGER "trg_accounts_sync_write" BEFORE INSERT OR UPDATE ON public."accounts" FOR EACH ROW EXECUTE FUNCTION public.gastos_sync_before_write();
ALTER TABLE public."accounts" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."accounts" FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."accounts" TO authenticated;
DROP POLICY IF EXISTS "owner_select" ON public."accounts";
CREATE POLICY "owner_select" ON public."accounts" FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_insert" ON public."accounts";
CREATE POLICY "owner_insert" ON public."accounts" FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_update" ON public."accounts";
CREATE POLICY "owner_update" ON public."accounts" FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_delete" ON public."accounts";
CREATE POLICY "owner_delete" ON public."accounts" FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- ── categories (Layer 0) ──
CREATE TABLE IF NOT EXISTS public."categories" (
  sync_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at_ms BIGINT NOT NULL,
  server_updated_at_ms BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT,
  deleted_at_ms BIGINT DEFAULT NULL,
  "name" TEXT,
  "is_recurring" INTEGER,
  "default_validity" INTEGER,
  "sort_order" INTEGER,
  "bucket_type" TEXT
);

CREATE INDEX IF NOT EXISTS "idx_categories_sync_cursor" ON public."categories" (user_id, server_updated_at_ms, sync_id);
CREATE UNIQUE INDEX IF NOT EXISTS "uq_categories_name" ON public."categories" ("user_id", "name") WHERE deleted_at_ms IS NULL;
DROP TRIGGER IF EXISTS "trg_categories_sync_write" ON public."categories";
CREATE TRIGGER "trg_categories_sync_write" BEFORE INSERT OR UPDATE ON public."categories" FOR EACH ROW EXECUTE FUNCTION public.gastos_sync_before_write();
ALTER TABLE public."categories" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."categories" FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."categories" TO authenticated;
DROP POLICY IF EXISTS "owner_select" ON public."categories";
CREATE POLICY "owner_select" ON public."categories" FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_insert" ON public."categories";
CREATE POLICY "owner_insert" ON public."categories" FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_update" ON public."categories";
CREATE POLICY "owner_update" ON public."categories" FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_delete" ON public."categories";
CREATE POLICY "owner_delete" ON public."categories" FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- ── income_sources (Layer 0) ──
CREATE TABLE IF NOT EXISTS public."income_sources" (
  sync_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at_ms BIGINT NOT NULL,
  server_updated_at_ms BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT,
  deleted_at_ms BIGINT DEFAULT NULL,
  "name" TEXT,
  "icon" TEXT
);

CREATE INDEX IF NOT EXISTS "idx_income_sources_sync_cursor" ON public."income_sources" (user_id, server_updated_at_ms, sync_id);
CREATE UNIQUE INDEX IF NOT EXISTS "uq_income_sources_name" ON public."income_sources" ("user_id", "name") WHERE deleted_at_ms IS NULL;
DROP TRIGGER IF EXISTS "trg_income_sources_sync_write" ON public."income_sources";
CREATE TRIGGER "trg_income_sources_sync_write" BEFORE INSERT OR UPDATE ON public."income_sources" FOR EACH ROW EXECUTE FUNCTION public.gastos_sync_before_write();
ALTER TABLE public."income_sources" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."income_sources" FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."income_sources" TO authenticated;
DROP POLICY IF EXISTS "owner_select" ON public."income_sources";
CREATE POLICY "owner_select" ON public."income_sources" FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_insert" ON public."income_sources";
CREATE POLICY "owner_insert" ON public."income_sources" FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_update" ON public."income_sources";
CREATE POLICY "owner_update" ON public."income_sources" FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_delete" ON public."income_sources";
CREATE POLICY "owner_delete" ON public."income_sources" FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- ── debt_records (Layer 0) ──
CREATE TABLE IF NOT EXISTS public."debt_records" (
  sync_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at_ms BIGINT NOT NULL,
  server_updated_at_ms BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT,
  deleted_at_ms BIGINT DEFAULT NULL,
  "name" TEXT,
  "description" TEXT,
  "principal" DOUBLE PRECISION,
  "interest_rate" DOUBLE PRECISION,
  "interest_type" TEXT,
  "repayment_freq" TEXT,
  "custom_freq_days" INTEGER,
  "start_date" TEXT,
  "expected_end_date" TEXT,
  "status" TEXT,
  "direction" TEXT,
  "created_at" TEXT,
  "updated_at" TEXT
);

CREATE INDEX IF NOT EXISTS "idx_debt_records_sync_cursor" ON public."debt_records" (user_id, server_updated_at_ms, sync_id);
DROP TRIGGER IF EXISTS "trg_debt_records_sync_write" ON public."debt_records";
CREATE TRIGGER "trg_debt_records_sync_write" BEFORE INSERT OR UPDATE ON public."debt_records" FOR EACH ROW EXECUTE FUNCTION public.gastos_sync_before_write();
ALTER TABLE public."debt_records" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."debt_records" FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."debt_records" TO authenticated;
DROP POLICY IF EXISTS "owner_select" ON public."debt_records";
CREATE POLICY "owner_select" ON public."debt_records" FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_insert" ON public."debt_records";
CREATE POLICY "owner_insert" ON public."debt_records" FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_update" ON public."debt_records";
CREATE POLICY "owner_update" ON public."debt_records" FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_delete" ON public."debt_records";
CREATE POLICY "owner_delete" ON public."debt_records" FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- ── debts (Layer 0) ──
CREATE TABLE IF NOT EXISTS public."debts" (
  sync_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at_ms BIGINT NOT NULL,
  server_updated_at_ms BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT,
  deleted_at_ms BIGINT DEFAULT NULL,
  "name" TEXT,
  "type" TEXT,
  "amount" DOUBLE PRECISION,
  "notes" TEXT,
  "created_at" BIGINT,
  "last_updated" BIGINT
);

CREATE INDEX IF NOT EXISTS "idx_debts_sync_cursor" ON public."debts" (user_id, server_updated_at_ms, sync_id);
DROP TRIGGER IF EXISTS "trg_debts_sync_write" ON public."debts";
CREATE TRIGGER "trg_debts_sync_write" BEFORE INSERT OR UPDATE ON public."debts" FOR EACH ROW EXECUTE FUNCTION public.gastos_sync_before_write();
ALTER TABLE public."debts" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."debts" FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."debts" TO authenticated;
DROP POLICY IF EXISTS "owner_select" ON public."debts";
CREATE POLICY "owner_select" ON public."debts" FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_insert" ON public."debts";
CREATE POLICY "owner_insert" ON public."debts" FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_update" ON public."debts";
CREATE POLICY "owner_update" ON public."debts" FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_delete" ON public."debts";
CREATE POLICY "owner_delete" ON public."debts" FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- ── chit_funds (Layer 0) ──
CREATE TABLE IF NOT EXISTS public."chit_funds" (
  sync_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at_ms BIGINT NOT NULL,
  server_updated_at_ms BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT,
  deleted_at_ms BIGINT DEFAULT NULL,
  "name" TEXT,
  "total_members" INTEGER,
  "monthly_amount" DOUBLE PRECISION,
  "total_pot" DOUBLE PRECISION,
  "duration_months" INTEGER,
  "start_date" TEXT,
  "foreman_commission" DOUBLE PRECISION,
  "status" TEXT,
  "my_turn_month" INTEGER,
  "notes" TEXT,
  "created_at" TEXT
);

CREATE INDEX IF NOT EXISTS "idx_chit_funds_sync_cursor" ON public."chit_funds" (user_id, server_updated_at_ms, sync_id);
DROP TRIGGER IF EXISTS "trg_chit_funds_sync_write" ON public."chit_funds";
CREATE TRIGGER "trg_chit_funds_sync_write" BEFORE INSERT OR UPDATE ON public."chit_funds" FOR EACH ROW EXECUTE FUNCTION public.gastos_sync_before_write();
ALTER TABLE public."chit_funds" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."chit_funds" FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."chit_funds" TO authenticated;
DROP POLICY IF EXISTS "owner_select" ON public."chit_funds";
CREATE POLICY "owner_select" ON public."chit_funds" FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_insert" ON public."chit_funds";
CREATE POLICY "owner_insert" ON public."chit_funds" FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_update" ON public."chit_funds";
CREATE POLICY "owner_update" ON public."chit_funds" FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_delete" ON public."chit_funds";
CREATE POLICY "owner_delete" ON public."chit_funds" FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- ── emi_records (Layer 0) ──
CREATE TABLE IF NOT EXISTS public."emi_records" (
  sync_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at_ms BIGINT NOT NULL,
  server_updated_at_ms BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT,
  deleted_at_ms BIGINT DEFAULT NULL,
  "name" TEXT,
  "lender_name" TEXT,
  "principal" DOUBLE PRECISION,
  "total_amount" DOUBLE PRECISION,
  "emi_amount" DOUBLE PRECISION,
  "interest_rate" DOUBLE PRECISION,
  "tenure_months" INTEGER,
  "start_date" TEXT,
  "due_day" INTEGER,
  "is_autopay" INTEGER,
  "status" TEXT,
  "category" TEXT,
  "notes" TEXT,
  "created_at" TEXT,
  "updated_at" TEXT,
  "processing_fee" DOUBLE PRECISION,
  "documentation_fee" DOUBLE PRECISION,
  "prepayment_penalty_pct" DOUBLE PRECISION,
  "late_fee_per_month" DOUBLE PRECISION,
  "total_one_time_fees" DOUBLE PRECISION,
  "effective_apr" DOUBLE PRECISION,
  "foreclosure_penalty_pct" DOUBLE PRECISION,
  "tax_section" TEXT,
  "is_floating_rate" INTEGER,
  "autopay_account_sync_id" UUID DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS "idx_emi_records_sync_cursor" ON public."emi_records" (user_id, server_updated_at_ms, sync_id);
DROP TRIGGER IF EXISTS "trg_emi_records_sync_write" ON public."emi_records";
CREATE TRIGGER "trg_emi_records_sync_write" BEFORE INSERT OR UPDATE ON public."emi_records" FOR EACH ROW EXECUTE FUNCTION public.gastos_sync_before_write();
ALTER TABLE public."emi_records" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."emi_records" FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."emi_records" TO authenticated;
DROP POLICY IF EXISTS "owner_select" ON public."emi_records";
CREATE POLICY "owner_select" ON public."emi_records" FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_insert" ON public."emi_records";
CREATE POLICY "owner_insert" ON public."emi_records" FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_update" ON public."emi_records";
CREATE POLICY "owner_update" ON public."emi_records" FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_delete" ON public."emi_records";
CREATE POLICY "owner_delete" ON public."emi_records" FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- ── expense_books (Layer 0) ──
CREATE TABLE IF NOT EXISTS public."expense_books" (
  sync_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at_ms BIGINT NOT NULL,
  server_updated_at_ms BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT,
  deleted_at_ms BIGINT DEFAULT NULL,
  "name" TEXT,
  "description" TEXT,
  "budget" DOUBLE PRECISION,
  "created_at" BIGINT,
  "last_updated" BIGINT,
  "status" TEXT,
  "published_at" TEXT,
  "total_amount" DOUBLE PRECISION,
  "currency" TEXT,
  "cover_emoji" TEXT,
  "color" TEXT,
  "is_collaborative" INTEGER,
  "members" TEXT
);

CREATE INDEX IF NOT EXISTS "idx_expense_books_sync_cursor" ON public."expense_books" (user_id, server_updated_at_ms, sync_id);
DROP TRIGGER IF EXISTS "trg_expense_books_sync_write" ON public."expense_books";
CREATE TRIGGER "trg_expense_books_sync_write" BEFORE INSERT OR UPDATE ON public."expense_books" FOR EACH ROW EXECUTE FUNCTION public.gastos_sync_before_write();
ALTER TABLE public."expense_books" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."expense_books" FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."expense_books" TO authenticated;
DROP POLICY IF EXISTS "owner_select" ON public."expense_books";
CREATE POLICY "owner_select" ON public."expense_books" FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_insert" ON public."expense_books";
CREATE POLICY "owner_insert" ON public."expense_books" FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_update" ON public."expense_books";
CREATE POLICY "owner_update" ON public."expense_books" FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_delete" ON public."expense_books";
CREATE POLICY "owner_delete" ON public."expense_books" FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- ── bill_groups (Layer 0) ──
CREATE TABLE IF NOT EXISTS public."bill_groups" (
  sync_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at_ms BIGINT NOT NULL,
  server_updated_at_ms BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT,
  deleted_at_ms BIGINT DEFAULT NULL,
  "name" TEXT,
  "description" TEXT,
  "created_at" BIGINT,
  "last_updated" BIGINT,
  "is_archived" INTEGER,
  "emoji" TEXT
);

CREATE INDEX IF NOT EXISTS "idx_bill_groups_sync_cursor" ON public."bill_groups" (user_id, server_updated_at_ms, sync_id);
DROP TRIGGER IF EXISTS "trg_bill_groups_sync_write" ON public."bill_groups";
CREATE TRIGGER "trg_bill_groups_sync_write" BEFORE INSERT OR UPDATE ON public."bill_groups" FOR EACH ROW EXECUTE FUNCTION public.gastos_sync_before_write();
ALTER TABLE public."bill_groups" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."bill_groups" FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."bill_groups" TO authenticated;
DROP POLICY IF EXISTS "owner_select" ON public."bill_groups";
CREATE POLICY "owner_select" ON public."bill_groups" FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_insert" ON public."bill_groups";
CREATE POLICY "owner_insert" ON public."bill_groups" FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_update" ON public."bill_groups";
CREATE POLICY "owner_update" ON public."bill_groups" FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_delete" ON public."bill_groups";
CREATE POLICY "owner_delete" ON public."bill_groups" FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- ── savings_goals (Layer 0) ──
CREATE TABLE IF NOT EXISTS public."savings_goals" (
  sync_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at_ms BIGINT NOT NULL,
  server_updated_at_ms BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT,
  deleted_at_ms BIGINT DEFAULT NULL,
  "name" TEXT,
  "target_amount" DOUBLE PRECISION,
  "current_amount" DOUBLE PRECISION,
  "deadline" TEXT,
  "icon" TEXT,
  "color" TEXT,
  "created_at" BIGINT,
  "last_updated" BIGINT,
  "is_completed" INTEGER,
  "linked_account_sync_id" UUID DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS "idx_savings_goals_sync_cursor" ON public."savings_goals" (user_id, server_updated_at_ms, sync_id);
DROP TRIGGER IF EXISTS "trg_savings_goals_sync_write" ON public."savings_goals";
CREATE TRIGGER "trg_savings_goals_sync_write" BEFORE INSERT OR UPDATE ON public."savings_goals" FOR EACH ROW EXECUTE FUNCTION public.gastos_sync_before_write();
ALTER TABLE public."savings_goals" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."savings_goals" FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."savings_goals" TO authenticated;
DROP POLICY IF EXISTS "owner_select" ON public."savings_goals";
CREATE POLICY "owner_select" ON public."savings_goals" FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_insert" ON public."savings_goals";
CREATE POLICY "owner_insert" ON public."savings_goals" FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_update" ON public."savings_goals";
CREATE POLICY "owner_update" ON public."savings_goals" FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_delete" ON public."savings_goals";
CREATE POLICY "owner_delete" ON public."savings_goals" FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- ── sinking_funds (Layer 0) ──
CREATE TABLE IF NOT EXISTS public."sinking_funds" (
  sync_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at_ms BIGINT NOT NULL,
  server_updated_at_ms BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT,
  deleted_at_ms BIGINT DEFAULT NULL,
  "name" TEXT,
  "target_amount" DOUBLE PRECISION,
  "target_date" TEXT,
  "start_date" TEXT,
  "monthly_contribution" DOUBLE PRECISION,
  "current_saved" DOUBLE PRECISION,
  "status" TEXT,
  "is_recurring_annual" INTEGER,
  "notes" TEXT,
  "created_at" TEXT,
  "updated_at" TEXT,
  "category_sync_id" UUID DEFAULT NULL,
  "linked_account_sync_id" UUID DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS "idx_sinking_funds_sync_cursor" ON public."sinking_funds" (user_id, server_updated_at_ms, sync_id);
DROP TRIGGER IF EXISTS "trg_sinking_funds_sync_write" ON public."sinking_funds";
CREATE TRIGGER "trg_sinking_funds_sync_write" BEFORE INSERT OR UPDATE ON public."sinking_funds" FOR EACH ROW EXECUTE FUNCTION public.gastos_sync_before_write();
ALTER TABLE public."sinking_funds" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."sinking_funds" FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."sinking_funds" TO authenticated;
DROP POLICY IF EXISTS "owner_select" ON public."sinking_funds";
CREATE POLICY "owner_select" ON public."sinking_funds" FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_insert" ON public."sinking_funds";
CREATE POLICY "owner_insert" ON public."sinking_funds" FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_update" ON public."sinking_funds";
CREATE POLICY "owner_update" ON public."sinking_funds" FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_delete" ON public."sinking_funds";
CREATE POLICY "owner_delete" ON public."sinking_funds" FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- ── investments (Layer 0) ──
CREATE TABLE IF NOT EXISTS public."investments" (
  sync_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at_ms BIGINT NOT NULL,
  server_updated_at_ms BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT,
  deleted_at_ms BIGINT DEFAULT NULL,
  "name" TEXT,
  "type" TEXT,
  "asset_class" TEXT,
  "symbol_or_code" TEXT,
  "isin" TEXT,
  "scheme_category" TEXT,
  "folio_number" TEXT,
  "total_units" DOUBLE PRECISION,
  "avg_buy_price" DOUBLE PRECISION,
  "invested_amount" DOUBLE PRECISION,
  "current_price" DOUBLE PRECISION,
  "current_value" DOUBLE PRECISION,
  "interest_rate" DOUBLE PRECISION,
  "compounding_freq" TEXT,
  "monthly_installment" DOUBLE PRECISION,
  "start_date" TEXT,
  "maturity_date" TEXT,
  "last_nav_date" TEXT,
  "tax_section" TEXT,
  "notes" TEXT,
  "is_archived" INTEGER,
  "created_at" BIGINT,
  "updated_at" BIGINT,
  "account_sync_id" UUID DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS "idx_investments_sync_cursor" ON public."investments" (user_id, server_updated_at_ms, sync_id);
DROP TRIGGER IF EXISTS "trg_investments_sync_write" ON public."investments";
CREATE TRIGGER "trg_investments_sync_write" BEFORE INSERT OR UPDATE ON public."investments" FOR EACH ROW EXECUTE FUNCTION public.gastos_sync_before_write();
ALTER TABLE public."investments" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."investments" FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."investments" TO authenticated;
DROP POLICY IF EXISTS "owner_select" ON public."investments";
CREATE POLICY "owner_select" ON public."investments" FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_insert" ON public."investments";
CREATE POLICY "owner_insert" ON public."investments" FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_update" ON public."investments";
CREATE POLICY "owner_update" ON public."investments" FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_delete" ON public."investments";
CREATE POLICY "owner_delete" ON public."investments" FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- ── tax_profile (Layer 0) ──
CREATE TABLE IF NOT EXISTS public."tax_profile" (
  sync_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at_ms BIGINT NOT NULL,
  server_updated_at_ms BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT,
  deleted_at_ms BIGINT DEFAULT NULL,
  "financial_year" TEXT,
  "annual_income" DOUBLE PRECISION,
  "is_salaried" INTEGER,
  "tax_regime" TEXT,
  "age_category" TEXT,
  "hra_received" DOUBLE PRECISION,
  "rent_paid" DOUBLE PRECISION,
  "is_metro_city" INTEGER,
  "basic_salary" DOUBLE PRECISION,
  "created_at" TEXT,
  "updated_at" TEXT
);

CREATE INDEX IF NOT EXISTS "idx_tax_profile_sync_cursor" ON public."tax_profile" (user_id, server_updated_at_ms, sync_id);
CREATE UNIQUE INDEX IF NOT EXISTS "uq_tax_profile_financial_year" ON public."tax_profile" ("user_id", "financial_year") WHERE deleted_at_ms IS NULL;
DROP TRIGGER IF EXISTS "trg_tax_profile_sync_write" ON public."tax_profile";
CREATE TRIGGER "trg_tax_profile_sync_write" BEFORE INSERT OR UPDATE ON public."tax_profile" FOR EACH ROW EXECUTE FUNCTION public.gastos_sync_before_write();
ALTER TABLE public."tax_profile" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."tax_profile" FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."tax_profile" TO authenticated;
DROP POLICY IF EXISTS "owner_select" ON public."tax_profile";
CREATE POLICY "owner_select" ON public."tax_profile" FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_insert" ON public."tax_profile";
CREATE POLICY "owner_insert" ON public."tax_profile" FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_update" ON public."tax_profile";
CREATE POLICY "owner_update" ON public."tax_profile" FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_delete" ON public."tax_profile";
CREATE POLICY "owner_delete" ON public."tax_profile" FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- ── salary_profile (Layer 0) ──
CREATE TABLE IF NOT EXISTS public."salary_profile" (
  sync_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at_ms BIGINT NOT NULL,
  server_updated_at_ms BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT,
  deleted_at_ms BIGINT DEFAULT NULL,
  "monthly_salary" DOUBLE PRECISION,
  "salary_day" INTEGER,
  "auto_detect_enabled" INTEGER,
  "min_salary_amount" DOUBLE PRECISION,
  "last_known_salary" DOUBLE PRECISION,
  "is_setup_complete" INTEGER,
  "created_at" BIGINT,
  "updated_at" BIGINT,
  "primary_account_sync_id" UUID DEFAULT NULL,
  "income_source_sync_ids" JSONB NOT NULL DEFAULT '[]'::jsonb
);

CREATE INDEX IF NOT EXISTS "idx_salary_profile_sync_cursor" ON public."salary_profile" (user_id, server_updated_at_ms, sync_id);
DROP TRIGGER IF EXISTS "trg_salary_profile_sync_write" ON public."salary_profile";
CREATE TRIGGER "trg_salary_profile_sync_write" BEFORE INSERT OR UPDATE ON public."salary_profile" FOR EACH ROW EXECUTE FUNCTION public.gastos_sync_before_write();
ALTER TABLE public."salary_profile" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."salary_profile" FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."salary_profile" TO authenticated;
DROP POLICY IF EXISTS "owner_select" ON public."salary_profile";
CREATE POLICY "owner_select" ON public."salary_profile" FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_insert" ON public."salary_profile";
CREATE POLICY "owner_insert" ON public."salary_profile" FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_update" ON public."salary_profile";
CREATE POLICY "owner_update" ON public."salary_profile" FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_delete" ON public."salary_profile";
CREATE POLICY "owner_delete" ON public."salary_profile" FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- ── salary_rule_sets (Layer 0) ──
CREATE TABLE IF NOT EXISTS public."salary_rule_sets" (
  sync_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at_ms BIGINT NOT NULL,
  server_updated_at_ms BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT,
  deleted_at_ms BIGINT DEFAULT NULL,
  "name" TEXT,
  "template_key" TEXT,
  "is_active" INTEGER,
  "income_basis" TEXT,
  "manual_income" DOUBLE PRECISION,
  "trigger_min_amount" DOUBLE PRECISION,
  "created_at" BIGINT,
  "updated_at" BIGINT,
  "income_category_sync_ids" JSONB NOT NULL DEFAULT '[]'::jsonb
);

CREATE INDEX IF NOT EXISTS "idx_salary_rule_sets_sync_cursor" ON public."salary_rule_sets" (user_id, server_updated_at_ms, sync_id);
DROP TRIGGER IF EXISTS "trg_salary_rule_sets_sync_write" ON public."salary_rule_sets";
CREATE TRIGGER "trg_salary_rule_sets_sync_write" BEFORE INSERT OR UPDATE ON public."salary_rule_sets" FOR EACH ROW EXECUTE FUNCTION public.gastos_sync_before_write();
ALTER TABLE public."salary_rule_sets" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."salary_rule_sets" FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."salary_rule_sets" TO authenticated;
DROP POLICY IF EXISTS "owner_select" ON public."salary_rule_sets";
CREATE POLICY "owner_select" ON public."salary_rule_sets" FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_insert" ON public."salary_rule_sets";
CREATE POLICY "owner_insert" ON public."salary_rule_sets" FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_update" ON public."salary_rule_sets";
CREATE POLICY "owner_update" ON public."salary_rule_sets" FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_delete" ON public."salary_rule_sets";
CREATE POLICY "owner_delete" ON public."salary_rule_sets" FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- ── onboarding_state (Layer 0) ──
CREATE TABLE IF NOT EXISTS public."onboarding_state" (
  sync_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at_ms BIGINT NOT NULL,
  server_updated_at_ms BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT,
  deleted_at_ms BIGINT DEFAULT NULL,
  "user_name" TEXT,
  "certificate_generated" INTEGER,
  "certificate_number" TEXT,
  "created_at" TEXT,
  "updated_at" TEXT
);

CREATE INDEX IF NOT EXISTS "idx_onboarding_state_sync_cursor" ON public."onboarding_state" (user_id, server_updated_at_ms, sync_id);
DROP TRIGGER IF EXISTS "trg_onboarding_state_sync_write" ON public."onboarding_state";
CREATE TRIGGER "trg_onboarding_state_sync_write" BEFORE INSERT OR UPDATE ON public."onboarding_state" FOR EACH ROW EXECUTE FUNCTION public.gastos_sync_before_write();
ALTER TABLE public."onboarding_state" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."onboarding_state" FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."onboarding_state" TO authenticated;
DROP POLICY IF EXISTS "owner_select" ON public."onboarding_state";
CREATE POLICY "owner_select" ON public."onboarding_state" FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_insert" ON public."onboarding_state";
CREATE POLICY "owner_insert" ON public."onboarding_state" FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_update" ON public."onboarding_state";
CREATE POLICY "owner_update" ON public."onboarding_state" FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_delete" ON public."onboarding_state";
CREATE POLICY "owner_delete" ON public."onboarding_state" FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- ── growth_events (Layer 0) ──
CREATE TABLE IF NOT EXISTS public."growth_events" (
  sync_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at_ms BIGINT NOT NULL,
  server_updated_at_ms BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT,
  deleted_at_ms BIGINT DEFAULT NULL,
  "event_type" TEXT,
  "fired_at" TEXT,
  "metadata" TEXT
);

CREATE INDEX IF NOT EXISTS "idx_growth_events_sync_cursor" ON public."growth_events" (user_id, server_updated_at_ms, sync_id);
DROP TRIGGER IF EXISTS "trg_growth_events_sync_write" ON public."growth_events";
CREATE TRIGGER "trg_growth_events_sync_write" BEFORE INSERT OR UPDATE ON public."growth_events" FOR EACH ROW EXECUTE FUNCTION public.gastos_sync_before_write();
ALTER TABLE public."growth_events" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."growth_events" FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."growth_events" TO authenticated;
DROP POLICY IF EXISTS "owner_select" ON public."growth_events";
CREATE POLICY "owner_select" ON public."growth_events" FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_insert" ON public."growth_events";
CREATE POLICY "owner_insert" ON public."growth_events" FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_update" ON public."growth_events";
CREATE POLICY "owner_update" ON public."growth_events" FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_delete" ON public."growth_events";
CREATE POLICY "owner_delete" ON public."growth_events" FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- ── data_deletion_log (Layer 0) ──
CREATE TABLE IF NOT EXISTS public."data_deletion_log" (
  sync_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at_ms BIGINT NOT NULL,
  server_updated_at_ms BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT,
  deleted_at_ms BIGINT DEFAULT NULL,
  "start_date" TEXT,
  "end_date" TEXT,
  "records_deleted" INTEGER,
  "deleted_at" TEXT
);

CREATE INDEX IF NOT EXISTS "idx_data_deletion_log_sync_cursor" ON public."data_deletion_log" (user_id, server_updated_at_ms, sync_id);
DROP TRIGGER IF EXISTS "trg_data_deletion_log_sync_write" ON public."data_deletion_log";
CREATE TRIGGER "trg_data_deletion_log_sync_write" BEFORE INSERT OR UPDATE ON public."data_deletion_log" FOR EACH ROW EXECUTE FUNCTION public.gastos_sync_before_write();
ALTER TABLE public."data_deletion_log" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."data_deletion_log" FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."data_deletion_log" TO authenticated;
DROP POLICY IF EXISTS "owner_select" ON public."data_deletion_log";
CREATE POLICY "owner_select" ON public."data_deletion_log" FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_insert" ON public."data_deletion_log";
CREATE POLICY "owner_insert" ON public."data_deletion_log" FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_update" ON public."data_deletion_log";
CREATE POLICY "owner_update" ON public."data_deletion_log" FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_delete" ON public."data_deletion_log";
CREATE POLICY "owner_delete" ON public."data_deletion_log" FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- ── notification_schedules (Layer 0) ──
CREATE TABLE IF NOT EXISTS public."notification_schedules" (
  sync_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at_ms BIGINT NOT NULL,
  server_updated_at_ms BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT,
  deleted_at_ms BIGINT DEFAULT NULL,
  "item_type" TEXT,
  "notification_id" TEXT,
  "trigger_type" TEXT,
  "scheduled_for" TEXT,
  "created_at" BIGINT,
  "item_sync_id" UUID DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS "idx_notification_schedules_sync_cursor" ON public."notification_schedules" (user_id, server_updated_at_ms, sync_id);
DROP TRIGGER IF EXISTS "trg_notification_schedules_sync_write" ON public."notification_schedules";
CREATE TRIGGER "trg_notification_schedules_sync_write" BEFORE INSERT OR UPDATE ON public."notification_schedules" FOR EACH ROW EXECUTE FUNCTION public.gastos_sync_before_write();
ALTER TABLE public."notification_schedules" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."notification_schedules" FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."notification_schedules" TO authenticated;
DROP POLICY IF EXISTS "owner_select" ON public."notification_schedules";
CREATE POLICY "owner_select" ON public."notification_schedules" FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_insert" ON public."notification_schedules";
CREATE POLICY "owner_insert" ON public."notification_schedules" FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_update" ON public."notification_schedules";
CREATE POLICY "owner_update" ON public."notification_schedules" FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_delete" ON public."notification_schedules";
CREATE POLICY "owner_delete" ON public."notification_schedules" FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- ── investment_valuations (Layer 0) ──
CREATE TABLE IF NOT EXISTS public."investment_valuations" (
  sync_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at_ms BIGINT NOT NULL,
  server_updated_at_ms BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT,
  deleted_at_ms BIGINT DEFAULT NULL,
  "date" TEXT,
  "total_invested" DOUBLE PRECISION,
  "total_value" DOUBLE PRECISION,
  "created_at" BIGINT
);

CREATE INDEX IF NOT EXISTS "idx_investment_valuations_sync_cursor" ON public."investment_valuations" (user_id, server_updated_at_ms, sync_id);
CREATE UNIQUE INDEX IF NOT EXISTS "uq_investment_valuations_date" ON public."investment_valuations" ("user_id", "date") WHERE deleted_at_ms IS NULL;
DROP TRIGGER IF EXISTS "trg_investment_valuations_sync_write" ON public."investment_valuations";
CREATE TRIGGER "trg_investment_valuations_sync_write" BEFORE INSERT OR UPDATE ON public."investment_valuations" FOR EACH ROW EXECUTE FUNCTION public.gastos_sync_before_write();
ALTER TABLE public."investment_valuations" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."investment_valuations" FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."investment_valuations" TO authenticated;
DROP POLICY IF EXISTS "owner_select" ON public."investment_valuations";
CREATE POLICY "owner_select" ON public."investment_valuations" FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_insert" ON public."investment_valuations";
CREATE POLICY "owner_insert" ON public."investment_valuations" FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_update" ON public."investment_valuations";
CREATE POLICY "owner_update" ON public."investment_valuations" FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_delete" ON public."investment_valuations";
CREATE POLICY "owner_delete" ON public."investment_valuations" FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- ── user_settings (Layer 0) ──
CREATE TABLE IF NOT EXISTS public."user_settings" (
  sync_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at_ms BIGINT NOT NULL,
  server_updated_at_ms BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT,
  deleted_at_ms BIGINT DEFAULT NULL,
  "key" TEXT,
  "value_json" TEXT
);

CREATE INDEX IF NOT EXISTS "idx_user_settings_sync_cursor" ON public."user_settings" (user_id, server_updated_at_ms, sync_id);
CREATE UNIQUE INDEX IF NOT EXISTS "uq_user_settings_key" ON public."user_settings" ("user_id", "key") WHERE deleted_at_ms IS NULL;
DROP TRIGGER IF EXISTS "trg_user_settings_sync_write" ON public."user_settings";
CREATE TRIGGER "trg_user_settings_sync_write" BEFORE INSERT OR UPDATE ON public."user_settings" FOR EACH ROW EXECUTE FUNCTION public.gastos_sync_before_write();
ALTER TABLE public."user_settings" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."user_settings" FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."user_settings" TO authenticated;
DROP POLICY IF EXISTS "owner_select" ON public."user_settings";
CREATE POLICY "owner_select" ON public."user_settings" FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_insert" ON public."user_settings";
CREATE POLICY "owner_insert" ON public."user_settings" FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_update" ON public."user_settings";
CREATE POLICY "owner_update" ON public."user_settings" FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_delete" ON public."user_settings";
CREATE POLICY "owner_delete" ON public."user_settings" FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- ── category_subcategories (Layer 1) ──
CREATE TABLE IF NOT EXISTS public."category_subcategories" (
  sync_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at_ms BIGINT NOT NULL,
  server_updated_at_ms BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT,
  deleted_at_ms BIGINT DEFAULT NULL,
  "name" TEXT,
  "is_recurring" INTEGER,
  "default_validity" INTEGER,
  "bucket_type" TEXT,
  "category_sync_id" UUID DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS "idx_category_subcategories_sync_cursor" ON public."category_subcategories" (user_id, server_updated_at_ms, sync_id);
CREATE UNIQUE INDEX IF NOT EXISTS "uq_category_subcategories_category_sync_id_name" ON public."category_subcategories" ("user_id", "category_sync_id", "name") WHERE deleted_at_ms IS NULL;
DROP TRIGGER IF EXISTS "trg_category_subcategories_sync_write" ON public."category_subcategories";
CREATE TRIGGER "trg_category_subcategories_sync_write" BEFORE INSERT OR UPDATE ON public."category_subcategories" FOR EACH ROW EXECUTE FUNCTION public.gastos_sync_before_write();
ALTER TABLE public."category_subcategories" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."category_subcategories" FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."category_subcategories" TO authenticated;
DROP POLICY IF EXISTS "owner_select" ON public."category_subcategories";
CREATE POLICY "owner_select" ON public."category_subcategories" FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_insert" ON public."category_subcategories";
CREATE POLICY "owner_insert" ON public."category_subcategories" FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_update" ON public."category_subcategories";
CREATE POLICY "owner_update" ON public."category_subcategories" FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_delete" ON public."category_subcategories";
CREATE POLICY "owner_delete" ON public."category_subcategories" FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- ── income_source_subcategories (Layer 1) ──
CREATE TABLE IF NOT EXISTS public."income_source_subcategories" (
  sync_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at_ms BIGINT NOT NULL,
  server_updated_at_ms BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT,
  deleted_at_ms BIGINT DEFAULT NULL,
  "name" TEXT,
  "income_source_sync_id" UUID DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS "idx_income_source_subcategories_sync_cursor" ON public."income_source_subcategories" (user_id, server_updated_at_ms, sync_id);
CREATE UNIQUE INDEX IF NOT EXISTS "uq_income_source_subcategories_income_source_sync_id_name" ON public."income_source_subcategories" ("user_id", "income_source_sync_id", "name") WHERE deleted_at_ms IS NULL;
DROP TRIGGER IF EXISTS "trg_income_source_subcategories_sync_write" ON public."income_source_subcategories";
CREATE TRIGGER "trg_income_source_subcategories_sync_write" BEFORE INSERT OR UPDATE ON public."income_source_subcategories" FOR EACH ROW EXECUTE FUNCTION public.gastos_sync_before_write();
ALTER TABLE public."income_source_subcategories" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."income_source_subcategories" FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."income_source_subcategories" TO authenticated;
DROP POLICY IF EXISTS "owner_select" ON public."income_source_subcategories";
CREATE POLICY "owner_select" ON public."income_source_subcategories" FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_insert" ON public."income_source_subcategories";
CREATE POLICY "owner_insert" ON public."income_source_subcategories" FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_update" ON public."income_source_subcategories";
CREATE POLICY "owner_update" ON public."income_source_subcategories" FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_delete" ON public."income_source_subcategories";
CREATE POLICY "owner_delete" ON public."income_source_subcategories" FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- ── category_budgets (Layer 1) ──
CREATE TABLE IF NOT EXISTS public."category_budgets" (
  sync_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at_ms BIGINT NOT NULL,
  server_updated_at_ms BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT,
  deleted_at_ms BIGINT DEFAULT NULL,
  "category" TEXT,
  "amount" DOUBLE PRECISION,
  "month" TEXT,
  "created_at" BIGINT
);

CREATE INDEX IF NOT EXISTS "idx_category_budgets_sync_cursor" ON public."category_budgets" (user_id, server_updated_at_ms, sync_id);
CREATE UNIQUE INDEX IF NOT EXISTS "uq_category_budgets_category_month" ON public."category_budgets" ("user_id", "category", "month") WHERE deleted_at_ms IS NULL;
DROP TRIGGER IF EXISTS "trg_category_budgets_sync_write" ON public."category_budgets";
CREATE TRIGGER "trg_category_budgets_sync_write" BEFORE INSERT OR UPDATE ON public."category_budgets" FOR EACH ROW EXECUTE FUNCTION public.gastos_sync_before_write();
ALTER TABLE public."category_budgets" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."category_budgets" FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."category_budgets" TO authenticated;
DROP POLICY IF EXISTS "owner_select" ON public."category_budgets";
CREATE POLICY "owner_select" ON public."category_budgets" FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_insert" ON public."category_budgets";
CREATE POLICY "owner_insert" ON public."category_budgets" FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_update" ON public."category_budgets";
CREATE POLICY "owner_update" ON public."category_budgets" FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_delete" ON public."category_budgets";
CREATE POLICY "owner_delete" ON public."category_budgets" FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- ── transactions (Layer 1) ──
CREATE TABLE IF NOT EXISTS public."transactions" (
  sync_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at_ms BIGINT NOT NULL,
  server_updated_at_ms BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT,
  deleted_at_ms BIGINT DEFAULT NULL,
  "amount" DOUBLE PRECISION,
  "category" TEXT,
  "subcategory" TEXT,
  "date" TEXT,
  "description" TEXT,
  "created_at" BIGINT,
  "source" TEXT,
  "type" TEXT,
  "bucket_override" TEXT,
  "account_sync_id" UUID DEFAULT NULL,
  "expense_book_sync_id" UUID DEFAULT NULL,
  "investment_sync_id" UUID DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS "idx_transactions_sync_cursor" ON public."transactions" (user_id, server_updated_at_ms, sync_id);
DROP TRIGGER IF EXISTS "trg_transactions_sync_write" ON public."transactions";
CREATE TRIGGER "trg_transactions_sync_write" BEFORE INSERT OR UPDATE ON public."transactions" FOR EACH ROW EXECUTE FUNCTION public.gastos_sync_before_write();
ALTER TABLE public."transactions" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."transactions" FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."transactions" TO authenticated;
DROP POLICY IF EXISTS "owner_select" ON public."transactions";
CREATE POLICY "owner_select" ON public."transactions" FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_insert" ON public."transactions";
CREATE POLICY "owner_insert" ON public."transactions" FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_update" ON public."transactions";
CREATE POLICY "owner_update" ON public."transactions" FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_delete" ON public."transactions";
CREATE POLICY "owner_delete" ON public."transactions" FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- ── debt_history (Layer 1) ──
CREATE TABLE IF NOT EXISTS public."debt_history" (
  sync_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at_ms BIGINT NOT NULL,
  server_updated_at_ms BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT,
  deleted_at_ms BIGINT DEFAULT NULL,
  "change_amount" DOUBLE PRECISION,
  "action" TEXT,
  "notes" TEXT,
  "date" BIGINT,
  "debt_sync_id" UUID DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS "idx_debt_history_sync_cursor" ON public."debt_history" (user_id, server_updated_at_ms, sync_id);
DROP TRIGGER IF EXISTS "trg_debt_history_sync_write" ON public."debt_history";
CREATE TRIGGER "trg_debt_history_sync_write" BEFORE INSERT OR UPDATE ON public."debt_history" FOR EACH ROW EXECUTE FUNCTION public.gastos_sync_before_write();
ALTER TABLE public."debt_history" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."debt_history" FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."debt_history" TO authenticated;
DROP POLICY IF EXISTS "owner_select" ON public."debt_history";
CREATE POLICY "owner_select" ON public."debt_history" FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_insert" ON public."debt_history";
CREATE POLICY "owner_insert" ON public."debt_history" FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_update" ON public."debt_history";
CREATE POLICY "owner_update" ON public."debt_history" FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_delete" ON public."debt_history";
CREATE POLICY "owner_delete" ON public."debt_history" FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- ── debt_repayments (Layer 1) ──
CREATE TABLE IF NOT EXISTS public."debt_repayments" (
  sync_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at_ms BIGINT NOT NULL,
  server_updated_at_ms BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT,
  deleted_at_ms BIGINT DEFAULT NULL,
  "amount" DOUBLE PRECISION,
  "payment_date" TEXT,
  "payment_type" TEXT,
  "note" TEXT,
  "created_at" TEXT,
  "debt_sync_id" UUID DEFAULT NULL,
  "account_sync_id" UUID DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS "idx_debt_repayments_sync_cursor" ON public."debt_repayments" (user_id, server_updated_at_ms, sync_id);
DROP TRIGGER IF EXISTS "trg_debt_repayments_sync_write" ON public."debt_repayments";
CREATE TRIGGER "trg_debt_repayments_sync_write" BEFORE INSERT OR UPDATE ON public."debt_repayments" FOR EACH ROW EXECUTE FUNCTION public.gastos_sync_before_write();
ALTER TABLE public."debt_repayments" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."debt_repayments" FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."debt_repayments" TO authenticated;
DROP POLICY IF EXISTS "owner_select" ON public."debt_repayments";
CREATE POLICY "owner_select" ON public."debt_repayments" FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_insert" ON public."debt_repayments";
CREATE POLICY "owner_insert" ON public."debt_repayments" FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_update" ON public."debt_repayments";
CREATE POLICY "owner_update" ON public."debt_repayments" FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_delete" ON public."debt_repayments";
CREATE POLICY "owner_delete" ON public."debt_repayments" FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- ── chit_members (Layer 1) ──
CREATE TABLE IF NOT EXISTS public."chit_members" (
  sync_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at_ms BIGINT NOT NULL,
  server_updated_at_ms BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT,
  deleted_at_ms BIGINT DEFAULT NULL,
  "member_name" TEXT,
  "member_turn_month" INTEGER,
  "notes" TEXT,
  "chit_sync_id" UUID DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS "idx_chit_members_sync_cursor" ON public."chit_members" (user_id, server_updated_at_ms, sync_id);
DROP TRIGGER IF EXISTS "trg_chit_members_sync_write" ON public."chit_members";
CREATE TRIGGER "trg_chit_members_sync_write" BEFORE INSERT OR UPDATE ON public."chit_members" FOR EACH ROW EXECUTE FUNCTION public.gastos_sync_before_write();
ALTER TABLE public."chit_members" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."chit_members" FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."chit_members" TO authenticated;
DROP POLICY IF EXISTS "owner_select" ON public."chit_members";
CREATE POLICY "owner_select" ON public."chit_members" FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_insert" ON public."chit_members";
CREATE POLICY "owner_insert" ON public."chit_members" FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_update" ON public."chit_members";
CREATE POLICY "owner_update" ON public."chit_members" FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_delete" ON public."chit_members";
CREATE POLICY "owner_delete" ON public."chit_members" FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- ── chit_monthly_records (Layer 1) ──
CREATE TABLE IF NOT EXISTS public."chit_monthly_records" (
  sync_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at_ms BIGINT NOT NULL,
  server_updated_at_ms BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT,
  deleted_at_ms BIGINT DEFAULT NULL,
  "month_number" INTEGER,
  "month_date" TEXT,
  "amount_paid" DOUBLE PRECISION,
  "payment_date" TEXT,
  "payment_status" TEXT,
  "winner_name" TEXT,
  "winner_is_me" INTEGER,
  "bid_amount" DOUBLE PRECISION,
  "pot_amount" DOUBLE PRECISION,
  "commission_deducted" DOUBLE PRECISION,
  "net_received" DOUBLE PRECISION,
  "dividend_received" DOUBLE PRECISION,
  "notes" TEXT,
  "created_at" TEXT,
  "chit_sync_id" UUID DEFAULT NULL,
  "account_sync_id" UUID DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS "idx_chit_monthly_records_sync_cursor" ON public."chit_monthly_records" (user_id, server_updated_at_ms, sync_id);
DROP TRIGGER IF EXISTS "trg_chit_monthly_records_sync_write" ON public."chit_monthly_records";
CREATE TRIGGER "trg_chit_monthly_records_sync_write" BEFORE INSERT OR UPDATE ON public."chit_monthly_records" FOR EACH ROW EXECUTE FUNCTION public.gastos_sync_before_write();
ALTER TABLE public."chit_monthly_records" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."chit_monthly_records" FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."chit_monthly_records" TO authenticated;
DROP POLICY IF EXISTS "owner_select" ON public."chit_monthly_records";
CREATE POLICY "owner_select" ON public."chit_monthly_records" FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_insert" ON public."chit_monthly_records";
CREATE POLICY "owner_insert" ON public."chit_monthly_records" FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_update" ON public."chit_monthly_records";
CREATE POLICY "owner_update" ON public."chit_monthly_records" FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_delete" ON public."chit_monthly_records";
CREATE POLICY "owner_delete" ON public."chit_monthly_records" FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- ── emi_fees (Layer 1) ──
CREATE TABLE IF NOT EXISTS public."emi_fees" (
  sync_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at_ms BIGINT NOT NULL,
  server_updated_at_ms BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT,
  deleted_at_ms BIGINT DEFAULT NULL,
  "fee_name" TEXT,
  "fee_type" TEXT,
  "amount" DOUBLE PRECISION,
  "frequency" TEXT,
  "applies_from_month" INTEGER,
  "applies_to_month" INTEGER,
  "notes" TEXT,
  "created_at" TEXT,
  "emi_sync_id" UUID DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS "idx_emi_fees_sync_cursor" ON public."emi_fees" (user_id, server_updated_at_ms, sync_id);
DROP TRIGGER IF EXISTS "trg_emi_fees_sync_write" ON public."emi_fees";
CREATE TRIGGER "trg_emi_fees_sync_write" BEFORE INSERT OR UPDATE ON public."emi_fees" FOR EACH ROW EXECUTE FUNCTION public.gastos_sync_before_write();
ALTER TABLE public."emi_fees" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."emi_fees" FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."emi_fees" TO authenticated;
DROP POLICY IF EXISTS "owner_select" ON public."emi_fees";
CREATE POLICY "owner_select" ON public."emi_fees" FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_insert" ON public."emi_fees";
CREATE POLICY "owner_insert" ON public."emi_fees" FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_update" ON public."emi_fees";
CREATE POLICY "owner_update" ON public."emi_fees" FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_delete" ON public."emi_fees";
CREATE POLICY "owner_delete" ON public."emi_fees" FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- ── emi_payments (Layer 1) ──
CREATE TABLE IF NOT EXISTS public."emi_payments" (
  sync_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at_ms BIGINT NOT NULL,
  server_updated_at_ms BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT,
  deleted_at_ms BIGINT DEFAULT NULL,
  "month_number" INTEGER,
  "due_date" TEXT,
  "paid_date" TEXT,
  "amount_paid" DOUBLE PRECISION,
  "principal_component" DOUBLE PRECISION,
  "interest_component" DOUBLE PRECISION,
  "outstanding_balance" DOUBLE PRECISION,
  "payment_status" TEXT,
  "payment_mode" TEXT,
  "notes" TEXT,
  "created_at" TEXT,
  "fees_component" DOUBLE PRECISION,
  "emi_sync_id" UUID DEFAULT NULL,
  "account_sync_id" UUID DEFAULT NULL,
  "transaction_sync_id" UUID DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS "idx_emi_payments_sync_cursor" ON public."emi_payments" (user_id, server_updated_at_ms, sync_id);
DROP TRIGGER IF EXISTS "trg_emi_payments_sync_write" ON public."emi_payments";
CREATE TRIGGER "trg_emi_payments_sync_write" BEFORE INSERT OR UPDATE ON public."emi_payments" FOR EACH ROW EXECUTE FUNCTION public.gastos_sync_before_write();
ALTER TABLE public."emi_payments" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."emi_payments" FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."emi_payments" TO authenticated;
DROP POLICY IF EXISTS "owner_select" ON public."emi_payments";
CREATE POLICY "owner_select" ON public."emi_payments" FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_insert" ON public."emi_payments";
CREATE POLICY "owner_insert" ON public."emi_payments" FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_update" ON public."emi_payments";
CREATE POLICY "owner_update" ON public."emi_payments" FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_delete" ON public."emi_payments";
CREATE POLICY "owner_delete" ON public."emi_payments" FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- ── expense_book_sections (Layer 1) ──
CREATE TABLE IF NOT EXISTS public."expense_book_sections" (
  sync_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at_ms BIGINT NOT NULL,
  server_updated_at_ms BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT,
  deleted_at_ms BIGINT DEFAULT NULL,
  "name" TEXT,
  "color" TEXT,
  "icon" TEXT,
  "order_index" INTEGER,
  "created_at" TEXT,
  "book_sync_id" UUID DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS "idx_expense_book_sections_sync_cursor" ON public."expense_book_sections" (user_id, server_updated_at_ms, sync_id);
DROP TRIGGER IF EXISTS "trg_expense_book_sections_sync_write" ON public."expense_book_sections";
CREATE TRIGGER "trg_expense_book_sections_sync_write" BEFORE INSERT OR UPDATE ON public."expense_book_sections" FOR EACH ROW EXECUTE FUNCTION public.gastos_sync_before_write();
ALTER TABLE public."expense_book_sections" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."expense_book_sections" FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."expense_book_sections" TO authenticated;
DROP POLICY IF EXISTS "owner_select" ON public."expense_book_sections";
CREATE POLICY "owner_select" ON public."expense_book_sections" FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_insert" ON public."expense_book_sections";
CREATE POLICY "owner_insert" ON public."expense_book_sections" FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_update" ON public."expense_book_sections";
CREATE POLICY "owner_update" ON public."expense_book_sections" FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_delete" ON public."expense_book_sections";
CREATE POLICY "owner_delete" ON public."expense_book_sections" FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- ── bill_group_members (Layer 1) ──
CREATE TABLE IF NOT EXISTS public."bill_group_members" (
  sync_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at_ms BIGINT NOT NULL,
  server_updated_at_ms BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT,
  deleted_at_ms BIGINT DEFAULT NULL,
  "name" TEXT,
  "created_at" BIGINT,
  "upi_id" TEXT,
  "group_sync_id" UUID DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS "idx_bill_group_members_sync_cursor" ON public."bill_group_members" (user_id, server_updated_at_ms, sync_id);
DROP TRIGGER IF EXISTS "trg_bill_group_members_sync_write" ON public."bill_group_members";
CREATE TRIGGER "trg_bill_group_members_sync_write" BEFORE INSERT OR UPDATE ON public."bill_group_members" FOR EACH ROW EXECUTE FUNCTION public.gastos_sync_before_write();
ALTER TABLE public."bill_group_members" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."bill_group_members" FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."bill_group_members" TO authenticated;
DROP POLICY IF EXISTS "owner_select" ON public."bill_group_members";
CREATE POLICY "owner_select" ON public."bill_group_members" FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_insert" ON public."bill_group_members";
CREATE POLICY "owner_insert" ON public."bill_group_members" FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_update" ON public."bill_group_members";
CREATE POLICY "owner_update" ON public."bill_group_members" FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_delete" ON public."bill_group_members";
CREATE POLICY "owner_delete" ON public."bill_group_members" FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- ── salary_rule_items (Layer 1) ──
CREATE TABLE IF NOT EXISTS public."salary_rule_items" (
  sync_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at_ms BIGINT NOT NULL,
  server_updated_at_ms BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT,
  deleted_at_ms BIGINT DEFAULT NULL,
  "bucket_type" TEXT,
  "label" TEXT,
  "mode" TEXT,
  "value" DOUBLE PRECISION,
  "dest_type" TEXT,
  "order_index" INTEGER,
  "is_daily_allowance" INTEGER,
  "rule_set_sync_id" UUID DEFAULT NULL,
  "dest_sync_id" UUID DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS "idx_salary_rule_items_sync_cursor" ON public."salary_rule_items" (user_id, server_updated_at_ms, sync_id);
DROP TRIGGER IF EXISTS "trg_salary_rule_items_sync_write" ON public."salary_rule_items";
CREATE TRIGGER "trg_salary_rule_items_sync_write" BEFORE INSERT OR UPDATE ON public."salary_rule_items" FOR EACH ROW EXECUTE FUNCTION public.gastos_sync_before_write();
ALTER TABLE public."salary_rule_items" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."salary_rule_items" FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."salary_rule_items" TO authenticated;
DROP POLICY IF EXISTS "owner_select" ON public."salary_rule_items";
CREATE POLICY "owner_select" ON public."salary_rule_items" FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_insert" ON public."salary_rule_items";
CREATE POLICY "owner_insert" ON public."salary_rule_items" FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_update" ON public."salary_rule_items";
CREATE POLICY "owner_update" ON public."salary_rule_items" FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_delete" ON public."salary_rule_items";
CREATE POLICY "owner_delete" ON public."salary_rule_items" FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- ── recharge_meta (Layer 2) ──
CREATE TABLE IF NOT EXISTS public."recharge_meta" (
  sync_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at_ms BIGINT NOT NULL,
  server_updated_at_ms BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT,
  deleted_at_ms BIGINT DEFAULT NULL,
  "validity_days" INTEGER,
  "expiry_date" TEXT,
  "reminder_date" TEXT,
  "notification_id" TEXT,
  "expense_sync_id" UUID DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS "idx_recharge_meta_sync_cursor" ON public."recharge_meta" (user_id, server_updated_at_ms, sync_id);
DROP TRIGGER IF EXISTS "trg_recharge_meta_sync_write" ON public."recharge_meta";
CREATE TRIGGER "trg_recharge_meta_sync_write" BEFORE INSERT OR UPDATE ON public."recharge_meta" FOR EACH ROW EXECUTE FUNCTION public.gastos_sync_before_write();
ALTER TABLE public."recharge_meta" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."recharge_meta" FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."recharge_meta" TO authenticated;
DROP POLICY IF EXISTS "owner_select" ON public."recharge_meta";
CREATE POLICY "owner_select" ON public."recharge_meta" FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_insert" ON public."recharge_meta";
CREATE POLICY "owner_insert" ON public."recharge_meta" FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_update" ON public."recharge_meta";
CREATE POLICY "owner_update" ON public."recharge_meta" FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_delete" ON public."recharge_meta";
CREATE POLICY "owner_delete" ON public."recharge_meta" FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- ── upcoming_bills (Layer 2) ──
CREATE TABLE IF NOT EXISTS public."upcoming_bills" (
  sync_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at_ms BIGINT NOT NULL,
  server_updated_at_ms BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT,
  deleted_at_ms BIGINT DEFAULT NULL,
  "name" TEXT,
  "amount" DOUBLE PRECISION,
  "category" TEXT,
  "due_date" TEXT,
  "recurrence" TEXT,
  "status" TEXT,
  "notes" TEXT,
  "icon" TEXT,
  "color" TEXT,
  "paid_date" TEXT,
  "created_at" TEXT,
  "updated_at" TEXT,
  "account_sync_id" UUID DEFAULT NULL,
  "transaction_sync_id" UUID DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS "idx_upcoming_bills_sync_cursor" ON public."upcoming_bills" (user_id, server_updated_at_ms, sync_id);
DROP TRIGGER IF EXISTS "trg_upcoming_bills_sync_write" ON public."upcoming_bills";
CREATE TRIGGER "trg_upcoming_bills_sync_write" BEFORE INSERT OR UPDATE ON public."upcoming_bills" FOR EACH ROW EXECUTE FUNCTION public.gastos_sync_before_write();
ALTER TABLE public."upcoming_bills" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."upcoming_bills" FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."upcoming_bills" TO authenticated;
DROP POLICY IF EXISTS "owner_select" ON public."upcoming_bills";
CREATE POLICY "owner_select" ON public."upcoming_bills" FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_insert" ON public."upcoming_bills";
CREATE POLICY "owner_insert" ON public."upcoming_bills" FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_update" ON public."upcoming_bills";
CREATE POLICY "owner_update" ON public."upcoming_bills" FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_delete" ON public."upcoming_bills";
CREATE POLICY "owner_delete" ON public."upcoming_bills" FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- ── scheduled_expenses (Layer 2) ──
CREATE TABLE IF NOT EXISTS public."scheduled_expenses" (
  sync_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at_ms BIGINT NOT NULL,
  server_updated_at_ms BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT,
  deleted_at_ms BIGINT DEFAULT NULL,
  "name" TEXT,
  "amount" DOUBLE PRECISION,
  "description" TEXT,
  "days_of_week" TEXT,
  "scheduled_time" TEXT,
  "auto_create" INTEGER,
  "is_active" INTEGER,
  "status" TEXT,
  "last_created_date" TEXT,
  "last_notified_date" TEXT,
  "created_at" TEXT,
  "updated_at" TEXT,
  "category_sync_id" UUID DEFAULT NULL,
  "subcategory_sync_id" UUID DEFAULT NULL,
  "account_sync_id" UUID DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS "idx_scheduled_expenses_sync_cursor" ON public."scheduled_expenses" (user_id, server_updated_at_ms, sync_id);
DROP TRIGGER IF EXISTS "trg_scheduled_expenses_sync_write" ON public."scheduled_expenses";
CREATE TRIGGER "trg_scheduled_expenses_sync_write" BEFORE INSERT OR UPDATE ON public."scheduled_expenses" FOR EACH ROW EXECUTE FUNCTION public.gastos_sync_before_write();
ALTER TABLE public."scheduled_expenses" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."scheduled_expenses" FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."scheduled_expenses" TO authenticated;
DROP POLICY IF EXISTS "owner_select" ON public."scheduled_expenses";
CREATE POLICY "owner_select" ON public."scheduled_expenses" FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_insert" ON public."scheduled_expenses";
CREATE POLICY "owner_insert" ON public."scheduled_expenses" FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_update" ON public."scheduled_expenses";
CREATE POLICY "owner_update" ON public."scheduled_expenses" FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_delete" ON public."scheduled_expenses";
CREATE POLICY "owner_delete" ON public."scheduled_expenses" FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- ── scheduled_expense_log (Layer 2) ──
CREATE TABLE IF NOT EXISTS public."scheduled_expense_log" (
  sync_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at_ms BIGINT NOT NULL,
  server_updated_at_ms BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT,
  deleted_at_ms BIGINT DEFAULT NULL,
  "scheduled_date" TEXT,
  "scheduled_time" TEXT,
  "action" TEXT,
  "amount" DOUBLE PRECISION,
  "notification_id" TEXT,
  "created_at" TEXT,
  "scheduled_expense_sync_id" UUID DEFAULT NULL,
  "transaction_sync_id" UUID DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS "idx_scheduled_expense_log_sync_cursor" ON public."scheduled_expense_log" (user_id, server_updated_at_ms, sync_id);
CREATE UNIQUE INDEX IF NOT EXISTS "uq_scheduled_expense_log_scheduled_expense_sync_id_scheduled_date_scheduled_time" ON public."scheduled_expense_log" ("user_id", "scheduled_expense_sync_id", "scheduled_date", "scheduled_time") WHERE deleted_at_ms IS NULL;
DROP TRIGGER IF EXISTS "trg_scheduled_expense_log_sync_write" ON public."scheduled_expense_log";
CREATE TRIGGER "trg_scheduled_expense_log_sync_write" BEFORE INSERT OR UPDATE ON public."scheduled_expense_log" FOR EACH ROW EXECUTE FUNCTION public.gastos_sync_before_write();
ALTER TABLE public."scheduled_expense_log" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."scheduled_expense_log" FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."scheduled_expense_log" TO authenticated;
DROP POLICY IF EXISTS "owner_select" ON public."scheduled_expense_log";
CREATE POLICY "owner_select" ON public."scheduled_expense_log" FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_insert" ON public."scheduled_expense_log";
CREATE POLICY "owner_insert" ON public."scheduled_expense_log" FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_update" ON public."scheduled_expense_log";
CREATE POLICY "owner_update" ON public."scheduled_expense_log" FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_delete" ON public."scheduled_expense_log";
CREATE POLICY "owner_delete" ON public."scheduled_expense_log" FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- ── bill_expenses (Layer 2) ──
CREATE TABLE IF NOT EXISTS public."bill_expenses" (
  sync_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at_ms BIGINT NOT NULL,
  server_updated_at_ms BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT,
  deleted_at_ms BIGINT DEFAULT NULL,
  "title" TEXT,
  "amount" DOUBLE PRECISION,
  "date" BIGINT,
  "notes" TEXT,
  "created_at" BIGINT,
  "category" TEXT,
  "split_mode" TEXT,
  "multi_payer" TEXT,
  "group_sync_id" UUID DEFAULT NULL,
  "paid_by_member_sync_id" UUID DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS "idx_bill_expenses_sync_cursor" ON public."bill_expenses" (user_id, server_updated_at_ms, sync_id);
DROP TRIGGER IF EXISTS "trg_bill_expenses_sync_write" ON public."bill_expenses";
CREATE TRIGGER "trg_bill_expenses_sync_write" BEFORE INSERT OR UPDATE ON public."bill_expenses" FOR EACH ROW EXECUTE FUNCTION public.gastos_sync_before_write();
ALTER TABLE public."bill_expenses" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."bill_expenses" FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."bill_expenses" TO authenticated;
DROP POLICY IF EXISTS "owner_select" ON public."bill_expenses";
CREATE POLICY "owner_select" ON public."bill_expenses" FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_insert" ON public."bill_expenses";
CREATE POLICY "owner_insert" ON public."bill_expenses" FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_update" ON public."bill_expenses";
CREATE POLICY "owner_update" ON public."bill_expenses" FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_delete" ON public."bill_expenses";
CREATE POLICY "owner_delete" ON public."bill_expenses" FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- ── savings_contributions (Layer 2) ──
CREATE TABLE IF NOT EXISTS public."savings_contributions" (
  sync_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at_ms BIGINT NOT NULL,
  server_updated_at_ms BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT,
  deleted_at_ms BIGINT DEFAULT NULL,
  "amount" DOUBLE PRECISION,
  "date" TEXT,
  "notes" TEXT,
  "auto_detected" INTEGER,
  "created_at" BIGINT,
  "goal_sync_id" UUID DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS "idx_savings_contributions_sync_cursor" ON public."savings_contributions" (user_id, server_updated_at_ms, sync_id);
DROP TRIGGER IF EXISTS "trg_savings_contributions_sync_write" ON public."savings_contributions";
CREATE TRIGGER "trg_savings_contributions_sync_write" BEFORE INSERT OR UPDATE ON public."savings_contributions" FOR EACH ROW EXECUTE FUNCTION public.gastos_sync_before_write();
ALTER TABLE public."savings_contributions" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."savings_contributions" FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."savings_contributions" TO authenticated;
DROP POLICY IF EXISTS "owner_select" ON public."savings_contributions";
CREATE POLICY "owner_select" ON public."savings_contributions" FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_insert" ON public."savings_contributions";
CREATE POLICY "owner_insert" ON public."savings_contributions" FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_update" ON public."savings_contributions";
CREATE POLICY "owner_update" ON public."savings_contributions" FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_delete" ON public."savings_contributions";
CREATE POLICY "owner_delete" ON public."savings_contributions" FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- ── sinking_fund_contributions (Layer 2) ──
CREATE TABLE IF NOT EXISTS public."sinking_fund_contributions" (
  sync_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at_ms BIGINT NOT NULL,
  server_updated_at_ms BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT,
  deleted_at_ms BIGINT DEFAULT NULL,
  "amount" DOUBLE PRECISION,
  "contribution_date" TEXT,
  "notes" TEXT,
  "created_at" TEXT,
  "fund_sync_id" UUID DEFAULT NULL,
  "account_sync_id" UUID DEFAULT NULL,
  "transaction_sync_id" UUID DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS "idx_sinking_fund_contributions_sync_cursor" ON public."sinking_fund_contributions" (user_id, server_updated_at_ms, sync_id);
DROP TRIGGER IF EXISTS "trg_sinking_fund_contributions_sync_write" ON public."sinking_fund_contributions";
CREATE TRIGGER "trg_sinking_fund_contributions_sync_write" BEFORE INSERT OR UPDATE ON public."sinking_fund_contributions" FOR EACH ROW EXECUTE FUNCTION public.gastos_sync_before_write();
ALTER TABLE public."sinking_fund_contributions" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."sinking_fund_contributions" FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."sinking_fund_contributions" TO authenticated;
DROP POLICY IF EXISTS "owner_select" ON public."sinking_fund_contributions";
CREATE POLICY "owner_select" ON public."sinking_fund_contributions" FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_insert" ON public."sinking_fund_contributions";
CREATE POLICY "owner_insert" ON public."sinking_fund_contributions" FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_update" ON public."sinking_fund_contributions";
CREATE POLICY "owner_update" ON public."sinking_fund_contributions" FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_delete" ON public."sinking_fund_contributions";
CREATE POLICY "owner_delete" ON public."sinking_fund_contributions" FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- ── tax_deductions (Layer 2) ──
CREATE TABLE IF NOT EXISTS public."tax_deductions" (
  sync_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at_ms BIGINT NOT NULL,
  server_updated_at_ms BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT,
  deleted_at_ms BIGINT DEFAULT NULL,
  "financial_year" TEXT,
  "section" TEXT,
  "instrument_type" TEXT,
  "amount" DOUBLE PRECISION,
  "date_invested" TEXT,
  "notes" TEXT,
  "created_at" TEXT,
  "linked_transaction_sync_id" UUID DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS "idx_tax_deductions_sync_cursor" ON public."tax_deductions" (user_id, server_updated_at_ms, sync_id);
DROP TRIGGER IF EXISTS "trg_tax_deductions_sync_write" ON public."tax_deductions";
CREATE TRIGGER "trg_tax_deductions_sync_write" BEFORE INSERT OR UPDATE ON public."tax_deductions" FOR EACH ROW EXECUTE FUNCTION public.gastos_sync_before_write();
ALTER TABLE public."tax_deductions" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."tax_deductions" FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."tax_deductions" TO authenticated;
DROP POLICY IF EXISTS "owner_select" ON public."tax_deductions";
CREATE POLICY "owner_select" ON public."tax_deductions" FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_insert" ON public."tax_deductions";
CREATE POLICY "owner_insert" ON public."tax_deductions" FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_update" ON public."tax_deductions";
CREATE POLICY "owner_update" ON public."tax_deductions" FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_delete" ON public."tax_deductions";
CREATE POLICY "owner_delete" ON public."tax_deductions" FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- ── investment_transactions (Layer 2) ──
CREATE TABLE IF NOT EXISTS public."investment_transactions" (
  sync_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at_ms BIGINT NOT NULL,
  server_updated_at_ms BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT,
  deleted_at_ms BIGINT DEFAULT NULL,
  "type" TEXT,
  "units" DOUBLE PRECISION,
  "price_per_unit" DOUBLE PRECISION,
  "amount" DOUBLE PRECISION,
  "fees" DOUBLE PRECISION,
  "date" TEXT,
  "status" TEXT,
  "realized_gain" DOUBLE PRECISION,
  "notes" TEXT,
  "created_at" BIGINT,
  "investment_sync_id" UUID DEFAULT NULL,
  "account_sync_id" UUID DEFAULT NULL,
  "transaction_sync_id" UUID DEFAULT NULL,
  "paired_tx_sync_id" UUID DEFAULT NULL,
  "tax_deduction_sync_id" UUID DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS "idx_investment_transactions_sync_cursor" ON public."investment_transactions" (user_id, server_updated_at_ms, sync_id);
DROP TRIGGER IF EXISTS "trg_investment_transactions_sync_write" ON public."investment_transactions";
CREATE TRIGGER "trg_investment_transactions_sync_write" BEFORE INSERT OR UPDATE ON public."investment_transactions" FOR EACH ROW EXECUTE FUNCTION public.gastos_sync_before_write();
ALTER TABLE public."investment_transactions" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."investment_transactions" FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."investment_transactions" TO authenticated;
DROP POLICY IF EXISTS "owner_select" ON public."investment_transactions";
CREATE POLICY "owner_select" ON public."investment_transactions" FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_insert" ON public."investment_transactions";
CREATE POLICY "owner_insert" ON public."investment_transactions" FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_update" ON public."investment_transactions";
CREATE POLICY "owner_update" ON public."investment_transactions" FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_delete" ON public."investment_transactions";
CREATE POLICY "owner_delete" ON public."investment_transactions" FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- ── sip_plans (Layer 2) ──
CREATE TABLE IF NOT EXISTS public."sip_plans" (
  sync_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at_ms BIGINT NOT NULL,
  server_updated_at_ms BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT,
  deleted_at_ms BIGINT DEFAULT NULL,
  "amount" DOUBLE PRECISION,
  "frequency" TEXT,
  "day_of_month" INTEGER,
  "start_date" TEXT,
  "end_date" TEXT,
  "step_up_percent" DOUBLE PRECISION,
  "last_step_up_year" INTEGER,
  "auto_mode" TEXT,
  "last_run_date" TEXT,
  "next_due_date" TEXT,
  "is_active" INTEGER,
  "created_at" BIGINT,
  "updated_at" BIGINT,
  "investment_sync_id" UUID DEFAULT NULL,
  "account_sync_id" UUID DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS "idx_sip_plans_sync_cursor" ON public."sip_plans" (user_id, server_updated_at_ms, sync_id);
DROP TRIGGER IF EXISTS "trg_sip_plans_sync_write" ON public."sip_plans";
CREATE TRIGGER "trg_sip_plans_sync_write" BEFORE INSERT OR UPDATE ON public."sip_plans" FOR EACH ROW EXECUTE FUNCTION public.gastos_sync_before_write();
ALTER TABLE public."sip_plans" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."sip_plans" FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."sip_plans" TO authenticated;
DROP POLICY IF EXISTS "owner_select" ON public."sip_plans";
CREATE POLICY "owner_select" ON public."sip_plans" FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_insert" ON public."sip_plans";
CREATE POLICY "owner_insert" ON public."sip_plans" FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_update" ON public."sip_plans";
CREATE POLICY "owner_update" ON public."sip_plans" FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_delete" ON public."sip_plans";
CREATE POLICY "owner_delete" ON public."sip_plans" FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- ── salary_rule_runs (Layer 2) ──
CREATE TABLE IF NOT EXISTS public."salary_rule_runs" (
  sync_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at_ms BIGINT NOT NULL,
  server_updated_at_ms BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT,
  deleted_at_ms BIGINT DEFAULT NULL,
  "cycle_start" TEXT,
  "cycle_end" TEXT,
  "income_amount" DOUBLE PRECISION,
  "status" TEXT,
  "created_at" BIGINT,
  "rule_set_sync_id" UUID DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS "idx_salary_rule_runs_sync_cursor" ON public."salary_rule_runs" (user_id, server_updated_at_ms, sync_id);
CREATE UNIQUE INDEX IF NOT EXISTS "uq_salary_rule_runs_rule_set_sync_id_cycle_start" ON public."salary_rule_runs" ("user_id", "rule_set_sync_id", "cycle_start") WHERE deleted_at_ms IS NULL;
DROP TRIGGER IF EXISTS "trg_salary_rule_runs_sync_write" ON public."salary_rule_runs";
CREATE TRIGGER "trg_salary_rule_runs_sync_write" BEFORE INSERT OR UPDATE ON public."salary_rule_runs" FOR EACH ROW EXECUTE FUNCTION public.gastos_sync_before_write();
ALTER TABLE public."salary_rule_runs" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."salary_rule_runs" FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."salary_rule_runs" TO authenticated;
DROP POLICY IF EXISTS "owner_select" ON public."salary_rule_runs";
CREATE POLICY "owner_select" ON public."salary_rule_runs" FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_insert" ON public."salary_rule_runs";
CREATE POLICY "owner_insert" ON public."salary_rule_runs" FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_update" ON public."salary_rule_runs";
CREATE POLICY "owner_update" ON public."salary_rule_runs" FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_delete" ON public."salary_rule_runs";
CREATE POLICY "owner_delete" ON public."salary_rule_runs" FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- ── salary_cycles (Layer 2) ──
CREATE TABLE IF NOT EXISTS public."salary_cycles" (
  sync_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at_ms BIGINT NOT NULL,
  server_updated_at_ms BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT,
  deleted_at_ms BIGINT DEFAULT NULL,
  "cycle_start" TEXT,
  "cycle_end" TEXT,
  "expected_salary" DOUBLE PRECISION,
  "actual_salary" DOUBLE PRECISION,
  "planned_allocation_json" TEXT,
  "actual_allocation_json" TEXT,
  "adherence_score" DOUBLE PRECISION,
  "surplus_amount" DOUBLE PRECISION,
  "surplus_swept" INTEGER,
  "status" TEXT,
  "created_at" BIGINT,
  "updated_at" BIGINT,
  "income_transaction_sync_id" UUID DEFAULT NULL,
  "rule_set_sync_id" UUID DEFAULT NULL,
  "run_sync_id" UUID DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS "idx_salary_cycles_sync_cursor" ON public."salary_cycles" (user_id, server_updated_at_ms, sync_id);
CREATE UNIQUE INDEX IF NOT EXISTS "uq_salary_cycles_cycle_start" ON public."salary_cycles" ("user_id", "cycle_start") WHERE deleted_at_ms IS NULL;
DROP TRIGGER IF EXISTS "trg_salary_cycles_sync_write" ON public."salary_cycles";
CREATE TRIGGER "trg_salary_cycles_sync_write" BEFORE INSERT OR UPDATE ON public."salary_cycles" FOR EACH ROW EXECUTE FUNCTION public.gastos_sync_before_write();
ALTER TABLE public."salary_cycles" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."salary_cycles" FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."salary_cycles" TO authenticated;
DROP POLICY IF EXISTS "owner_select" ON public."salary_cycles";
CREATE POLICY "owner_select" ON public."salary_cycles" FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_insert" ON public."salary_cycles";
CREATE POLICY "owner_insert" ON public."salary_cycles" FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_update" ON public."salary_cycles";
CREATE POLICY "owner_update" ON public."salary_cycles" FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_delete" ON public."salary_cycles";
CREATE POLICY "owner_delete" ON public."salary_cycles" FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- ── expense_book_items (Layer 3) ──
CREATE TABLE IF NOT EXISTS public."expense_book_items" (
  sync_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at_ms BIGINT NOT NULL,
  server_updated_at_ms BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT,
  deleted_at_ms BIGINT DEFAULT NULL,
  "name" TEXT,
  "amount" DOUBLE PRECISION,
  "notes" TEXT,
  "date" BIGINT,
  "type" TEXT,
  "section_name" TEXT,
  "paid_by" TEXT,
  "split_among" TEXT,
  "is_published" INTEGER,
  "photo_uri" TEXT,
  "book_sync_id" UUID DEFAULT NULL,
  "income_source_sync_id" UUID DEFAULT NULL,
  "transaction_sync_id" UUID DEFAULT NULL,
  "account_sync_id" UUID DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS "idx_expense_book_items_sync_cursor" ON public."expense_book_items" (user_id, server_updated_at_ms, sync_id);
DROP TRIGGER IF EXISTS "trg_expense_book_items_sync_write" ON public."expense_book_items";
CREATE TRIGGER "trg_expense_book_items_sync_write" BEFORE INSERT OR UPDATE ON public."expense_book_items" FOR EACH ROW EXECUTE FUNCTION public.gastos_sync_before_write();
ALTER TABLE public."expense_book_items" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."expense_book_items" FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."expense_book_items" TO authenticated;
DROP POLICY IF EXISTS "owner_select" ON public."expense_book_items";
CREATE POLICY "owner_select" ON public."expense_book_items" FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_insert" ON public."expense_book_items";
CREATE POLICY "owner_insert" ON public."expense_book_items" FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_update" ON public."expense_book_items";
CREATE POLICY "owner_update" ON public."expense_book_items" FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_delete" ON public."expense_book_items";
CREATE POLICY "owner_delete" ON public."expense_book_items" FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- ── bill_expense_splits (Layer 3) ──
CREATE TABLE IF NOT EXISTS public."bill_expense_splits" (
  sync_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at_ms BIGINT NOT NULL,
  server_updated_at_ms BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT,
  deleted_at_ms BIGINT DEFAULT NULL,
  "amount" DOUBLE PRECISION,
  "created_at" BIGINT,
  "expense_sync_id" UUID DEFAULT NULL,
  "member_sync_id" UUID DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS "idx_bill_expense_splits_sync_cursor" ON public."bill_expense_splits" (user_id, server_updated_at_ms, sync_id);
DROP TRIGGER IF EXISTS "trg_bill_expense_splits_sync_write" ON public."bill_expense_splits";
CREATE TRIGGER "trg_bill_expense_splits_sync_write" BEFORE INSERT OR UPDATE ON public."bill_expense_splits" FOR EACH ROW EXECUTE FUNCTION public.gastos_sync_before_write();
ALTER TABLE public."bill_expense_splits" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."bill_expense_splits" FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."bill_expense_splits" TO authenticated;
DROP POLICY IF EXISTS "owner_select" ON public."bill_expense_splits";
CREATE POLICY "owner_select" ON public."bill_expense_splits" FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_insert" ON public."bill_expense_splits";
CREATE POLICY "owner_insert" ON public."bill_expense_splits" FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_update" ON public."bill_expense_splits";
CREATE POLICY "owner_update" ON public."bill_expense_splits" FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_delete" ON public."bill_expense_splits";
CREATE POLICY "owner_delete" ON public."bill_expense_splits" FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- ── bill_settlement_payments (Layer 3) ──
CREATE TABLE IF NOT EXISTS public."bill_settlement_payments" (
  sync_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at_ms BIGINT NOT NULL,
  server_updated_at_ms BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT,
  deleted_at_ms BIGINT DEFAULT NULL,
  "amount_paise" BIGINT,
  "method" TEXT,
  "date" BIGINT,
  "created_at" BIGINT,
  "group_sync_id" UUID DEFAULT NULL,
  "from_member_sync_id" UUID DEFAULT NULL,
  "to_member_sync_id" UUID DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS "idx_bill_settlement_payments_sync_cursor" ON public."bill_settlement_payments" (user_id, server_updated_at_ms, sync_id);
DROP TRIGGER IF EXISTS "trg_bill_settlement_payments_sync_write" ON public."bill_settlement_payments";
CREATE TRIGGER "trg_bill_settlement_payments_sync_write" BEFORE INSERT OR UPDATE ON public."bill_settlement_payments" FOR EACH ROW EXECUTE FUNCTION public.gastos_sync_before_write();
ALTER TABLE public."bill_settlement_payments" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."bill_settlement_payments" FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."bill_settlement_payments" TO authenticated;
DROP POLICY IF EXISTS "owner_select" ON public."bill_settlement_payments";
CREATE POLICY "owner_select" ON public."bill_settlement_payments" FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_insert" ON public."bill_settlement_payments";
CREATE POLICY "owner_insert" ON public."bill_settlement_payments" FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_update" ON public."bill_settlement_payments";
CREATE POLICY "owner_update" ON public."bill_settlement_payments" FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_delete" ON public."bill_settlement_payments";
CREATE POLICY "owner_delete" ON public."bill_settlement_payments" FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- ── salary_rule_run_items (Layer 3) ──
CREATE TABLE IF NOT EXISTS public."salary_rule_run_items" (
  sync_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at_ms BIGINT NOT NULL,
  server_updated_at_ms BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT,
  deleted_at_ms BIGINT DEFAULT NULL,
  "planned_amount" DOUBLE PRECISION,
  "moved_amount" DOUBLE PRECISION,
  "run_sync_id" UUID DEFAULT NULL,
  "rule_item_sync_id" UUID DEFAULT NULL,
  "transaction_sync_id" UUID DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS "idx_salary_rule_run_items_sync_cursor" ON public."salary_rule_run_items" (user_id, server_updated_at_ms, sync_id);
DROP TRIGGER IF EXISTS "trg_salary_rule_run_items_sync_write" ON public."salary_rule_run_items";
CREATE TRIGGER "trg_salary_rule_run_items_sync_write" BEFORE INSERT OR UPDATE ON public."salary_rule_run_items" FOR EACH ROW EXECUTE FUNCTION public.gastos_sync_before_write();
ALTER TABLE public."salary_rule_run_items" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."salary_rule_run_items" FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."salary_rule_run_items" TO authenticated;
DROP POLICY IF EXISTS "owner_select" ON public."salary_rule_run_items";
CREATE POLICY "owner_select" ON public."salary_rule_run_items" FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_insert" ON public."salary_rule_run_items";
CREATE POLICY "owner_insert" ON public."salary_rule_run_items" FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_update" ON public."salary_rule_run_items";
CREATE POLICY "owner_update" ON public."salary_rule_run_items" FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "owner_delete" ON public."salary_rule_run_items";
CREATE POLICY "owner_delete" ON public."salary_rule_run_items" FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);
