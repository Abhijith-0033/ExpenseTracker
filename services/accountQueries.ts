import { AccountPurpose } from '../constants/accountPurposes';
import { Account, CATEGORY_META_TYPE, getDatabase, initDatabase } from './database';

export interface AccountBalanceSummary {
  mainBalance: number;
  excludedSavingsBalance: number;
  totalVisibleBalance: number;
  emergencyFundBalance: number;
  liquidBalance: number;
  visibleAccounts: Account[];
}

export interface PurposeGroupTotal {
  purpose: AccountPurpose;
  count: number;
  totalBalance: number;
}

const VISIBLE_ACCOUNT_WHERE = `type != ? AND COALESCE(is_system, 0) = 0`;

/**
 * Returns all non-system, real user accounts. Never leaks the hidden Investment Portfolio ledger.
 */
export async function getVisibleAccounts(): Promise<Account[]> {
  try {
    await initDatabase();
    const db = getDatabase();
    return await db.getAllAsync<Account>(
      `SELECT * FROM accounts WHERE ${VISIBLE_ACCOUNT_WHERE} ORDER BY id ASC`,
      [CATEGORY_META_TYPE]
    );
  } catch (error) {
    console.error('getVisibleAccounts:', error);
    return [];
  }
}

/**
 * Sum of balances included in daily Spendable / Main Balance.
 */
export async function getMainBalance(): Promise<number> {
  try {
    await initDatabase();
    const db = getDatabase();
    const row = await db.getFirstAsync<{ total: number }>(
      `SELECT COALESCE(SUM(balance), 0) as total
       FROM accounts
       WHERE ${VISIBLE_ACCOUNT_WHERE} AND COALESCE(exclude_from_main_balance, 0) = 0`,
      [CATEGORY_META_TYPE]
    );
    return row?.total ?? 0;
  } catch (error) {
    console.error('getMainBalance:', error);
    return 0;
  }
}

/**
 * Sum of user accounts marked as excluded from Main Balance (Savings, Emergency, Goal buckets).
 */
export async function getExcludedSavingsBalance(): Promise<number> {
  try {
    await initDatabase();
    const db = getDatabase();
    const row = await db.getFirstAsync<{ total: number }>(
      `SELECT COALESCE(SUM(balance), 0) as total
       FROM accounts
       WHERE ${VISIBLE_ACCOUNT_WHERE} AND COALESCE(exclude_from_main_balance, 0) = 1`,
      [CATEGORY_META_TYPE]
    );
    return row?.total ?? 0;
  } catch (error) {
    console.error('getExcludedSavingsBalance:', error);
    return 0;
  }
}

/**
 * Total liquid cash held across non-system spending/savings/emergency/goal accounts.
 */
export async function getTotalLiquidBalance(): Promise<number> {
  try {
    await initDatabase();
    const db = getDatabase();
    const row = await db.getFirstAsync<{ total: number }>(
      `SELECT COALESCE(SUM(balance), 0) as total
       FROM accounts
       WHERE ${VISIBLE_ACCOUNT_WHERE}
         AND COALESCE(purpose, 'general') IN ('primary_spend', 'general', 'savings', 'emergency', 'goal')`,
      [CATEGORY_META_TYPE]
    );
    return row?.total ?? 0;
  } catch (error) {
    console.error('getTotalLiquidBalance:', error);
    return 0;
  }
}

/**
 * Sum of accounts tagged with 'emergency' purpose.
 */
export async function getEmergencyFundBalance(): Promise<number> {
  try {
    await initDatabase();
    const db = getDatabase();
    const row = await db.getFirstAsync<{ total: number }>(
      `SELECT COALESCE(SUM(balance), 0) as total
       FROM accounts
       WHERE ${VISIBLE_ACCOUNT_WHERE} AND purpose = 'emergency'`,
      [CATEGORY_META_TYPE]
    );
    return row?.total ?? 0;
  } catch (error) {
    console.error('getEmergencyFundBalance:', error);
    return 0;
  }
}

/**
 * Single combined snapshot for Dashboard & Balance Cards.
 */
export async function getAccountBalanceSummary(): Promise<AccountBalanceSummary> {
  const visibleAccounts = await getVisibleAccounts();
  let mainBalance = 0;
  let excludedSavingsBalance = 0;
  let emergencyFundBalance = 0;
  let liquidBalance = 0;

  for (const acc of visibleAccounts) {
    const bal = acc.balance || 0;
    const isExcluded = (acc.exclude_from_main_balance ?? 0) === 1;
    const purpose = (acc.purpose || 'general') as AccountPurpose;

    if (isExcluded) excludedSavingsBalance += bal;
    else mainBalance += bal;

    if (purpose === 'emergency') emergencyFundBalance += bal;
    if (['primary_spend', 'general', 'savings', 'emergency', 'goal'].includes(purpose)) {
      liquidBalance += bal;
    }
  }

  return {
    mainBalance,
    excludedSavingsBalance,
    totalVisibleBalance: mainBalance + excludedSavingsBalance,
    emergencyFundBalance,
    liquidBalance,
    visibleAccounts,
  };
}

/**
 * Returns aggregated totals grouped by account purpose.
 */
export async function getPurposeBreakdownSummary(): Promise<PurposeGroupTotal[]> {
  try {
    await initDatabase();
    const db = getDatabase();
    const rows = await db.getAllAsync<{ purpose: string; count: number; total: number }>(
      `SELECT COALESCE(purpose, 'general') as purpose, COUNT(*) as count, COALESCE(SUM(balance), 0) as total
       FROM accounts
       WHERE ${VISIBLE_ACCOUNT_WHERE}
       GROUP BY COALESCE(purpose, 'general')`,
      [CATEGORY_META_TYPE]
    );
    return rows.map((r) => ({
      purpose: (r.purpose || 'general') as AccountPurpose,
      count: r.count || 0,
      totalBalance: r.total || 0,
    }));
  } catch (error) {
    console.error('getPurposeBreakdownSummary:', error);
    return [];
  }
}

/**
 * Updates purpose, exclude toggle, and target amount without altering core account balance.
 */
export async function updateAccountPurposeMetadata(
  accountId: number,
  metadata: {
    purpose: AccountPurpose;
    exclude_from_main_balance: number;
    target_amount: number | null;
  }
): Promise<void> {
  await initDatabase();
  const db = getDatabase();
  await db.runAsync(
    `UPDATE accounts
     SET purpose = ?, exclude_from_main_balance = ?, target_amount = ?
     WHERE id = ? AND COALESCE(is_system, 0) = 0`,
    [
      metadata.purpose,
      metadata.exclude_from_main_balance,
      metadata.target_amount,
      accountId,
    ]
  );
}

/**
 * Guarantees and returns the hidden Investment Portfolio system account ID.
 */
export async function ensureInvestmentSystemAccountId(): Promise<number> {
  await initDatabase();
  const db = getDatabase();
  const existing = await db.getFirstAsync<{ id: number }>(
    `SELECT id FROM accounts WHERE is_system = 1 AND name = 'Investment Portfolio' LIMIT 1`
  );
  if (existing) return existing.id;

  const res = await db.runAsync(
    `INSERT INTO accounts (name, balance, type, purpose, exclude_from_main_balance, target_amount, is_system)
     VALUES ('Investment Portfolio', 0, 'investment', 'investment', 1, NULL, 1)`
  );
  return res.lastInsertRowId;
}
