/**
 * Single Source of Truth for Gastos Cloud Sync.
 * Lists all 49 user-data SQLite tables + user_settings (50 synced tables total)
 * ordered strictly in a 4-layer DAG (Layer 0 -> Layer 3) so FK mapping never fails.
 *
 * Excluded local-only caches: amfi_nav_cache, daily_report_cache.
 */

export type SyncLayer = 0 | 1 | 2 | 3;
export type SqlColumnType = 'text' | 'int' | 'bigint' | 'real';

export interface ForeignKeySpec {
  localCol: string;
  remoteCol: string;
  refTable: string;
  pass2?: boolean; // Nullable circular FK patched after all layers sync
}

export interface PolymorphicFkSpec {
  typeCol: string;
  localIdCol: string;
  remoteIdCol: string;
  map: Record<string, string>; // e.g. { account: 'accounts', savings_goal: 'savings_goals' }
}

export interface JsonIdArraySpec {
  localCol: string;
  remoteCol: string;
  refTable: string;
}

export interface TableSyncSpec {
  name: string;
  layer: SyncLayer;
  pkCol: string;
  columns: Record<string, SqlColumnType>; // Non-FK, non-sync scalar columns
  foreignKeys: ForeignKeySpec[];
  polymorphicFks?: PolymorphicFkSpec[];
  jsonIdArrayCols?: JsonIdArraySpec[];
  naturalUniqueKeys?: string[][]; // e.g. [['name']] or [['category', 'month']]
  requiredFkCols?: string[]; // Local NOT NULL FK / polymorphic FK cols (skip orphaned remote rows)
  requiredDefaults?: Record<string, string | number>; // SQLite NOT NULL DEFAULT fallbacks if remote sends null
  singleton?: boolean;
  isVirtualSettings?: boolean; // user_settings lives in AsyncStorage / Supabase JSONB
}

export const LOCAL_ONLY_TABLES = ['amfi_nav_cache', 'daily_report_cache'] as const;

export const TABLE_REGISTRY: TableSyncSpec[] = [
  // ════════════════════════════════════════════════════════════════
  // LAYER 0 — Roots & Singletons (no FK dependencies on other tables)
  // ════════════════════════════════════════════════════════════════
  {
    name: 'accounts',
    layer: 0,
    pkCol: 'id',
    columns: {
      name: 'text',
      balance: 'real',
      type: 'text',
      purpose: 'text',
      exclude_from_main_balance: 'int',
      target_amount: 'real',
      is_system: 'int',
    },
    foreignKeys: [],
    naturalUniqueKeys: [['name', 'is_system']],
  },
  {
    name: 'categories',
    layer: 0,
    pkCol: 'id',
    columns: {
      name: 'text',
      is_recurring: 'int',
      default_validity: 'int',
      sort_order: 'int',
      bucket_type: 'text',
    },
    foreignKeys: [],
    naturalUniqueKeys: [['name']],
  },
  {
    name: 'income_sources',
    layer: 0,
    pkCol: 'id',
    columns: {
      name: 'text',
      icon: 'text',
    },
    foreignKeys: [],
    naturalUniqueKeys: [['name']],
  },
  {
    name: 'debt_records',
    layer: 0,
    pkCol: 'id',
    columns: {
      name: 'text',
      description: 'text',
      principal: 'real',
      interest_rate: 'real',
      interest_type: 'text',
      repayment_freq: 'text',
      custom_freq_days: 'int',
      start_date: 'text',
      expected_end_date: 'text',
      status: 'text',
      direction: 'text',
      created_at: 'text',
      updated_at: 'text',
    },
    foreignKeys: [],
  },
  {
    name: 'debts',
    layer: 0,
    pkCol: 'id',
    columns: {
      name: 'text',
      type: 'text',
      amount: 'real',
      notes: 'text',
      created_at: 'bigint',
      last_updated: 'bigint',
    },
    foreignKeys: [],
  },
  {
    name: 'chit_funds',
    layer: 0,
    pkCol: 'id',
    columns: {
      name: 'text',
      total_members: 'int',
      monthly_amount: 'real',
      total_pot: 'real',
      duration_months: 'int',
      start_date: 'text',
      foreman_commission: 'real',
      status: 'text',
      my_turn_month: 'int',
      notes: 'text',
      created_at: 'text',
    },
    foreignKeys: [],
  },
  {
    name: 'emi_records',
    layer: 0,
    pkCol: 'id',
    columns: {
      name: 'text',
      lender_name: 'text',
      principal: 'real',
      total_amount: 'real',
      emi_amount: 'real',
      interest_rate: 'real',
      tenure_months: 'int',
      start_date: 'text',
      due_day: 'int',
      is_autopay: 'int',
      status: 'text',
      category: 'text',
      notes: 'text',
      created_at: 'text',
      updated_at: 'text',
      processing_fee: 'real',
      documentation_fee: 'real',
      prepayment_penalty_pct: 'real',
      late_fee_per_month: 'real',
      total_one_time_fees: 'real',
      effective_apr: 'real',
      foreclosure_penalty_pct: 'real',
      tax_section: 'text',
      is_floating_rate: 'int',
    },
    foreignKeys: [
      { localCol: 'autopay_account_id', remoteCol: 'autopay_account_sync_id', refTable: 'accounts' },
    ],
  },
  {
    name: 'expense_books',
    layer: 0,
    pkCol: 'id',
    columns: {
      name: 'text',
      description: 'text',
      budget: 'real',
      created_at: 'bigint',
      last_updated: 'bigint',
      status: 'text',
      published_at: 'text',
      total_amount: 'real',
      currency: 'text',
      cover_emoji: 'text',
      color: 'text',
      is_collaborative: 'int',
      members: 'text',
    },
    foreignKeys: [],
  },
  {
    name: 'bill_groups',
    layer: 0,
    pkCol: 'id',
    columns: {
      name: 'text',
      description: 'text',
      created_at: 'bigint',
      last_updated: 'bigint',
      is_archived: 'int',
      emoji: 'text',
    },
    foreignKeys: [],
  },
  {
    name: 'savings_goals',
    layer: 0,
    pkCol: 'id',
    columns: {
      name: 'text',
      target_amount: 'real',
      current_amount: 'real',
      deadline: 'text',
      icon: 'text',
      color: 'text',
      created_at: 'bigint',
      last_updated: 'bigint',
      is_completed: 'int',
    },
    foreignKeys: [
      { localCol: 'linked_account_id', remoteCol: 'linked_account_sync_id', refTable: 'accounts' },
    ],
  },
  {
    name: 'sinking_funds',
    layer: 0,
    pkCol: 'id',
    columns: {
      name: 'text',
      target_amount: 'real',
      target_date: 'text',
      start_date: 'text',
      monthly_contribution: 'real',
      current_saved: 'real',
      status: 'text',
      is_recurring_annual: 'int',
      notes: 'text',
      created_at: 'text',
      updated_at: 'text',
    },
    foreignKeys: [
      { localCol: 'category_id', remoteCol: 'category_sync_id', refTable: 'categories' },
      { localCol: 'linked_account_id', remoteCol: 'linked_account_sync_id', refTable: 'accounts' },
    ],
  },
  {
    name: 'investments',
    layer: 0,
    pkCol: 'id',
    columns: {
      name: 'text',
      type: 'text',
      asset_class: 'text',
      symbol_or_code: 'text',
      isin: 'text',
      scheme_category: 'text',
      folio_number: 'text',
      total_units: 'real',
      avg_buy_price: 'real',
      invested_amount: 'real',
      current_price: 'real',
      current_value: 'real',
      interest_rate: 'real',
      compounding_freq: 'text',
      monthly_installment: 'real',
      start_date: 'text',
      maturity_date: 'text',
      last_nav_date: 'text',
      tax_section: 'text',
      notes: 'text',
      is_archived: 'int',
      created_at: 'bigint',
      updated_at: 'bigint',
    },
    foreignKeys: [
      { localCol: 'account_id', remoteCol: 'account_sync_id', refTable: 'accounts' },
    ],
  },
  {
    name: 'tax_profile',
    layer: 0,
    pkCol: 'id',
    columns: {
      financial_year: 'text',
      annual_income: 'real',
      is_salaried: 'int',
      tax_regime: 'text',
      age_category: 'text',
      hra_received: 'real',
      rent_paid: 'real',
      is_metro_city: 'int',
      basic_salary: 'real',
      created_at: 'text',
      updated_at: 'text',
    },
    foreignKeys: [],
    naturalUniqueKeys: [['financial_year']],
  },
  {
    name: 'salary_profile',
    layer: 0,
    pkCol: 'id',
    columns: {
      monthly_salary: 'real',
      salary_day: 'int',
      auto_detect_enabled: 'int',
      min_salary_amount: 'real',
      last_known_salary: 'real',
      is_setup_complete: 'int',
      created_at: 'bigint',
      updated_at: 'bigint',
    },
    foreignKeys: [
      { localCol: 'primary_account_id', remoteCol: 'primary_account_sync_id', refTable: 'accounts' },
    ],
    jsonIdArrayCols: [
      { localCol: 'income_source_ids', remoteCol: 'income_source_sync_ids', refTable: 'income_sources' },
    ],
    singleton: true,
  },
  {
    name: 'salary_rule_sets',
    layer: 0,
    pkCol: 'id',
    columns: {
      name: 'text',
      template_key: 'text',
      is_active: 'int',
      income_basis: 'text',
      manual_income: 'real',
      trigger_min_amount: 'real',
      created_at: 'bigint',
      updated_at: 'bigint',
    },
    foreignKeys: [],
    jsonIdArrayCols: [
      { localCol: 'income_category_ids', remoteCol: 'income_category_sync_ids', refTable: 'income_sources' },
    ],
  },
  {
    name: 'onboarding_state',
    layer: 0,
    pkCol: 'id',
    columns: {
      user_name: 'text',
      certificate_generated: 'int',
      certificate_number: 'text',
      created_at: 'text',
      updated_at: 'text',
    },
    foreignKeys: [],
    singleton: true,
  },
  {
    name: 'growth_events',
    layer: 0,
    pkCol: 'id',
    columns: {
      event_type: 'text',
      fired_at: 'text',
      metadata: 'text',
    },
    foreignKeys: [],
  },
  {
    name: 'data_deletion_log',
    layer: 0,
    pkCol: 'id',
    columns: {
      start_date: 'text',
      end_date: 'text',
      records_deleted: 'int',
      deleted_at: 'text',
    },
    foreignKeys: [],
  },
  {
    name: 'investment_valuations',
    layer: 0,
    pkCol: 'id',
    columns: {
      date: 'text',
      total_invested: 'real',
      total_value: 'real',
      created_at: 'bigint',
    },
    foreignKeys: [],
    naturalUniqueKeys: [['date']],
  },
  {
    name: 'user_settings',
    layer: 0,
    pkCol: 'key',
    columns: {
      key: 'text',
      value_json: 'text',
    },
    foreignKeys: [],
    naturalUniqueKeys: [['key']],
    isVirtualSettings: true,
  },

  // ════════════════════════════════════════════════════════════════
  // LAYER 1 — Direct Children of Layer 0
  // ════════════════════════════════════════════════════════════════
  {
    name: 'category_subcategories',
    layer: 1,
    pkCol: 'id',
    columns: {
      name: 'text',
      is_recurring: 'int',
      default_validity: 'int',
      bucket_type: 'text',
    },
    foreignKeys: [
      { localCol: 'category_id', remoteCol: 'category_sync_id', refTable: 'categories' },
    ],
    requiredFkCols: ['category_id'],
    naturalUniqueKeys: [['category_sync_id', 'name']],
  },
  {
    name: 'income_source_subcategories',
    layer: 1,
    pkCol: 'id',
    columns: {
      name: 'text',
    },
    foreignKeys: [
      { localCol: 'income_source_id', remoteCol: 'income_source_sync_id', refTable: 'income_sources' },
    ],
    requiredFkCols: ['income_source_id'],
    naturalUniqueKeys: [['income_source_sync_id', 'name']],
  },
  {
    name: 'category_budgets',
    layer: 1,
    pkCol: 'id',
    columns: {
      category: 'text',
      amount: 'real',
      month: 'text',
      created_at: 'bigint',
    },
    foreignKeys: [],
    naturalUniqueKeys: [['category', 'month']],
  },
  {
    name: 'transactions',
    layer: 1,
    pkCol: 'id',
    columns: {
      amount: 'real',
      category: 'text',
      subcategory: 'text',
      date: 'text',
      description: 'text',
      created_at: 'bigint',
      source: 'text',
      type: 'text',
      bucket_override: 'text',
    },
    foreignKeys: [
      { localCol: 'account_id', remoteCol: 'account_sync_id', refTable: 'accounts' },
      { localCol: 'expense_book_id', remoteCol: 'expense_book_sync_id', refTable: 'expense_books' },
      { localCol: 'investment_id', remoteCol: 'investment_sync_id', refTable: 'investments' },
    ],
    requiredFkCols: ['account_id'],
  },
  {
    name: 'debt_history',
    layer: 1,
    pkCol: 'id',
    columns: {
      change_amount: 'real',
      action: 'text',
      notes: 'text',
      date: 'bigint',
    },
    foreignKeys: [
      { localCol: 'debt_id', remoteCol: 'debt_sync_id', refTable: 'debts' },
    ],
    requiredFkCols: ['debt_id'],
  },
  {
    name: 'debt_repayments',
    layer: 1,
    pkCol: 'id',
    columns: {
      amount: 'real',
      payment_date: 'text',
      payment_type: 'text',
      note: 'text',
      created_at: 'text',
    },
    foreignKeys: [
      { localCol: 'debt_id', remoteCol: 'debt_sync_id', refTable: 'debt_records' },
      { localCol: 'account_id', remoteCol: 'account_sync_id', refTable: 'accounts' },
    ],
    requiredFkCols: ['debt_id'],
  },
  {
    name: 'chit_members',
    layer: 1,
    pkCol: 'id',
    columns: {
      member_name: 'text',
      member_turn_month: 'int',
      notes: 'text',
    },
    foreignKeys: [
      { localCol: 'chit_id', remoteCol: 'chit_sync_id', refTable: 'chit_funds' },
    ],
    requiredFkCols: ['chit_id'],
  },
  {
    name: 'chit_monthly_records',
    layer: 1,
    pkCol: 'id',
    columns: {
      month_number: 'int',
      month_date: 'text',
      amount_paid: 'real',
      payment_date: 'text',
      payment_status: 'text',
      winner_name: 'text',
      winner_is_me: 'int',
      bid_amount: 'real',
      pot_amount: 'real',
      commission_deducted: 'real',
      net_received: 'real',
      dividend_received: 'real',
      notes: 'text',
      created_at: 'text',
    },
    foreignKeys: [
      { localCol: 'chit_id', remoteCol: 'chit_sync_id', refTable: 'chit_funds' },
      { localCol: 'account_id', remoteCol: 'account_sync_id', refTable: 'accounts' },
    ],
    requiredFkCols: ['chit_id'],
  },
  {
    name: 'emi_fees',
    layer: 1,
    pkCol: 'id',
    columns: {
      fee_name: 'text',
      fee_type: 'text',
      amount: 'real',
      frequency: 'text',
      applies_from_month: 'int',
      applies_to_month: 'int',
      notes: 'text',
      created_at: 'text',
    },
    foreignKeys: [
      { localCol: 'emi_id', remoteCol: 'emi_sync_id', refTable: 'emi_records' },
    ],
    requiredFkCols: ['emi_id'],
  },
  {
    name: 'emi_payments',
    layer: 1,
    pkCol: 'id',
    columns: {
      month_number: 'int',
      due_date: 'text',
      paid_date: 'text',
      amount_paid: 'real',
      principal_component: 'real',
      interest_component: 'real',
      outstanding_balance: 'real',
      payment_status: 'text',
      payment_mode: 'text',
      notes: 'text',
      created_at: 'text',
      fees_component: 'real',
    },
    foreignKeys: [
      { localCol: 'emi_id', remoteCol: 'emi_sync_id', refTable: 'emi_records' },
      { localCol: 'account_id', remoteCol: 'account_sync_id', refTable: 'accounts' },
      { localCol: 'transaction_id', remoteCol: 'transaction_sync_id', refTable: 'transactions', pass2: true },
    ],
    requiredFkCols: ['emi_id'],
  },
  {
    name: 'expense_book_sections',
    layer: 1,
    pkCol: 'id',
    columns: {
      name: 'text',
      color: 'text',
      icon: 'text',
      order_index: 'int',
      created_at: 'text',
    },
    foreignKeys: [
      { localCol: 'book_id', remoteCol: 'book_sync_id', refTable: 'expense_books' },
    ],
    requiredFkCols: ['book_id'],
  },
  {
    name: 'bill_group_members',
    layer: 1,
    pkCol: 'id',
    columns: {
      name: 'text',
      created_at: 'bigint',
      upi_id: 'text',
    },
    foreignKeys: [
      { localCol: 'group_id', remoteCol: 'group_sync_id', refTable: 'bill_groups' },
    ],
    requiredFkCols: ['group_id'],
  },
  {
    name: 'salary_rule_items',
    layer: 1,
    pkCol: 'id',
    columns: {
      bucket_type: 'text',
      label: 'text',
      mode: 'text',
      value: 'real',
      dest_type: 'text',
      order_index: 'int',
      is_daily_allowance: 'int',
    },
    foreignKeys: [
      { localCol: 'rule_set_id', remoteCol: 'rule_set_sync_id', refTable: 'salary_rule_sets' },
    ],
    requiredFkCols: ['rule_set_id'],
    requiredDefaults: { is_daily_allowance: 0 },
    polymorphicFks: [
      {
        typeCol: 'dest_type',
        localIdCol: 'dest_id',
        remoteIdCol: 'dest_sync_id',
        map: {
          account: 'accounts',
          savings_goal: 'savings_goals',
          sinking_fund: 'sinking_funds',
          investment: 'investments',
        },
      },
    ],
  },

  // ════════════════════════════════════════════════════════════════
  // LAYER 2 — Cross-References & Ledgers
  // ════════════════════════════════════════════════════════════════
  {
    name: 'recharge_meta',
    layer: 2,
    pkCol: 'id',
    columns: {
      validity_days: 'int',
      expiry_date: 'text',
      reminder_date: 'text',
      notification_id: 'text',
    },
    foreignKeys: [
      { localCol: 'expense_id', remoteCol: 'expense_sync_id', refTable: 'transactions' },
    ],
    requiredFkCols: ['expense_id'],
  },
  {
    name: 'upcoming_bills',
    layer: 2,
    pkCol: 'id',
    columns: {
      name: 'text',
      amount: 'real',
      category: 'text',
      due_date: 'text',
      recurrence: 'text',
      status: 'text',
      notes: 'text',
      icon: 'text',
      color: 'text',
      paid_date: 'text',
      created_at: 'text',
      updated_at: 'text',
    },
    foreignKeys: [
      { localCol: 'account_id', remoteCol: 'account_sync_id', refTable: 'accounts' },
      { localCol: 'transaction_id', remoteCol: 'transaction_sync_id', refTable: 'transactions' },
    ],
  },
  {
    name: 'scheduled_expenses',
    layer: 2,
    pkCol: 'id',
    columns: {
      name: 'text',
      amount: 'real',
      description: 'text',
      days_of_week: 'text',
      scheduled_time: 'text',
      auto_create: 'int',
      is_active: 'int',
      status: 'text',
      last_created_date: 'text',
      last_notified_date: 'text',
      created_at: 'text',
      updated_at: 'text',
    },
    foreignKeys: [
      { localCol: 'category_id', remoteCol: 'category_sync_id', refTable: 'categories' },
      { localCol: 'subcategory_id', remoteCol: 'subcategory_sync_id', refTable: 'category_subcategories' },
      { localCol: 'account_id', remoteCol: 'account_sync_id', refTable: 'accounts' },
    ],
    requiredFkCols: ['category_id', 'account_id'],
  },
  {
    name: 'bill_expenses',
    layer: 2,
    pkCol: 'id',
    columns: {
      title: 'text',
      amount: 'real',
      date: 'bigint',
      notes: 'text',
      created_at: 'bigint',
      category: 'text',
      split_mode: 'text',
      multi_payer: 'text',
    },
    foreignKeys: [
      { localCol: 'group_id', remoteCol: 'group_sync_id', refTable: 'bill_groups' },
      { localCol: 'paid_by_member_id', remoteCol: 'paid_by_member_sync_id', refTable: 'bill_group_members' },
    ],
    requiredFkCols: ['group_id', 'paid_by_member_id'],
  },
  {
    name: 'savings_contributions',
    layer: 2,
    pkCol: 'id',
    columns: {
      amount: 'real',
      date: 'text',
      notes: 'text',
      auto_detected: 'int',
      created_at: 'bigint',
    },
    foreignKeys: [
      { localCol: 'goal_id', remoteCol: 'goal_sync_id', refTable: 'savings_goals' },
    ],
    requiredFkCols: ['goal_id'],
  },
  {
    name: 'sinking_fund_contributions',
    layer: 2,
    pkCol: 'id',
    columns: {
      amount: 'real',
      contribution_date: 'text',
      notes: 'text',
      created_at: 'text',
    },
    foreignKeys: [
      { localCol: 'fund_id', remoteCol: 'fund_sync_id', refTable: 'sinking_funds' },
      { localCol: 'account_id', remoteCol: 'account_sync_id', refTable: 'accounts' },
      { localCol: 'transaction_id', remoteCol: 'transaction_sync_id', refTable: 'transactions' },
    ],
    requiredFkCols: ['fund_id'],
  },
  {
    name: 'tax_deductions',
    layer: 2,
    pkCol: 'id',
    columns: {
      financial_year: 'text',
      section: 'text',
      instrument_type: 'text',
      amount: 'real',
      date_invested: 'text',
      notes: 'text',
      created_at: 'text',
    },
    foreignKeys: [
      { localCol: 'linked_transaction_id', remoteCol: 'linked_transaction_sync_id', refTable: 'transactions' },
    ],
  },
  {
    name: 'investment_transactions',
    layer: 2,
    pkCol: 'id',
    columns: {
      type: 'text',
      units: 'real',
      price_per_unit: 'real',
      amount: 'real',
      fees: 'real',
      date: 'text',
      status: 'text',
      realized_gain: 'real',
      notes: 'text',
      created_at: 'bigint',
    },
    foreignKeys: [
      { localCol: 'investment_id', remoteCol: 'investment_sync_id', refTable: 'investments' },
      { localCol: 'account_id', remoteCol: 'account_sync_id', refTable: 'accounts' },
      { localCol: 'transaction_id', remoteCol: 'transaction_sync_id', refTable: 'transactions' },
      { localCol: 'paired_tx_id', remoteCol: 'paired_tx_sync_id', refTable: 'transactions' },
      { localCol: 'tax_deduction_id', remoteCol: 'tax_deduction_sync_id', refTable: 'tax_deductions', pass2: true },
    ],
    requiredFkCols: ['investment_id'],
  },
  {
    name: 'sip_plans',
    layer: 2,
    pkCol: 'id',
    columns: {
      amount: 'real',
      frequency: 'text',
      day_of_month: 'int',
      start_date: 'text',
      end_date: 'text',
      step_up_percent: 'real',
      last_step_up_year: 'int',
      auto_mode: 'text',
      last_run_date: 'text',
      next_due_date: 'text',
      is_active: 'int',
      created_at: 'bigint',
      updated_at: 'bigint',
    },
    foreignKeys: [
      { localCol: 'investment_id', remoteCol: 'investment_sync_id', refTable: 'investments' },
      { localCol: 'account_id', remoteCol: 'account_sync_id', refTable: 'accounts' },
    ],
    requiredFkCols: ['investment_id'],
  },
  {
    name: 'salary_rule_runs',
    layer: 2,
    pkCol: 'id',
    columns: {
      cycle_start: 'text',
      cycle_end: 'text',
      income_amount: 'real',
      status: 'text',
      created_at: 'bigint',
    },
    foreignKeys: [
      { localCol: 'rule_set_id', remoteCol: 'rule_set_sync_id', refTable: 'salary_rule_sets' },
    ],
    requiredFkCols: ['rule_set_id'],
    naturalUniqueKeys: [['rule_set_sync_id', 'cycle_start']],
  },

  // ════════════════════════════════════════════════════════════════
  // LAYER 3 — Leaf Junction Tables & Cross-Layer Dependents
  // ════════════════════════════════════════════════════════════════
  {
    name: 'salary_cycles',
    layer: 3,
    pkCol: 'id',
    columns: {
      cycle_start: 'text',
      cycle_end: 'text',
      expected_salary: 'real',
      actual_salary: 'real',
      planned_allocation_json: 'text',
      actual_allocation_json: 'text',
      adherence_score: 'real',
      surplus_amount: 'real',
      surplus_swept: 'int',
      status: 'text',
      created_at: 'bigint',
      updated_at: 'bigint',
    },
    foreignKeys: [
      { localCol: 'income_transaction_id', remoteCol: 'income_transaction_sync_id', refTable: 'transactions' },
      { localCol: 'rule_set_id', remoteCol: 'rule_set_sync_id', refTable: 'salary_rule_sets' },
      { localCol: 'run_id', remoteCol: 'run_sync_id', refTable: 'salary_rule_runs' },
    ],
    naturalUniqueKeys: [['cycle_start']],
  },
  {
    name: 'scheduled_expense_log',
    layer: 3,
    pkCol: 'id',
    columns: {
      scheduled_date: 'text',
      scheduled_time: 'text',
      action: 'text',
      amount: 'real',
      notification_id: 'text',
      created_at: 'text',
    },
    foreignKeys: [
      { localCol: 'scheduled_expense_id', remoteCol: 'scheduled_expense_sync_id', refTable: 'scheduled_expenses' },
      { localCol: 'transaction_id', remoteCol: 'transaction_sync_id', refTable: 'transactions' },
    ],
    requiredFkCols: ['scheduled_expense_id'],
    naturalUniqueKeys: [['scheduled_expense_sync_id', 'scheduled_date', 'scheduled_time']],
  },
  {
    name: 'notification_schedules',
    layer: 3,
    pkCol: 'id',
    columns: {
      item_type: 'text',
      notification_id: 'text',
      trigger_type: 'text',
      scheduled_for: 'text',
      created_at: 'bigint',
    },
    foreignKeys: [],
    requiredFkCols: ['item_id'],
    polymorphicFks: [
      {
        typeCol: 'item_type',
        localIdCol: 'item_id',
        remoteIdCol: 'item_sync_id',
        map: {
          debt: 'debt_records',
          chit: 'chit_funds',
          goal: 'savings_goals',
          emi: 'emi_records',
          bill: 'upcoming_bills',
          scheduled: 'scheduled_expenses',
          sip: 'sip_plans',
          transaction: 'transactions',
          recharge: 'transactions',
        },
      },
    ],
  },
  {
    name: 'expense_book_items',
    layer: 3,
    pkCol: 'id',
    columns: {
      name: 'text',
      amount: 'real',
      notes: 'text',
      date: 'bigint',
      type: 'text',
      section_name: 'text',
      paid_by: 'text',
      split_among: 'text',
      is_published: 'int',
      photo_uri: 'text',
    },
    foreignKeys: [
      { localCol: 'book_id', remoteCol: 'book_sync_id', refTable: 'expense_books' },
      { localCol: 'income_source_id', remoteCol: 'income_source_sync_id', refTable: 'income_sources' },
      { localCol: 'transaction_id', remoteCol: 'transaction_sync_id', refTable: 'transactions' },
      { localCol: 'account_id', remoteCol: 'account_sync_id', refTable: 'accounts' },
    ],
    requiredFkCols: ['book_id'],
  },
  {
    name: 'bill_expense_splits',
    layer: 3,
    pkCol: 'id',
    columns: {
      amount: 'real',
      created_at: 'bigint',
    },
    foreignKeys: [
      { localCol: 'expense_id', remoteCol: 'expense_sync_id', refTable: 'bill_expenses' },
      { localCol: 'member_id', remoteCol: 'member_sync_id', refTable: 'bill_group_members' },
    ],
    requiredFkCols: ['expense_id', 'member_id'],
  },
  {
    name: 'bill_settlement_payments',
    layer: 3,
    pkCol: 'id',
    columns: {
      amount_paise: 'bigint',
      method: 'text',
      date: 'bigint',
      created_at: 'bigint',
    },
    foreignKeys: [
      { localCol: 'group_id', remoteCol: 'group_sync_id', refTable: 'bill_groups' },
      { localCol: 'from_member_id', remoteCol: 'from_member_sync_id', refTable: 'bill_group_members' },
      { localCol: 'to_member_id', remoteCol: 'to_member_sync_id', refTable: 'bill_group_members' },
    ],
    requiredFkCols: ['group_id', 'from_member_id', 'to_member_id'],
  },
  {
    name: 'salary_rule_run_items',
    layer: 3,
    pkCol: 'id',
    columns: {
      planned_amount: 'real',
      moved_amount: 'real',
    },
    foreignKeys: [
      { localCol: 'run_id', remoteCol: 'run_sync_id', refTable: 'salary_rule_runs' },
      { localCol: 'rule_item_id', remoteCol: 'rule_item_sync_id', refTable: 'salary_rule_items' },
      { localCol: 'transaction_id', remoteCol: 'transaction_sync_id', refTable: 'transactions' },
    ],
    requiredFkCols: ['run_id', 'rule_item_id'],
  },
];

export const SQLITE_SYNC_TABLES: TableSyncSpec[] = TABLE_REGISTRY.filter((t) => !t.isVirtualSettings);

export const TABLE_SPEC_MAP: Record<string, TableSyncSpec> = Object.fromEntries(
  TABLE_REGISTRY.map((t) => [t.name, t])
);

export const TABLES_BY_LAYER: TableSyncSpec[][] = [
  TABLE_REGISTRY.filter((t) => t.layer === 0),
  TABLE_REGISTRY.filter((t) => t.layer === 1),
  TABLE_REGISTRY.filter((t) => t.layer === 2),
  TABLE_REGISTRY.filter((t) => t.layer === 3),
];
