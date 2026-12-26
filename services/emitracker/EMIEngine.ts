import { getDatabase } from '../database';
import { format, addDays } from 'date-fns';
import { generateAmortizationSchedule } from './EMICalculators';

// Re-export all calculators and calculation types for 100% backwards compatibility
export * from './EMICalculators';

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// INTERFACES
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export interface EMIRecord {
  id: number;
  name: string;
  lender_name: string | null;
  principal: number;
  total_amount: number;
  emi_amount: number;
  interest_rate: number;
  tenure_months: number;
  start_date: string;
  due_day: number;
  is_autopay: number;
  autopay_account_id: number | null;
  status: string;
  category: string;
  notes: string | null;
  processing_fee?: number;
  documentation_fee?: number;
  prepayment_penalty_pct?: number;
  late_fee_per_month?: number;
  total_one_time_fees?: number;
  effective_apr?: number;
  foreclosure_penalty_pct?: number;
  tax_section?: string | null;
  is_floating_rate?: number;
  created_at: string;
  updated_at: string;
}

export interface EMIPayment {
  id: number;
  emi_id: number;
  month_number: number;
  due_date: string;
  paid_date: string | null;
  amount_paid: number | null;
  principal_component: number | null;
  interest_component: number | null;
  outstanding_balance: number | null;
  fees_component?: number | null;
  payment_status: 'pending' | 'paid' | 'overdue' | 'skipped';
  payment_mode: string | null;
  account_id: number | null;
  transaction_id: number | null;
  notes: string | null;
  created_at: string;
}

export interface EMIFee {
  id: number;
  emi_id: number;
  fee_name: string;
  fee_type: 'recurring' | 'one_time';
  amount: number;
  frequency: 'monthly' | 'quarterly' | 'annually' | 'once';
  applies_from_month: number;
  applies_to_month: number | null;
  notes: string | null;
  created_at: string;
}

export interface AmortizationSchedule {
  month_number: number;
  due_date: string;
  emi_amount: number;
  principal_component: number;
  interest_component: number;
  outstanding_balance: number;
  payment_status: 'pending' | 'paid' | 'overdue' | 'skipped';
}

export interface EMICalculationResult {
  emi_amount: number;
  total_amount: number;
  total_interest: number;
  amortization_schedule: AmortizationSchedule[];
}

const ALLOWED_EMI_RECORD_FIELDS = new Set<string>([
  'name',
  'lender_name',
  'principal',
  'total_amount',
  'emi_amount',
  'interest_rate',
  'tenure_months',
  'start_date',
  'due_day',
  'is_autopay',
  'autopay_account_id',
  'status',
  'category',
  'notes',
  'processing_fee',
  'documentation_fee',
  'prepayment_penalty_pct',
  'late_fee_per_month',
  'total_one_time_fees',
  'effective_apr',
  'foreclosure_penalty_pct',
  'tax_section',
  'is_floating_rate',
]);

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// DATABASE OPERATIONS
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

/**
 * Create a new EMI record with its payment schedule
 */
export const createEMIRecord = async (
  record: Omit<EMIRecord, 'id' | 'created_at' | 'updated_at'>
): Promise<number> => {
  const db = getDatabase();
  if (!db) throw new Error('Database not initialized');

  const calculation = generateAmortizationSchedule(
    record.principal,
    record.interest_rate,
    record.tenure_months,
    record.start_date,
    record.due_day
  );

  let emiId = 0;

  await db.withTransactionAsync(async () => {
    const result = await db.runAsync(
      `INSERT INTO emi_records 
      (name, lender_name, principal, total_amount, emi_amount, interest_rate, tenure_months, 
       start_date, due_day, is_autopay, autopay_account_id, status, category, notes,
       processing_fee, documentation_fee, prepayment_penalty_pct, late_fee_per_month,
       total_one_time_fees, effective_apr, foreclosure_penalty_pct, tax_section, is_floating_rate,
       created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`,
      [
        record.name,
        record.lender_name,
        record.principal,
        record.total_amount ?? calculation.total_amount,
        record.emi_amount ?? calculation.emi_amount,
        record.interest_rate,
        record.tenure_months,
        record.start_date,
        record.due_day,
        record.is_autopay,
        record.autopay_account_id,
        record.status,
        record.category,
        record.notes,
        record.processing_fee ?? 0,
        record.documentation_fee ?? 0,
        record.prepayment_penalty_pct ?? 0,
        record.late_fee_per_month ?? 0,
        record.total_one_time_fees ?? 0,
        record.effective_apr ?? 0,
        record.foreclosure_penalty_pct ?? 0,
        record.tax_section ?? null,
        record.is_floating_rate ?? 0,
      ]
    );

    emiId = result.lastInsertRowId;

    for (const payment of calculation.amortization_schedule) {
      await db.runAsync(
        `INSERT INTO emi_payments 
        (emi_id, month_number, due_date, amount_paid, principal_component, interest_component, 
         outstanding_balance, payment_status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
        [
          emiId,
          payment.month_number,
          payment.due_date,
          payment.emi_amount,
          payment.principal_component,
          payment.interest_component,
          payment.outstanding_balance,
          payment.payment_status,
        ]
      );
    }
  });

  return emiId;
};

/**
 * Get all EMI records
 */
export const getEMIRecords = async (): Promise<EMIRecord[]> => {
  const db = getDatabase();
  if (!db) return [];
  return await db.getAllAsync<EMIRecord>(
    'SELECT * FROM emi_records ORDER BY created_at DESC'
  );
};

/**
 * Get a single EMI record by ID
 */
export const getEMIRecord = async (id: number): Promise<EMIRecord | null> => {
  const db = getDatabase();
  if (!db) return null;
  const result = await db.getFirstAsync<EMIRecord>(
    'SELECT * FROM emi_records WHERE id = ?',
    [id]
  );
  return result || null;
};

/**
 * Update an EMI record
 */
export const updateEMIRecord = async (
  id: number,
  updates: Partial<Omit<EMIRecord, 'id' | 'created_at'>>
): Promise<void> => {
  const db = getDatabase();
  if (!db) throw new Error('Database not initialized');

  const fields: string[] = [];
  const values: any[] = [];

  Object.entries(updates).forEach(([key, value]) => {
    if (value !== undefined && ALLOWED_EMI_RECORD_FIELDS.has(key)) {
      fields.push(`${key} = ?`);
      values.push(value);
    }
  });

  if (fields.length === 0) return;

  fields.push("updated_at = datetime('now')");
  values.push(id);

  await db.runAsync(
    `UPDATE emi_records SET ${fields.join(', ')} WHERE id = ?`,
    values
  );
};

/**
 * Delete an EMI record (cascades to payments and fees)
 */
export const deleteEMIRecord = async (id: number): Promise<void> => {
  const db = getDatabase();
  if (!db) throw new Error('Database not initialized');
  await db.runAsync('DELETE FROM emi_records WHERE id = ?', [id]);
};

/**
 * Get all payments for an EMI record
 */
export const getEMIPayments = async (emiId: number): Promise<EMIPayment[]> => {
  const db = getDatabase();
  if (!db) return [];
  return await db.getAllAsync<EMIPayment>(
    'SELECT * FROM emi_payments WHERE emi_id = ? ORDER BY month_number ASC',
    [emiId]
  );
};

/**
 * Mark a payment as paid
 */
export const markPaymentAsPaid = async (
  paymentId: number,
  paidDate: string,
  amountPaid: number,
  accountId: number | null,
  transactionId: number | null,
  notes: string | null,
  feesComponent: number = 0
): Promise<void> => {
  const db = getDatabase();
  if (!db) throw new Error('Database not initialized');

  await db.withTransactionAsync(async () => {
    const payment = await db.getFirstAsync<EMIPayment>('SELECT * FROM emi_payments WHERE id = ?', [paymentId]);
    if (!payment || payment.payment_status === 'paid') return;

    await db.runAsync(
      `UPDATE emi_payments 
      SET paid_date = ?, amount_paid = ?, fees_component = ?, payment_status = 'paid', 
          account_id = ?, transaction_id = ?, notes = ?, created_at = datetime('now')
      WHERE id = ?`,
      [paidDate, amountPaid, feesComponent, accountId, transactionId, notes, paymentId]
    );

    if (accountId) {
      const totalDeduction = amountPaid + (feesComponent || 0);
      await db.runAsync('UPDATE accounts SET balance = balance - ? WHERE id = ?', [totalDeduction, accountId]);
    }
  });
};

/**
 * Revert a paid payment back to pending
 */
export const revertPaymentStatus = async (paymentId: number): Promise<void> => {
  const db = getDatabase();
  if (!db) throw new Error('Database not initialized');

  await db.withTransactionAsync(async () => {
    const payment = await db.getFirstAsync<EMIPayment>('SELECT * FROM emi_payments WHERE id = ?', [paymentId]);
    if (!payment || payment.payment_status !== 'paid') return;

    if (payment.account_id && payment.amount_paid) {
      const totalRefund = payment.amount_paid + (payment.fees_component || 0);
      await db.runAsync('UPDATE accounts SET balance = balance + ? WHERE id = ?', [totalRefund, payment.account_id]);
    }

    await db.runAsync(
      `UPDATE emi_payments 
       SET paid_date = NULL, amount_paid = NULL, fees_component = 0, payment_status = 'pending', 
           account_id = NULL, transaction_id = NULL, notes = NULL, created_at = datetime('now')
       WHERE id = ?`,
      [paymentId]
    );
  });
};

/**
 * Update payment status
 */
export const updatePaymentStatus = async (
  paymentId: number,
  status: 'pending' | 'paid' | 'overdue' | 'skipped'
): Promise<void> => {
  const db = getDatabase();
  if (!db) throw new Error('Database not initialized');

  await db.runAsync(
    'UPDATE emi_payments SET payment_status = ? WHERE id = ?',
    [status, paymentId]
  );
};

/**
 * Get overdue payments for all active EMIs
 */
export const getOverduePayments = async (): Promise<EMIPayment[]> => {
  const db = getDatabase();
  if (!db) return [];
  const today = format(new Date(), 'yyyy-MM-dd');

  return await db.getAllAsync<EMIPayment>(
    `SELECT ep.*, er.name as emi_name, er.lender_name, er.emi_amount
     FROM emi_payments ep
     JOIN emi_records er ON ep.emi_id = er.id
     WHERE er.status = 'active' 
       AND ep.payment_status = 'pending' 
       AND ep.due_date < ?
     ORDER BY ep.due_date ASC`,
    [today]
  );
};

/**
 * Get upcoming payments (next 30 days)
 */
export const getUpcomingPayments = async (): Promise<EMIPayment[]> => {
  const db = getDatabase();
  if (!db) return [];
  const today = format(new Date(), 'yyyy-MM-dd');
  const thirtyDaysLater = format(addDays(new Date(), 30), 'yyyy-MM-dd');

  return await db.getAllAsync<EMIPayment>(
    `SELECT ep.*, er.name as emi_name, er.lender_name, er.emi_amount
     FROM emi_payments ep
     JOIN emi_records er ON ep.emi_id = er.id
     WHERE er.status = 'active' 
       AND ep.payment_status = 'pending' 
       AND ep.due_date >= ? 
       AND ep.due_date <= ?
     ORDER BY ep.due_date ASC`,
    [today, thirtyDaysLater]
  );
};

/**
 * Get EMI summary statistics
 */
export const getEMISummary = async (): Promise<{
  total_active: number;
  total_paid: number;
  total_pending: number;
  total_overdue: number;
  total_emi_amount: number;
  total_paid_amount: number;
}> => {
  const db = getDatabase();
  if (!db) {
    return {
      total_active: 0,
      total_paid: 0,
      total_pending: 0,
      total_overdue: 0,
      total_emi_amount: 0,
      total_paid_amount: 0,
    };
  }

  const activeRecords = await db.getFirstAsync<{ count: number }>(
    "SELECT COUNT(*) as count FROM emi_records WHERE status = 'active'"
  );
  const paidPayments = await db.getFirstAsync<{ count: number; total: number }>(
    `SELECT COUNT(*) as count, COALESCE(SUM(amount_paid), 0) as total 
     FROM emi_payments WHERE payment_status = 'paid'`
  );
  const pendingPayments = await db.getFirstAsync<{ count: number }>(
    `SELECT COUNT(*) as count 
     FROM emi_payments ep
     JOIN emi_records er ON ep.emi_id = er.id
     WHERE er.status = 'active' AND ep.payment_status = 'pending'`
  );

  const today = format(new Date(), 'yyyy-MM-dd');
  const overduePayments = await db.getFirstAsync<{ count: number }>(
    `SELECT COUNT(*) as count 
     FROM emi_payments ep
     JOIN emi_records er ON ep.emi_id = er.id
     WHERE er.status = 'active' AND ep.payment_status = 'pending' AND ep.due_date < ?`,
    [today]
  );

  const totalEMIAmount = await db.getFirstAsync<{ total: number }>(
    `SELECT COALESCE(SUM(emi_amount), 0) as total 
     FROM emi_records WHERE status = 'active'`
  );

  return {
    total_active: activeRecords?.count || 0,
    total_paid: paidPayments?.count || 0,
    total_pending: pendingPayments?.count || 0,
    total_overdue: overduePayments?.count || 0,
    total_emi_amount: totalEMIAmount?.total || 0,
    total_paid_amount: paidPayments?.total || 0,
  };
};

/**
 * Update payment statuses based on current date
 */
export const updatePaymentStatuses = async (): Promise<void> => {
  const db = getDatabase();
  if (!db) return;
  const today = format(new Date(), 'yyyy-MM-dd');

  await db.runAsync(
    `UPDATE emi_payments 
     SET payment_status = 'overdue'
     WHERE payment_status = 'pending' 
       AND due_date < ?
       AND emi_id IN (SELECT id FROM emi_records WHERE status = 'active')`,
    [today]
  );
};

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// EMI FEES CRUD OPERATIONS
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export const getEMIFees = async (emiId: number): Promise<EMIFee[]> => {
  const db = getDatabase();
  if (!db) return [];
  return await db.getAllAsync<EMIFee>(
    'SELECT * FROM emi_fees WHERE emi_id = ? ORDER BY id ASC',
    [emiId]
  );
};

export const addEMIFee = async (
  emiId: number,
  fee: Omit<EMIFee, 'id' | 'emi_id' | 'created_at'>
): Promise<number> => {
  const db = getDatabase();
  if (!db) throw new Error('Database not initialized');
  const result = await db.runAsync(
    `INSERT INTO emi_fees (emi_id, fee_name, fee_type, amount, frequency, applies_from_month, applies_to_month, notes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
    [
      emiId,
      fee.fee_name,
      fee.fee_type || 'recurring',
      fee.amount,
      fee.frequency || 'monthly',
      fee.applies_from_month ?? 1,
      fee.applies_to_month ?? null,
      fee.notes ?? null,
    ]
  );
  return result.lastInsertRowId;
};

export const updateEMIFee = async (
  feeId: number,
  updates: Partial<Omit<EMIFee, 'id' | 'emi_id' | 'created_at'>>
): Promise<void> => {
  const db = getDatabase();
  if (!db) throw new Error('Database not initialized');
  const fields: string[] = [];
  const values: any[] = [];
  for (const [k, v] of Object.entries(updates)) {
    if (v !== undefined) {
      fields.push(`${k} = ?`);
      values.push(v);
    }
  }
  if (fields.length === 0) return;
  values.push(feeId);
  await db.runAsync(`UPDATE emi_fees SET ${fields.join(', ')} WHERE id = ?`, values);
};

export const deleteEMIFee = async (feeId: number): Promise<void> => {
  const db = getDatabase();
  if (!db) throw new Error('Database not initialized');
  await db.runAsync('DELETE FROM emi_fees WHERE id = ?', [feeId]);
};
