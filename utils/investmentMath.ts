import { differenceInDays } from 'date-fns';
import { parseDate } from './dateUtils';
import { fdMaturityValue, roundToDecimal, safeDivide } from './mathUtils';

export type InvestmentAssetClass = 'equity' | 'debt' | 'gold' | 'hybrid' | 'cash_fd';

export interface FIFOTxInput {
  id: number;
  type: 'buy' | 'sip' | 'sell' | 'dividend' | 'interest' | 'bonus' | 'switch_in' | 'switch_out' | 'maturity';
  units: number;
  price_per_unit: number;
  amount: number;
  fees?: number;
  date: string;
  status?: 'settled' | 'units_pending';
}

export interface FIFOLot {
  txId: number;
  date: string;
  units: number;
  unitCost: number;
}

export interface FIFOResult {
  totalUnits: number;
  avgBuyPrice: number;
  investedAmount: number;
  pendingAmount: number;
  totalRealizedGain: number;
  lots: FIFOLot[];
  txRealizedGains: Record<number, number>;
}

/**
 * Computes open unit lots, FIFO cost basis, average buy price, and realized gains chronologically.
 */
export function computeFIFO(transactions: FIFOTxInput[]): FIFOResult {
  const sorted = [...transactions].sort((a, b) => {
    const dateDiff = a.date.localeCompare(b.date);
    return dateDiff !== 0 ? dateDiff : a.id - b.id;
  });

  const lots: FIFOLot[] = [];
  const txRealizedGains: Record<number, number> = {};
  let pendingAmount = 0;
  let totalRealizedGain = 0;

  for (const tx of sorted) {
    const fees = tx.fees ?? 0;

    if (tx.type === 'buy' || tx.type === 'sip' || tx.type === 'switch_in') {
      if (tx.status === 'units_pending' || tx.units <= 0) {
        pendingAmount += tx.amount;
        continue;
      }
      const totalCost = tx.amount + fees;
      const unitCost = safeDivide(totalCost, tx.units, 0);
      lots.push({ txId: tx.id, date: tx.date, units: tx.units, unitCost });
    } else if (tx.type === 'bonus') {
      if (tx.units > 0) {
        lots.push({ txId: tx.id, date: tx.date, units: tx.units, unitCost: 0 });
      }
    } else if (tx.type === 'sell' || tx.type === 'switch_out' || tx.type === 'maturity') {
      let unitsToSell = tx.units > 0 ? tx.units : 0;
      let costOfSold = 0;

      while (unitsToSell > 1e-8 && lots.length > 0) {
        const front = lots[0];
        const consumed = Math.min(front.units, unitsToSell);
        costOfSold += consumed * front.unitCost;
        front.units = roundToDecimal(front.units - consumed, 6);
        unitsToSell = roundToDecimal(unitsToSell - consumed, 6);
        if (front.units <= 1e-6) {
          lots.shift();
        }
      }

      // If FIFO had no units (e.g. FD/RD maturity where invested units = 0 or manual lump sum)
      if (tx.type === 'maturity' && tx.units <= 0 && pendingAmount > 0) {
        costOfSold = pendingAmount;
        pendingAmount = 0;
      }

      const netProceeds = Math.max(0, tx.amount - fees);
      const gain = roundToDecimal(netProceeds - costOfSold, 2);
      txRealizedGains[tx.id] = gain;
      totalRealizedGain = roundToDecimal(totalRealizedGain + gain, 2);
    }
  }

  let totalUnits = 0;
  let openCost = 0;
  for (const lot of lots) {
    totalUnits += lot.units;
    openCost += lot.units * lot.unitCost;
  }

  totalUnits = roundToDecimal(totalUnits, 4);
  const investedAmount = roundToDecimal(openCost + pendingAmount, 2);
  const avgBuyPrice = totalUnits > 0 ? roundToDecimal(safeDivide(openCost, totalUnits, 0), 4) : 0;

  return {
    totalUnits,
    avgBuyPrice,
    investedAmount,
    pendingAmount: roundToDecimal(pendingAmount, 2),
    totalRealizedGain,
    lots,
    txRealizedGains,
  };
}

export interface XIRRCashflow {
  date: Date | string;
  amount: number; // Negative for outflow (buy/sip), Positive for inflow (sell/dividend/terminal value)
}

/**
 * Calculates annualized XIRR (%) using Newton-Raphson with bounded bisection fallback.
 * Returns null if flows span < 1 day or lack both inflows and outflows.
 */
export function computeXIRR(cashflows: XIRRCashflow[]): number | null {
  const valid = cashflows
    .map((cf) => ({
      date: typeof cf.date === 'string' ? parseDate(cf.date) : cf.date,
      amount: Number(cf.amount),
    }))
    .filter((cf): cf is { date: Date; amount: number } => Boolean(cf.date) && !isNaN(cf.amount) && cf.amount !== 0)
    .sort((a, b) => a.date.getTime() - b.date.getTime());

  if (valid.length < 2) return null;

  const hasPos = valid.some((c) => c.amount > 0);
  const hasNeg = valid.some((c) => c.amount < 0);
  if (!hasPos || !hasNeg) return null;

  const t0 = valid[0].date;
  const totalDaysSpan = differenceInDays(valid[valid.length - 1].date, t0);
  if (totalDaysSpan < 1) return null;

  const flows = valid.map((c) => ({
    t: Math.max(0, differenceInDays(c.date, t0)) / 365,
    amount: c.amount,
  }));

  const npv = (rate: number): number => {
    if (rate <= -1) return Number.POSITIVE_INFINITY;
    return flows.reduce((acc, f) => acc + f.amount / Math.pow(1 + rate, f.t), 0);
  };

  const dnpv = (rate: number): number => {
    if (rate <= -1) return 0;
    return flows.reduce((acc, f) => {
      if (f.t === 0) return acc;
      return acc - (f.t * f.amount) / Math.pow(1 + rate, f.t + 1);
    }, 0);
  };

  for (const initialGuess of [0.12, 0.05, 0.25, -0.1]) {
    let r = initialGuess;
    for (let iter = 0; iter < 60; iter++) {
      const fVal = npv(r);
      if (Math.abs(fVal) < 1e-6) {
        return roundToDecimal(r * 100, 2);
      }
      const dfVal = dnpv(r);
      if (Math.abs(dfVal) < 1e-10 || !isFinite(dfVal)) break;

      const next = r - fVal / dfVal;
      if (!isFinite(next) || next <= -0.99 || next > 50) break;
      if (Math.abs(next - r) < 1e-7) {
        return roundToDecimal(next * 100, 2);
      }
      r = next;
    }
  }

  // Bisection fallback across [-0.95, 10]
  const grid = [-0.95, -0.75, -0.5, -0.25, -0.1, 0, 0.05, 0.12, 0.25, 0.5, 1, 2, 5, 10];
  for (let i = 0; i < grid.length - 1; i++) {
    let low = grid[i];
    let high = grid[i + 1];
    let fLow = npv(low);
    const fHigh = npv(high);
    if (fLow * fHigh <= 0) {
      for (let step = 0; step < 60; step++) {
        const mid = (low + high) / 2;
        const fMid = npv(mid);
        if (Math.abs(fMid) < 1e-6) return roundToDecimal(mid * 100, 2);
        if (fLow * fMid <= 0) {
          high = mid;
        } else {
          low = mid;
          fLow = fMid;
        }
      }
      return roundToDecimal(((low + high) / 2) * 100, 2);
    }
  }

  return null;
}

/**
 * Computes accrued Fixed Deposit value between startDate and min(asOfDate, maturityDate).
 */
export function computeFdAccruedValue(
  principal: number,
  annualRatePct: number,
  startDateStr: string,
  asOfDateStr: string,
  maturityDateStr?: string | null,
  compoundingFreq: string = 'quarterly'
): number {
  const start = parseDate(startDateStr);
  const asOf = parseDate(asOfDateStr);
  if (!start || !asOf || principal <= 0) return Math.max(0, roundToDecimal(principal, 2));

  const maturity = maturityDateStr ? parseDate(maturityDateStr) : null;
  const effectiveEnd = maturity && asOf > maturity ? maturity : asOf;
  const days = Math.max(0, differenceInDays(effectiveEnd, start));
  const years = days / 365;
  const n =
    compoundingFreq === 'monthly'
      ? 12
      : compoundingFreq === 'yearly'
        ? 1
        : compoundingFreq === 'simple'
          ? 0
          : 4;

  return fdMaturityValue(principal, annualRatePct, years, n);
}

/**
 * Infers default asset class from investment type and optional AMFI scheme category string.
 */
export function inferAssetClass(
  investmentType: string,
  schemeCategory?: string | null
): InvestmentAssetClass {
  const cat = (schemeCategory || '').toLowerCase();
  if (cat) {
    if (cat.includes('gold') || cat.includes('silver')) return 'gold';
    if (cat.includes('hybrid') || cat.includes('balanced') || cat.includes('arbitrage') || cat.includes('multi asset')) {
      return 'hybrid';
    }
    if (
      cat.includes('liquid') ||
      cat.includes('debt') ||
      cat.includes('gilt') ||
      cat.includes('overnight') ||
      cat.includes('money market') ||
      cat.includes('corporate bond') ||
      cat.includes('short duration')
    ) {
      return 'debt';
    }
    if (
      cat.includes('equity') ||
      cat.includes('elss') ||
      cat.includes('index') ||
      cat.includes('flexi') ||
      cat.includes('large') ||
      cat.includes('mid') ||
      cat.includes('small')
    ) {
      return 'equity';
    }
  }

  switch (investmentType) {
    case 'stock':
    case 'mutual_fund':
    case 'nps':
      return 'equity';
    case 'fd':
    case 'rd':
      return 'cash_fd';
    case 'ppf':
    case 'epf':
    case 'ssy':
      return 'debt';
    case 'gold':
      return 'gold';
    default:
      return 'hybrid';
  }
}
