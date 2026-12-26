import * as SQLite from 'expo-sqlite';
import { format } from 'date-fns';
import {
  addTransactionWithinTx,
  addTransferWithinTx,
  getDatabase,
  initDatabase,
} from '../database';
import { ensureInvestmentSystemAccountId } from '../accountQueries';
import { getCurrentFY } from '../taxplanner/taxPlannerService';
import {
  computeFdAccruedValue,
  computeFIFO,
  computeXIRR,
  FIFOTxInput,
  inferAssetClass,
  InvestmentAssetClass,
  XIRRCashflow,
} from '../../utils/investmentMath';
import { roundToDecimal, safeDivide } from '../../utils/mathUtils';

export type InvestmentType =
  | 'mutual_fund'
  | 'stock'
  | 'fd'
  | 'rd'
  | 'ppf'
  | 'epf'
  | 'nps'
  | 'gold'
  | 'ssy'
  | 'other';

export interface InvestmentHolding {
  id: number;
  name: string;
  type: InvestmentType;
  asset_class: InvestmentAssetClass;
  symbol_or_code: string | null;
  isin: string | null;
  scheme_category: string | null;
  folio_number: string | null;
  account_id: number | null;
  total_units: number;
  avg_buy_price: number;
  invested_amount: number;
  current_price: number;
  current_value: number;
  interest_rate: number | null;
  compounding_freq: string | null;
  monthly_installment: number | null;
  start_date: string | null;
  maturity_date: string | null;
  last_nav_date: string | null;
  tax_section: string | null;
  notes: string | null;
  is_archived: number;
  created_at: number;
  updated_at: number;
  pendingUnitsCount?: number;
  unrealizedGain?: number;
  unrealizedGainPct?: number;
  xirr?: number | null;
}

export interface InvestmentTransactionRow {
  id: number;
  investment_id: number;
  type: FIFOTxInput['type'];
  units: number;
  price_per_unit: number;
  amount: number;
  fees: number;
  date: string;
  account_id: number | null;
  transaction_id: number | null;
  paired_tx_id: number | null;
  status: 'settled' | 'units_pending';
  realized_gain: number | null;
  tax_deduction_id: number | null;
  notes: string | null;
  created_at: number;
}

export interface PortfolioSummary {
  totalInvested: number;
  totalCurrentValue: number;
  totalUnrealizedGain: number;
  totalUnrealizedPct: number;
  totalRealizedGain: number;
  portfolioXirr: number | null;
  pendingUnitsTxCount: number;
  byAssetClass: Record<InvestmentAssetClass, { invested: number; current: number; pct: number }>;
  holdings: InvestmentHolding[];
}

/**
 * Recomputes holding aggregates cleanly from all ledger rows inside the caller's DB transaction.
 */
export async function recomputeHoldingWithinTx(
  db: SQLite.SQLiteDatabase,
  investmentId: number
): Promise<void> {
  const holding = await db.getFirstAsync<InvestmentHolding>(
    'SELECT * FROM investments WHERE id = ?',
    [investmentId]
  );
  if (!holding) return;

  const txs = await db.getAllAsync<InvestmentTransactionRow>(
    'SELECT * FROM investment_transactions WHERE investment_id = ? ORDER BY date ASC, id ASC',
    [investmentId]
  );

  const fifo = computeFIFO(txs);

  // Sync computed realized_gain back on sell rows so tax/analytics queries stay exact
  for (const [txIdStr, gain] of Object.entries(fifo.txRealizedGains)) {
    await db.runAsync(
      'UPDATE investment_transactions SET realized_gain = ? WHERE id = ?',
      [gain, Number(txIdStr)]
    );
  }

  let currentValue = holding.current_value;
  let currentPrice = holding.current_price;

  const todayStr = format(new Date(), 'yyyy-MM-dd');

  if (holding.type === 'fd' && holding.interest_rate && holding.start_date) {
    currentValue =
      fifo.investedAmount > 0
        ? computeFdAccruedValue(
            fifo.investedAmount,
            holding.interest_rate,
            holding.start_date,
            todayStr,
            holding.maturity_date,
            holding.compounding_freq || 'quarterly'
          )
        : 0;
    currentPrice = currentValue;
  } else if (holding.type === 'rd' && holding.interest_rate) {
    // Sum each actual RD installment accrued over elapsed days at quarterly rate
    const paidInstallments = txs.filter(
      (t) => t.type === 'buy' || t.type === 'sip'
    );
    if (paidInstallments.length > 0 && fifo.investedAmount > 0) {
      let rdTotal = 0;
      for (const inst of paidInstallments) {
        rdTotal += computeFdAccruedValue(
          inst.amount,
          holding.interest_rate,
          inst.date,
          todayStr,
          holding.maturity_date,
          'quarterly'
        );
      }
      currentValue = roundToDecimal(rdTotal, 2);
      currentPrice = currentValue;
    } else {
      currentValue = fifo.investedAmount;
    }
  } else if (fifo.totalUnits > 0) {
    const unitPrice = currentPrice > 0 ? currentPrice : fifo.avgBuyPrice;
    currentPrice = unitPrice;
    currentValue = roundToDecimal(fifo.totalUnits * unitPrice + fifo.pendingAmount, 2);
  } else if (fifo.pendingAmount > 0) {
    currentValue = roundToDecimal(fifo.pendingAmount, 2);
  } else if (txs.length > 0 && fifo.totalUnits <= 0 && fifo.pendingAmount <= 0) {
    currentValue = 0;
  }

  await db.runAsync(
    `UPDATE investments
     SET total_units = ?, avg_buy_price = ?, invested_amount = ?, current_price = ?, current_value = ?, updated_at = ?
     WHERE id = ?`,
    [
      fifo.totalUnits,
      fifo.avgBuyPrice,
      fifo.investedAmount,
      currentPrice,
      currentValue,
      Date.now(),
      investmentId,
    ]
  );
}

/**
 * Atomic Buy/SIP helper usable directly inside Salary Allocation Wizard or standalone transaction.
 */
export async function recordInvestmentBuyWithinTx(
  db: SQLite.SQLiteDatabase,
  input: {
    investmentId: number;
    amount: number;
    units?: number;
    pricePerUnit?: number;
    fees?: number;
    date: string;
    sourceAccountId?: number | null;
    type?: 'buy' | 'sip';
    status?: 'settled' | 'units_pending';
    notes?: string;
    logTaxDeduction?: boolean;
  }
): Promise<number> {
  const holding = await db.getFirstAsync<InvestmentHolding>(
    'SELECT * FROM investments WHERE id = ?',
    [input.investmentId]
  );
  if (!holding) throw new Error('Investment holding not found');

  const fees = input.fees ?? 0;
  const pricePerUnit = input.pricePerUnit ?? holding.current_price ?? 0;
  const units =
    input.status === 'units_pending'
      ? 0
      : input.units !== undefined
        ? input.units
        : pricePerUnit > 0
          ? roundToDecimal(input.amount / pricePerUnit, 4)
          : 0;
  const status: 'settled' | 'units_pending' =
    input.status ?? (units > 0 ? 'settled' : 'units_pending');

  let transactionId: number | null = null;
  let pairedTxId: number | null = null;

  if (input.sourceAccountId) {
    const sysAccRow = await db.getFirstAsync<{ id: number }>(
      `SELECT id FROM accounts WHERE is_system = 1 AND name = 'Investment Portfolio' LIMIT 1`
    );
    const sysAccId =
      sysAccRow?.id ??
      (
        await db.runAsync(
          `INSERT INTO accounts (name, balance, type, purpose, exclude_from_main_balance, target_amount, is_system)
           VALUES ('Investment Portfolio', 0, 'investment', 'investment', 1, NULL, 1)`
        )
      ).lastInsertRowId;

    const totalCash = input.amount + fees;
    const transferRes = await addTransferWithinTx(
      db,
      totalCash,
      input.sourceAccountId,
      sysAccId,
      input.date,
      `${input.type === 'sip' ? 'SIP' : 'Invest'}: ${holding.name}`,
      { investmentId: input.investmentId, source: 'investment' }
    );
    transactionId = transferRes.outTxId;
    pairedTxId = transferRes.inTxId;
  }

  let taxDeductionId: number | null = null;
  if (input.logTaxDeduction && holding.tax_section) {
    const fy = getCurrentFY();
    const resTax = await db.runAsync(
      `INSERT INTO tax_deductions (financial_year, section, instrument_type, amount, date_invested, notes, linked_transaction_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        fy,
        holding.tax_section,
        holding.name,
        input.amount,
        input.date,
        input.notes || `Auto-logged from ${holding.name}`,
        transactionId,
      ]
    );
    taxDeductionId = resTax.lastInsertRowId;
  }

  const res = await db.runAsync(
    `INSERT INTO investment_transactions
     (investment_id, type, units, price_per_unit, amount, fees, date, account_id, transaction_id, paired_tx_id, status, notes, tax_deduction_id, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.investmentId,
      input.type ?? 'buy',
      units,
      pricePerUnit,
      input.amount,
      fees,
      input.date,
      input.sourceAccountId ?? null,
      transactionId,
      pairedTxId,
      status,
      input.notes ?? null,
      taxDeductionId,
      Date.now(),
    ]
  );

  // If unit price updated and units are settled, update latest holding current_price if empty or newer
  if (pricePerUnit > 0 && status === 'settled') {
    await db.runAsync(
      `UPDATE investments SET current_price = CASE WHEN current_price <= 0 THEN ? ELSE current_price END WHERE id = ?`,
      [pricePerUnit, input.investmentId]
    );
  }

  await recomputeHoldingWithinTx(db, input.investmentId);
  return res.lastInsertRowId;
}

export async function createHoldingWithInitialEntry(input: {
  name: string;
  type: InvestmentType;
  asset_class?: InvestmentAssetClass;
  symbol_or_code?: string | null;
  isin?: string | null;
  scheme_category?: string | null;
  folio_number?: string | null;
  account_id?: number | null;
  interest_rate?: number | null;
  compounding_freq?: string | null;
  monthly_installment?: number | null;
  start_date?: string | null;
  maturity_date?: string | null;
  tax_section?: string | null;
  notes?: string | null;
  initialAmount?: number;
  initialUnits?: number;
  initialPrice?: number;
  deductFromAccount?: boolean;
  entryDate?: string;
  logTaxDeduction?: boolean;
}): Promise<number> {
  await initDatabase();
  const db = getDatabase();
  const now = Date.now();
  const today = input.entryDate || format(new Date(), 'yyyy-MM-dd');
  const assetClass = input.asset_class || inferAssetClass(input.type, input.scheme_category);

  let holdingId = 0;
  await db.withTransactionAsync(async () => {
    const res = await db.runAsync(
      `INSERT INTO investments
       (name, type, asset_class, symbol_or_code, isin, scheme_category, folio_number, account_id,
        total_units, avg_buy_price, invested_amount, current_price, current_value,
        interest_rate, compounding_freq, monthly_installment, start_date, maturity_date, tax_section, notes, is_archived, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, ?, 0, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      [
        input.name.trim(),
        input.type,
        assetClass,
        input.symbol_or_code || null,
        input.isin || null,
        input.scheme_category || null,
        input.folio_number || null,
        input.account_id || null,
        input.initialPrice ?? 0,
        input.interest_rate ?? null,
        input.compounding_freq || 'quarterly',
        input.monthly_installment ?? null,
        input.start_date || today,
        input.maturity_date || null,
        input.tax_section || null,
        input.notes || null,
        now,
        now,
      ]
    );
    holdingId = res.lastInsertRowId;

    if (input.initialAmount && input.initialAmount > 0) {
      await recordInvestmentBuyWithinTx(db, {
        investmentId: holdingId,
        amount: input.initialAmount,
        units: input.initialUnits,
        pricePerUnit: input.initialPrice,
        date: input.start_date || today,
        sourceAccountId: input.deductFromAccount ? (input.account_id ?? null) : null,
        type: 'buy',
        status:
          input.type === 'fd' || input.type === 'rd' || input.type === 'ppf' || input.type === 'epf' || input.type === 'ssy'
            ? 'settled'
            : undefined,
        notes: 'Initial investment',
        logTaxDeduction: input.logTaxDeduction,
      });
    }
  });

  await saveValuationSnapshot();
  return holdingId;
}

export async function recordBuyOrSip(input: Parameters<typeof recordInvestmentBuyWithinTx>[1]): Promise<number> {
  await initDatabase();
  const db = getDatabase();
  let id = 0;
  await db.withTransactionAsync(async () => {
    id = await recordInvestmentBuyWithinTx(db, input);
  });
  await saveValuationSnapshot();
  return id;
}

export async function recordSellOrMaturity(input: {
  investmentId: number;
  amount: number;
  units?: number;
  pricePerUnit?: number;
  fees?: number;
  date: string;
  destAccountId?: number | null;
  type?: 'sell' | 'maturity';
  notes?: string;
}): Promise<number> {
  await initDatabase();
  const db = getDatabase();
  const sysAccId = await ensureInvestmentSystemAccountId();
  let txId = 0;

  await db.withTransactionAsync(async () => {
    const holding = await db.getFirstAsync<InvestmentHolding>(
      'SELECT * FROM investments WHERE id = ?',
      [input.investmentId]
    );
    if (!holding) throw new Error('Holding not found');

    const fees = input.fees ?? 0;
    const price = input.pricePerUnit ?? holding.current_price ?? 0;
    const sellUnits =
      input.units !== undefined
        ? input.units
        : price > 0
          ? roundToDecimal(input.amount / price, 4)
          : 0;

    if (holding.total_units > 0 && sellUnits > holding.total_units + 0.0001) {
      throw new Error(`Cannot sell ${sellUnits} units; only ${holding.total_units} held.`);
    }

    let transactionId: number | null = null;
    let pairedTxId: number | null = null;

    if (input.destAccountId) {
      const netCredit = Math.max(0, input.amount - fees);
      const transferRes = await addTransferWithinTx(
        db,
        netCredit,
        sysAccId,
        input.destAccountId,
        input.date,
        `${input.type === 'maturity' ? 'Maturity' : 'Redeem'}: ${holding.name}`,
        { allowInsufficientBalance: true, investmentId: input.investmentId, source: 'investment' }
      );
      transactionId = transferRes.outTxId;
      pairedTxId = transferRes.inTxId;
    }

    const res = await db.runAsync(
      `INSERT INTO investment_transactions
       (investment_id, type, units, price_per_unit, amount, fees, date, account_id, transaction_id, paired_tx_id, status, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'settled', ?, ?)`,
      [
        input.investmentId,
        input.type ?? 'sell',
        sellUnits,
        price,
        input.amount,
        fees,
        input.date,
        input.destAccountId ?? null,
        transactionId,
        pairedTxId,
        input.notes ?? null,
        Date.now(),
      ]
    );
    txId = res.lastInsertRowId;

    await recomputeHoldingWithinTx(db, input.investmentId);
  });

  await saveValuationSnapshot();
  return txId;
}

export async function recordDividendOrInterest(input: {
  investmentId: number;
  amount: number;
  type: 'dividend' | 'interest';
  date: string;
  destAccountId?: number | null;
  notes?: string;
}): Promise<number> {
  await initDatabase();
  const db = getDatabase();
  let txId = 0;

  await db.withTransactionAsync(async () => {
    const holding = await db.getFirstAsync<InvestmentHolding>(
      'SELECT * FROM investments WHERE id = ?',
      [input.investmentId]
    );
    if (!holding) throw new Error('Holding not found');

    let linkedTxId: number | null = null;
    if (input.destAccountId) {
      linkedTxId = await addTransactionWithinTx(db, {
        amount: input.amount,
        category: 'Income',
        subcategory: 'Investment',
        account_id: input.destAccountId,
        date: input.date,
        description: `${input.type === 'dividend' ? 'Dividend' : 'Interest'}: ${holding.name}`,
        source: 'investment',
        type: 'income',
        investment_id: input.investmentId,
      });
    }

    const res = await db.runAsync(
      `INSERT INTO investment_transactions
       (investment_id, type, units, price_per_unit, amount, fees, date, account_id, transaction_id, status, notes, created_at)
       VALUES (?, ?, 0, 0, ?, 0, ?, ?, ?, 'settled', ?, ?)`,
      [
        input.investmentId,
        input.type,
        input.amount,
        input.date,
        input.destAccountId ?? null,
        linkedTxId,
        input.notes ?? null,
        Date.now(),
      ]
    );
    txId = res.lastInsertRowId;
  });

  return txId;
}

export async function recordBonusUnits(input: {
  investmentId: number;
  units: number;
  date: string;
  notes?: string;
}): Promise<number> {
  await initDatabase();
  const db = getDatabase();
  let id = 0;
  await db.withTransactionAsync(async () => {
    const res = await db.runAsync(
      `INSERT INTO investment_transactions
       (investment_id, type, units, price_per_unit, amount, fees, date, status, notes, created_at)
       VALUES (?, 'bonus', ?, 0, 0, 0, ?, 'settled', ?, ?)`,
      [input.investmentId, input.units, input.date, input.notes || 'Bonus units', Date.now()]
    );
    id = res.lastInsertRowId;
    await recomputeHoldingWithinTx(db, input.investmentId);
  });
  return id;
}

export async function recordFundSwitch(input: {
  fromInvestmentId: number;
  toInvestmentId: number;
  amount: number;
  fromUnits: number;
  fromPrice: number;
  toUnits: number;
  toPrice: number;
  date: string;
  notes?: string;
}): Promise<void> {
  await initDatabase();
  const db = getDatabase();
  const now = Date.now();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO investment_transactions
       (investment_id, type, units, price_per_unit, amount, fees, date, status, notes, created_at)
       VALUES (?, 'switch_out', ?, ?, ?, 0, ?, 'settled', ?, ?)`,
      [input.fromInvestmentId, input.fromUnits, input.fromPrice, input.amount, input.date, input.notes || 'Fund switch out', now]
    );
    await db.runAsync(
      `INSERT INTO investment_transactions
       (investment_id, type, units, price_per_unit, amount, fees, date, status, notes, created_at)
       VALUES (?, 'switch_in', ?, ?, ?, 0, ?, 'settled', ?, ?)`,
      [input.toInvestmentId, input.toUnits, input.toPrice, input.amount, input.date, input.notes || 'Fund switch in', now]
    );
    await recomputeHoldingWithinTx(db, input.fromInvestmentId);
    await recomputeHoldingWithinTx(db, input.toInvestmentId);
  });
  await saveValuationSnapshot();
}

/**
 * Resolves a 'units_pending' SIP/Buy entry once NAV/price is available.
 */
export async function resolvePendingUnits(invTxId: number, navPrice: number): Promise<void> {
  if (navPrice <= 0) throw new Error('Valid NAV/price required');
  await initDatabase();
  const db = getDatabase();

  await db.withTransactionAsync(async () => {
    const row = await db.getFirstAsync<InvestmentTransactionRow>(
      'SELECT * FROM investment_transactions WHERE id = ?',
      [invTxId]
    );
    if (!row) throw new Error('Transaction not found');
    const units = roundToDecimal(row.amount / navPrice, 4);
    await db.runAsync(
      `UPDATE investment_transactions SET units = ?, price_per_unit = ?, status = 'settled' WHERE id = ?`,
      [units, navPrice, invTxId]
    );
    await db.runAsync(
      `UPDATE investments SET current_price = ?, updated_at = ? WHERE id = ?`,
      [navPrice, Date.now(), row.investment_id]
    );
    await recomputeHoldingWithinTx(db, row.investment_id);
  });
  await saveValuationSnapshot();
}

async function reverseLedgerEffectsWithinTx(
  db: SQLite.SQLiteDatabase,
  row: InvestmentTransactionRow,
  options?: { skipTaxDelete?: boolean }
): Promise<void> {
  const txIds = [row.transaction_id, row.paired_tx_id].filter((x): x is number => x !== null);
  for (const tid of txIds) {
    const tx = await db.getFirstAsync<{
      id: number;
      amount: number;
      category: string;
      subcategory: string;
      account_id: number;
    }>('SELECT id, amount, category, subcategory, account_id FROM transactions WHERE id = ?', [tid]);
    if (tx) {
      let delta = 0;
      if (tx.category === 'Income') delta = tx.amount;
      else if (tx.category === 'Transfer') delta = tx.subcategory === 'Transfer In' ? tx.amount : -tx.amount;
      else delta = -tx.amount;

      await db.runAsync('UPDATE accounts SET balance = balance - ? WHERE id = ?', [delta, tx.account_id]);
      await db.runAsync('DELETE FROM transactions WHERE id = ?', [tx.id]);
    }
  }
  if (row.tax_deduction_id && !options?.skipTaxDelete) {
    await db.runAsync('DELETE FROM tax_deductions WHERE id = ?', [row.tax_deduction_id]);
  }
}

/**
 * Deletes an investment transaction AND atomically reverses any linked bank/system account effects.
 */
export async function deleteInvestmentTransaction(invTxId: number): Promise<void> {
  await initDatabase();
  const db = getDatabase();

  await db.withTransactionAsync(async () => {
    const row = await db.getFirstAsync<InvestmentTransactionRow>(
      'SELECT * FROM investment_transactions WHERE id = ?',
      [invTxId]
    );
    if (!row) return;
    await reverseLedgerEffectsWithinTx(db, row);
    await db.runAsync('DELETE FROM investment_transactions WHERE id = ?', [invTxId]);
    await recomputeHoldingWithinTx(db, row.investment_id);
  });
  await saveValuationSnapshot();
}

/**
 * Atomically updates an investment transaction (reversing old account effect & re-applying new).
 */
export async function editInvestmentTransaction(
  invTxId: number,
  updates: {
    amount: number;
    units: number;
    pricePerUnit: number;
    fees?: number;
    date: string;
    accountId?: number | null;
    notes?: string;
  }
): Promise<void> {
  await initDatabase();
  const db = getDatabase();

  await db.withTransactionAsync(async () => {
    const existing = await db.getFirstAsync<InvestmentTransactionRow>(
      'SELECT * FROM investment_transactions WHERE id = ?',
      [invTxId]
    );
    if (!existing) throw new Error('Transaction not found');

    await reverseLedgerEffectsWithinTx(db, existing, { skipTaxDelete: true });

    let newTxId: number | null = null;
    let newPairedTxId: number | null = null;
    const holding = await db.getFirstAsync<InvestmentHolding>(
      'SELECT * FROM investments WHERE id = ?',
      [existing.investment_id]
    );
    const fees = updates.fees ?? existing.fees ?? 0;

    if (updates.accountId && holding) {
      const sysAccRow = await db.getFirstAsync<{ id: number }>(
        `SELECT id FROM accounts WHERE is_system = 1 AND name = 'Investment Portfolio' LIMIT 1`
      );
      const sysAccId = sysAccRow?.id;
      if (existing.type === 'buy' || existing.type === 'sip') {
        if (sysAccId) {
          const resT = await addTransferWithinTx(
            db,
            updates.amount + fees,
            updates.accountId,
            sysAccId,
            updates.date,
            `${existing.type === 'sip' ? 'SIP' : 'Invest'}: ${holding.name}`,
            { investmentId: holding.id, source: 'investment' }
          );
          newTxId = resT.outTxId;
          newPairedTxId = resT.inTxId;
        }
      } else if (existing.type === 'sell' || existing.type === 'maturity') {
        if (sysAccId) {
          const resT = await addTransferWithinTx(
            db,
            Math.max(0, updates.amount - fees),
            sysAccId,
            updates.accountId,
            updates.date,
            `Redeem: ${holding.name}`,
            { allowInsufficientBalance: true, investmentId: holding.id, source: 'investment' }
          );
          newTxId = resT.outTxId;
          newPairedTxId = resT.inTxId;
        }
      } else if (existing.type === 'dividend' || existing.type === 'interest') {
        newTxId = await addTransactionWithinTx(db, {
          amount: updates.amount,
          category: 'Income',
          subcategory: 'Investment',
          account_id: updates.accountId,
          date: updates.date,
          description: `${existing.type}: ${holding.name}`,
          source: 'investment',
          type: 'income',
          investment_id: holding.id,
        });
      }
    }

    if (existing.tax_deduction_id) {
      await db.runAsync(
        `UPDATE tax_deductions
         SET amount = ?, date_invested = ?, linked_transaction_id = ?
         WHERE id = ?`,
        [updates.amount, updates.date, newTxId, existing.tax_deduction_id]
      );
    }

    const nonUnitSettledTypes: InvestmentType[] = ['fd', 'rd', 'ppf', 'epf', 'ssy'];
    const isNonUnitSettled =
      ['dividend', 'interest', 'bonus', 'sell', 'maturity'].includes(existing.type) ||
      (holding ? nonUnitSettledTypes.includes(holding.type) : false) ||
      (existing.status === 'settled' && existing.units <= 0 && updates.units <= 0);
    const status: 'settled' | 'units_pending' =
      updates.units > 0 || isNonUnitSettled ? 'settled' : 'units_pending';

    await db.runAsync(
      `UPDATE investment_transactions
       SET amount = ?, units = ?, price_per_unit = ?, fees = ?, date = ?, account_id = ?, transaction_id = ?, paired_tx_id = ?, status = ?, notes = ?
       WHERE id = ?`,
      [
        updates.amount,
        updates.units,
        updates.pricePerUnit,
        fees,
        updates.date,
        updates.accountId ?? null,
        newTxId,
        newPairedTxId,
        status,
        updates.notes ?? existing.notes,
        invTxId,
      ]
    );

    await recomputeHoldingWithinTx(db, existing.investment_id);
  });

  await saveValuationSnapshot();
}

/**
 * Updates manual current price (e.g. Stock, Gold, or Unlisted holding) and recalculates value.
 */
export async function updateManualCurrentPrice(investmentId: number, newPrice: number): Promise<void> {
  await initDatabase();
  const db = getDatabase();
  const holding = await db.getFirstAsync<InvestmentHolding>('SELECT * FROM investments WHERE id = ?', [investmentId]);
  if (!holding) return;
  const nextVal = holding.total_units > 0
    ? roundToDecimal(holding.total_units * newPrice, 2)
    : roundToDecimal(newPrice, 2);

  await db.runAsync(
    `UPDATE investments SET current_price = ?, current_value = ?, last_nav_date = ?, updated_at = ? WHERE id = ?`,
    [newPrice, nextVal, format(new Date(), 'yyyy-MM-dd'), Date.now(), investmentId]
  );
  await saveValuationSnapshot();
}

export async function archiveHolding(investmentId: number, archived: boolean = true): Promise<void> {
  await initDatabase();
  const db = getDatabase();
  await db.runAsync('UPDATE investments SET is_archived = ?, updated_at = ? WHERE id = ?', [archived ? 1 : 0, Date.now(), investmentId]);
}

export async function getHoldingTransactions(investmentId: number): Promise<InvestmentTransactionRow[]> {
  try {
    await initDatabase();
    const db = getDatabase();
    return await db.getAllAsync<InvestmentTransactionRow>(
      'SELECT * FROM investment_transactions WHERE investment_id = ? ORDER BY date DESC, id DESC',
      [investmentId]
    );
  } catch (error) {
    console.error('getHoldingTransactions:', error);
    return [];
  }
}

export async function getHoldingDetail(investmentId: number): Promise<{
  holding: InvestmentHolding | null;
  transactions: InvestmentTransactionRow[];
  xirr: number | null;
}> {
  try {
    await initDatabase();
    const db = getDatabase();
    const holding = await db.getFirstAsync<InvestmentHolding>(
      'SELECT * FROM investments WHERE id = ?',
      [investmentId]
    );
    if (!holding) return { holding: null, transactions: [], xirr: null };

    const transactions = await getHoldingTransactions(investmentId);
    const fifo = computeFIFO(transactions);

    const flows: XIRRCashflow[] = [];
    for (const t of transactions) {
      if (t.type === 'buy' || t.type === 'sip' || t.type === 'switch_in') {
        flows.push({ date: t.date, amount: -(t.amount + (t.fees || 0)) });
      } else if (t.type === 'sell' || t.type === 'switch_out' || t.type === 'maturity' || t.type === 'dividend' || t.type === 'interest') {
        flows.push({ date: t.date, amount: Math.max(0, t.amount - (t.fees || 0)) });
      }
    }

    if (holding.current_value > 0) {
      flows.push({ date: new Date(), amount: holding.current_value });
    }

    const xirr = computeXIRR(flows);
    const pendingUnitsCount = transactions.filter((t) => t.status === 'units_pending').length;
    const unrealizedGain = roundToDecimal(holding.current_value - holding.invested_amount, 2);
    const unrealizedGainPct = roundToDecimal(safeDivide(unrealizedGain, holding.invested_amount, 0) * 100, 2);

    return {
      holding: {
        ...holding,
        pendingUnitsCount,
        unrealizedGain,
        unrealizedGainPct,
        xirr,
      },
      transactions,
      xirr,
    };
  } catch (error) {
    console.error('getHoldingDetail:', error);
    return { holding: null, transactions: [], xirr: null };
  }
}

export async function getPortfolioSummary(includeZero: boolean = true): Promise<PortfolioSummary> {
  const emptyBuckets: Record<InvestmentAssetClass, { invested: number; current: number; pct: number }> = {
    equity: { invested: 0, current: 0, pct: 0 },
    debt: { invested: 0, current: 0, pct: 0 },
    gold: { invested: 0, current: 0, pct: 0 },
    hybrid: { invested: 0, current: 0, pct: 0 },
    cash_fd: { invested: 0, current: 0, pct: 0 },
  };

  try {
    await initDatabase();
    const db = getDatabase();

    const holdingsRaw = await db.getAllAsync<InvestmentHolding>(
      `SELECT * FROM investments WHERE is_archived = 0 ORDER BY current_value DESC, name ASC`
    );

    const allTxs = await db.getAllAsync<InvestmentTransactionRow>(
      `SELECT * FROM investment_transactions ORDER BY date ASC, id ASC`
    );

    const pendingByInv = new Map<number, number>();
    let pendingUnitsTxCount = 0;
    let totalRealizedGain = 0;
    const portfolioFlows: XIRRCashflow[] = [];

    for (const t of allTxs) {
      if (t.status === 'units_pending') {
        pendingUnitsTxCount++;
        pendingByInv.set(t.investment_id, (pendingByInv.get(t.investment_id) ?? 0) + 1);
      }
      if (t.realized_gain !== null && !isNaN(t.realized_gain)) {
        totalRealizedGain += t.realized_gain;
      }
      if (t.type === 'buy' || t.type === 'sip') {
        portfolioFlows.push({ date: t.date, amount: -(t.amount + (t.fees || 0)) });
      } else if (t.type === 'sell' || t.type === 'maturity' || t.type === 'dividend' || t.type === 'interest') {
        portfolioFlows.push({ date: t.date, amount: Math.max(0, t.amount - (t.fees || 0)) });
      }
    }

    let totalInvested = 0;
    let totalCurrentValue = 0;
    const holdings: InvestmentHolding[] = [];

    for (const h of holdingsRaw) {
      if (!includeZero && h.total_units <= 0 && h.invested_amount <= 0 && h.current_value <= 0) {
        continue;
      }
      const gain = roundToDecimal(h.current_value - h.invested_amount, 2);
      const pct = roundToDecimal(safeDivide(gain, h.invested_amount, 0) * 100, 2);

      totalInvested += h.invested_amount;
      totalCurrentValue += h.current_value;

      const cls = (h.asset_class in emptyBuckets ? h.asset_class : 'hybrid') as InvestmentAssetClass;
      emptyBuckets[cls].invested += h.invested_amount;
      emptyBuckets[cls].current += h.current_value;

      holdings.push({
        ...h,
        pendingUnitsCount: pendingByInv.get(h.id) ?? 0,
        unrealizedGain: gain,
        unrealizedGainPct: pct,
      });
    }

    if (totalCurrentValue > 0) {
      portfolioFlows.push({ date: new Date(), amount: totalCurrentValue });
    }

    for (const cls of Object.keys(emptyBuckets) as InvestmentAssetClass[]) {
      emptyBuckets[cls].pct = roundToDecimal(
        safeDivide(emptyBuckets[cls].current, totalCurrentValue, 0) * 100,
        1
      );
    }

    const totalUnrealizedGain = roundToDecimal(totalCurrentValue - totalInvested, 2);
    const totalUnrealizedPct = roundToDecimal(safeDivide(totalUnrealizedGain, totalInvested, 0) * 100, 2);

    return {
      totalInvested: roundToDecimal(totalInvested, 2),
      totalCurrentValue: roundToDecimal(totalCurrentValue, 2),
      totalUnrealizedGain,
      totalUnrealizedPct,
      totalRealizedGain: roundToDecimal(totalRealizedGain, 2),
      portfolioXirr: computeXIRR(portfolioFlows),
      pendingUnitsTxCount,
      byAssetClass: emptyBuckets,
      holdings,
    };
  } catch (error) {
    console.error('getPortfolioSummary:', error);
    return {
      totalInvested: 0,
      totalCurrentValue: 0,
      totalUnrealizedGain: 0,
      totalUnrealizedPct: 0,
      totalRealizedGain: 0,
      portfolioXirr: null,
      pendingUnitsTxCount: 0,
      byAssetClass: emptyBuckets,
      holdings: [],
    };
  }
}

export async function saveValuationSnapshot(): Promise<void> {
  try {
    await initDatabase();
    const db = getDatabase();
    const row = await db.getFirstAsync<{ invested: number; current: number }>(
      `SELECT COALESCE(SUM(invested_amount), 0) as invested, COALESCE(SUM(current_value), 0) as current
       FROM investments WHERE is_archived = 0`
    );
    const today = format(new Date(), 'yyyy-MM-dd');
    await db.runAsync(
      `INSERT OR REPLACE INTO investment_valuations (date, total_invested, total_value, created_at)
       VALUES (?, ?, ?, ?)`,
      [today, roundToDecimal(row?.invested ?? 0, 2), roundToDecimal(row?.current ?? 0, 2), Date.now()]
    );
  } catch (e) {
    console.warn('saveValuationSnapshot:', e);
  }
}

export async function getValuationHistory(limit: number = 90): Promise<
  Array<{ date: string; total_invested: number; total_value: number }>
> {
  try {
    await initDatabase();
    const db = getDatabase();
    const rows = await db.getAllAsync<{ date: string; total_invested: number; total_value: number }>(
      `SELECT date, total_invested, total_value FROM investment_valuations ORDER BY date DESC LIMIT ?`,
      [limit]
    );
    return rows.reverse();
  } catch {
    return [];
  }
}
