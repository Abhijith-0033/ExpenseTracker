-- READ ONLY. Run first and keep the output.
SHOW server_version; SHOW server_encoding;

-- Orphaned / cross-user references (must be 0 before that FK is added)
SELECT 'emi_records.autopay_account_sync_id' AS ref, count(*) AS bad FROM public.emi_records x WHERE x.autopay_account_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.accounts p WHERE p.user_id=x.user_id AND p.sync_id=x.autopay_account_sync_id)
UNION ALL
SELECT 'savings_goals.linked_account_sync_id' AS ref, count(*) AS bad FROM public.savings_goals x WHERE x.linked_account_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.accounts p WHERE p.user_id=x.user_id AND p.sync_id=x.linked_account_sync_id)
UNION ALL
SELECT 'sinking_funds.category_sync_id' AS ref, count(*) AS bad FROM public.sinking_funds x WHERE x.category_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.categories p WHERE p.user_id=x.user_id AND p.sync_id=x.category_sync_id)
UNION ALL
SELECT 'sinking_funds.linked_account_sync_id' AS ref, count(*) AS bad FROM public.sinking_funds x WHERE x.linked_account_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.accounts p WHERE p.user_id=x.user_id AND p.sync_id=x.linked_account_sync_id)
UNION ALL
SELECT 'investments.account_sync_id' AS ref, count(*) AS bad FROM public.investments x WHERE x.account_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.accounts p WHERE p.user_id=x.user_id AND p.sync_id=x.account_sync_id)
UNION ALL
SELECT 'salary_profile.primary_account_sync_id' AS ref, count(*) AS bad FROM public.salary_profile x WHERE x.primary_account_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.accounts p WHERE p.user_id=x.user_id AND p.sync_id=x.primary_account_sync_id)
UNION ALL
SELECT 'category_subcategories.category_sync_id' AS ref, count(*) AS bad FROM public.category_subcategories x WHERE x.category_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.categories p WHERE p.user_id=x.user_id AND p.sync_id=x.category_sync_id)
UNION ALL
SELECT 'income_source_subcategories.income_source_sync_id' AS ref, count(*) AS bad FROM public.income_source_subcategories x WHERE x.income_source_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.income_sources p WHERE p.user_id=x.user_id AND p.sync_id=x.income_source_sync_id)
UNION ALL
SELECT 'transactions.account_sync_id' AS ref, count(*) AS bad FROM public.transactions x WHERE x.account_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.accounts p WHERE p.user_id=x.user_id AND p.sync_id=x.account_sync_id)
UNION ALL
SELECT 'transactions.expense_book_sync_id' AS ref, count(*) AS bad FROM public.transactions x WHERE x.expense_book_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.expense_books p WHERE p.user_id=x.user_id AND p.sync_id=x.expense_book_sync_id)
UNION ALL
SELECT 'transactions.investment_sync_id' AS ref, count(*) AS bad FROM public.transactions x WHERE x.investment_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.investments p WHERE p.user_id=x.user_id AND p.sync_id=x.investment_sync_id)
UNION ALL
SELECT 'debt_history.debt_sync_id' AS ref, count(*) AS bad FROM public.debt_history x WHERE x.debt_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.debts p WHERE p.user_id=x.user_id AND p.sync_id=x.debt_sync_id)
UNION ALL
SELECT 'debt_repayments.debt_sync_id' AS ref, count(*) AS bad FROM public.debt_repayments x WHERE x.debt_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.debt_records p WHERE p.user_id=x.user_id AND p.sync_id=x.debt_sync_id)
UNION ALL
SELECT 'debt_repayments.account_sync_id' AS ref, count(*) AS bad FROM public.debt_repayments x WHERE x.account_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.accounts p WHERE p.user_id=x.user_id AND p.sync_id=x.account_sync_id)
UNION ALL
SELECT 'chit_members.chit_sync_id' AS ref, count(*) AS bad FROM public.chit_members x WHERE x.chit_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.chit_funds p WHERE p.user_id=x.user_id AND p.sync_id=x.chit_sync_id)
UNION ALL
SELECT 'chit_monthly_records.chit_sync_id' AS ref, count(*) AS bad FROM public.chit_monthly_records x WHERE x.chit_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.chit_funds p WHERE p.user_id=x.user_id AND p.sync_id=x.chit_sync_id)
UNION ALL
SELECT 'chit_monthly_records.account_sync_id' AS ref, count(*) AS bad FROM public.chit_monthly_records x WHERE x.account_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.accounts p WHERE p.user_id=x.user_id AND p.sync_id=x.account_sync_id)
UNION ALL
SELECT 'emi_fees.emi_sync_id' AS ref, count(*) AS bad FROM public.emi_fees x WHERE x.emi_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.emi_records p WHERE p.user_id=x.user_id AND p.sync_id=x.emi_sync_id)
UNION ALL
SELECT 'emi_payments.emi_sync_id' AS ref, count(*) AS bad FROM public.emi_payments x WHERE x.emi_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.emi_records p WHERE p.user_id=x.user_id AND p.sync_id=x.emi_sync_id)
UNION ALL
SELECT 'emi_payments.account_sync_id' AS ref, count(*) AS bad FROM public.emi_payments x WHERE x.account_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.accounts p WHERE p.user_id=x.user_id AND p.sync_id=x.account_sync_id)
UNION ALL
SELECT 'emi_payments.transaction_sync_id' AS ref, count(*) AS bad FROM public.emi_payments x WHERE x.transaction_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.transactions p WHERE p.user_id=x.user_id AND p.sync_id=x.transaction_sync_id)
UNION ALL
SELECT 'expense_book_sections.book_sync_id' AS ref, count(*) AS bad FROM public.expense_book_sections x WHERE x.book_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.expense_books p WHERE p.user_id=x.user_id AND p.sync_id=x.book_sync_id)
UNION ALL
SELECT 'bill_group_members.group_sync_id' AS ref, count(*) AS bad FROM public.bill_group_members x WHERE x.group_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.bill_groups p WHERE p.user_id=x.user_id AND p.sync_id=x.group_sync_id)
UNION ALL
SELECT 'salary_rule_items.rule_set_sync_id' AS ref, count(*) AS bad FROM public.salary_rule_items x WHERE x.rule_set_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.salary_rule_sets p WHERE p.user_id=x.user_id AND p.sync_id=x.rule_set_sync_id)
UNION ALL
SELECT 'recharge_meta.expense_sync_id' AS ref, count(*) AS bad FROM public.recharge_meta x WHERE x.expense_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.transactions p WHERE p.user_id=x.user_id AND p.sync_id=x.expense_sync_id)
UNION ALL
SELECT 'upcoming_bills.account_sync_id' AS ref, count(*) AS bad FROM public.upcoming_bills x WHERE x.account_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.accounts p WHERE p.user_id=x.user_id AND p.sync_id=x.account_sync_id)
UNION ALL
SELECT 'upcoming_bills.transaction_sync_id' AS ref, count(*) AS bad FROM public.upcoming_bills x WHERE x.transaction_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.transactions p WHERE p.user_id=x.user_id AND p.sync_id=x.transaction_sync_id)
UNION ALL
SELECT 'scheduled_expenses.category_sync_id' AS ref, count(*) AS bad FROM public.scheduled_expenses x WHERE x.category_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.categories p WHERE p.user_id=x.user_id AND p.sync_id=x.category_sync_id)
UNION ALL
SELECT 'scheduled_expenses.subcategory_sync_id' AS ref, count(*) AS bad FROM public.scheduled_expenses x WHERE x.subcategory_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.category_subcategories p WHERE p.user_id=x.user_id AND p.sync_id=x.subcategory_sync_id)
UNION ALL
SELECT 'scheduled_expenses.account_sync_id' AS ref, count(*) AS bad FROM public.scheduled_expenses x WHERE x.account_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.accounts p WHERE p.user_id=x.user_id AND p.sync_id=x.account_sync_id)
UNION ALL
SELECT 'scheduled_expense_log.scheduled_expense_sync_id' AS ref, count(*) AS bad FROM public.scheduled_expense_log x WHERE x.scheduled_expense_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.scheduled_expenses p WHERE p.user_id=x.user_id AND p.sync_id=x.scheduled_expense_sync_id)
UNION ALL
SELECT 'scheduled_expense_log.transaction_sync_id' AS ref, count(*) AS bad FROM public.scheduled_expense_log x WHERE x.transaction_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.transactions p WHERE p.user_id=x.user_id AND p.sync_id=x.transaction_sync_id)
UNION ALL
SELECT 'bill_expenses.group_sync_id' AS ref, count(*) AS bad FROM public.bill_expenses x WHERE x.group_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.bill_groups p WHERE p.user_id=x.user_id AND p.sync_id=x.group_sync_id)
UNION ALL
SELECT 'bill_expenses.paid_by_member_sync_id' AS ref, count(*) AS bad FROM public.bill_expenses x WHERE x.paid_by_member_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.bill_group_members p WHERE p.user_id=x.user_id AND p.sync_id=x.paid_by_member_sync_id)
UNION ALL
SELECT 'savings_contributions.goal_sync_id' AS ref, count(*) AS bad FROM public.savings_contributions x WHERE x.goal_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.savings_goals p WHERE p.user_id=x.user_id AND p.sync_id=x.goal_sync_id)
UNION ALL
SELECT 'sinking_fund_contributions.fund_sync_id' AS ref, count(*) AS bad FROM public.sinking_fund_contributions x WHERE x.fund_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.sinking_funds p WHERE p.user_id=x.user_id AND p.sync_id=x.fund_sync_id)
UNION ALL
SELECT 'sinking_fund_contributions.account_sync_id' AS ref, count(*) AS bad FROM public.sinking_fund_contributions x WHERE x.account_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.accounts p WHERE p.user_id=x.user_id AND p.sync_id=x.account_sync_id)
UNION ALL
SELECT 'sinking_fund_contributions.transaction_sync_id' AS ref, count(*) AS bad FROM public.sinking_fund_contributions x WHERE x.transaction_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.transactions p WHERE p.user_id=x.user_id AND p.sync_id=x.transaction_sync_id)
UNION ALL
SELECT 'tax_deductions.linked_transaction_sync_id' AS ref, count(*) AS bad FROM public.tax_deductions x WHERE x.linked_transaction_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.transactions p WHERE p.user_id=x.user_id AND p.sync_id=x.linked_transaction_sync_id)
UNION ALL
SELECT 'investment_transactions.investment_sync_id' AS ref, count(*) AS bad FROM public.investment_transactions x WHERE x.investment_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.investments p WHERE p.user_id=x.user_id AND p.sync_id=x.investment_sync_id)
UNION ALL
SELECT 'investment_transactions.account_sync_id' AS ref, count(*) AS bad FROM public.investment_transactions x WHERE x.account_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.accounts p WHERE p.user_id=x.user_id AND p.sync_id=x.account_sync_id)
UNION ALL
SELECT 'investment_transactions.transaction_sync_id' AS ref, count(*) AS bad FROM public.investment_transactions x WHERE x.transaction_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.transactions p WHERE p.user_id=x.user_id AND p.sync_id=x.transaction_sync_id)
UNION ALL
SELECT 'investment_transactions.tax_deduction_sync_id' AS ref, count(*) AS bad FROM public.investment_transactions x WHERE x.tax_deduction_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.tax_deductions p WHERE p.user_id=x.user_id AND p.sync_id=x.tax_deduction_sync_id)
UNION ALL
SELECT 'sip_plans.investment_sync_id' AS ref, count(*) AS bad FROM public.sip_plans x WHERE x.investment_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.investments p WHERE p.user_id=x.user_id AND p.sync_id=x.investment_sync_id)
UNION ALL
SELECT 'sip_plans.account_sync_id' AS ref, count(*) AS bad FROM public.sip_plans x WHERE x.account_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.accounts p WHERE p.user_id=x.user_id AND p.sync_id=x.account_sync_id)
UNION ALL
SELECT 'salary_rule_runs.rule_set_sync_id' AS ref, count(*) AS bad FROM public.salary_rule_runs x WHERE x.rule_set_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.salary_rule_sets p WHERE p.user_id=x.user_id AND p.sync_id=x.rule_set_sync_id)
UNION ALL
SELECT 'salary_cycles.income_transaction_sync_id' AS ref, count(*) AS bad FROM public.salary_cycles x WHERE x.income_transaction_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.transactions p WHERE p.user_id=x.user_id AND p.sync_id=x.income_transaction_sync_id)
UNION ALL
SELECT 'salary_cycles.rule_set_sync_id' AS ref, count(*) AS bad FROM public.salary_cycles x WHERE x.rule_set_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.salary_rule_sets p WHERE p.user_id=x.user_id AND p.sync_id=x.rule_set_sync_id)
UNION ALL
SELECT 'salary_cycles.run_sync_id' AS ref, count(*) AS bad FROM public.salary_cycles x WHERE x.run_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.salary_rule_runs p WHERE p.user_id=x.user_id AND p.sync_id=x.run_sync_id)
UNION ALL
SELECT 'expense_book_items.book_sync_id' AS ref, count(*) AS bad FROM public.expense_book_items x WHERE x.book_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.expense_books p WHERE p.user_id=x.user_id AND p.sync_id=x.book_sync_id)
UNION ALL
SELECT 'expense_book_items.income_source_sync_id' AS ref, count(*) AS bad FROM public.expense_book_items x WHERE x.income_source_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.income_sources p WHERE p.user_id=x.user_id AND p.sync_id=x.income_source_sync_id)
UNION ALL
SELECT 'expense_book_items.transaction_sync_id' AS ref, count(*) AS bad FROM public.expense_book_items x WHERE x.transaction_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.transactions p WHERE p.user_id=x.user_id AND p.sync_id=x.transaction_sync_id)
UNION ALL
SELECT 'expense_book_items.account_sync_id' AS ref, count(*) AS bad FROM public.expense_book_items x WHERE x.account_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.accounts p WHERE p.user_id=x.user_id AND p.sync_id=x.account_sync_id)
UNION ALL
SELECT 'bill_expense_splits.expense_sync_id' AS ref, count(*) AS bad FROM public.bill_expense_splits x WHERE x.expense_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.bill_expenses p WHERE p.user_id=x.user_id AND p.sync_id=x.expense_sync_id)
UNION ALL
SELECT 'bill_expense_splits.member_sync_id' AS ref, count(*) AS bad FROM public.bill_expense_splits x WHERE x.member_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.bill_group_members p WHERE p.user_id=x.user_id AND p.sync_id=x.member_sync_id)
UNION ALL
SELECT 'bill_settlement_payments.group_sync_id' AS ref, count(*) AS bad FROM public.bill_settlement_payments x WHERE x.group_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.bill_groups p WHERE p.user_id=x.user_id AND p.sync_id=x.group_sync_id)
UNION ALL
SELECT 'bill_settlement_payments.from_member_sync_id' AS ref, count(*) AS bad FROM public.bill_settlement_payments x WHERE x.from_member_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.bill_group_members p WHERE p.user_id=x.user_id AND p.sync_id=x.from_member_sync_id)
UNION ALL
SELECT 'bill_settlement_payments.to_member_sync_id' AS ref, count(*) AS bad FROM public.bill_settlement_payments x WHERE x.to_member_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.bill_group_members p WHERE p.user_id=x.user_id AND p.sync_id=x.to_member_sync_id)
UNION ALL
SELECT 'salary_rule_run_items.run_sync_id' AS ref, count(*) AS bad FROM public.salary_rule_run_items x WHERE x.run_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.salary_rule_runs p WHERE p.user_id=x.user_id AND p.sync_id=x.run_sync_id)
UNION ALL
SELECT 'salary_rule_run_items.rule_item_sync_id' AS ref, count(*) AS bad FROM public.salary_rule_run_items x WHERE x.rule_item_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.salary_rule_items p WHERE p.user_id=x.user_id AND p.sync_id=x.rule_item_sync_id)
UNION ALL
SELECT 'salary_rule_run_items.transaction_sync_id' AS ref, count(*) AS bad FROM public.salary_rule_run_items x WHERE x.transaction_sync_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.transactions p WHERE p.user_id=x.user_id AND p.sync_id=x.transaction_sync_id)
ORDER BY bad DESC;

-- What format do the list-like TEXT columns really use?
SELECT 'expense_books.members' col, members sample FROM public.expense_books WHERE members IS NOT NULL AND members<>'' LIMIT 5;
SELECT 'expense_book_items.split_among' col, split_among sample FROM public.expense_book_items WHERE split_among IS NOT NULL AND split_among<>'' LIMIT 5;
SELECT 'expense_book_items.paid_by' col, paid_by sample FROM public.expense_book_items WHERE paid_by IS NOT NULL AND paid_by<>'' LIMIT 5;
SELECT 'scheduled_expenses.days_of_week' col, days_of_week sample FROM public.scheduled_expenses WHERE days_of_week IS NOT NULL AND days_of_week<>'' LIMIT 5;
SELECT 'bill_expenses.multi_payer' col, multi_payer sample FROM public.bill_expenses WHERE multi_payer IS NOT NULL AND multi_payer<>'' LIMIT 5;

-- Date formats actually stored
SELECT 'transactions.date' col, regexp_replace(date,'[0-9]','9','g') shape, count(*) FROM public.transactions GROUP BY 2 ORDER BY 3 DESC;
-- Duplicates hidden by NULLs in "unique" indexes
SELECT user_id,name,count(*) FROM public.accounts WHERE deleted_at_ms IS NULL AND is_system IS NULL GROUP BY 1,2 HAVING count(*)>1;
-- Stored totals that drifted from their ledger
SELECT g.sync_id, g.current_amount, coalesce(sum(c.amount),0) ledger FROM public.savings_goals g
 LEFT JOIN public.savings_contributions c ON c.user_id=g.user_id AND c.goal_sync_id=g.sync_id AND c.deleted_at_ms IS NULL
 WHERE g.deleted_at_ms IS NULL GROUP BY g.sync_id HAVING abs(coalesce(g.current_amount,0)-coalesce(sum(c.amount),0))>0.01;
SELECT f.sync_id, f.current_saved, coalesce(sum(c.amount),0) ledger FROM public.sinking_funds f
 LEFT JOIN public.sinking_fund_contributions c ON c.user_id=f.user_id AND c.fund_sync_id=f.sync_id AND c.deleted_at_ms IS NULL
 WHERE f.deleted_at_ms IS NULL GROUP BY f.sync_id HAVING abs(coalesce(f.current_saved,0)-coalesce(sum(c.amount),0))>0.01;
-- Where is time really going? (pg_stat_statements is usually on in Supabase)
SELECT calls, round(mean_exec_time::numeric,1) mean_ms, round(total_exec_time::numeric) total_ms, left(query,200)
  FROM pg_stat_statements ORDER BY total_exec_time DESC LIMIT 20;
