import type { SQLiteDatabase } from 'expo-sqlite';

export interface TxBalanceLike {
  amount: number;
  category: string;
  subcategory: string;
  account_id: number;
}

/**
 * Single source of truth mirroring getAccountBalanceDelta in services/database.ts.
 */
export function computeTxBalanceDelta(
  tx: Pick<TxBalanceLike, 'amount' | 'category' | 'subcategory'>
): number {
  const amt = Number(tx.amount) || 0;
  if (tx.category === 'Income') return amt;
  if (tx.category === 'Transfer') {
    return tx.subcategory === 'Transfer In' ? amt : -amt;
  }
  if (tx.category === 'Debt/Credit') {
    return tx.subcategory === 'Borrowed' || tx.subcategory === 'Received Back' ? amt : -amt;
  }
  return -amt;
}

/**
 * Computes exact account balance adjustments required when a remote transaction
 * is inserted, updated, or deleted locally during sync pull.
 *
 * This guarantees concurrent offline expenses on two devices sum accurately:
 * e.g., Phone (-500) + Laptop (-300) on 10,000 -> ALWAYS 9,200 (never LWW 9,700).
 */
export function computeLedgerAdjustments(
  before: TxBalanceLike | null,
  after: TxBalanceLike | null
): Array<{ accountId: number; delta: number }> {
  const adjustments = new Map<number, number>();

  if (before && before.account_id) {
    const inv = -computeTxBalanceDelta(before);
    adjustments.set(before.account_id, (adjustments.get(before.account_id) ?? 0) + inv);
  }
  if (after && after.account_id) {
    const fwd = computeTxBalanceDelta(after);
    adjustments.set(after.account_id, (adjustments.get(after.account_id) ?? 0) + fwd);
  }

  return Array.from(adjustments.entries())
    .filter(([, delta]) => Math.abs(delta) > 1e-9)
    .map(([accountId, delta]) => ({ accountId, delta }));
}

/**
 * Recomputes denormalized aggregate totals from their authoritative child ledgers
 * after remote pull batches complete.
 */
export async function recomputeDerivedAggregates(
  db: SQLiteDatabase,
  opts: {
    goalIds?: Set<number>;
    sinkingFundIds?: Set<number>;
    investmentIds?: Set<number>;
  }
): Promise<void> {
  if (opts.goalIds && opts.goalIds.size > 0) {
    for (const goalId of opts.goalIds) {
      try {
        const row = await db.getFirstAsync<{ total: number }>(
          'SELECT COALESCE(SUM(amount), 0) as total FROM savings_contributions WHERE goal_id = ?',
          [goalId]
        );
        const goal = await db.getFirstAsync<{ target_amount: number }>(
          'SELECT target_amount FROM savings_goals WHERE id = ?',
          [goalId]
        );
        if (goal) {
          const total = row?.total ?? 0;
          const isCompleted = goal.target_amount > 0 && total >= goal.target_amount ? 1 : 0;
          await db.runAsync(
            'UPDATE savings_goals SET current_amount = ?, is_completed = ? WHERE id = ?',
            [total, isCompleted, goalId]
          );
        }
      } catch {}
    }
  }

  if (opts.sinkingFundIds && opts.sinkingFundIds.size > 0) {
    for (const fundId of opts.sinkingFundIds) {
      try {
        const row = await db.getFirstAsync<{ total: number }>(
          'SELECT COALESCE(SUM(amount), 0) as total FROM sinking_fund_contributions WHERE fund_id = ?',
          [fundId]
        );
        await db.runAsync('UPDATE sinking_funds SET current_saved = ? WHERE id = ?', [
          row?.total ?? 0,
          fundId,
        ]);
      } catch {}
    }
  }

  if (opts.investmentIds && opts.investmentIds.size > 0) {
    for (const invId of opts.investmentIds) {
      try {
        const txRows = await db.getAllAsync<{
          type: string;
          units: number;
          amount: number;
          fees: number;
        }>(
          'SELECT type, units, amount, fees FROM investment_transactions WHERE investment_id = ? ORDER BY date ASC, id ASC',
          [invId]
        );
        if (txRows.length === 0) continue;

        let totalUnits = 0;
        let investedAmount = 0;
        for (const t of txRows) {
          if (t.type === 'buy' || t.type === 'sip' || t.type === 'bonus') {
            totalUnits += Number(t.units) || 0;
            investedAmount += (Number(t.amount) || 0) + (Number(t.fees) || 0);
          } else if (t.type === 'sell' || t.type === 'redeem') {
            const sellUnits = Number(t.units) || 0;
            const avg = totalUnits > 0 ? investedAmount / totalUnits : 0;
            totalUnits = Math.max(0, totalUnits - sellUnits);
            investedAmount = Math.max(0, investedAmount - avg * sellUnits);
          }
        }
        const inv = await db.getFirstAsync<{ current_price: number }>(
          'SELECT current_price FROM investments WHERE id = ?',
          [invId]
        );
        const avgBuyPrice = totalUnits > 0 ? investedAmount / totalUnits : 0;
        const currentPrice = inv?.current_price ?? 0;
        const currentValue = totalUnits > 0 && currentPrice > 0 ? totalUnits * currentPrice : investedAmount;

        await db.runAsync(
          'UPDATE investments SET total_units = ?, avg_buy_price = ?, invested_amount = ?, current_value = ? WHERE id = ?',
          [totalUnits, avgBuyPrice, investedAmount, currentValue, invId]
        );
      } catch {}
    }
  }
}
