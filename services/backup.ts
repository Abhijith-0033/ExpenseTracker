// import * as FileSystem from 'expo-file-system'; // usage deprecated in strict mode
import { writeAsStringAsync, readAsStringAsync, cacheDirectory } from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import { Alert, Platform } from 'react-native';
import { z } from 'zod';
import {
    getDatabase,
    initDatabase,
    Transaction,
    Account,
    IncomeSource,
    Debt,
    DebtHistory,
    RechargeMeta,
    SavingsGoal,
    SavingsContribution
} from './database';
import { ExpenseBook, BookItem } from './books';
import { BillGroup, BillGroupMember, BillExpense, BillExpenseSplit } from './billSplitter';

// Schema Versioning to ensure backward/forward compatibility in future
const CURRENT_SCHEMA_VERSION = 3;
const EXPORT_APP_VERSION = '4.2.0';

interface BackupData {
    metadata: {
        timestamp: number;
        date: string;
        schemaVersion: number;
        appVersion: string;
        platform: string;
    };
    data: {
        accounts: Account[];
        transactions: Transaction[];
        incomeSources: IncomeSource[];
        debts: Debt[];
        debtHistory: DebtHistory[];
        expenseBooks: ExpenseBook[];
        expenseBookItems: BookItem[];
        categoryBudgets: any[];
        billGroups: BillGroup[];
        billGroupMembers: BillGroupMember[];
        billExpenses: BillExpense[];
        billExpenseSplits: BillExpenseSplit[];
        rechargeMeta: RechargeMeta[];
        savingsGoals: SavingsGoal[];
        savingsContributions: SavingsContribution[];
        // New tables
        debtRecords: any[];
        debtRepayments: any[];
        chitFunds: any[];
        chitMonthlyRecords: any[];
        chitMembers: any[];
        emiRecords: any[];
        emiPayments: any[];
        notificationSchedules: any[];
        dailyReportCache: any[];
        categories: any[];
        categorySubcategories: any[];
        incomeSourceSubcategories?: any[];
        // v4.2.0 modules
        investments?: any[];
        investmentTransactions?: any[];
        sipPlans?: any[];
        investmentValuations?: any[];
        salaryProfile?: any[];
        salaryRuleSets?: any[];
        salaryRuleItems?: any[];
        salaryRuleRuns?: any[];
        salaryRuleRunItems?: any[];
        salaryCycles?: any[];
        // v19 complete backup tables
        billSettlementPayments?: any[];
        expenseBookSections?: any[];
        taxProfile?: any[];
        taxDeductions?: any[];
        sinkingFunds?: any[];
        sinkingFundContributions?: any[];
        scheduledExpenses?: any[];
        scheduledExpenseLog?: any[];
        upcomingBills?: any[];
        dataDeletionLog?: any[];
        onboardingState?: any[];
        growthEvents?: any[];
    };
}

const AccountSchema = z.object({
    id: z.number(),
    name: z.string(),
    balance: z.number(),
    type: z.string(),
    purpose: z.string().nullish().transform(val => val ?? 'general'),
    exclude_from_main_balance: z.number().nullish().transform(val => val ?? 0),
    target_amount: z.number().nullish().transform(val => val ?? null),
    is_system: z.number().nullish().transform(val => val ?? 0),
});

const TransactionSchema = z.object({
    id: z.number(),
    amount: z.number(),
    category: z.string(),
    subcategory: z.string().nullish().transform(val => val ?? ''),
    account_id: z.number(),
    date: z.string(),
    description: z.string().nullish().transform(val => val ?? ''),
    created_at: z.union([z.number(), z.string()]).nullish().transform(val => {
        if (typeof val === 'number') return val;
        if (typeof val === 'string') return Date.parse(val) || Date.now();
        return Date.now();
    }),
    source: z.string().nullish().transform(val => val ?? 'manual'),
    expense_book_id: z.number().nullish().transform(val => val ?? null),
    type: z.enum(['expense', 'income', 'transfer', 'debt']).nullish().transform(val => val ?? undefined),
    bucket_override: z.string().nullish().transform(val => val ?? null),
    investment_id: z.number().nullish().transform(val => val ?? null),
});

const IncomeSourceSchema = z.object({
    id: z.number(),
    name: z.string(),
    icon: z.string().nullish().transform(val => val ?? 'Briefcase'),
});

const IncomeSourceSubcategorySchema = z.object({
    id: z.number(),
    income_source_id: z.number(),
    name: z.string(),
});

const CategoryBudgetSchema = z.object({
    id: z.number(),
    category: z.string(),
    amount: z.number(),
    month: z.string(),
    created_at: z.union([z.number(), z.string()]).nullish().transform(val => typeof val === 'number' ? val : (Date.parse(val || '') || Date.now())),
});

const DebtSchema = z.object({
    id: z.number(),
    name: z.string(),
    type: z.enum(['debt', 'receivable'] as const),
    amount: z.number(),
    notes: z.string().nullish().transform(val => val ?? ''),
    created_at: z.union([z.number(), z.string()]).nullish().transform(val => typeof val === 'number' ? val : (Date.parse(val || '') || Date.now())),
    last_updated: z.union([z.number(), z.string()]).nullish().transform(val => typeof val === 'number' ? val : (Date.parse(val || '') || Date.now())),
});

const DebtHistorySchema = z.object({
    id: z.number(),
    debt_id: z.number(),
    change_amount: z.number(),
    action: z.enum(['increase', 'reduce'] as const),
    notes: z.string().nullish().transform(val => val ?? ''),
    date: z.union([z.number(), z.string()]).nullish().transform(val => typeof val === 'number' ? val : (Date.parse(val || '') || Date.now())),
});

const ExpenseBookSchema = z.object({
    id: z.number(),
    name: z.string(),
    description: z.string().nullish().transform(val => val ?? undefined),
    budget: z.number().nullish().transform(val => val ?? 0),
    created_at: z.union([z.number(), z.string()]).nullish().transform(val => typeof val === 'number' ? val : (Date.parse(val || '') || Date.now())),
    last_updated: z.union([z.number(), z.string()]).nullish().transform(val => typeof val === 'number' ? val : (Date.parse(val || '') || Date.now())),
    status: z.string().nullish().transform(val => val ?? 'draft'),
    published_at: z.string().nullish().transform(val => val ?? null),
    total_amount: z.number().nullish().transform(val => val ?? 0),
    currency: z.string().nullish().transform(val => val ?? 'INR'),
    cover_emoji: z.string().nullish().transform(val => val ?? '📒'),
    color: z.string().nullish().transform(val => val ?? '#D66A4E'),
    is_collaborative: z.number().nullish().transform(val => val ?? 0),
    members: z.string().nullish().transform(val => val ?? null),
});

const BookItemSchema = z.object({
    id: z.number(),
    book_id: z.number(),
    name: z.string(),
    amount: z.number(),
    notes: z.string().nullish().transform(val => val ?? undefined),
    date: z.union([z.number(), z.string()]).nullish().transform(val => typeof val === 'number' ? val : (Date.parse(val || '') || Date.now())),
    type: z.enum(['expense', 'income'] as const).nullish().transform(val => val ?? 'expense'),
    income_source_id: z.number().nullish().transform(val => val ?? null),
    section_name: z.string().nullish().transform(val => val ?? null),
    paid_by: z.string().nullish().transform(val => val ?? null),
    split_among: z.string().nullish().transform(val => val ?? null),
    transaction_id: z.number().nullish().transform(val => val ?? null),
    account_id: z.number().nullish().transform(val => val ?? null),
    is_published: z.number().nullish().transform(val => val ?? 0),
    photo_uri: z.string().nullish().transform(val => val ?? null),
});

const BillGroupSchema = z.object({
    id: z.number(),
    name: z.string(),
    description: z.string().nullish().transform(val => val ?? undefined),
    emoji: z.string().nullish().transform(val => val ?? '🧾'),
    created_at: z.union([z.number(), z.string()]).nullish().transform(val => typeof val === 'number' ? val : (Date.parse(val || '') || Date.now())),
    last_updated: z.union([z.number(), z.string()]).nullish().transform(val => typeof val === 'number' ? val : (Date.parse(val || '') || Date.now())),
    is_archived: z.number().nullish().transform(val => val ?? 0),
});

const BillGroupMemberSchema = z.object({
    id: z.number(),
    group_id: z.number(),
    name: z.string(),
    upi_id: z.string().nullish().transform(val => val ?? null),
    created_at: z.union([z.number(), z.string()]).nullish().transform(val => typeof val === 'number' ? val : (Date.parse(val || '') || Date.now())),
});

const BillExpenseSchema = z.object({
    id: z.number(),
    group_id: z.number(),
    title: z.string(),
    amount: z.number(),
    paid_by_member_id: z.number(),
    category: z.string().nullish().transform(val => val ?? 'other'),
    split_mode: z.string().nullish().transform(val => val ?? 'equal'),
    multi_payer: z.string().nullish().transform(val => val ?? null),
    date: z.union([z.number(), z.string()]).transform(val => typeof val === 'number' ? val : (Date.parse(val || '') || Date.now())),
    notes: z.string().nullish().transform(val => val ?? undefined),
    created_at: z.union([z.number(), z.string()]).nullish().transform(val => typeof val === 'number' ? val : (Date.parse(val || '') || Date.now())),
});

const BillExpenseSplitSchema = z.object({
    id: z.number(),
    expense_id: z.number(),
    member_id: z.number(),
    amount: z.number(),
    created_at: z.union([z.number(), z.string()]).nullish().transform(val => typeof val === 'number' ? val : (Date.parse(val || '') || Date.now())),
});

const RechargeMetaSchema = z.object({
    id: z.number(),
    expense_id: z.number(),
    validity_days: z.number(),
    expiry_date: z.string(),
    reminder_date: z.string(),
    notification_id: z.string().nullish().transform(val => val ?? ''),
});

const SavingsGoalSchema = z.object({
    id: z.number(),
    name: z.string(),
    target_amount: z.number(),
    current_amount: z.number(),
    deadline: z.string(),
    linked_account_id: z.number().nullish().transform(val => val ?? null),
    icon: z.string().nullish().transform(val => val ?? '🎯'),
    color: z.string().nullish().transform(val => val ?? '#6941C6'),
    created_at: z.union([z.number(), z.string()]).nullish().transform(val => typeof val === 'number' ? val : (Date.parse(val || '') || Date.now())),
    last_updated: z.union([z.number(), z.string()]).nullish().transform(val => typeof val === 'number' ? val : (Date.parse(val || '') || Date.now())),
    is_completed: z.number().nullish().transform(val => val ?? 0),
});

const SavingsContributionSchema = z.object({
    id: z.number(),
    goal_id: z.number(),
    amount: z.number(),
    date: z.string(),
    notes: z.string().nullish().transform(val => val ?? ''),
    auto_detected: z.number().nullish().transform(val => val ?? 0),
    created_at: z.union([z.number(), z.string()]).nullish().transform(val => typeof val === 'number' ? val : (Date.parse(val || '') || Date.now())),
});



const DebtRecordSchema = z.object({
    id: z.number(),
    name: z.string(),
    description: z.string().nullable().optional(),
    principal: z.number(),
    interest_rate: z.number(),
    interest_type: z.string(),
    repayment_freq: z.string(),
    custom_freq_days: z.number().nullable().optional(),
    start_date: z.string(),
    expected_end_date: z.string().nullable().optional(),
    status: z.string(),
    direction: z.string(),
    created_at: z.string().nullable().optional(),
    updated_at: z.string().nullable().optional(),
});

const DebtRepaymentSchema = z.object({
    id: z.number(),
    debt_id: z.number(),
    amount: z.number(),
    payment_date: z.string(),
    payment_type: z.string(),
    note: z.string().nullable().optional(),
    // DB column: account_id INTEGER DEFAULT NULL — must allow null
    account_id: z.number().nullable().optional(),
    created_at: z.string().nullable().optional(),
});

const ChitFundSchema = z.object({
    id: z.number(),
    name: z.string(),
    total_members: z.number(),
    monthly_amount: z.number(),
    total_pot: z.number(),
    duration_months: z.number(),
    start_date: z.string(),
    foreman_commission: z.number(),
    status: z.string(),
    my_turn_month: z.number().nullable().optional(),
    notes: z.string().nullable().optional(),
    created_at: z.string().nullable().optional(),
});

const ChitMonthlyRecordSchema = z.object({
    id: z.number(),
    chit_id: z.number(),
    month_number: z.number(),
    month_date: z.string(),
    amount_paid: z.number().nullable().optional(),
    payment_date: z.string().nullable().optional(),
    payment_status: z.string(),
    winner_name: z.string().nullable().optional(),
    winner_is_me: z.number().nullable().optional(),
    bid_amount: z.number().nullable().optional(),
    pot_amount: z.number().nullable().optional(),
    commission_deducted: z.number().nullable().optional(),
    net_received: z.number().nullable().optional(),
    dividend_received: z.number().nullable().optional(),
    account_id: z.number().nullable().optional(),
    notes: z.string().nullable().optional(),
    created_at: z.string().nullable().optional(),
});

const ChitMemberSchema = z.object({
    id: z.number(),
    chit_id: z.number(),
    member_name: z.string(),
    member_turn_month: z.number().nullable().optional(),
    notes: z.string().nullable().optional(),
});

const EmiRecordSchema = z.object({
    id: z.number(),
    name: z.string(),
    lender_name: z.string().nullable().optional(),
    principal: z.number(),
    total_amount: z.number(),
    emi_amount: z.number(),
    interest_rate: z.number(),
    tenure_months: z.number(),
    start_date: z.string(),
    due_day: z.number(),
    is_autopay: z.number(),
    autopay_account_id: z.number().nullable().optional(),
    status: z.string(),
    category: z.string(),
    notes: z.string().nullable().optional(),
    created_at: z.string().nullable().optional(),
    updated_at: z.string().nullable().optional(),
});

const EmiPaymentSchema = z.object({
    id: z.number(),
    emi_id: z.number(),
    month_number: z.number(),
    due_date: z.string(),
    paid_date: z.string().nullable().optional(),
    amount_paid: z.number().nullable().optional(),
    principal_component: z.number().nullable().optional(),
    interest_component: z.number().nullable().optional(),
    outstanding_balance: z.number().nullable().optional(),
    payment_status: z.string(),
    payment_mode: z.string().nullable().optional(),
    account_id: z.number().nullable().optional(),
    transaction_id: z.number().nullable().optional(),
    notes: z.string().nullable().optional(),
    created_at: z.string().nullable().optional(),
});

const NotificationScheduleSchema = z.object({
    id: z.number(),
    item_type: z.string(),
    item_id: z.number(),
    notification_id: z.string(),
    trigger_type: z.string(),
    scheduled_for: z.string(),
    // DB column: created_at INTEGER NOT NULL — stored as Unix timestamp number, not a string
    created_at: z.union([z.number(), z.string()]).nullish().transform(val =>
        typeof val === 'number' ? val : (Date.parse(val ?? '') || Date.now())
    ),
});

const DailyReportCacheSchema = z.object({
    id: z.number(),
    report_date: z.string(),
    total_expense: z.number(),
    total_income: z.number(),
    top_category: z.string().nullable().optional(),
    top_category_amount: z.number().nullable().optional(),
    transaction_count: z.number(),
    month_expense_to_date: z.number(),
    current_balance: z.number(),
    last_updated: z.union([z.number(), z.string()]).nullish(),
});

const CategorySchema = z.object({
    id: z.number(),
    name: z.string(),
    is_recurring: z.number().nullish().transform(val => val ?? 0),
    default_validity: z.number().nullish().transform(val => val ?? null),
    sort_order: z.number().nullish().transform(val => val ?? null),
});

const CategorySubcategorySchema = z.object({
    id: z.number(),
    category_id: z.number(),
    name: z.string(),
    is_recurring: z.number().nullish().transform(val => val ?? 0),
    default_validity: z.number().nullish().transform(val => val ?? null),
});

const BackupDataSchema = z.object({
    metadata: z.object({
        timestamp: z.union([z.number(), z.string()]).transform(v => typeof v === 'number' ? v : Date.parse(v) || Date.now()),
        date: z.string().optional().default(new Date().toISOString()),
        schemaVersion: z.number().optional().default(1),
        appVersion: z.string().optional().default('unknown'),
        platform: z.string().optional().default('android'),
    }),
    data: z.object({
        accounts: z.array(AccountSchema),
        transactions: z.array(TransactionSchema),
        incomeSources: z.array(IncomeSourceSchema).optional().default([]),
        debts: z.array(DebtSchema).optional().default([]),
        debtHistory: z.array(DebtHistorySchema).optional().default([]),
        expenseBooks: z.array(ExpenseBookSchema).optional().default([]),
        expenseBookItems: z.array(BookItemSchema).optional().default([]),
        categoryBudgets: z.array(CategoryBudgetSchema).optional().default([]),
        billGroups: z.array(BillGroupSchema).optional().default([]),
        billGroupMembers: z.array(BillGroupMemberSchema).optional().default([]),
        billExpenses: z.array(BillExpenseSchema).optional().default([]),
        billExpenseSplits: z.array(BillExpenseSplitSchema).optional().default([]),
        rechargeMeta: z.array(RechargeMetaSchema).optional().default([]),
        savingsGoals: z.array(SavingsGoalSchema).optional().default([]),
        savingsContributions: z.array(SavingsContributionSchema).optional().default([]),
        subscriptions: z.any().optional(),
        debtRecords: z.array(DebtRecordSchema).optional().default([]),
        debtRepayments: z.array(DebtRepaymentSchema).optional().default([]),
        chitFunds: z.array(ChitFundSchema).optional().default([]),
        chitMonthlyRecords: z.array(ChitMonthlyRecordSchema).optional().default([]),
        chitMembers: z.array(ChitMemberSchema).optional().default([]),
        emiRecords: z.array(EmiRecordSchema).optional().default([]),
        emiPayments: z.array(EmiPaymentSchema).optional().default([]),
        notificationSchedules: z.array(NotificationScheduleSchema).optional().default([]),
        dailyReportCache: z.array(DailyReportCacheSchema).optional().default([]),
        categories: z.array(z.any()).optional().default([]),
        categorySubcategories: z.array(z.any()).optional().default([]),
        incomeSourceSubcategories: z.array(IncomeSourceSubcategorySchema).optional().default([]),
        investments: z.array(z.any()).optional().default([]),
        investmentTransactions: z.array(z.any()).optional().default([]),
        sipPlans: z.array(z.any()).optional().default([]),
        investmentValuations: z.array(z.any()).optional().default([]),
        salaryProfile: z.array(z.any()).optional().default([]),
        salaryRuleSets: z.array(z.any()).optional().default([]),
        salaryRuleItems: z.array(z.any()).optional().default([]),
        salaryRuleRuns: z.array(z.any()).optional().default([]),
        salaryRuleRunItems: z.array(z.any()).optional().default([]),
        salaryCycles: z.array(z.any()).optional().default([]),
        billSettlementPayments: z.array(z.any()).optional().default([]),
        expenseBookSections: z.array(z.any()).optional().default([]),
        taxProfile: z.array(z.any()).optional().default([]),
        taxDeductions: z.array(z.any()).optional().default([]),
        sinkingFunds: z.array(z.any()).optional().default([]),
        sinkingFundContributions: z.array(z.any()).optional().default([]),
        scheduledExpenses: z.array(z.any()).optional().default([]),
        scheduledExpenseLog: z.array(z.any()).optional().default([]),
        upcomingBills: z.array(z.any()).optional().default([]),
        dataDeletionLog: z.array(z.any()).optional().default([]),
        onboardingState: z.array(z.any()).optional().default([]),
        growthEvents: z.array(z.any()).optional().default([]),
    }),
});

type ValidatedBackupData = z.infer<typeof BackupDataSchema>['data'];

const normalizeBindParams = (params: unknown[]): any[] =>
    params.map((val) => (val === undefined ? null : val));

// Helper to sanitize filename
const getSafeFilename = (prefix: string, ext: string) => {
    const date = new Date().toISOString().split('T')[0];
    const time = new Date().getTime();
    return `${prefix}_${date}_${time}.${ext}`;
};

export async function createLocalSafetyBackup(): Promise<string | null> {
    if (Platform.OS === 'web') return null;
    try {
        await initDatabase();
        const db = getDatabase();
        const [accounts, transactions] = await Promise.all([
            db.getAllAsync('SELECT * FROM accounts'),
            db.getAllAsync('SELECT * FROM transactions'),
        ]);
        const path = `${cacheDirectory}gastos-safety-backup-${Date.now()}.json`;
        await writeAsStringAsync(
            path,
            JSON.stringify({ timestamp: Date.now(), accounts, transactions })
        );
        return path;
    } catch {
        return null;
    }
}

export const exportData = async () => {
    try {
        await initDatabase();
        const db = getDatabase();

        // 1. Fetch all data in parallel
        const [
            transactions,
            accounts,
            incomeSources,
            debts,
            debtHistory,
            expenseBooks,
            expenseBookItems,
            categoryBudgets,
            billGroups,
            billGroupMembers,
            billExpenses,
            billExpenseSplits,
            rechargeMeta,
            savingsGoals,
            savingsContributions,
            debtRecords,
            debtRepayments,
            chitFunds,
            chitMonthlyRecords,
            chitMembers,
            emiRecords,
            emiPayments,
            notificationSchedules,
            dailyReportCache,
            categories,
            categorySubcategories,
            incomeSourceSubcategories,
            investments,
            investmentTransactions,
            sipPlans,
            investmentValuations,
            salaryProfile,
            salaryRuleSets,
            salaryRuleItems,
            salaryRuleRuns,
            salaryRuleRunItems,
            salaryCycles,
            billSettlementPayments,
            expenseBookSections,
            taxProfile,
            taxDeductions,
            sinkingFunds,
            sinkingFundContributions,
            scheduledExpenses,
            scheduledExpenseLog,
            upcomingBills,
            dataDeletionLog,
            onboardingState,
            growthEvents,
        ] = await Promise.all([
            db.getAllAsync<Transaction>('SELECT * FROM transactions'),
            db.getAllAsync<Account>('SELECT * FROM accounts'), // Includes meta & system accounts
            db.getAllAsync<IncomeSource>('SELECT * FROM income_sources'),
            db.getAllAsync<Debt>('SELECT * FROM debts'),
            db.getAllAsync<DebtHistory>('SELECT * FROM debt_history'),
            db.getAllAsync<ExpenseBook>('SELECT * FROM expense_books'),
            db.getAllAsync<BookItem>('SELECT * FROM expense_book_items'),
            db.getAllAsync<any>('SELECT * FROM category_budgets'),
            db.getAllAsync<BillGroup>('SELECT * FROM bill_groups'),
            db.getAllAsync<BillGroupMember>('SELECT * FROM bill_group_members'),
            db.getAllAsync<BillExpense>('SELECT * FROM bill_expenses'),
            db.getAllAsync<BillExpenseSplit>('SELECT * FROM bill_expense_splits'),
            db.getAllAsync<RechargeMeta>('SELECT * FROM recharge_meta'),
            db.getAllAsync<SavingsGoal>('SELECT * FROM savings_goals'),
            db.getAllAsync<SavingsContribution>('SELECT * FROM savings_contributions'),
            db.getAllAsync<any>('SELECT * FROM debt_records'),
            db.getAllAsync<any>('SELECT * FROM debt_repayments'),
            db.getAllAsync<any>('SELECT * FROM chit_funds'),
            db.getAllAsync<any>('SELECT * FROM chit_monthly_records'),
            db.getAllAsync<any>('SELECT * FROM chit_members'),
            db.getAllAsync<any>('SELECT * FROM emi_records'),
            db.getAllAsync<any>('SELECT * FROM emi_payments'),
            db.getAllAsync<any>('SELECT * FROM notification_schedules'),
            db.getAllAsync<any>('SELECT * FROM daily_report_cache'),
            db.getAllAsync<any>('SELECT * FROM categories'),
            db.getAllAsync<any>('SELECT * FROM category_subcategories'),
            db.getAllAsync<any>('SELECT * FROM income_source_subcategories'),
            db.getAllAsync<any>('SELECT * FROM investments'),
            db.getAllAsync<any>('SELECT * FROM investment_transactions'),
            db.getAllAsync<any>('SELECT * FROM sip_plans'),
            db.getAllAsync<any>('SELECT * FROM investment_valuations'),
            db.getAllAsync<any>('SELECT * FROM salary_profile'),
            db.getAllAsync<any>('SELECT * FROM salary_rule_sets'),
            db.getAllAsync<any>('SELECT * FROM salary_rule_items'),
            db.getAllAsync<any>('SELECT * FROM salary_rule_runs'),
            db.getAllAsync<any>('SELECT * FROM salary_rule_run_items'),
            db.getAllAsync<any>('SELECT * FROM salary_cycles'),
            db.getAllAsync<any>('SELECT * FROM bill_settlement_payments'),
            db.getAllAsync<any>('SELECT * FROM expense_book_sections'),
            db.getAllAsync<any>('SELECT * FROM tax_profile'),
            db.getAllAsync<any>('SELECT * FROM tax_deductions'),
            db.getAllAsync<any>('SELECT * FROM sinking_funds'),
            db.getAllAsync<any>('SELECT * FROM sinking_fund_contributions'),
            db.getAllAsync<any>('SELECT * FROM scheduled_expenses'),
            db.getAllAsync<any>('SELECT * FROM scheduled_expense_log'),
            db.getAllAsync<any>('SELECT * FROM upcoming_bills'),
            db.getAllAsync<any>('SELECT * FROM data_deletion_log'),
            db.getAllAsync<any>('SELECT * FROM onboarding_state'),
            db.getAllAsync<any>('SELECT * FROM growth_events'),
        ]);

        // 2. Construct Backup Object
        const backup: BackupData = {
            metadata: {
                timestamp: Date.now(),
                date: new Date().toISOString(),
                schemaVersion: CURRENT_SCHEMA_VERSION,
                appVersion: EXPORT_APP_VERSION,
                platform: Platform.OS,
            },
            data: {
                accounts,
                transactions,
                incomeSources,
                debts,
                debtHistory,
                expenseBooks,
                expenseBookItems,
                categoryBudgets,
                billGroups,
                billGroupMembers,
                billExpenses,
                billExpenseSplits,
                rechargeMeta,
                savingsGoals,
                savingsContributions,
                debtRecords,
                debtRepayments,
                chitFunds,
                chitMonthlyRecords,
                chitMembers,
                emiRecords,
                emiPayments,
                notificationSchedules,
                dailyReportCache,
                categories,
                categorySubcategories,
                incomeSourceSubcategories,
                investments,
                investmentTransactions,
                sipPlans,
                investmentValuations,
                salaryProfile,
                salaryRuleSets,
                salaryRuleItems,
                salaryRuleRuns,
                salaryRuleRunItems,
                salaryCycles,
                billSettlementPayments,
                expenseBookSections,
                taxProfile,
                taxDeductions,
                sinkingFunds,
                sinkingFundContributions,
                scheduledExpenses,
                scheduledExpenseLog,
                upcomingBills,
                dataDeletionLog,
                onboardingState,
                growthEvents,
            }
        };

        // 3. Write to File
        const jsonString = JSON.stringify(backup, null, 2);
        const fileName = getSafeFilename('expense_tracker_backup', 'json');
        const fileUri = cacheDirectory + fileName;

        await writeAsStringAsync(fileUri, jsonString, { encoding: 'utf8' });

        // 4. Share
        if (await Sharing.isAvailableAsync()) {
            await Sharing.shareAsync(fileUri, {
                mimeType: 'application/json',
                dialogTitle: 'Save Backup File'
            });
        } else {
            Alert.alert("Error", "Sharing is not available on this device");
        }

    } catch (error) {
        console.error('Export failed:', error);
        Alert.alert('Export Failed', 'An error occurred while creating the backup.');
    }
};

export const exportCSV = async () => {
    try {
        await initDatabase();
        const db = getDatabase();
        const transactions = await db.getAllAsync<Transaction>('SELECT * FROM transactions ORDER BY date DESC');

        if (transactions.length === 0) {
            Alert.alert('No Data', 'No transactions to export.');
            return;
        }

        // CSV Header
        let csvContent = "Date,Description,Category,Subcategory,Amount,Account ID,Created At\n";

        // CSV Rows
        transactions.forEach(tx => {
            // Escape quotes and handle commas in text
            const desc = tx.description ? `"${tx.description.replace(/"/g, '""')}"` : '';
            const cat = `"${tx.category}"`;
            const sub = `"${tx.subcategory}"`;
            const date = new Date(tx.date).toLocaleDateString() + ' ' + new Date(tx.date).toLocaleTimeString();

            csvContent += `${date},${desc},${cat},${sub},${tx.amount},${tx.account_id},${tx.created_at}\n`;
        });

        const fileName = getSafeFilename('transactions_export', 'csv');
        const fileUri = cacheDirectory + fileName;

        await writeAsStringAsync(fileUri, csvContent, { encoding: 'utf8' });

        if (await Sharing.isAvailableAsync()) {
            await Sharing.shareAsync(fileUri, {
                mimeType: 'text/csv',
                dialogTitle: 'Export CSV'
            });
        }

    } catch (error) {
        console.error('CSV Export failed:', error);
        Alert.alert('Export Failed', 'An error occurred while generating CSV.');
    }
};

export const restoreData = async (onRestored?: () => Promise<void>) => {
    try {
        // 1. Pick File
        const result = await DocumentPicker.getDocumentAsync({
            type: ['application/json', 'text/plain', '*/*'],
            copyToCacheDirectory: true,
            multiple: false,
        });

        if (result.canceled) return;

        const fileAsset = result.assets?.[0];
        if (!fileAsset) {
            Alert.alert('Restore Failed', 'No file was selected.');
            return;
        }

        const fileUri = fileAsset.uri;

        // 2. Read File
        let fileContent: string;
        try {
            fileContent = await readAsStringAsync(fileUri, { encoding: 'utf8' });
        } catch (readError) {
            console.error('Failed to read backup file:', readError);
            Alert.alert('Restore Failed', 'Could not read the selected file. Make sure it is a valid backup JSON file.');
            return;
        }

        // 3. Strip BOM if present and parse JSON
        let parsedJson: any;
        try {
            const cleanContent = fileContent.replace(/^\uFEFF/, '').trim();
            parsedJson = JSON.parse(cleanContent);
        } catch (parseError) {
            console.error('Failed to parse backup JSON:', parseError);
            Alert.alert('Restore Failed', 'The file is not valid JSON. Please select a backup file exported from this app.');
            return;
        }

        // 4. Validate structure (check for required top-level keys before Zod)
        if (!parsedJson || typeof parsedJson !== 'object') {
            Alert.alert('Restore Failed', 'The backup file appears to be empty or invalid.');
            return;
        }
        if (!parsedJson.data || !parsedJson.data.accounts || !parsedJson.data.transactions) {
            Alert.alert(
                'Restore Failed',
                'This file does not appear to be a valid Gastos backup. Missing required data sections (accounts or transactions).'
            );
            return;
        }

        // 5. Validate with Zod Schema
        const validation = BackupDataSchema.safeParse(parsedJson);
        if (!validation.success) {
            const zodErrors = validation.error?.issues ?? [];
            const errorDetails = zodErrors
                .slice(0, 3)
                .map((e: any) => `• ${(e.path ?? []).join('.')}: ${e.message ?? 'Invalid value'}`)
                .join('\n');
            console.error('Backup validation failed:', JSON.stringify(zodErrors.slice(0, 5)));
            Alert.alert(
                'Restore Failed',
                zodErrors.length > 0
                    ? `The backup file has validation errors:\n\n${errorDetails}\n\nTry exporting a fresh backup and restoring that.`
                    : 'The backup file format is invalid. Please select a backup exported from this app.'
            );
            return;
        }

        const backup = validation.data;

        if ((backup.metadata.schemaVersion ?? 1) > CURRENT_SCHEMA_VERSION) {
            Alert.alert(
                "Incompatible Version",
                `This backup is from a newer version of the app (Schema v${backup.metadata.schemaVersion}). Please update the app to restore it.`
            );
            return;
        }

        // 6. Confirm Alert
        const txCount = backup.data.transactions.length;
        const accCount = backup.data.accounts.length;
        const backupDate = backup.metadata.date
            ? new Date(backup.metadata.date).toLocaleDateString()
            : 'Unknown date';

        Alert.alert(
            "Confirm Restore",
            `⚠️ This will PERMANENTLY REPLACE all your current data.\n\nBackup contains:\n• ${txCount} transactions\n• ${accCount} accounts\n• Backed up on: ${backupDate}\n\nThis action cannot be undone. Continue?`,
            [
                { text: "Cancel", style: "cancel" },
                {
                    text: "Restore Now",
                    style: "destructive",
                    onPress: async () => {
                        try {
                            await performRestore(backup.data);
                            if (onRestored) {
                                await onRestored();
                            }
                        } catch {
                            // performRestore already alerted the user
                        }
                    }
                }
            ]
        );

    } catch (error: any) {
        console.error('Restore failed unexpectedly:', error);
        Alert.alert(
            'Restore Failed',
            `An unexpected error occurred: ${error?.message || 'Unknown error'}. Please try again.`
        );
    }
};

const parsePragmaDefault = (col: { type: string; notnull: number; dflt_value: string | null }) => {
    const raw = col.dflt_value;
    if (raw !== null && raw !== undefined) {
        const trimmed = String(raw).trim();
        if (/^'([^']*)'$/.test(trimmed)) return trimmed.slice(1, -1);
        if (/^-?\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed);
        if (/^datetime\('now'\)$/i.test(trimmed)) return new Date().toISOString().replace('T', ' ').slice(0, 19);
    }
    if (col.notnull) {
        if (/INT|REAL|NUM|FLOAT|DOUBLE/i.test(col.type || '')) return 0;
        return '';
    }
    return null;
};

/**
 * Column-aware SQLite row inserter for JSON backup restore.
 * Reads PRAGMA table_info so older/newer backups never fail on added/removed columns
 * (e.g. salary_rule_items.is_daily_allowance, sync_id, updated_at_ms).
 */
const insertRowsColumnAware = async (
    db: ReturnType<typeof getDatabase>,
    tableName: string,
    rows: any[] | undefined
) => {
    if (!rows || rows.length === 0) return;
    const colsInfo = await db.getAllAsync<{
        name: string;
        type: string;
        notnull: number;
        dflt_value: string | null;
        pk: number;
    }>(`PRAGMA table_info("${tableName}");`);
    if (colsInfo.length === 0) return;

    const validCols = colsInfo.filter((c) => c.name !== 'sync_id' && c.name !== 'updated_at_ms');
    const colNamesSql = validCols.map((c) => `"${c.name}"`).join(', ');
    const placeholdersSql = validCols.map(() => '?').join(', ');
    const insertSql = `INSERT OR REPLACE INTO "${tableName}" (${colNamesSql}) VALUES (${placeholdersSql})`;

    for (const row of rows) {
        const values = validCols.map((col) => {
            const v = row?.[col.name];
            if (v === undefined || (v === null && col.notnull)) {
                return parsePragmaDefault(col);
            }
            return v;
        });
        await db.runAsync(insertSql, normalizeBindParams(values));
    }
};

const performRestore = async (data: ValidatedBackupData) => {
    try {
        await initDatabase();
        const db = getDatabase();
        await db.runAsync('UPDATE sync_control SET is_applying_remote = 1 WHERE id = 1').catch(() => {});

        try {
            await db.withTransactionAsync(async () => {
                // 1. Wipe All Tables (Strict child-to-parent FK order BEFORE DELETE FROM accounts)
                const wipeOrder = [
                    'salary_rule_run_items', 'salary_rule_runs', 'salary_cycles', 'salary_rule_items',
                    'salary_rule_sets', 'salary_profile', 'sip_plans', 'investment_transactions',
                    'investment_valuations', 'bill_settlement_payments', 'bill_expense_splits',
                    'bill_expenses', 'bill_group_members', 'bill_groups', 'expense_book_items',
                    'expense_book_sections', 'expense_books', 'debt_history', 'debts',
                    'income_source_subcategories', 'income_sources', 'category_budgets', 'recharge_meta',
                    'savings_contributions', 'savings_goals', 'sinking_fund_contributions', 'sinking_funds',
                    'scheduled_expense_log', 'scheduled_expenses', 'upcoming_bills', 'tax_deductions',
                    'tax_profile', 'emi_payments', 'emi_records', 'chit_monthly_records', 'chit_members',
                    'chit_funds', 'debt_repayments', 'debt_records', 'notification_schedules',
                    'daily_report_cache', 'data_deletion_log', 'onboarding_state', 'growth_events',
                    'transactions', 'investments', 'category_subcategories', 'categories', 'accounts',
                ];
                for (const t of wipeOrder) {
                    await db.runAsync(`DELETE FROM "${t}"`);
                }

                // 2. Column-aware insert in strict parent-to-child FK order
                await insertRowsColumnAware(db, 'accounts', data.accounts);

                const sysExists = await db.getFirstAsync<{ id: number }>(
                    "SELECT id FROM accounts WHERE is_system = 1 AND name = 'Investment Portfolio' LIMIT 1"
                );
                if (!sysExists) {
                    await db.runAsync(
                        "INSERT INTO accounts (name, balance, type, purpose, exclude_from_main_balance, target_amount, is_system) VALUES ('Investment Portfolio', 0, 'investment', 'investment', 1, NULL, 1)"
                    );
                }

                const insertOrder: Array<[string, any[] | undefined]> = [
                    ['categories', data.categories],
                    ['category_subcategories', data.categorySubcategories],
                    ['investments', data.investments],
                    ['income_sources', data.incomeSources],
                    ['income_source_subcategories', data.incomeSourceSubcategories],
                    ['expense_books', data.expenseBooks],
                    ['expense_book_sections', data.expenseBookSections],
                    ['transactions', data.transactions],
                    ['expense_book_items', data.expenseBookItems],
                    ['category_budgets', data.categoryBudgets],
                    ['debts', data.debts],
                    ['debt_history', data.debtHistory],
                    ['bill_groups', data.billGroups],
                    ['bill_group_members', data.billGroupMembers],
                    ['bill_expenses', data.billExpenses],
                    ['bill_expense_splits', data.billExpenseSplits],
                    ['bill_settlement_payments', data.billSettlementPayments],
                    ['recharge_meta', data.rechargeMeta],
                    ['savings_goals', data.savingsGoals],
                    ['savings_contributions', data.savingsContributions],
                    ['debt_records', data.debtRecords],
                    ['debt_repayments', data.debtRepayments],
                    ['chit_funds', data.chitFunds],
                    ['chit_members', data.chitMembers],
                    ['chit_monthly_records', data.chitMonthlyRecords],
                    ['emi_records', data.emiRecords],
                    ['emi_payments', data.emiPayments],
                    ['tax_profile', data.taxProfile],
                    ['tax_deductions', data.taxDeductions],
                    ['sinking_funds', data.sinkingFunds],
                    ['sinking_fund_contributions', data.sinkingFundContributions],
                    ['scheduled_expenses', data.scheduledExpenses],
                    ['scheduled_expense_log', data.scheduledExpenseLog],
                    ['upcoming_bills', data.upcomingBills],
                    ['notification_schedules', data.notificationSchedules],
                    ['daily_report_cache', data.dailyReportCache],
                    ['data_deletion_log', data.dataDeletionLog],
                    ['onboarding_state', data.onboardingState],
                    ['growth_events', data.growthEvents],
                    ['investment_transactions', data.investmentTransactions],
                    ['sip_plans', data.sipPlans],
                    ['investment_valuations', data.investmentValuations],
                    ['salary_profile', data.salaryProfile],
                    ['salary_rule_sets', data.salaryRuleSets],
                    ['salary_rule_items', data.salaryRuleItems],
                    ['salary_rule_runs', data.salaryRuleRuns],
                    ['salary_rule_run_items', data.salaryRuleRunItems],
                    ['salary_cycles', data.salaryCycles],
                ];
                for (const [tbl, rows] of insertOrder) {
                    await insertRowsColumnAware(db, tbl, rows);
                }
            });
        } finally {
            await db.runAsync('UPDATE sync_control SET is_applying_remote = 0 WHERE id = 1').catch(() => {});
        }

        try {
            const { installSqliteSyncLayer } = await import('./sync/syncSchema');
            await installSqliteSyncLayer(db);
        } catch (syncErr) {
            console.warn('Post-restore sync schema backfill warning:', syncErr);
        }

        Alert.alert('Success', 'Data restored successfully! The app will reload to apply changes.');
    } catch (e) {
        console.error('Restore Transaction Failed', e);
        Alert.alert('Restore Failed', `Database error during restore: ${e instanceof Error ? e.message : String(e)}. No changes were applied.`);
        throw e;
    }
};
