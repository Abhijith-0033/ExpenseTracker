-- BEFORE running: confirm the app always pushes a parent before its children
-- (including parent/child pairs in the same registry layer). If not, these FKs will reject pushes.
-- Composite (user_id, id) also stops one user from referencing another user's row.
-- Run with psql in autocommit mode. An FK with existing bad rows is skipped and reported.
SET lock_timeout = '3s';
CREATE OR REPLACE PROCEDURE public._add_fk(c text, col text, p text) LANGUAGE plpgsql AS $$
DECLARE bad bigint; n text := left('fk_'||c||'_'||col, 63);
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = n) THEN RETURN; END IF;
  EXECUTE format('SELECT count(*) FROM public.%I x WHERE x.%I IS NOT NULL AND NOT EXISTS
     (SELECT 1 FROM public.%I p WHERE p.user_id=x.user_id AND p.sync_id=x.%I)', c, col, p, col) INTO bad;
  IF bad > 0 THEN RAISE WARNING 'SKIPPED %: % bad rows', n, bad; RETURN; END IF;
  EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I FOREIGN KEY (user_id, %I)
     REFERENCES public.%I (user_id, sync_id) DEFERRABLE INITIALLY DEFERRED NOT VALID', c, n, col, p);
  COMMIT;
  EXECUTE format('ALTER TABLE public.%I VALIDATE CONSTRAINT %I', c, n);
  COMMIT;
END $$;
CALL public._add_fk('emi_records','autopay_account_sync_id','accounts');
CALL public._add_fk('savings_goals','linked_account_sync_id','accounts');
CALL public._add_fk('sinking_funds','category_sync_id','categories');
CALL public._add_fk('sinking_funds','linked_account_sync_id','accounts');
CALL public._add_fk('investments','account_sync_id','accounts');
CALL public._add_fk('salary_profile','primary_account_sync_id','accounts');
CALL public._add_fk('category_subcategories','category_sync_id','categories');
CALL public._add_fk('income_source_subcategories','income_source_sync_id','income_sources');
CALL public._add_fk('transactions','account_sync_id','accounts');
CALL public._add_fk('transactions','expense_book_sync_id','expense_books');
CALL public._add_fk('transactions','investment_sync_id','investments');
CALL public._add_fk('debt_history','debt_sync_id','debts');
CALL public._add_fk('debt_repayments','debt_sync_id','debt_records');
CALL public._add_fk('debt_repayments','account_sync_id','accounts');
CALL public._add_fk('chit_members','chit_sync_id','chit_funds');
CALL public._add_fk('chit_monthly_records','chit_sync_id','chit_funds');
CALL public._add_fk('chit_monthly_records','account_sync_id','accounts');
CALL public._add_fk('emi_fees','emi_sync_id','emi_records');
CALL public._add_fk('emi_payments','emi_sync_id','emi_records');
CALL public._add_fk('emi_payments','account_sync_id','accounts');
CALL public._add_fk('emi_payments','transaction_sync_id','transactions');
CALL public._add_fk('expense_book_sections','book_sync_id','expense_books');
CALL public._add_fk('bill_group_members','group_sync_id','bill_groups');
CALL public._add_fk('salary_rule_items','rule_set_sync_id','salary_rule_sets');
CALL public._add_fk('recharge_meta','expense_sync_id','transactions');
CALL public._add_fk('upcoming_bills','account_sync_id','accounts');
CALL public._add_fk('upcoming_bills','transaction_sync_id','transactions');
CALL public._add_fk('scheduled_expenses','category_sync_id','categories');
CALL public._add_fk('scheduled_expenses','subcategory_sync_id','category_subcategories');
CALL public._add_fk('scheduled_expenses','account_sync_id','accounts');
CALL public._add_fk('scheduled_expense_log','scheduled_expense_sync_id','scheduled_expenses');
CALL public._add_fk('scheduled_expense_log','transaction_sync_id','transactions');
CALL public._add_fk('bill_expenses','group_sync_id','bill_groups');
CALL public._add_fk('bill_expenses','paid_by_member_sync_id','bill_group_members');
CALL public._add_fk('savings_contributions','goal_sync_id','savings_goals');
CALL public._add_fk('sinking_fund_contributions','fund_sync_id','sinking_funds');
CALL public._add_fk('sinking_fund_contributions','account_sync_id','accounts');
CALL public._add_fk('sinking_fund_contributions','transaction_sync_id','transactions');
CALL public._add_fk('tax_deductions','linked_transaction_sync_id','transactions');
CALL public._add_fk('investment_transactions','investment_sync_id','investments');
CALL public._add_fk('investment_transactions','account_sync_id','accounts');
CALL public._add_fk('investment_transactions','transaction_sync_id','transactions');
CALL public._add_fk('investment_transactions','tax_deduction_sync_id','tax_deductions');
CALL public._add_fk('sip_plans','investment_sync_id','investments');
CALL public._add_fk('sip_plans','account_sync_id','accounts');
CALL public._add_fk('salary_rule_runs','rule_set_sync_id','salary_rule_sets');
CALL public._add_fk('salary_cycles','income_transaction_sync_id','transactions');
CALL public._add_fk('salary_cycles','rule_set_sync_id','salary_rule_sets');
CALL public._add_fk('salary_cycles','run_sync_id','salary_rule_runs');
CALL public._add_fk('expense_book_items','book_sync_id','expense_books');
CALL public._add_fk('expense_book_items','income_source_sync_id','income_sources');
CALL public._add_fk('expense_book_items','transaction_sync_id','transactions');
CALL public._add_fk('expense_book_items','account_sync_id','accounts');
CALL public._add_fk('bill_expense_splits','expense_sync_id','bill_expenses');
CALL public._add_fk('bill_expense_splits','member_sync_id','bill_group_members');
CALL public._add_fk('bill_settlement_payments','group_sync_id','bill_groups');
CALL public._add_fk('bill_settlement_payments','from_member_sync_id','bill_group_members');
CALL public._add_fk('bill_settlement_payments','to_member_sync_id','bill_group_members');
CALL public._add_fk('salary_rule_run_items','run_sync_id','salary_rule_runs');
CALL public._add_fk('salary_rule_run_items','rule_item_sync_id','salary_rule_items');
CALL public._add_fk('salary_rule_run_items','transaction_sync_id','transactions');
DROP PROCEDURE public._add_fk(text,text,text);
