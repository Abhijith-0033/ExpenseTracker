import { addDays, format } from 'date-fns';
import { BucketType } from '../../constants/bucketTypes';
import { parseDate } from '../../utils/dateUtils';
import { getDatabase, initDatabase } from '../database';
import { getEffectiveTxType, loadEffectiveBucketResolver } from '../bucketQueries';
import { RuleItemInput } from './ruleEngine';

export interface CycleActualsResult {
  byBucket: Record<BucketType, number>;
  unmappedSpendTotal: number;
  outOfRuleSpendTotal: number;
  totalIncomeReceived: number;
  salaryIncomeReceived: number;
}

function getSqlBufferBounds(cycleStart: string, cycleEnd: string): { sqlStart: string; sqlEnd: string } {
  const startDt = parseDate(cycleStart) || new Date();
  const endDt = parseDate(cycleEnd) || new Date();
  return {
    sqlStart: format(addDays(startDt, -1), 'yyyy-MM-dd'),
    sqlEnd: format(addDays(endDt, 1), 'yyyy-MM-dd') + '\uffff',
  };
}

function isDateInLocalCycle(rawDate: string | null | undefined, cycleStart: string, cycleEnd: string): boolean {
  const parsed = parseDate(rawDate);
  if (!parsed) return false;
  const localStr = format(parsed, 'yyyy-MM-dd');
  return localStr >= cycleStart && localStr <= cycleEnd;
}

/**
 * Computes actual spending and saving/investing/debt outflows for a salary cycle,
 * strictly deduplicating transactions so nothing is ever counted twice.
 */
export async function computeCycleActuals(
  cycleStart: string,
  cycleEnd: string,
  ruleItems: RuleItemInput[],
  salaryIncomeSourceIds: number[] = []
): Promise<CycleActualsResult> {
  const result: Record<BucketType, number> = {
    needs: 0,
    wants: 0,
    self_growth: 0,
    investment: 0,
    savings: 0,
    debt: 0,
    family: 0,
    giving: 0,
    unassigned: 0,
  };

  try {
    await initDatabase();
    const db = getDatabase();
    const { sqlStart, sqlEnd } = getSqlBufferBounds(cycleStart, cycleEnd);
    const seenTxIds = new Set<number>();

    // Pre-fetch paid EMIs in cycle so linked transactions are force-classified into debt before bucket evaluation
    let emiRows: Array<{ amount_paid: number; transaction_id: number | null; paid_date: string | null }> = [];
    const emiTxIds = new Set<number>();
    try {
      const rawEmis = await db.getAllAsync<{ amount_paid: number; transaction_id: number | null; paid_date: string | null }>(
        `SELECT amount_paid, transaction_id, paid_date
         FROM emi_payments
         WHERE payment_status = 'paid'
           AND paid_date >= ? AND paid_date <= ?`,
        [sqlStart, sqlEnd]
      );
      emiRows = rawEmis.filter((e) => isDateInLocalCycle(e.paid_date, cycleStart, cycleEnd));
      for (const e of emiRows) {
        if (e.transaction_id !== null) {
          emiTxIds.add(e.transaction_id);
        }
      }
    } catch {}

    // Fetch cycle transactions, bucket resolver, income sources, and accounts in clean queries
    // (avoiding column-specific SQL expressions that could fail on older/unmigrated DB snapshots)
    const [rawCycleTxs, resolveBucket, rawAccounts] = await Promise.all([
      db.getAllAsync<{
        id: number;
        amount: number;
        category: string;
        subcategory?: string | null;
        account_id: number;
        date: string;
        description?: string | null;
        type?: string | null;
        bucket_override?: string | null;
        investment_id?: number | null;
      }>(
        'SELECT * FROM transactions WHERE date >= ? AND date <= ?',
        [sqlStart, sqlEnd]
      ),
      loadEffectiveBucketResolver(),
      db.getAllAsync<{
        id: number;
        name?: string | null;
        type?: string | null;
        purpose?: string | null;
        is_system?: number | null;
      }>('SELECT * FROM accounts'),
    ]);

    const cycleTxs = rawCycleTxs.filter((r) => isDateInLocalCycle(r.date, cycleStart, cycleEnd));

    let sources: Array<{ id: number; name: string }> = [];
    try {
      sources = await db.getAllAsync<{ id: number; name: string }>('SELECT id, name FROM income_sources');
    } catch {}
    const sourceNameById = new Map(sources.map((s) => [s.id, s.name.toLowerCase()]));
    const allowedSourceNames = new Set(
      salaryIncomeSourceIds
        .map((id) => sourceNameById.get(id))
        .filter((n): n is string => Boolean(n))
    );

    // 1. Income received in cycle
    let totalIncomeReceived = 0;
    let salaryIncomeReceived = 0;
    for (const row of cycleTxs) {
      if (getEffectiveTxType(row) !== 'income') continue;
      totalIncomeReceived += row.amount || 0;
      const srcPrefix = (row.subcategory || '').split(' › ')[0].trim().toLowerCase();
      if (
        allowedSourceNames.size === 0 ||
        allowedSourceNames.has(srcPrefix) ||
        srcPrefix.includes('salary')
      ) {
        salaryIncomeReceived += row.amount || 0;
      }
    }

    // 2. Expense transactions grouped via effective bucket (deduped by tx.id)
    for (const row of cycleTxs) {
      if (getEffectiveTxType(row) !== 'expense') continue;
      if (seenTxIds.has(row.id)) continue;
      seenTxIds.add(row.id);

      if (emiTxIds.has(row.id)) {
        result.debt += row.amount || 0;
        continue;
      }

      const b = resolveBucket(row);
      result[b] += row.amount || 0;
    }

    // 3. Debt bucket: legacy 'Debt/Credit' outward rows + EMIs + Debt Repayments + Chits (deduped)
    for (const row of cycleTxs) {
      if (row.category !== 'Debt/Credit') continue;
      if (row.subcategory === 'Borrowed' || row.subcategory === 'Received Back') continue;
      if (
        row.description &&
        (row.description.startsWith('[DebtTracker #') || row.description.startsWith('[DebtTrackerInit #'))
      ) {
        continue;
      }
      if (seenTxIds.has(row.id)) continue;
      seenTxIds.add(row.id);
      result.debt += row.amount || 0;
    }

    for (const e of emiRows) {
      if (e.transaction_id !== null) {
        if (seenTxIds.has(e.transaction_id)) continue;
        seenTxIds.add(e.transaction_id);
      }
      result.debt += e.amount_paid || 0;
    }

    try {
      const rawDebtRepays = await db.getAllAsync<{ amount: number; payment_date: string }>(
        `SELECT dr.amount, dr.payment_date
         FROM debt_repayments dr
         JOIN debt_records rec ON dr.debt_id = rec.id
         WHERE rec.direction = 'borrowed'
           AND dr.payment_date >= ? AND dr.payment_date <= ?`,
        [sqlStart, sqlEnd]
      );
      for (const d of rawDebtRepays) {
        if (isDateInLocalCycle(d.payment_date, cycleStart, cycleEnd)) {
          result.debt += d.amount || 0;
        }
      }
    } catch {}

    try {
      const rawChitRows = await db.getAllAsync<{ amount_paid: number; payment_date: string }>(
        `SELECT amount_paid, payment_date FROM chit_monthly_records
         WHERE payment_status = 'paid'
           AND payment_date >= ? AND payment_date <= ?`,
        [sqlStart, sqlEnd]
      );
      for (const c of rawChitRows) {
        if (isDateInLocalCycle(c.payment_date, cycleStart, cycleEnd)) {
          result.debt += c.amount_paid || 0;
        }
      }
    } catch {}

    // 4. Investment bucket: buy/sip entries + any non-investment expense mapped to 'investment'
    try {
      const rawInvRows = await db.getAllAsync<{
        amount: number;
        date: string;
        transaction_id: number | null;
        paired_tx_id: number | null;
      }>(
        `SELECT amount, date, transaction_id, paired_tx_id
         FROM investment_transactions
         WHERE type IN ('buy', 'sip')
           AND date >= ? AND date <= ?`,
        [sqlStart, sqlEnd]
      );
      for (const inv of rawInvRows) {
        if (!isDateInLocalCycle(inv.date, cycleStart, cycleEnd)) continue;
        if (inv.transaction_id !== null) seenTxIds.add(inv.transaction_id);
        if (inv.paired_tx_id !== null) seenTxIds.add(inv.paired_tx_id);
        result.investment += inv.amount || 0;
      }
    } catch {}

    // 5. Savings bucket: Transfers into destination/savings/emergency/goal accounts + manual goal & sinking fund contributions
    const savingsDestAccIds = new Set<number>(
      ruleItems
        .filter((i) => i.bucket_type === 'savings' && i.dest_type === 'account' && i.dest_id)
        .map((i) => i.dest_id as number)
    );
    for (const acc of rawAccounts) {
      if (Number(acc.is_system ?? 0) !== 0) continue;
      const purpose = (acc.purpose || 'general').toLowerCase();
      const nameLower = (acc.name || '').toLowerCase();
      const typeLower = (acc.type || '').toLowerCase();
      if (
        purpose === 'savings' ||
        purpose === 'emergency' ||
        purpose === 'goal' ||
        nameLower.includes('emergency') ||
        typeLower === 'emergency'
      ) {
        savingsDestAccIds.add(acc.id);
      }
    }

    const creditedAccountIds = new Set<number>();
    if (savingsDestAccIds.size > 0) {
      for (const t of cycleTxs) {
        if (t.category !== 'Transfer' || t.subcategory !== 'Transfer In') continue;
        if (!savingsDestAccIds.has(t.account_id)) continue;
        if (seenTxIds.has(t.id)) continue;
        seenTxIds.add(t.id);
        creditedAccountIds.add(t.account_id);
        result.savings += t.amount || 0;
      }
    }

    try {
      const rawGoalContribs = await db.getAllAsync<{
        amount: number;
        date: string;
        auto_detected: number;
        linked_account_id: number | null;
      }>(
        `SELECT sc.amount, sc.date, sc.auto_detected, sg.linked_account_id
         FROM savings_contributions sc
         JOIN savings_goals sg ON sc.goal_id = sg.id
         WHERE sc.date >= ? AND sc.date <= ?`,
        [sqlStart, sqlEnd]
      );
      for (const gc of rawGoalContribs) {
        if (!isDateInLocalCycle(gc.date, cycleStart, cycleEnd)) continue;
        if (gc.auto_detected === 1 && gc.linked_account_id && creditedAccountIds.has(gc.linked_account_id)) {
          continue;
        }
        result.savings += gc.amount || 0;
      }
    } catch {}

    try {
      const rawSinkingRows = await db.getAllAsync<{ amount: number; contribution_date: string; transaction_id: number | null }>(
        `SELECT amount, contribution_date, transaction_id FROM sinking_fund_contributions
         WHERE contribution_date >= ? AND contribution_date <= ?`,
        [sqlStart, sqlEnd]
      );
      for (const sf of rawSinkingRows) {
        if (!isDateInLocalCycle(sf.contribution_date, cycleStart, cycleEnd)) continue;
        if (sf.transaction_id !== null && seenTxIds.has(sf.transaction_id)) continue;
        result.savings += sf.amount || 0;
      }
    } catch {}

    // Compute spending in buckets NOT present in the active rule set
    const activeRuleBucketSet = new Set(ruleItems.map((i) => i.bucket_type));
    let outOfRuleSpendTotal = 0;
    if (activeRuleBucketSet.size > 0) {
      for (const key of Object.keys(result) as BucketType[]) {
        if (key !== 'unassigned' && !activeRuleBucketSet.has(key) && result[key] > 0) {
          outOfRuleSpendTotal += result[key];
        }
      }
    }

    return {
      byBucket: result,
      unmappedSpendTotal: result.unassigned,
      outOfRuleSpendTotal,
      totalIncomeReceived,
      salaryIncomeReceived,
    };
  } catch (error) {
    console.error('computeCycleActuals:', error);
    return {
      byBucket: result,
      unmappedSpendTotal: 0,
      outOfRuleSpendTotal: 0,
      totalIncomeReceived: 0,
      salaryIncomeReceived: 0,
    };
  }
}

/**
 * Fetches upcoming fixed commitments (EMIs + Active SIPs + Upcoming Bills) inside [fromStr, toStr].
 */
export async function getCycleFixedCommitments(
  fromStr: string,
  toStr: string
): Promise<{ total: number; items: Array<{ label: string; amount: number; dueDate: string; kind: string }> }> {
  try {
    await initDatabase();
    const db = getDatabase();
    const items: Array<{ label: string; amount: number; dueDate: string; kind: string }> = [];

    try {
      const emis = await db.getAllAsync<{ name: string; emi_amount: number; due_date: string }>(
        `SELECT er.name, er.emi_amount, ep.due_date
         FROM emi_payments ep
         JOIN emi_records er ON ep.emi_id = er.id
         WHERE ep.payment_status = 'pending' AND er.status = 'active' AND ep.due_date BETWEEN ? AND ?`,
        [fromStr, toStr]
      );
      emis.forEach((e) =>
        items.push({ label: `${e.name} EMI`, amount: e.emi_amount, dueDate: e.due_date, kind: 'EMI' })
      );
    } catch {}

    try {
      const sips = await db.getAllAsync<{ name: string; amount: number; next_due_date: string }>(
        `SELECT i.name, sp.amount, sp.next_due_date
         FROM sip_plans sp
         JOIN investments i ON sp.investment_id = i.id
         WHERE sp.is_active = 1 AND sp.next_due_date BETWEEN ? AND ?`,
        [fromStr, toStr]
      );
      sips.forEach((s) =>
        items.push({ label: `SIP: ${s.name}`, amount: s.amount, dueDate: s.next_due_date, kind: 'SIP' })
      );
    } catch {}

    try {
      const bills = await db.getAllAsync<{ name: string; amount: number; due_date: string }>(
        `SELECT name, amount, due_date FROM upcoming_bills
         WHERE status IN ('pending', 'overdue', 'snoozed') AND due_date BETWEEN ? AND ?`,
        [fromStr, toStr]
      );
      bills.forEach((b) =>
        items.push({ label: b.name, amount: b.amount, dueDate: b.due_date, kind: 'Bill' })
      );
    } catch {}

    items.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    const total = items.reduce((s, i) => s + (i.amount || 0), 0);
    return { total, items };
  } catch (error) {
    console.error('getCycleFixedCommitments:', error);
    return { total: 0, items: [] };
  }
}

export interface CycleDailyBucketStats {
  spentTodayByBucket: Record<BucketType, number>;
  dailyTotalsForTargetBuckets: Map<string, number>;
  hasMappedCategoriesForTargets: boolean;
}

/**
 * Fetches daily expense totals (normalized to local calendar date) for the selected
 * Daily Spend bucket(s), plus checks whether any category/subcategory is mapped to them.
 */
export async function getCycleDailyBucketStats(
  cycleStart: string,
  cycleEnd: string,
  targetBuckets: BucketType[],
  todayStr: string = format(new Date(), 'yyyy-MM-dd')
): Promise<CycleDailyBucketStats> {
  const spentTodayByBucket: Record<BucketType, number> = {
    needs: 0,
    wants: 0,
    self_growth: 0,
    investment: 0,
    savings: 0,
    debt: 0,
    family: 0,
    giving: 0,
    unassigned: 0,
  };
  const dailyTotalsForTargetBuckets = new Map<string, number>();

  if (targetBuckets.length === 0) {
    return {
      spentTodayByBucket,
      dailyTotalsForTargetBuckets,
      hasMappedCategoriesForTargets: false,
    };
  }

  try {
    await initDatabase();
    const db = getDatabase();
    const { sqlStart, sqlEnd } = getSqlBufferBounds(cycleStart, cycleEnd);
    const targetSet = new Set<BucketType>(targetBuckets);

    const [rawCycleTxs, resolveBucket, catRows, subRows] = await Promise.all([
      db.getAllAsync<{
        id: number;
        amount: number;
        category: string;
        subcategory?: string | null;
        date: string;
        type?: string | null;
        bucket_override?: string | null;
      }>('SELECT * FROM transactions WHERE date >= ? AND date <= ?', [sqlStart, sqlEnd]),
      loadEffectiveBucketResolver(),
      db.getAllAsync<{ bucket_type: string | null }>('SELECT bucket_type FROM categories WHERE bucket_type IS NOT NULL'),
      db.getAllAsync<{ bucket_type: string | null }>('SELECT bucket_type FROM category_subcategories WHERE bucket_type IS NOT NULL'),
    ]);

    let hasMappedCategoriesForTargets = false;
    for (const c of catRows) {
      if (c.bucket_type && targetSet.has(c.bucket_type as BucketType)) {
        hasMappedCategoriesForTargets = true;
        break;
      }
    }
    if (!hasMappedCategoriesForTargets) {
      for (const s of subRows) {
        if (s.bucket_type && targetSet.has(s.bucket_type as BucketType)) {
          hasMappedCategoriesForTargets = true;
          break;
        }
      }
    }

    let emiTxIds = new Set<number>();
    try {
      const rawEmis = await db.getAllAsync<{ transaction_id: number | null; paid_date: string | null }>(
        `SELECT transaction_id, paid_date
         FROM emi_payments
         WHERE payment_status = 'paid'
           AND paid_date >= ? AND paid_date <= ?`,
        [sqlStart, sqlEnd]
      );
      emiTxIds = new Set(
        rawEmis
          .filter((e) => e.transaction_id !== null && isDateInLocalCycle(e.paid_date, cycleStart, cycleEnd))
          .map((e) => e.transaction_id as number)
      );
    } catch {}

    const seenTxIds = new Set<number>();
    for (const row of rawCycleTxs) {
      if (getEffectiveTxType(row) !== 'expense') continue;
      if (seenTxIds.has(row.id)) continue;
      const parsed = parseDate(row.date);
      if (!parsed) continue;
      const localDay = format(parsed, 'yyyy-MM-dd');
      if (localDay < cycleStart || localDay > cycleEnd) continue;
      seenTxIds.add(row.id);

      const bucket: BucketType = emiTxIds.has(row.id) ? 'debt' : resolveBucket(row);
      const amt = row.amount || 0;

      if (localDay === todayStr) {
        spentTodayByBucket[bucket] += amt;
      }
      if (targetSet.has(bucket)) {
        dailyTotalsForTargetBuckets.set(localDay, (dailyTotalsForTargetBuckets.get(localDay) ?? 0) + amt);
      }
    }

    return {
      spentTodayByBucket,
      dailyTotalsForTargetBuckets,
      hasMappedCategoriesForTargets,
    };
  } catch (error) {
    console.error('getCycleDailyBucketStats:', error);
    return {
      spentTodayByBucket,
      dailyTotalsForTargetBuckets,
      hasMappedCategoriesForTargets: false,
    };
  }
}
