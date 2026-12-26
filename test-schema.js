const assert = require('assert');
const sqlite3 = require('sqlite3').verbose();

const db = new sqlite3.Database(':memory:');

const execAsync = (sql) =>
  new Promise((resolve, reject) => {
    db.exec(sql, (err) => {
      if (err) reject(err);
      else resolve();
    });
  });

const allAsync = (sql, params = []) =>
  new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });

const runAsync = (sql, params = []) =>
  new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve(this);
    });
  });

const EXPECTED_TABLES = [
  'accounts',
  'categories',
  'category_subcategories',
  'transactions',
  'category_budgets',
  'debts',
  'debt_history',
  'debt_records',
  'debt_repayments',
  'chit_funds',
  'chit_monthly_records',
  'chit_members',
  'emi_records',
  'emi_payments',
  'tax_profile',
  'tax_deductions',
  'sinking_funds',
  'sinking_fund_contributions',
  'scheduled_expenses',
  'scheduled_expense_log',
  'upcoming_bills',
  'investments',
  'investment_transactions',
  'sip_plans',
  'investment_valuations',
  'amfi_nav_cache',
  'salary_profile',
  'salary_rule_sets',
  'salary_rule_items',
  'salary_rule_runs',
  'salary_rule_run_items',
  'salary_cycles',
  'expense_books',
  'expense_book_sections',
  'expense_book_items',
  'bill_groups',
  'bill_group_members',
  'bill_expenses',
  'bill_expense_splits',
  'bill_settlement_payments',
  'savings_goals',
  'savings_contributions',
  'income_sources',
  'income_source_subcategories',
  'recharge_meta',
  'notification_schedules',
  'daily_report_cache',
  'data_deletion_log',
  'onboarding_state',
  'growth_events',
  'emi_fees',
];

const EXPECTED_INDEXES = [
  'idx_transactions_date',
  'idx_transactions_category',
  'idx_transactions_account_id',
  'idx_transactions_source',
  'idx_upcoming_bills_due_date',
  'idx_upcoming_bills_status',
  'idx_growth_events_type',
  'idx_eb_sections_book',
  'idx_eb_items_book',
  'idx_txn_expense_book',
  'idx_sched_log_unique',
  'idx_txn_type',
  'idx_bill_settlements_group',
  'idx_txn_date',
  'idx_txn_category',
  'idx_txn_account',
  'idx_txn_investment',
  'idx_emi_payments_emi',
  'idx_debt_rep_debt',
  'idx_chit_rec_chit',
  'idx_inv_tx_inv_date',
  'idx_sip_due',
  'idx_amfi_name',
  'idx_salary_cycle_dates',
  'idx_emi_fees_emi_id',
];

const EXPECTED_COLUMNS = {
  accounts: ['id', 'name', 'balance', 'type', 'purpose', 'exclude_from_main_balance', 'target_amount', 'is_system'],
  categories: ['id', 'name', 'is_recurring', 'default_validity', 'sort_order', 'bucket_type'],
  category_subcategories: ['id', 'category_id', 'name', 'is_recurring', 'default_validity', 'bucket_type'],
  transactions: ['id', 'amount', 'category', 'subcategory', 'account_id', 'date', 'description', 'created_at', 'source', 'expense_book_id', 'type', 'bucket_override', 'investment_id'],
  scheduled_expenses: ['id', 'name', 'amount', 'category_id', 'subcategory_id', 'account_id', 'description', 'days_of_week', 'scheduled_time', 'auto_create', 'is_active', 'status', 'last_created_date', 'last_notified_date'],
  expense_books: ['id', 'name', 'description', 'budget', 'created_at', 'last_updated', 'status', 'published_at', 'total_amount', 'currency', 'cover_emoji', 'color', 'is_collaborative', 'members'],
  expense_book_items: ['id', 'book_id', 'name', 'amount', 'notes', 'date', 'type', 'income_source_id', 'section_name', 'paid_by', 'split_among', 'transaction_id', 'account_id', 'is_published', 'photo_uri'],
  bill_groups: ['id', 'name', 'description', 'created_at', 'last_updated', 'is_archived', 'emoji'],
  bill_group_members: ['id', 'group_id', 'name', 'created_at', 'upi_id'],
  bill_expenses: ['id', 'group_id', 'title', 'amount', 'paid_by_member_id', 'date', 'notes', 'created_at', 'category', 'split_mode', 'multi_payer'],
  savings_goals: ['id', 'name', 'target_amount', 'current_amount', 'deadline', 'linked_account_id', 'icon', 'color', 'created_at', 'last_updated', 'is_completed'],
  savings_contributions: ['id', 'goal_id', 'amount', 'date', 'notes', 'auto_detected', 'created_at'],
  investments: ['id', 'name', 'type', 'asset_class', 'symbol_or_code', 'isin', 'scheme_category', 'folio_number', 'account_id', 'total_units', 'avg_buy_price', 'invested_amount', 'current_price', 'current_value', 'interest_rate', 'compounding_freq', 'monthly_installment', 'start_date', 'maturity_date', 'last_nav_date', 'tax_section', 'notes', 'is_archived', 'created_at', 'updated_at'],
  salary_cycles: ['id', 'cycle_start', 'cycle_end', 'expected_salary', 'actual_salary', 'income_transaction_id', 'rule_set_id', 'run_id', 'planned_allocation_json', 'actual_allocation_json', 'adherence_score', 'surplus_amount', 'surplus_swept', 'status', 'created_at', 'updated_at'],
  emi_records: ['id', 'name', 'lender_name', 'principal', 'total_amount', 'emi_amount', 'interest_rate', 'tenure_months', 'start_date', 'due_day', 'is_autopay', 'autopay_account_id', 'status', 'category', 'notes', 'processing_fee', 'documentation_fee', 'prepayment_penalty_pct', 'late_fee_per_month', 'total_one_time_fees', 'effective_apr', 'foreclosure_penalty_pct', 'tax_section', 'is_floating_rate'],
  emi_fees: ['id', 'emi_id', 'fee_name', 'fee_type', 'amount', 'frequency', 'applies_from_month', 'applies_to_month', 'notes', 'created_at'],
  emi_payments: ['id', 'emi_id', 'month_number', 'due_date', 'paid_date', 'amount_paid', 'principal_component', 'interest_component', 'outstanding_balance', 'fees_component', 'payment_status', 'payment_mode', 'account_id', 'transaction_id', 'notes', 'created_at'],
};

async function run() {
  try {
    await execAsync('PRAGMA foreign_keys = ON;');

    // Core + v1-v19 schema aligned with services/database.ts
    await execAsync(`
      CREATE TABLE IF NOT EXISTS accounts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        balance REAL NOT NULL,
        type TEXT NOT NULL,
        purpose TEXT NOT NULL DEFAULT 'general',
        exclude_from_main_balance INTEGER NOT NULL DEFAULT 0,
        target_amount REAL DEFAULT NULL,
        is_system INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS categories (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT UNIQUE NOT NULL,
        is_recurring INTEGER DEFAULT 0,
        default_validity INTEGER DEFAULT NULL,
        sort_order INTEGER DEFAULT NULL,
        bucket_type TEXT DEFAULT NULL
      );

      CREATE TABLE IF NOT EXISTS category_subcategories (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        category_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        is_recurring INTEGER DEFAULT 0,
        default_validity INTEGER DEFAULT NULL,
        bucket_type TEXT DEFAULT NULL,
        FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE,
        UNIQUE(category_id, name)
      );

      CREATE TABLE IF NOT EXISTS investments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        type TEXT NOT NULL,
        asset_class TEXT NOT NULL DEFAULT 'equity',
        symbol_or_code TEXT DEFAULT NULL,
        isin TEXT DEFAULT NULL,
        scheme_category TEXT DEFAULT NULL,
        folio_number TEXT DEFAULT NULL,
        account_id INTEGER DEFAULT NULL REFERENCES accounts(id) ON DELETE SET NULL,
        total_units REAL NOT NULL DEFAULT 0,
        avg_buy_price REAL NOT NULL DEFAULT 0,
        invested_amount REAL NOT NULL DEFAULT 0,
        current_price REAL NOT NULL DEFAULT 0,
        current_value REAL NOT NULL DEFAULT 0,
        interest_rate REAL DEFAULT NULL,
        compounding_freq TEXT DEFAULT 'quarterly',
        monthly_installment REAL DEFAULT NULL,
        start_date TEXT DEFAULT NULL,
        maturity_date TEXT DEFAULT NULL,
        last_nav_date TEXT DEFAULT NULL,
        tax_section TEXT DEFAULT NULL,
        notes TEXT DEFAULT NULL,
        is_archived INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS transactions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        amount REAL NOT NULL,
        category TEXT NOT NULL,
        subcategory TEXT NOT NULL,
        account_id INTEGER NOT NULL,
        date TEXT NOT NULL,
        description TEXT,
        created_at INTEGER NOT NULL,
        source TEXT DEFAULT 'manual',
        expense_book_id INTEGER DEFAULT NULL,
        type TEXT DEFAULT NULL,
        bucket_override TEXT DEFAULT NULL,
        investment_id INTEGER DEFAULT NULL REFERENCES investments(id) ON DELETE SET NULL
      );

      CREATE TABLE IF NOT EXISTS category_budgets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        category TEXT NOT NULL,
        amount REAL NOT NULL,
        month TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        UNIQUE(category, month)
      );

      CREATE TABLE IF NOT EXISTS income_sources (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT UNIQUE NOT NULL,
        icon TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS income_source_subcategories (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        income_source_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        FOREIGN KEY (income_source_id) REFERENCES income_sources(id) ON DELETE CASCADE,
        UNIQUE(income_source_id, name)
      );

      CREATE TABLE IF NOT EXISTS debts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        type TEXT NOT NULL,
        amount REAL DEFAULT 0,
        notes TEXT,
        created_at INTEGER,
        last_updated INTEGER
      );

      CREATE TABLE IF NOT EXISTS debt_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        debt_id INTEGER NOT NULL,
        change_amount REAL NOT NULL,
        action TEXT NOT NULL,
        notes TEXT,
        date INTEGER,
        FOREIGN KEY (debt_id) REFERENCES debts (id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS expense_books (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        description TEXT,
        budget REAL DEFAULT 0,
        created_at INTEGER NOT NULL,
        last_updated INTEGER NOT NULL,
        status TEXT DEFAULT 'draft',
        published_at TEXT DEFAULT NULL,
        total_amount REAL DEFAULT 0,
        currency TEXT DEFAULT 'INR',
        cover_emoji TEXT DEFAULT '📒',
        color TEXT DEFAULT '#D66A4E',
        is_collaborative INTEGER DEFAULT 0,
        members TEXT DEFAULT NULL
      );

      CREATE TABLE IF NOT EXISTS expense_book_sections (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        book_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        color TEXT DEFAULT NULL,
        icon TEXT DEFAULT NULL,
        order_index INTEGER DEFAULT 0,
        created_at TEXT DEFAULT (datetime('now')),
        FOREIGN KEY (book_id) REFERENCES expense_books(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS expense_book_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        book_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        amount REAL NOT NULL,
        notes TEXT,
        date INTEGER NOT NULL,
        type TEXT DEFAULT 'expense',
        income_source_id INTEGER,
        section_name TEXT DEFAULT NULL,
        paid_by TEXT DEFAULT NULL,
        split_among TEXT DEFAULT NULL,
        transaction_id INTEGER DEFAULT NULL,
        account_id INTEGER DEFAULT NULL,
        is_published INTEGER DEFAULT 0,
        photo_uri TEXT DEFAULT NULL,
        FOREIGN KEY (book_id) REFERENCES expense_books(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS bill_groups (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        description TEXT,
        created_at INTEGER NOT NULL,
        last_updated INTEGER NOT NULL,
        is_archived INTEGER DEFAULT 0,
        emoji TEXT DEFAULT '🧾'
      );

      CREATE TABLE IF NOT EXISTS bill_group_members (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        group_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        upi_id TEXT DEFAULT NULL,
        FOREIGN KEY (group_id) REFERENCES bill_groups(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS bill_expenses (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        group_id INTEGER NOT NULL,
        title TEXT NOT NULL,
        amount REAL NOT NULL,
        paid_by_member_id INTEGER NOT NULL,
        date INTEGER NOT NULL,
        notes TEXT,
        created_at INTEGER NOT NULL,
        category TEXT DEFAULT 'other',
        split_mode TEXT DEFAULT 'equal',
        multi_payer TEXT DEFAULT NULL,
        FOREIGN KEY (group_id) REFERENCES bill_groups(id) ON DELETE CASCADE,
        FOREIGN KEY (paid_by_member_id) REFERENCES bill_group_members(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS bill_expense_splits (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        expense_id INTEGER NOT NULL,
        member_id INTEGER NOT NULL,
        amount REAL NOT NULL,
        created_at INTEGER NOT NULL,
        FOREIGN KEY (expense_id) REFERENCES bill_expenses(id) ON DELETE CASCADE,
        FOREIGN KEY (member_id) REFERENCES bill_group_members(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS bill_settlement_payments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        group_id INTEGER NOT NULL,
        from_member_id INTEGER NOT NULL,
        to_member_id INTEGER NOT NULL,
        amount_paise INTEGER NOT NULL,
        method TEXT DEFAULT 'cash',
        date INTEGER NOT NULL,
        created_at INTEGER NOT NULL,
        FOREIGN KEY (group_id) REFERENCES bill_groups(id) ON DELETE CASCADE,
        FOREIGN KEY (from_member_id) REFERENCES bill_group_members(id) ON DELETE CASCADE,
        FOREIGN KEY (to_member_id) REFERENCES bill_group_members(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS recharge_meta (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        expense_id INTEGER NOT NULL,
        validity_days INTEGER NOT NULL,
        expiry_date TEXT NOT NULL,
        reminder_date TEXT NOT NULL,
        notification_id TEXT,
        FOREIGN KEY (expense_id) REFERENCES transactions(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS savings_goals (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        target_amount REAL NOT NULL,
        current_amount REAL DEFAULT 0,
        deadline TEXT NOT NULL,
        linked_account_id INTEGER,
        icon TEXT DEFAULT '🎯',
        color TEXT DEFAULT '#6941C6',
        created_at INTEGER NOT NULL,
        last_updated INTEGER NOT NULL,
        is_completed INTEGER DEFAULT 0,
        FOREIGN KEY (linked_account_id) REFERENCES accounts(id)
      );

      CREATE TABLE IF NOT EXISTS savings_contributions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        goal_id INTEGER NOT NULL,
        amount REAL NOT NULL,
        date TEXT NOT NULL,
        notes TEXT,
        auto_detected INTEGER DEFAULT 0,
        created_at INTEGER NOT NULL,
        FOREIGN KEY (goal_id) REFERENCES savings_goals(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS notification_schedules (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        item_type TEXT NOT NULL,
        item_id INTEGER NOT NULL,
        notification_id TEXT NOT NULL,
        trigger_type TEXT NOT NULL,
        scheduled_for TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS daily_report_cache (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        report_date TEXT NOT NULL UNIQUE,
        total_expense REAL DEFAULT 0,
        total_income REAL DEFAULT 0,
        top_category TEXT DEFAULT '',
        top_category_amount REAL DEFAULT 0,
        transaction_count INTEGER DEFAULT 0,
        month_expense_to_date REAL DEFAULT 0,
        current_balance REAL DEFAULT 0,
        last_updated INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS debt_records (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        description TEXT DEFAULT NULL,
        principal REAL NOT NULL,
        interest_rate REAL DEFAULT 0,
        interest_type TEXT DEFAULT 'none',
        repayment_freq TEXT DEFAULT 'monthly',
        custom_freq_days INTEGER DEFAULT NULL,
        start_date TEXT NOT NULL,
        expected_end_date TEXT DEFAULT NULL,
        status TEXT DEFAULT 'active',
        direction TEXT DEFAULT 'borrowed',
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS debt_repayments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        debt_id INTEGER NOT NULL,
        amount REAL NOT NULL,
        payment_date TEXT NOT NULL,
        payment_type TEXT DEFAULT 'principal',
        note TEXT DEFAULT NULL,
        account_id INTEGER DEFAULT NULL,
        created_at TEXT DEFAULT (datetime('now')),
        FOREIGN KEY (debt_id) REFERENCES debt_records(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS chit_funds (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        total_members INTEGER NOT NULL,
        monthly_amount REAL NOT NULL,
        total_pot REAL NOT NULL,
        duration_months INTEGER NOT NULL,
        start_date TEXT NOT NULL,
        foreman_commission REAL DEFAULT 5.0,
        status TEXT DEFAULT 'active',
        my_turn_month INTEGER DEFAULT NULL,
        notes TEXT DEFAULT NULL,
        created_at TEXT DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS chit_monthly_records (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        chit_id INTEGER NOT NULL,
        month_number INTEGER NOT NULL,
        month_date TEXT NOT NULL,
        amount_paid REAL DEFAULT NULL,
        payment_date TEXT DEFAULT NULL,
        payment_status TEXT DEFAULT 'pending',
        winner_name TEXT DEFAULT NULL,
        winner_is_me INTEGER DEFAULT 0,
        bid_amount REAL DEFAULT NULL,
        pot_amount REAL DEFAULT NULL,
        commission_deducted REAL DEFAULT NULL,
        net_received REAL DEFAULT NULL,
        dividend_received REAL DEFAULT NULL,
        account_id INTEGER DEFAULT NULL,
        notes TEXT DEFAULT NULL,
        created_at TEXT DEFAULT (datetime('now')),
        FOREIGN KEY (chit_id) REFERENCES chit_funds(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS chit_members (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        chit_id INTEGER NOT NULL,
        member_name TEXT NOT NULL,
        member_turn_month INTEGER DEFAULT NULL,
        notes TEXT DEFAULT NULL,
        FOREIGN KEY (chit_id) REFERENCES chit_funds(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS emi_records (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        lender_name TEXT DEFAULT NULL,
        principal REAL NOT NULL,
        total_amount REAL NOT NULL,
        emi_amount REAL NOT NULL,
        interest_rate REAL DEFAULT 0,
        tenure_months INTEGER NOT NULL,
        start_date TEXT NOT NULL,
        due_day INTEGER NOT NULL,
        is_autopay INTEGER DEFAULT 0,
        autopay_account_id INTEGER DEFAULT NULL,
        status TEXT DEFAULT 'active',
        category TEXT DEFAULT 'EMI',
        notes TEXT DEFAULT NULL,
        processing_fee REAL DEFAULT 0,
        documentation_fee REAL DEFAULT 0,
        prepayment_penalty_pct REAL DEFAULT 0,
        late_fee_per_month REAL DEFAULT 0,
        total_one_time_fees REAL DEFAULT 0,
        effective_apr REAL DEFAULT 0,
        foreclosure_penalty_pct REAL DEFAULT 0,
        tax_section TEXT DEFAULT NULL,
        is_floating_rate INTEGER DEFAULT 0,
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS emi_fees (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        emi_id INTEGER NOT NULL,
        fee_name TEXT NOT NULL,
        fee_type TEXT NOT NULL DEFAULT 'recurring',
        amount REAL NOT NULL DEFAULT 0,
        frequency TEXT DEFAULT 'monthly',
        applies_from_month INTEGER DEFAULT 1,
        applies_to_month INTEGER DEFAULT NULL,
        notes TEXT DEFAULT NULL,
        created_at TEXT DEFAULT (datetime('now')),
        FOREIGN KEY (emi_id) REFERENCES emi_records(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS emi_payments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        emi_id INTEGER NOT NULL,
        month_number INTEGER NOT NULL,
        due_date TEXT NOT NULL,
        paid_date TEXT DEFAULT NULL,
        amount_paid REAL DEFAULT NULL,
        principal_component REAL DEFAULT NULL,
        interest_component REAL DEFAULT NULL,
        outstanding_balance REAL DEFAULT NULL,
        fees_component REAL DEFAULT 0,
        payment_status TEXT DEFAULT 'pending',
        payment_mode TEXT DEFAULT NULL,
        account_id INTEGER DEFAULT NULL,
        transaction_id INTEGER DEFAULT NULL,
        notes TEXT DEFAULT NULL,
        created_at TEXT DEFAULT (datetime('now')),
        FOREIGN KEY (emi_id) REFERENCES emi_records(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS tax_profile (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        financial_year TEXT NOT NULL,
        annual_income REAL DEFAULT 0,
        is_salaried INTEGER DEFAULT 1,
        tax_regime TEXT DEFAULT 'new',
        age_category TEXT DEFAULT 'below60',
        hra_received REAL DEFAULT 0,
        rent_paid REAL DEFAULT 0,
        is_metro_city INTEGER DEFAULT 0,
        basic_salary REAL DEFAULT 0,
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS tax_deductions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        financial_year TEXT NOT NULL,
        section TEXT NOT NULL,
        instrument_type TEXT DEFAULT NULL,
        amount REAL NOT NULL,
        date_invested TEXT NOT NULL,
        notes TEXT DEFAULT NULL,
        linked_transaction_id INTEGER DEFAULT NULL,
        created_at TEXT DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS sinking_funds (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        target_amount REAL NOT NULL,
        target_date TEXT NOT NULL,
        category_id INTEGER DEFAULT NULL,
        start_date TEXT NOT NULL,
        monthly_contribution REAL NOT NULL,
        current_saved REAL DEFAULT 0,
        linked_account_id INTEGER DEFAULT NULL,
        status TEXT DEFAULT 'active',
        is_recurring_annual INTEGER DEFAULT 0,
        notes TEXT DEFAULT NULL,
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS sinking_fund_contributions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        fund_id INTEGER NOT NULL,
        amount REAL NOT NULL,
        contribution_date TEXT NOT NULL,
        account_id INTEGER DEFAULT NULL,
        transaction_id INTEGER DEFAULT NULL,
        notes TEXT DEFAULT NULL,
        created_at TEXT DEFAULT (datetime('now')),
        FOREIGN KEY (fund_id) REFERENCES sinking_funds(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS scheduled_expenses (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        amount REAL NOT NULL,
        category_id INTEGER NOT NULL,
        subcategory_id INTEGER DEFAULT NULL,
        account_id INTEGER NOT NULL,
        description TEXT DEFAULT NULL,
        days_of_week TEXT NOT NULL,
        scheduled_time TEXT NOT NULL,
        auto_create INTEGER DEFAULT 0,
        is_active INTEGER DEFAULT 1,
        status TEXT DEFAULT 'active',
        last_created_date TEXT DEFAULT NULL,
        last_notified_date TEXT DEFAULT NULL,
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS scheduled_expense_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        scheduled_expense_id INTEGER NOT NULL,
        scheduled_date TEXT NOT NULL,
        scheduled_time TEXT NOT NULL,
        action TEXT NOT NULL,
        transaction_id INTEGER DEFAULT NULL,
        amount REAL NOT NULL,
        notification_id TEXT DEFAULT NULL,
        created_at TEXT DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS upcoming_bills (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        amount REAL NOT NULL,
        category TEXT DEFAULT 'Bills',
        due_date TEXT NOT NULL,
        recurrence TEXT DEFAULT 'once',
        status TEXT DEFAULT 'pending',
        account_id INTEGER DEFAULT NULL,
        notes TEXT DEFAULT NULL,
        transaction_id INTEGER DEFAULT NULL,
        icon TEXT DEFAULT '📄',
        color TEXT DEFAULT '#2563EB',
        paid_date TEXT DEFAULT NULL,
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT DEFAULT (datetime('now')),
        FOREIGN KEY (account_id) REFERENCES accounts(id)
      );

      CREATE TABLE IF NOT EXISTS data_deletion_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        start_date TEXT NOT NULL,
        end_date TEXT NOT NULL,
        records_deleted INTEGER NOT NULL,
        deleted_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS onboarding_state (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_name TEXT DEFAULT NULL,
        certificate_generated INTEGER DEFAULT 0,
        certificate_number TEXT DEFAULT NULL,
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS growth_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        event_type TEXT NOT NULL,
        fired_at TEXT NOT NULL,
        metadata TEXT
      );

      CREATE TABLE IF NOT EXISTS investment_transactions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        investment_id INTEGER NOT NULL REFERENCES investments(id) ON DELETE CASCADE,
        type TEXT NOT NULL,
        units REAL NOT NULL DEFAULT 0,
        price_per_unit REAL NOT NULL DEFAULT 0,
        amount REAL NOT NULL,
        fees REAL NOT NULL DEFAULT 0,
        date TEXT NOT NULL,
        account_id INTEGER DEFAULT NULL REFERENCES accounts(id) ON DELETE SET NULL,
        transaction_id INTEGER DEFAULT NULL REFERENCES transactions(id) ON DELETE SET NULL,
        paired_tx_id INTEGER DEFAULT NULL REFERENCES transactions(id) ON DELETE SET NULL,
        status TEXT NOT NULL DEFAULT 'settled',
        realized_gain REAL DEFAULT NULL,
        tax_deduction_id INTEGER DEFAULT NULL,
        notes TEXT DEFAULT NULL,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sip_plans (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        investment_id INTEGER NOT NULL REFERENCES investments(id) ON DELETE CASCADE,
        amount REAL NOT NULL,
        frequency TEXT NOT NULL DEFAULT 'monthly',
        day_of_month INTEGER NOT NULL DEFAULT 5,
        start_date TEXT NOT NULL,
        end_date TEXT DEFAULT NULL,
        step_up_percent REAL NOT NULL DEFAULT 0,
        last_step_up_year INTEGER DEFAULT NULL,
        account_id INTEGER DEFAULT NULL REFERENCES accounts(id) ON DELETE SET NULL,
        auto_mode TEXT NOT NULL DEFAULT 'confirm',
        last_run_date TEXT DEFAULT NULL,
        next_due_date TEXT NOT NULL,
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS amfi_nav_cache (
        scheme_code TEXT PRIMARY KEY,
        isin_growth TEXT DEFAULT NULL,
        isin_reinvest TEXT DEFAULT NULL,
        fund_house TEXT DEFAULT NULL,
        scheme_name TEXT NOT NULL,
        scheme_category TEXT DEFAULT NULL,
        nav REAL NOT NULL,
        nav_date TEXT NOT NULL,
        fetched_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS investment_valuations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        date TEXT NOT NULL UNIQUE,
        total_invested REAL NOT NULL,
        total_value REAL NOT NULL,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS salary_profile (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        monthly_salary REAL NOT NULL DEFAULT 0,
        salary_day INTEGER NOT NULL DEFAULT 1,
        income_source_ids TEXT NOT NULL DEFAULT '[]',
        primary_account_id INTEGER DEFAULT NULL REFERENCES accounts(id) ON DELETE SET NULL,
        auto_detect_enabled INTEGER NOT NULL DEFAULT 1,
        min_salary_amount REAL NOT NULL DEFAULT 5000,
        last_known_salary REAL NOT NULL DEFAULT 0,
        is_setup_complete INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS salary_rule_sets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        template_key TEXT NOT NULL DEFAULT 'custom',
        is_active INTEGER NOT NULL DEFAULT 0,
        income_basis TEXT NOT NULL DEFAULT 'received',
        manual_income REAL NOT NULL DEFAULT 0,
        income_category_ids TEXT NOT NULL DEFAULT '[]',
        trigger_min_amount REAL NOT NULL DEFAULT 5000,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS salary_rule_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        rule_set_id INTEGER NOT NULL REFERENCES salary_rule_sets(id) ON DELETE CASCADE,
        bucket_type TEXT NOT NULL,
        label TEXT NOT NULL,
        mode TEXT NOT NULL DEFAULT 'percent',
        value REAL NOT NULL DEFAULT 0,
        dest_type TEXT NOT NULL DEFAULT 'none',
        dest_id INTEGER DEFAULT NULL,
        order_index INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS salary_rule_runs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        rule_set_id INTEGER NOT NULL REFERENCES salary_rule_sets(id) ON DELETE CASCADE,
        cycle_start TEXT NOT NULL,
        cycle_end TEXT NOT NULL,
        income_amount REAL NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        created_at INTEGER NOT NULL,
        UNIQUE(rule_set_id, cycle_start)
      );

      CREATE TABLE IF NOT EXISTS salary_rule_run_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        run_id INTEGER NOT NULL REFERENCES salary_rule_runs(id) ON DELETE CASCADE,
        rule_item_id INTEGER NOT NULL REFERENCES salary_rule_items(id) ON DELETE CASCADE,
        planned_amount REAL NOT NULL,
        moved_amount REAL NOT NULL DEFAULT 0,
        transaction_id INTEGER DEFAULT NULL REFERENCES transactions(id) ON DELETE SET NULL
      );

      CREATE TABLE IF NOT EXISTS salary_cycles (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        cycle_start TEXT NOT NULL UNIQUE,
        cycle_end TEXT NOT NULL,
        expected_salary REAL NOT NULL DEFAULT 0,
        actual_salary REAL NOT NULL DEFAULT 0,
        income_transaction_id INTEGER DEFAULT NULL REFERENCES transactions(id) ON DELETE SET NULL,
        rule_set_id INTEGER DEFAULT NULL REFERENCES salary_rule_sets(id) ON DELETE SET NULL,
        run_id INTEGER DEFAULT NULL REFERENCES salary_rule_runs(id) ON DELETE SET NULL,
        planned_allocation_json TEXT DEFAULT NULL,
        actual_allocation_json TEXT DEFAULT NULL,
        adherence_score REAL DEFAULT NULL,
        surplus_amount REAL NOT NULL DEFAULT 0,
        surplus_swept INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'active',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(date);
      CREATE INDEX IF NOT EXISTS idx_transactions_category ON transactions(category);
      CREATE INDEX IF NOT EXISTS idx_transactions_account_id ON transactions(account_id);
      CREATE INDEX IF NOT EXISTS idx_transactions_source ON transactions(source);
      CREATE INDEX IF NOT EXISTS idx_upcoming_bills_due_date ON upcoming_bills(due_date);
      CREATE INDEX IF NOT EXISTS idx_upcoming_bills_status ON upcoming_bills(status);
      CREATE INDEX IF NOT EXISTS idx_growth_events_type ON growth_events(event_type);
      CREATE INDEX IF NOT EXISTS idx_eb_sections_book ON expense_book_sections(book_id);
      CREATE INDEX IF NOT EXISTS idx_eb_items_book ON expense_book_items(book_id);
      CREATE INDEX IF NOT EXISTS idx_txn_expense_book ON transactions(expense_book_id);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_sched_log_unique ON scheduled_expense_log(scheduled_expense_id, scheduled_date);
      CREATE INDEX IF NOT EXISTS idx_txn_type ON transactions(type);
      CREATE INDEX IF NOT EXISTS idx_bill_settlements_group ON bill_settlement_payments(group_id);
      CREATE INDEX IF NOT EXISTS idx_txn_date ON transactions(date);
      CREATE INDEX IF NOT EXISTS idx_txn_category ON transactions(category);
      CREATE INDEX IF NOT EXISTS idx_txn_account ON transactions(account_id);
      CREATE INDEX IF NOT EXISTS idx_txn_investment ON transactions(investment_id);
      CREATE INDEX IF NOT EXISTS idx_emi_payments_emi ON emi_payments(emi_id);
      CREATE INDEX IF NOT EXISTS idx_debt_rep_debt ON debt_repayments(debt_id);
      CREATE INDEX IF NOT EXISTS idx_chit_rec_chit ON chit_monthly_records(chit_id);
      CREATE INDEX IF NOT EXISTS idx_inv_tx_inv_date ON investment_transactions(investment_id, date);
      CREATE INDEX IF NOT EXISTS idx_sip_due ON sip_plans(is_active, next_due_date);
      CREATE INDEX IF NOT EXISTS idx_amfi_name ON amfi_nav_cache(scheme_name);
      CREATE INDEX IF NOT EXISTS idx_salary_cycle_dates ON salary_cycles(cycle_start, cycle_end);
      CREATE INDEX IF NOT EXISTS idx_emi_fees_emi_id ON emi_fees(emi_id);

      PRAGMA user_version = 20;
    `);

    // 1. Verify user_version = 20 and foreign_keys = 1
    const [verRow] = await allAsync('PRAGMA user_version;');
    assert.strictEqual(verRow.user_version, 20, 'user_version must be 20');
    const [fkRow] = await allAsync('PRAGMA foreign_keys;');
    assert.strictEqual(fkRow.foreign_keys, 1, 'PRAGMA foreign_keys must be ON');

    // 2. Verify all 50 tables exist
    const tableRows = await allAsync(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
    );
    const existingTables = new Set(tableRows.map((r) => r.name));
    for (const table of EXPECTED_TABLES) {
      assert.ok(existingTables.has(table), `Missing table: ${table}`);
    }

    // 3. Verify all v19 indexes exist
    const indexRows = await allAsync(
      "SELECT name FROM sqlite_master WHERE type='index' AND name NOT LIKE 'sqlite_%'"
    );
    const existingIndexes = new Set(indexRows.map((r) => r.name));
    for (const idx of EXPECTED_INDEXES) {
      assert.ok(existingIndexes.has(idx), `Missing index: ${idx}`);
    }

    // 4. Verify columns on key migrated tables
    for (const [table, cols] of Object.entries(EXPECTED_COLUMNS)) {
      const info = await allAsync(`PRAGMA table_info(${table});`);
      const existingCols = new Set(info.map((c) => c.name));
      for (const col of cols) {
        assert.ok(existingCols.has(col), `Missing column ${table}.${col}`);
      }
    }

    // 5. Verify FK enforcement & ON DELETE CASCADE
    let fkRejected = false;
    try {
      await runAsync(
        'INSERT INTO category_subcategories (category_id, name) VALUES (?, ?)',
        [999999, 'OrphanSub']
      );
    } catch (_e) {
      fkRejected = true;
    }
    assert.ok(fkRejected, 'Foreign key violation must be rejected');

    const catRes = await runAsync('INSERT INTO categories (name, bucket_type) VALUES (?, ?)', ['TestCat', 'needs']);
    await runAsync('INSERT INTO category_subcategories (category_id, name, bucket_type) VALUES (?, ?, ?)', [catRes.lastID, 'TestSub', 'needs']);
    await runAsync('DELETE FROM categories WHERE id = ?', [catRes.lastID]);
    const remainingSubs = await allAsync('SELECT * FROM category_subcategories WHERE category_id = ?', [catRes.lastID]);
    assert.strictEqual(remainingSubs.length, 0, 'ON DELETE CASCADE must remove child subcategories');

    // 6. Verify v19 system account + investment + transaction link works
    const sysAcc = await runAsync(
      `INSERT INTO accounts (name, balance, type, purpose, exclude_from_main_balance, target_amount, is_system)
       VALUES ('Investment Portfolio', 0, 'investment', 'investment', 1, NULL, 1)`
    );
    const invRes = await runAsync(
      `INSERT INTO investments (name, type, asset_class, account_id, created_at, updated_at)
       VALUES ('Nifty 50 Index', 'mutual_fund', 'equity', ?, 1000, 1000)`,
      [sysAcc.lastID]
    );
    await runAsync(
      `INSERT INTO transactions (amount, category, subcategory, account_id, date, description, created_at, type, bucket_override, investment_id)
       VALUES (5000, 'Transfer', 'Transfer Out', ?, '2026-01-01', 'SIP', 1000, 'transfer', 'investing', ?)`,
      [sysAcc.lastID, invRes.lastID]
    );

    console.log(
      `v19 schema verification passed: ${EXPECTED_TABLES.length} tables, ${EXPECTED_INDEXES.length} indexes, column checks, and FK constraints verified.`
    );
  } catch (err) {
    console.error('Schema verification failed:', err);
    process.exitCode = 1;
  } finally {
    db.close();
  }
}

run();
