import { initDatabase, getDatabase } from '../database';
import { calculateCurrentBalance, DebtRecord, DebtRepayment } from './DebtEngine';
import { validateSettlementAmount } from '../../utils/debtUtils';

const ALLOWED_DEBT_UPDATE_FIELDS = new Set([
  'name',
  'description',
  'principal',
  'interest_rate',
  'interest_type',
  'repayment_freq',
  'custom_freq_days',
  'start_date',
  'expected_end_date',
  'status',
  'direction',
]);

const ALLOWED_DEBT_REPAYMENT_FIELDS = new Set([
  'debt_id',
  'amount',
  'payment_date',
  'payment_type',
  'note',
  'account_id',
]);

// --- DEBT RECORDS ---

export const getDebtRecords = async (status?: DebtRecord['status'], direction?: DebtRecord['direction']): Promise<DebtRecord[]> => {
  await initDatabase();
  const db = getDatabase();
  
  let query = 'SELECT * FROM debt_records';
  const params: any[] = [];
  
  if (status || direction) {
    const conditions: string[] = [];
    if (status) {
      conditions.push('status = ?');
      params.push(status);
    }
    if (direction) {
      conditions.push('direction = ?');
      params.push(direction);
    }
    query += ' WHERE ' + conditions.join(' AND ');
  }
  
  query += ' ORDER BY created_at DESC';
  
  return await db.getAllAsync<DebtRecord>(query, params);
};

export const getDebtRecordById = async (id: number): Promise<DebtRecord | null> => {
  await initDatabase();
  const db = getDatabase();
  return await db.getFirstAsync<DebtRecord>('SELECT * FROM debt_records WHERE id = ?', [id]);
};

export const addDebtRecord = async (
  debt: Omit<DebtRecord, 'id' | 'created_at' | 'updated_at'>,
  options?: { accountId?: number | null }
): Promise<number> => {
  await initDatabase();
  const db = getDatabase();

  const now = new Date().toISOString();
  const timestamp = Date.now();
  let insertedId = 0;

  await db.withTransactionAsync(async () => {
    const result = await db.runAsync(
      `INSERT INTO debt_records (
        name, description, principal, interest_rate, interest_type,
        repayment_freq, custom_freq_days, start_date, expected_end_date,
        status, direction, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        debt.name,
        debt.description || null,
        debt.principal,
        debt.interest_rate,
        debt.interest_type,
        debt.repayment_freq,
        debt.custom_freq_days || null,
        debt.start_date,
        debt.expected_end_date || null,
        debt.status,
        debt.direction,
        now,
        now,
      ]
    );
    insertedId = result.lastInsertRowId;

    if (options?.accountId && debt.principal > 0) {
      const isBorrowed = debt.direction === 'borrowed';
      const delta = isBorrowed ? debt.principal : -debt.principal;
      await db.runAsync('UPDATE accounts SET balance = balance + ? WHERE id = ?', [
        delta,
        options.accountId,
      ]);

      const sub = isBorrowed ? 'Borrowed' : 'Lent';
      const desc = isBorrowed
        ? `[DebtTrackerInit #${insertedId}] Borrowed from ${debt.name}`
        : `[DebtTrackerInit #${insertedId}] Lent to ${debt.name}`;

      await db.runAsync(
        `INSERT INTO transactions (amount, category, subcategory, account_id, date, description, created_at, type)
         VALUES (?, 'Debt/Credit', ?, ?, ?, ?, ?, 'debt')`,
        [debt.principal, sub, options.accountId, now, desc, timestamp]
      );
    }
  });

  return insertedId;
};

export const updateDebtRecord = async (
  id: number,
  debt: Partial<Omit<DebtRecord, 'id' | 'created_at' | 'updated_at'>>
): Promise<void> => {
  await initDatabase();
  const db = getDatabase();

  const now = new Date().toISOString();
  const fields: string[] = [];
  const params: any[] = [];

  Object.entries(debt).forEach(([key, value]) => {
    if (value !== undefined && ALLOWED_DEBT_UPDATE_FIELDS.has(key)) {
      fields.push(`${key} = ?`);
      params.push(value);
    }
  });

  if (fields.length === 0) return;

  fields.push('updated_at = ?');
  params.push(now);
  params.push(id);

  await db.runAsync(`UPDATE debt_records SET ${fields.join(', ')} WHERE id = ?`, params);
};

export const deleteDebtRecord = async (id: number): Promise<void> => {
  await initDatabase();
  const db = getDatabase();
  
  // This will cascade delete the repayments due to foreign key constraint
  await db.runAsync('DELETE FROM debt_records WHERE id = ?', [id]);
};

export const markDebtAsCompleted = async (id: number): Promise<void> => {
  await updateDebtRecord(id, { status: 'completed' });
};

export const reopenDebtRecord = async (id: number): Promise<void> => {
  await updateDebtRecord(id, { status: 'active' });
};

// --- DEBT REPAYMENTS ---

export const getDebtRepayments = async (debtId: number): Promise<DebtRepayment[]> => {
  await initDatabase();
  const db = getDatabase();

  return await db.getAllAsync<DebtRepayment>(
    'SELECT * FROM debt_repayments WHERE debt_id = ? ORDER BY payment_date DESC, id DESC',
    [debtId]
  );
};

export const addDebtRepayment = async (
  repayment: Omit<DebtRepayment, 'id' | 'created_at'>,
  options?: { autoComplete?: boolean }
): Promise<number> => {
  await initDatabase();
  const db = getDatabase();

  const now = new Date().toISOString();
  const timestamp = Date.now();
  let insertedId = 0;

  await db.withTransactionAsync(async () => {
    const debt = await db.getFirstAsync<DebtRecord>('SELECT * FROM debt_records WHERE id = ?', [
      repayment.debt_id,
    ]);
    if (!debt) throw new Error('Debt not found');

    const existingRepayments = await db.getAllAsync<DebtRepayment>(
      'SELECT * FROM debt_repayments WHERE debt_id = ?',
      [repayment.debt_id]
    );
    const calc = calculateCurrentBalance(debt, existingRepayments);
    const check = validateSettlementAmount(repayment.amount, calc.currentBalance);
    if (!check.valid) {
      throw new Error(
        check.reason === 'ALREADY_SETTLED'
          ? 'ALREADY_SETTLED'
          : check.reason === 'EXCEEDS_REMAINING'
            ? 'EXCEEDS_REMAINING_AMOUNT'
            : 'INVALID_AMOUNT'
      );
    }

    const effectiveAmount = check.cappedAmount;
    const result = await db.runAsync(
      `INSERT INTO debt_repayments (debt_id, amount, payment_date, payment_type, note, account_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        repayment.debt_id,
        effectiveAmount,
        repayment.payment_date,
        repayment.payment_type,
        repayment.note || null,
        repayment.account_id || null,
        now,
      ]
    );
    insertedId = result.lastInsertRowId;

    if (repayment.account_id) {
      const isBorrowed = debt.direction === 'borrowed';
      const amountChange = isBorrowed ? -effectiveAmount : effectiveAmount;
      await db.runAsync('UPDATE accounts SET balance = balance + ? WHERE id = ?', [
        amountChange,
        repayment.account_id,
      ]);

      const sub = isBorrowed ? 'Repayment' : 'Received Back';
      const desc = isBorrowed
        ? `[DebtTracker #${insertedId}] Repaid to ${debt.name}`
        : `[DebtTracker #${insertedId}] Received from ${debt.name}`;

      await db.runAsync(
        `INSERT INTO transactions (amount, category, subcategory, account_id, date, description, created_at, type)
         VALUES (?, 'Debt/Credit', ?, ?, ?, ?, ?, 'debt')`,
        [effectiveAmount, sub, repayment.account_id, now, desc, timestamp]
      );
    }

    if (check.isFullSettlement || options?.autoComplete) {
      await db.runAsync(
        "UPDATE debt_records SET status = 'completed', updated_at = ? WHERE id = ?",
        [now, repayment.debt_id]
      );
    } else {
      await db.runAsync('UPDATE debt_records SET updated_at = ? WHERE id = ?', [
        now,
        repayment.debt_id,
      ]);
    }
  });

  return insertedId;
};

/**
 * Settles the entire remaining balance on a debt_record atomically:
 * credits/debits chosen account, inserts final repayment + ledger transaction, and sets status = 'completed'.
 */
export const settleDebtRecordCompletely = async (
  debtId: number,
  accountId: number | null,
  note: string = 'Settled in full'
): Promise<number> => {
  await initDatabase();
  const db = getDatabase();

  const now = new Date().toISOString();
  const todayISO = now.split('T')[0];
  const timestamp = Date.now();
  let settledAmount = 0;

  await db.withTransactionAsync(async () => {
    const debt = await db.getFirstAsync<DebtRecord>('SELECT * FROM debt_records WHERE id = ?', [
      debtId,
    ]);
    if (!debt) throw new Error('Debt not found');

    const existingRepayments = await db.getAllAsync<DebtRepayment>(
      'SELECT * FROM debt_repayments WHERE debt_id = ?',
      [debtId]
    );
    const calc = calculateCurrentBalance(debt, existingRepayments);
    const remaining = Math.max(0, Math.round(calc.currentBalance * 100) / 100);
    settledAmount = remaining;

    if (remaining > 0.005) {
      const paymentType = calc.accruedInterest > 0.01 ? 'both' : 'principal';
      const res = await db.runAsync(
        `INSERT INTO debt_repayments (debt_id, amount, payment_date, payment_type, note, account_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [debtId, remaining, todayISO, paymentType, note || 'Settled in full', accountId, now]
      );
      const insertedId = res.lastInsertRowId;

      if (accountId !== null) {
        const isBorrowed = debt.direction === 'borrowed';
        const delta = isBorrowed ? -remaining : remaining;
        await db.runAsync('UPDATE accounts SET balance = balance + ? WHERE id = ?', [
          delta,
          accountId,
        ]);

        const sub = isBorrowed ? 'Repayment' : 'Received Back';
        const desc = isBorrowed
          ? `[DebtTracker #${insertedId}] Settled debt to ${debt.name}`
          : `[DebtTracker #${insertedId}] Settled receivable from ${debt.name}`;

        await db.runAsync(
          `INSERT INTO transactions (amount, category, subcategory, account_id, date, description, created_at, type)
           VALUES (?, 'Debt/Credit', ?, ?, ?, ?, ?, 'debt')`,
          [remaining, sub, accountId, now, desc, timestamp]
        );
      }
    }

    await db.runAsync(
      "UPDATE debt_records SET status = 'completed', updated_at = ? WHERE id = ?",
      [now, debtId]
    );
  });

  return settledAmount;
};

export const updateDebtRepayment = async (
  id: number,
  repayment: Partial<Omit<DebtRepayment, 'id' | 'created_at'>>
): Promise<void> => {
  const fields: string[] = [];
  const params: any[] = [];

  Object.entries(repayment).forEach(([key, value]) => {
    if (value !== undefined && ALLOWED_DEBT_REPAYMENT_FIELDS.has(key)) {
      fields.push(`${key} = ?`);
      params.push(value ?? null);
    }
  });

  if (fields.length === 0) return;

  await initDatabase();
  const db = getDatabase();
  const now = new Date().toISOString();

  await db.withTransactionAsync(async () => {
    const oldRepayment = await db.getFirstAsync<DebtRepayment>(
      'SELECT * FROM debt_repayments WHERE id = ?',
      [id]
    );
    if (!oldRepayment) return;

    const targetDebtId = repayment.debt_id ?? oldRepayment.debt_id;
    const debt = await db.getFirstAsync<DebtRecord>(
      'SELECT * FROM debt_records WHERE id = ?',
      [targetDebtId]
    );
    if (!debt) throw new Error('Debt not found');

    const isBorrowed = debt.direction === 'borrowed';

    // 1. Revert old account balance impact (if old debt had same direction; fetch old debt if debt_id changed)
    if (oldRepayment.account_id) {
      const oldDebt =
        targetDebtId === oldRepayment.debt_id
          ? debt
          : await db.getFirstAsync<DebtRecord>('SELECT * FROM debt_records WHERE id = ?', [
              oldRepayment.debt_id,
            ]);
      if (oldDebt) {
        const revertDelta =
          oldDebt.direction === 'borrowed' ? oldRepayment.amount : -oldRepayment.amount;
        await db.runAsync('UPDATE accounts SET balance = balance + ? WHERE id = ?', [
          revertDelta,
          oldRepayment.account_id,
        ]);
      }
    }

    // 2. Update the repayment record
    const updateParams = [...params, id];
    await db.runAsync(`UPDATE debt_repayments SET ${fields.join(', ')} WHERE id = ?`, updateParams);

    const nextAmount = repayment.amount !== undefined ? repayment.amount : oldRepayment.amount;
    const nextAccountId =
      repayment.account_id !== undefined ? repayment.account_id : oldRepayment.account_id;
    const nextDate =
      repayment.payment_date !== undefined ? repayment.payment_date : oldRepayment.payment_date;

    // 3. Apply new account balance impact
    if (nextAccountId) {
      const applyDelta = isBorrowed ? -nextAmount : nextAmount;
      await db.runAsync('UPDATE accounts SET balance = balance + ? WHERE id = ?', [
        applyDelta,
        nextAccountId,
      ]);
    }

    // 4. Sync linked [DebtTracker #<id>] transaction if present (or remove/create as needed)
    const linkedTx = await db.getFirstAsync<{ id: number }>(
      'SELECT id FROM transactions WHERE description LIKE ?',
      [`[DebtTracker #${id}]%`]
    );

    if (linkedTx) {
      if (!nextAccountId) {
        await db.runAsync('DELETE FROM transactions WHERE id = ?', [linkedTx.id]);
      } else {
        const sub = isBorrowed ? 'Repayment' : 'Received Back';
        const desc = isBorrowed
          ? `[DebtTracker #${id}] Repaid to ${debt.name}`
          : `[DebtTracker #${id}] Received from ${debt.name}`;
        await db.runAsync(
          'UPDATE transactions SET amount = ?, subcategory = ?, account_id = ?, date = ?, description = ? WHERE id = ?',
          [nextAmount, sub, nextAccountId, nextDate, desc, linkedTx.id]
        );
      }
    } else if (nextAccountId) {
      const sub = isBorrowed ? 'Repayment' : 'Received Back';
      const desc = isBorrowed
        ? `[DebtTracker #${id}] Repaid to ${debt.name}`
        : `[DebtTracker #${id}] Received from ${debt.name}`;
      await db.runAsync(
        `INSERT INTO transactions (amount, category, subcategory, account_id, date, description, created_at, type)
         VALUES (?, 'Debt/Credit', ?, ?, ?, ?, ?, 'debt')`,
        [nextAmount, sub, nextAccountId, nextDate, desc, Date.now()]
      );
    }

    // 5. Recompute debt_records.status for affected debt(s)
    const recomputeDebtStatus = async (d: DebtRecord) => {
      const reps = await db.getAllAsync<DebtRepayment>(
        'SELECT * FROM debt_repayments WHERE debt_id = ?',
        [d.id]
      );
      const calc = calculateCurrentBalance(d, reps);
      if (d.status !== 'written_off') {
        const nextStatus = calc.currentBalance <= 0.01 ? 'completed' : 'active';
        await db.runAsync('UPDATE debt_records SET status = ?, updated_at = ? WHERE id = ?', [
          nextStatus,
          now,
          d.id,
        ]);
      } else {
        await db.runAsync('UPDATE debt_records SET updated_at = ? WHERE id = ?', [now, d.id]);
      }
    };

    await recomputeDebtStatus(debt);
    if (targetDebtId !== oldRepayment.debt_id) {
      const oldDebt = await db.getFirstAsync<DebtRecord>(
        'SELECT * FROM debt_records WHERE id = ?',
        [oldRepayment.debt_id]
      );
      if (oldDebt) await recomputeDebtStatus(oldDebt);
    }
  });
};

export const deleteDebtRepayment = async (id: number): Promise<void> => {
  await initDatabase();
  const db = getDatabase();
  const now = new Date().toISOString();

  await db.withTransactionAsync(async () => {
    const repayment = await db.getFirstAsync<DebtRepayment>('SELECT * FROM debt_repayments WHERE id = ?', [id]);
    if (!repayment) return;

    const debt = await db.getFirstAsync<DebtRecord>('SELECT * FROM debt_records WHERE id = ?', [repayment.debt_id]);

    if (repayment.account_id && debt) {
      const amountChange = debt.direction === 'borrowed' ? repayment.amount : -repayment.amount;
      await db.runAsync('UPDATE accounts SET balance = balance + ? WHERE id = ?', [amountChange, repayment.account_id]);
    }

    await db.runAsync('DELETE FROM transactions WHERE description LIKE ?', [`[DebtTracker #${id}]%`]);
    await db.runAsync('DELETE FROM debt_repayments WHERE id = ?', [id]);

    if (debt && debt.status === 'completed') {
      const remainingRepayments = await db.getAllAsync<DebtRepayment>(
        'SELECT * FROM debt_repayments WHERE debt_id = ?',
        [repayment.debt_id]
      );
      const nextCalc = calculateCurrentBalance(debt, remainingRepayments);
      if (nextCalc.currentBalance > 0.01) {
        await db.runAsync("UPDATE debt_records SET status = 'active', updated_at = ? WHERE id = ?", [
          now,
          repayment.debt_id,
        ]);
      }
    }
  });
};

// --- DEBT SUMMARY ---

export const getDebtSummary = async () => {
  await initDatabase();
  const _db = getDatabase();
  
  const debts = await getDebtRecords('active');
  const summary = {
    totalOwed: 0,
    totalOwedToMe: 0,
    overdueCount: 0,
    activeBorrowedCount: 0,
    activeLentCount: 0
  };
  
  for (const debt of debts) {
    const repayments = await getDebtRepayments(debt.id);
    
    // Simple balance calculation for summary
    const totalRepaid = repayments.reduce((sum, r) => sum + r.amount, 0);
    const currentBalance = debt.principal - totalRepaid;
    
    if (debt.direction === 'borrowed') {
      summary.totalOwed += Math.max(0, currentBalance);
      summary.activeBorrowedCount++;
    } else {
      summary.totalOwedToMe += Math.max(0, currentBalance);
      summary.activeLentCount++;
    }
    
    // Check if overdue (simplified check - would need full calculation in real implementation)
    const lastPayment = repayments[0];
    if (lastPayment && debt.repayment_freq === 'monthly') {
      const lastPaymentDate = new Date(lastPayment.payment_date);
      const nextDueDate = new Date(lastPaymentDate);
      nextDueDate.setMonth(nextDueDate.getMonth() + 1);
      
      if (nextDueDate < new Date()) {
        summary.overdueCount++;
      }
    }
  }
  
  return summary;
};
