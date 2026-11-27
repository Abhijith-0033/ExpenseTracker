import { BucketType } from '../../constants/bucketTypes';
import { getDatabase, initDatabase } from '../database';
import {
  EFFECTIVE_BUCKET_JOINS_SQL,
  EFFECTIVE_BUCKET_SQL,
  EFFECTIVE_TX_TYPE_SQL,
} from '../bucketQueries';
import { RuleItemInput } from './ruleEngine';

export interface CycleActualsResult {
  byBucket: Record<BucketType, number>;
  unmappedSpendTotal: number;
  totalIncomeReceived: number;
  salaryIncomeReceived: number;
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
    const endBound = cycleEnd + '\uffff';
    const seenTxIds = new Set<number>();

    // 1. Income received in cycle
    const incomeRows = await db.getAllAsync<{
      id: number;
      amount: number;
      subcategory: string;
    }>(
      `SELECT t.id, t.amount, t.subcategory
       FROM transactions t
       WHERE t.date >= ? AND t.date <= ?
         AND ${EFFECTIVE_TX_TYPE_SQL} = 'income'`,
      [cycleStart, endBound]
    );

    const sources = await db.getAllAsync<{ id: number; name: string }>(
      'SELECT id, name FROM income_sources'
    );
    const sourceNameById = new Map(sources.map((s) => [s.id, s.name.toLowerCase()]));
    const allowedSourceNames = new Set(
      salaryIncomeSourceIds
        .map((id) => sourceNameById.get(id))
        .filter((n): n is string => Boolean(n))
    );

    let totalIncomeReceived = 0;
    let salaryIncomeReceived = 0;
    for (const row of incomeRows) {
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
    const expenseRows = await db.getAllAsync<{
      id: number;
      amount: number;
      category: string;
      investment_id: number | null;
      effective_bucket: string;
    }>(
      `SELECT t.id, t.amount, t.category, t.investment_id,
              ${EFFECTIVE_BUCKET_SQL} as effective_bucket
       FROM transactions t
       ${EFFECTIVE_BUCKET_JOINS_SQL}
       WHERE t.date >= ? AND t.date <= ?
         AND ${EFFECTIVE_TX_TYPE_SQL} = 'expense'`,
      [cycleStart, endBound]
    );

    for (const row of expenseRows) {
      if (seenTxIds.has(row.id)) continue;
      seenTxIds.add(row.id);

      const b = (row.effective_bucket in result ? row.effective_bucket : 'unassigned') as BucketType;
      result[b] += row.amount || 0;
    }

    // 3. Debt bucket: legacy 'Debt/Credit' outward rows + EMIs + Debt Repayments + Chits (deduped)
    const legacyDebtOutflows = await db.getAllAsync<{ id: number; amount: number; subcategory: string }>(
      `SELECT id, amount, subcategory FROM transactions
       WHERE date >= ? AND date <= ?
         AND category = 'Debt/Credit'
         AND subcategory NOT IN ('Borrowed', 'Received Back')`,
      [cycleStart, endBound]
    );
    for (const row of legacyDebtOutflows) {
      if (seenTxIds.has(row.id)) continue;
      seenTxIds.add(row.id);
      result.debt += row.amount || 0;
    }

    try {
      const emiRows = await db.getAllAsync<{ amount_paid: number; transaction_id: number | null }>(
        `SELECT amount_paid, transaction_id
         FROM emi_payments
         WHERE payment_status = 'paid'
           AND paid_date >= ? AND paid_date <= ?`,
        [cycleStart, endBound]
      );
      for (const e of emiRows) {
        if (e.transaction_id !== null) {
          if (seenTxIds.has(e.transaction_id)) continue;
          seenTxIds.add(e.transaction_id);
        }
        result.debt += e.amount_paid || 0;
      }
    } catch {}

    try {
      const debtRepayRows = await db.getAllAsync<{ amount: number }>(
        `SELECT dr.amount
         FROM debt_repayments dr
         JOIN debt_records rec ON dr.debt_id = rec.id
         WHERE rec.direction = 'borrowed'
           AND dr.payment_date >= ? AND dr.payment_date <= ?`,
        [cycleStart, endBound]
      );
      for (const d of debtRepayRows) {
        result.debt += d.amount || 0;
      }
    } catch {}

    try {
      const chitRows = await db.getAllAsync<{ amount_paid: number }>(
        `SELECT amount_paid FROM chit_monthly_records
         WHERE payment_status = 'paid'
           AND payment_date >= ? AND payment_date <= ?`,
        [cycleStart, endBound]
      );
      for (const c of chitRows) {
        result.debt += c.amount_paid || 0;
      }
    } catch {}

    // 4. Investment bucket: buy/sip entries + any non-investment expense mapped to 'investment'
    try {
      const invRows = await db.getAllAsync<{
        amount: number;
        transaction_id: number | null;
        paired_tx_id: number | null;
      }>(
        `SELECT amount, transaction_id, paired_tx_id
         FROM investment_transactions
         WHERE type IN ('buy', 'sip')
           AND date >= ? AND date <= ?`,
        [cycleStart, endBound]
      );
      for (const inv of invRows) {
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
    const taggedSavingsAccounts = await db.getAllAsync<{ id: number }>(
      `SELECT id FROM accounts
       WHERE COALESCE(is_system, 0) = 0
         AND COALESCE(purpose, 'general') IN ('savings', 'emergency', 'goal')`
    );
    taggedSavingsAccounts.forEach((a) => savingsDestAccIds.add(a.id));

    const creditedAccountIds = new Set<number>();
    if (savingsDestAccIds.size > 0) {
      const placeholders = Array.from(savingsDestAccIds).map(() => '?').join(', ');
      const transferIns = await db.getAllAsync<{ id: number; account_id: number; amount: number }>(
        `SELECT id, account_id, amount FROM transactions
         WHERE date >= ? AND date <= ?
           AND category = 'Transfer' AND subcategory = 'Transfer In'
           AND account_id IN (${placeholders})`,
        [cycleStart, endBound, ...Array.from(savingsDestAccIds)]
      );
      for (const t of transferIns) {
        if (seenTxIds.has(t.id)) continue;
        seenTxIds.add(t.id);
        creditedAccountIds.add(t.account_id);
        result.savings += t.amount || 0;
      }
    }

    try {
      const goalContribs = await db.getAllAsync<{
        amount: number;
        auto_detected: number;
        linked_account_id: number | null;
      }>(
        `SELECT sc.amount, sc.auto_detected, sg.linked_account_id
         FROM savings_contributions sc
         JOIN savings_goals sg ON sc.goal_id = sg.id
         WHERE sc.date >= ? AND sc.date <= ?`,
        [cycleStart, endBound]
      );
      for (const gc of goalContribs) {
        // Avoid double-counting auto-detected contributions whose transfer-in already counted above
        if (gc.auto_detected === 1 && gc.linked_account_id && creditedAccountIds.has(gc.linked_account_id)) {
          continue;
        }
        result.savings += gc.amount || 0;
      }
    } catch {}

    try {
      const sinkingRows = await db.getAllAsync<{ amount: number; transaction_id: number | null }>(
        `SELECT amount, transaction_id FROM sinking_fund_contributions
         WHERE contribution_date >= ? AND contribution_date <= ?`,
        [cycleStart, endBound]
      );
      for (const sf of sinkingRows) {
        if (sf.transaction_id !== null && seenTxIds.has(sf.transaction_id)) continue;
        result.savings += sf.amount || 0;
      }
    } catch {}

    return {
      byBucket: result,
      unmappedSpendTotal: result.unassigned,
      totalIncomeReceived,
      salaryIncomeReceived,
    };
  } catch (error) {
    console.error('computeCycleActuals:', error);
    return {
      byBucket: result,
      unmappedSpendTotal: 0,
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
