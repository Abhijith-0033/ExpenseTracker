import { format } from 'date-fns';
import { calculateEMI, roundToDecimal } from '../../utils/mathUtils';
import { parseDate } from '../../utils/dateUtils';
import type { EMIRecord, EMIPayment, EMIFee, AmortizationSchedule, EMICalculationResult } from './EMIEngine';

export { calculateEMI };

export interface PrepaymentResult {
  prepayment_amount: number;
  strategy: 'reduce_tenure' | 'reduce_emi';
  current_outstanding: number;
  new_outstanding: number;
  original_months_remaining: number;
  new_months_remaining: number;
  months_saved: number;
  interest_saved: number;
  original_emi: number;
  new_emi_amount: number;
  opportunity_cost_at_market: number;
  recommendation: 'prepay' | 'invest' | 'split_equally';
  recommendation_reason: string;
}

export interface ForeclosureResult {
  outstanding_principal: number;
  accrued_interest_today: number;
  penalty_percentage: number;
  penalty_amount: number;
  total_foreclosure_cost: number;
  total_remaining_if_continued: number;
  net_savings: number;
}

export interface AnnualTaxBenefit {
  financial_year: string;
  principal_paid: number;
  interest_paid: number;
  eligible_80c: number;
  limit_80c: number;
  eligible_24b: number;
  limit_24b: number;
  eligible_80e: number;
  eligible_80eea: number;
  limit_80eea: number;
  estimated_tax_saved_20: number;
  estimated_tax_saved_30: number;
  regime: 'old' | 'new';
  applicable_note: string;
}

export interface RateSimulationItem {
  rate: number;
  rate_delta: number;
  new_emi: number;
  monthly_delta: number;
  total_delta: number;
}

export interface PaymentStreak {
  current_streak: number;
  best_streak: number;
  total_paid: number;
  total_due_count: number;
  on_time_rate_pct: number;
}

function parseLocalDate(dateStr: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr.trim());
  if (m) {
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }
  return parseDate(dateStr) || new Date();
}

function daysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate();
}

/**
 * Generate complete amortization schedule
 */
export const generateAmortizationSchedule = (
  principal: number,
  annualInterestRate: number,
  tenureMonths: number,
  startDate: string,
  dueDay: number
): EMICalculationResult => {
  const baseEmi = calculateEMI(principal, annualInterestRate, tenureMonths);
  const schedule: AmortizationSchedule[] = [];
  let outstandingBalance = principal;
  let totalAmount = 0;

  const parsedStart = parseLocalDate(startDate);
  let baseYear = parsedStart.getFullYear();
  let baseMonth = parsedStart.getMonth();
  const safeDueDay = Math.max(1, Math.min(31, Math.floor(dueDay) || parsedStart.getDate()));

  if (parsedStart.getDate() !== safeDueDay) {
    const clampedStartDay = Math.min(safeDueDay, daysInMonth(baseYear, baseMonth));
    const candidate = new Date(baseYear, baseMonth, clampedStartDay);
    if (candidate.getTime() > parsedStart.getTime()) {
      baseMonth -= 1;
      if (baseMonth < 0) {
        baseMonth = 11;
        baseYear -= 1;
      }
    }
  }

  for (let month = 1; month <= tenureMonths; month++) {
    const totalMonths = baseMonth + (month - 1);
    const year = baseYear + Math.floor(totalMonths / 12);
    const monthIndex = ((totalMonths % 12) + 12) % 12;
    const clampedDay = Math.min(safeDueDay, daysInMonth(year, monthIndex));
    const currentDate = new Date(year, monthIndex, clampedDay);

    let monthPayment = baseEmi;
    let interestComponent = 0;
    let principalComponent = 0;

    if (annualInterestRate > 0) {
      const monthlyRate = annualInterestRate / 12 / 100;
      interestComponent = outstandingBalance * monthlyRate;
      principalComponent = monthPayment - interestComponent;
    } else {
      principalComponent = monthPayment;
    }

    if (month === tenureMonths) {
      principalComponent = outstandingBalance;
      monthPayment = roundToDecimal(principalComponent + interestComponent);
    }

    outstandingBalance -= principalComponent;
    if (outstandingBalance < 0) outstandingBalance = 0;

    const roundedPayment = roundToDecimal(monthPayment);
    totalAmount = roundToDecimal(totalAmount + roundedPayment);

    schedule.push({
      month_number: month,
      due_date: format(currentDate, 'yyyy-MM-dd'),
      emi_amount: roundedPayment,
      principal_component: roundToDecimal(principalComponent),
      interest_component: roundToDecimal(interestComponent),
      outstanding_balance: roundToDecimal(outstandingBalance),
      payment_status: 'pending',
    });
  }

  const totalInterest = roundToDecimal(Math.max(0, totalAmount - principal));

  return {
    emi_amount: roundToDecimal(baseEmi),
    total_amount: roundToDecimal(totalAmount),
    total_interest: totalInterest,
    amortization_schedule: schedule,
  };
};

/**
 * Compute total monthly fee burden for a given month number.
 */
export const computeMonthlyFees = (fees: EMIFee[] = [], monthNumber: number = 1): number => {
  if (!fees || fees.length === 0) return 0;
  let total = 0;
  for (const fee of fees) {
    const start = fee.applies_from_month || 1;
    const end = fee.applies_to_month || Infinity;
    if (monthNumber < start || monthNumber > end) continue;

    if (fee.frequency === 'monthly') {
      total += fee.amount;
    } else if (fee.frequency === 'quarterly') {
      if ((monthNumber - start) % 3 === 0) total += fee.amount;
    } else if (fee.frequency === 'annually') {
      if ((monthNumber - start) % 12 === 0) total += fee.amount;
    } else if (fee.frequency === 'once') {
      if (monthNumber === start) total += fee.amount;
    }
  }
  return roundToDecimal(total);
};

/**
 * Compute total one-time fees from the record.
 */
export const computeTotalOneTimeFees = (record: Partial<EMIRecord>): number => {
  return roundToDecimal(
    (record.processing_fee || 0) +
    (record.documentation_fee || 0)
  );
};

/**
 * Compute effective APR (Annual Percentage Rate) including all fees.
 * Uses Newton-Raphson approximation on net cash flows.
 */
export const computeEffectiveAPR = (record: EMIRecord, fees: EMIFee[] = []): number => {
  const principal = record.principal;
  const tenure = record.tenure_months;
  if (!principal || !tenure || tenure <= 0) return 0;

  const oneTimeFees = computeTotalOneTimeFees(record);
  const netReceived = principal - oneTimeFees;
  if (netReceived <= 0) return record.interest_rate || 0;

  let totalRecurringFees = 0;
  for (let m = 1; m <= tenure; m++) {
    totalRecurringFees += computeMonthlyFees(fees, m);
  }

  if (oneTimeFees === 0 && totalRecurringFees === 0) {
    return roundToDecimal(record.interest_rate || 0);
  }

  // Monthly cash flows: outflow C_t = emi + monthly fee
  const outflows: number[] = [];
  for (let m = 1; m <= tenure; m++) {
    outflows.push(record.emi_amount + computeMonthlyFees(fees, m));
  }

  // Newton-Raphson method to solve for monthly rate r
  let r = Math.max(0.001, (record.interest_rate || 10) / 100 / 12);
  const maxIterations = 25;
  const tolerance = 1e-6;

  for (let i = 0; i < maxIterations; i++) {
    let fValue = -netReceived;
    let fPrime = 0;

    for (let t = 1; t <= tenure; t++) {
      const denom = Math.pow(1 + r, t);
      fValue += outflows[t - 1] / denom;
      fPrime -= (t * outflows[t - 1]) / (denom * (1 + r));
    }

    if (Math.abs(fValue) < tolerance) break;
    if (Math.abs(fPrime) < 1e-10) break;

    const rNext = r - fValue / fPrime;
    if (rNext <= 0 || isNaN(rNext) || !isFinite(rNext)) break;
    r = rNext;
  }

  const apr = r * 12 * 100;
  if (isNaN(apr) || !isFinite(apr) || apr < 0) {
    const totalPaid = outflows.reduce((a, b) => a + b, 0) + oneTimeFees;
    const approx = ((totalPaid - principal) / (principal * (tenure / 12))) * 100;
    return roundToDecimal(Math.max(0, approx));
  }

  return roundToDecimal(apr);
};

/**
 * Prepayment impact calculation (Reduce Tenure vs Reduce EMI)
 */
export const computePrepaymentImpact = (
  record: EMIRecord,
  payments: EMIPayment[] = [],
  prepaymentAmount: number,
  strategy: 'reduce_tenure' | 'reduce_emi' = 'reduce_tenure',
  marketReturnRate: number = 12
): PrepaymentResult => {
  const paidPayments = payments.filter((p) => p.payment_status === 'paid');
  const lastPaid = paidPayments.length > 0 ? paidPayments[paidPayments.length - 1] : null;

  const currentOutstanding = lastPaid?.outstanding_balance !== undefined && lastPaid.outstanding_balance !== null
    ? lastPaid.outstanding_balance
    : record.principal;

  const monthsRemaining = record.tenure_months - paidPayments.length;
  const safePrepayment = Math.max(0, Math.min(prepaymentAmount, currentOutstanding));
  const newOutstanding = Math.max(0, currentOutstanding - safePrepayment);
  const monthlyRate = (record.interest_rate || 0) / 100 / 12;
  const originalEmi = record.emi_amount;

  let newMonthsRemaining = monthsRemaining;
  let monthsSaved = 0;
  let interestSaved = 0;
  let newEmiAmount = originalEmi;

  if (newOutstanding === 0) {
    monthsSaved = monthsRemaining;
    const remainingBaseCost = originalEmi * monthsRemaining;
    interestSaved = Math.max(0, remainingBaseCost - currentOutstanding);
    newMonthsRemaining = 0;
    newEmiAmount = 0;
  } else if (strategy === 'reduce_tenure') {
    if (monthlyRate > 0) {
      const numerator = -Math.log(1 - (newOutstanding * monthlyRate) / originalEmi);
      const denominator = Math.log(1 + monthlyRate);
      if (numerator > 0 && denominator > 0) {
        newMonthsRemaining = Math.ceil(numerator / denominator);
      } else {
        newMonthsRemaining = Math.ceil(newOutstanding / originalEmi);
      }
    } else {
      newMonthsRemaining = Math.ceil(newOutstanding / originalEmi);
    }
    monthsSaved = Math.max(0, monthsRemaining - newMonthsRemaining);
    const oldTotal = originalEmi * monthsRemaining;
    const newTotal = originalEmi * newMonthsRemaining + safePrepayment;
    interestSaved = roundToDecimal(Math.max(0, oldTotal - newTotal));
  } else {
    // reduce_emi
    newMonthsRemaining = monthsRemaining;
    monthsSaved = 0;
    newEmiAmount = calculateEMI(newOutstanding, record.interest_rate, monthsRemaining);
    const oldTotal = originalEmi * monthsRemaining;
    const newTotal = newEmiAmount * monthsRemaining + safePrepayment;
    interestSaved = roundToDecimal(Math.max(0, oldTotal - newTotal));
  }

  // Opportunity cost of investing the prepayment at market rate (SIP / Lump sum FV)
  const years = monthsRemaining / 12;
  const opportunityCost = safePrepayment > 0 && years > 0
    ? roundToDecimal(safePrepayment * Math.pow(1 + marketReturnRate / 100, years) - safePrepayment)
    : 0;

  let recommendation: 'prepay' | 'invest' | 'split_equally' = 'prepay';
  let recommendation_reason = '';

  if (record.interest_rate >= marketReturnRate) {
    recommendation = 'prepay';
    recommendation_reason = `Loan interest (${record.interest_rate}%) is higher than market return expectation (${marketReturnRate}%). Prepaying guarantees risk-free returns.`;
  } else if (record.interest_rate < marketReturnRate - 3) {
    recommendation = 'invest';
    recommendation_reason = `Market expected return (${marketReturnRate}%) comfortably beats your loan interest (${record.interest_rate}%). Investing extra cash may generate higher wealth.`;
  } else {
    recommendation = 'split_equally';
    recommendation_reason = `Loan interest (${record.interest_rate}%) is close to market returns (${marketReturnRate}%). Splitting 50/50 between prepayment and investing balances debt reduction with wealth creation.`;
  }

  return {
    prepayment_amount: safePrepayment,
    strategy,
    current_outstanding: roundToDecimal(currentOutstanding),
    new_outstanding: roundToDecimal(newOutstanding),
    original_months_remaining: monthsRemaining,
    new_months_remaining: newMonthsRemaining,
    months_saved: monthsSaved,
    interest_saved: interestSaved,
    original_emi: originalEmi,
    new_emi_amount: roundToDecimal(newEmiAmount),
    opportunity_cost_at_market: opportunityCost,
    recommendation,
    recommendation_reason,
  };
};

/**
 * Foreclosure cost calculation (closing the loan today)
 */
export const computeForeclosureCost = (
  record: EMIRecord,
  payments: EMIPayment[] = []
): ForeclosureResult => {
  const paidPayments = payments.filter((p) => p.payment_status === 'paid');
  const pendingPayments = payments.filter((p) => p.payment_status !== 'paid');
  const lastPaid = paidPayments.length > 0 ? paidPayments[paidPayments.length - 1] : null;

  const outstandingPrincipal = lastPaid?.outstanding_balance !== undefined && lastPaid.outstanding_balance !== null
    ? lastPaid.outstanding_balance
    : record.principal;

  // Accrued interest estimated at half a month of interest
  const monthlyRate = (record.interest_rate || 0) / 100 / 12;
  const accruedInterest = roundToDecimal(outstandingPrincipal * monthlyRate * 0.5);

  const penaltyPct = record.foreclosure_penalty_pct || 0;
  const penaltyAmount = roundToDecimal(outstandingPrincipal * (penaltyPct / 100));
  const totalForeclosureCost = roundToDecimal(outstandingPrincipal + accruedInterest + penaltyAmount);

  const totalRemainingIfContinued = roundToDecimal(
    pendingPayments.reduce((sum, p) => sum + (p.amount_paid || record.emi_amount), 0)
  );

  const netSavings = roundToDecimal(Math.max(0, totalRemainingIfContinued - totalForeclosureCost));

  return {
    outstanding_principal: roundToDecimal(outstandingPrincipal),
    accrued_interest_today: accruedInterest,
    penalty_percentage: penaltyPct,
    penalty_amount: penaltyAmount,
    total_foreclosure_cost: totalForeclosureCost,
    total_remaining_if_continued: totalRemainingIfContinued,
    net_savings: netSavings,
  };
};

/**
 * Annual tax deduction benefit computation for Indian Income Tax
 */
export const computeAnnualTaxBenefit = (
  record: EMIRecord,
  payments: EMIPayment[] = [],
  taxRegime: 'old' | 'new' = 'new'
): AnnualTaxBenefit => {
  // Determine financial year from payments
  const now = new Date();
  const currentMonth = now.getMonth(); // 0 = Jan
  const currentYear = now.getFullYear();
  const fyStartYear = currentMonth >= 3 ? currentYear : currentYear - 1;
  const fyString = `FY ${fyStartYear}-${(fyStartYear + 1) % 100}`;

  const paidThisYear = payments.filter((p) => {
    if (p.payment_status !== 'paid' && p.payment_status !== 'pending') return false;
    const d = parseLocalDate(p.due_date);
    const yr = d.getFullYear();
    const mo = d.getMonth();
    const pStartYear = mo >= 3 ? yr : yr - 1;
    return pStartYear === fyStartYear;
  });

  const principalPaid = roundToDecimal(
    paidThisYear.reduce((sum, p) => sum + (p.principal_component || 0), 0)
  );
  const interestPaid = roundToDecimal(
    paidThisYear.reduce((sum, p) => sum + (p.interest_component || 0), 0)
  );

  const taxSection = record.tax_section || '';
  let eligible80c = 0;
  let eligible24b = 0;
  let eligible80e = 0;
  let eligible80eea = 0;

  if (taxSection.includes('80C') || taxSection.includes('home') || record.category.toLowerCase().includes('home')) {
    eligible80c = Math.min(150000, principalPaid);
    eligible24b = Math.min(200000, interestPaid);
  } else if (taxSection.includes('80E') || record.category.toLowerCase().includes('education')) {
    eligible80e = interestPaid; // unlimited
  } else if (taxSection.includes('80EEA')) {
    eligible80eea = Math.min(150000, interestPaid);
  }

  let totalDeductionOld = eligible80c + eligible24b + eligible80e + eligible80eea;
  let totalDeductionNew = eligible80e; // 80E is allowed under new regime, while 80C and 24b self-occupied are not

  const effectiveDeduction = taxRegime === 'old' ? totalDeductionOld : totalDeductionNew;
  const estimatedTaxSaved20 = roundToDecimal(effectiveDeduction * 0.208); // 20% + 4% cess
  const estimatedTaxSaved30 = roundToDecimal(effectiveDeduction * 0.312); // 30% + 4% cess

  const applicableNote = taxRegime === 'new'
    ? 'Under the New Tax Regime, 80C and 24(b) (self-occupied home loan) deductions are not available. Consider Old Regime if your total deductions exceed ~₹3.75L.'
    : 'Under the Old Tax Regime, you can claim up to ₹1.5L under 80C for principal and ₹2L under 24(b) for interest.';

  return {
    financial_year: fyString,
    principal_paid: principalPaid,
    interest_paid: interestPaid,
    eligible_80c: eligible80c,
    limit_80c: 150000,
    eligible_24b: eligible24b,
    limit_24b: 200000,
    eligible_80e: eligible80e,
    eligible_80eea: eligible80eea,
    limit_80eea: 150000,
    estimated_tax_saved_20: estimatedTaxSaved20,
    estimated_tax_saved_30: estimatedTaxSaved30,
    regime: taxRegime,
    applicable_note: applicableNote,
  };
};

/**
 * Floating rate change simulator
 */
export const simulateRateChange = (
  record: EMIRecord,
  payments: EMIPayment[] = [],
  rateDeltas: number[] = [-2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2]
): RateSimulationItem[] => {
  const paidPayments = payments.filter((p) => p.payment_status === 'paid');
  const remainingMonths = Math.max(1, record.tenure_months - paidPayments.length);
  const lastPaid = paidPayments.length > 0 ? paidPayments[paidPayments.length - 1] : null;
  const remainingPrincipal = lastPaid?.outstanding_balance !== undefined && lastPaid.outstanding_balance !== null
    ? lastPaid.outstanding_balance
    : record.principal;

  const currentRate = record.interest_rate || 0;
  const currentEmi = record.emi_amount;

  return rateDeltas.map((delta) => {
    const simulatedRate = Math.max(0, currentRate + delta);
    const newEmi = calculateEMI(remainingPrincipal, simulatedRate, remainingMonths);
    const monthlyDelta = roundToDecimal(newEmi - currentEmi);
    const totalDelta = roundToDecimal(monthlyDelta * remainingMonths);

    return {
      rate: roundToDecimal(simulatedRate, 2),
      rate_delta: delta,
      new_emi: newEmi,
      monthly_delta: monthlyDelta,
      total_delta: totalDelta,
    };
  });
};

/**
 * Consecutive payment streak tracker
 */
export const computePaymentStreak = (payments: EMIPayment[] = []): PaymentStreak => {
  if (payments.length === 0) {
    return { current_streak: 0, best_streak: 0, total_paid: 0, total_due_count: 0, on_time_rate_pct: 100 };
  }

  const sorted = [...payments].sort((a, b) => a.month_number - b.month_number);
  let currentStreak = 0;
  let bestStreak = 0;
  let tempStreak = 0;
  let totalPaid = 0;
  let totalDue = 0;

  const today = format(new Date(), 'yyyy-MM-dd');

  for (const p of sorted) {
    if (p.payment_status === 'paid') {
      totalPaid++;
      tempStreak++;
      if (tempStreak > bestStreak) bestStreak = tempStreak;
    } else {
      tempStreak = 0;
    }

    if (p.due_date <= today || p.payment_status === 'paid') {
      totalDue++;
    }
  }

  // Calculate current active streak backwards from most recent paid
  let curr = 0;
  for (let i = sorted.length - 1; i >= 0; i--) {
    if (sorted[i].payment_status === 'paid') {
      curr++;
    } else if (sorted[i].payment_status === 'overdue') {
      break;
    }
  }
  currentStreak = curr;

  const onTimeRate = totalDue > 0 ? roundToDecimal((totalPaid / totalDue) * 100, 1) : 100;

  return {
    current_streak: currentStreak,
    best_streak: bestStreak,
    total_paid: totalPaid,
    total_due_count: totalDue,
    on_time_rate_pct: Math.min(100, Math.max(0, onTimeRate)),
  };
};
