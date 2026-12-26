// Debt Tracker Computation Engine
// All computations are pure JavaScript - no SQLite writes
import { format } from 'date-fns';
import { calculateSimpleInterest, calculateCompoundInterest, roundToDecimal } from '../../utils/mathUtils';
import { parseDate } from '../../utils/dateUtils';

function parseLocalDate(dateStr: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr.trim());
  if (m) {
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }
  return parseDate(dateStr) || new Date(NaN);
}

export interface DebtRecord {
  id: number;
  name: string;
  description?: string;
  principal: number;
  interest_rate: number;
  interest_type: 'none' | 'simple' | 'compound_monthly' | 'compound_quarterly' | 'compound_half_yearly' | 'compound_yearly';
  repayment_freq: 'daily' | 'weekly' | 'monthly' | 'custom';
  custom_freq_days?: number;
  start_date: string;
  expected_end_date?: string;
  status: 'active' | 'completed' | 'written_off';
  direction: 'borrowed' | 'lent';
  created_at: string;
  updated_at: string;
}

export interface DebtRepayment {
  id: number;
  debt_id: number;
  amount: number;
  payment_date: string;
  payment_type: 'principal' | 'interest' | 'both';
  note?: string;
  account_id?: number;
  created_at: string;
}

export interface DebtCalculation {
  principal: number;
  accruedInterest: number;
  totalAccrued: number;
  totalRepaid: number;
  currentBalance: number;
  principalRemaining: number;
  isOverdue: boolean;
  nextDueDate?: string;
  daysOverdue?: number;
  payoffProjection?: {
    projectedPayoffDate: string;
    totalInterestToBePaid: number;
    totalAmountToBePaid: number;
  };
}

// --- INTEREST COMPUTATION FUNCTIONS ---

export const computeInterest = (
  principal: number,
  rate: number,
  type: DebtRecord['interest_type'],
  years: number
): number => {
  if (rate === 0 || type === 'none') return 0;
  
  switch (type) {
    case 'simple':
      return calculateSimpleInterest(principal, rate, years) - principal;
      
    case 'compound_monthly':
      return calculateCompoundInterest(principal, rate, 12, years) - principal;
      
    case 'compound_quarterly':
      return calculateCompoundInterest(principal, rate, 4, years) - principal;
      
    case 'compound_half_yearly':
      return calculateCompoundInterest(principal, rate, 2, years) - principal;
      
    case 'compound_yearly':
      return calculateCompoundInterest(principal, rate, 1, years) - principal;
      
    default:
      return 0;
  }
};

// --- CURRENT BALANCE CALCULATION ---

export const calculateCurrentBalance = (
  debt: DebtRecord,
  repayments: DebtRepayment[],
  asOfDate: string = format(new Date(), 'yyyy-MM-dd')
): DebtCalculation => {
  const startDate = parseLocalDate(debt.start_date);
  const currentDate = parseLocalDate(asOfDate);
  
  // Calculate elapsed time
  const elapsedMs =
    !isNaN(startDate.getTime()) && !isNaN(currentDate.getTime())
      ? currentDate.getTime() - startDate.getTime()
      : 0;
  const elapsedDays = Math.max(0, elapsedMs / (1000 * 60 * 60 * 24));
  const elapsedYears = elapsedDays / 365;
  
  // Calculate accrued interest
  const accruedInterest = roundToDecimal(
    computeInterest(debt.principal, debt.interest_rate, debt.interest_type, elapsedYears)
  );
  const totalAccrued = roundToDecimal(debt.principal + accruedInterest);
  
  // Calculate total repaid
  const totalRepaid = roundToDecimal(
    repayments.reduce((sum, payment) => sum + payment.amount, 0)
  );
  
  // Calculate current balance
  const currentBalance = roundToDecimal(Math.max(0, totalAccrued - totalRepaid));
  const principalRemaining = roundToDecimal(Math.max(0, debt.principal - totalRepaid));
  
  // Calculate next due date
  const { nextDueDate, daysOverdue } = calculateNextDueDate(debt, repayments, asOfDate);
  
  // Calculate payoff projection (simplified - assumes fixed monthly payments)
  const payoffProjection = currentBalance > 0 ? calculatePayoffProjection(debt, currentBalance, asOfDate) : undefined;
  
  return {
    principal: roundToDecimal(debt.principal),
    accruedInterest,
    totalAccrued,
    totalRepaid,
    currentBalance,
    principalRemaining,
    isOverdue: daysOverdue !== undefined && daysOverdue > 0,
    nextDueDate,
    daysOverdue,
    payoffProjection
  };
};

// --- NEXT PAYMENT DUE DATE CALCULATION ---

export const calculateNextDueDate = (
  debt: DebtRecord,
  repayments: DebtRepayment[],
  asOfDate: string = format(new Date(), 'yyyy-MM-dd')
): { nextDueDate?: string; daysOverdue?: number } => {
  const startDate = parseLocalDate(debt.start_date);
  const currentDate = parseLocalDate(asOfDate);
  if (isNaN(startDate.getTime()) || isNaN(currentDate.getTime())) {
    return {};
  }
  
  // Get the most recent payment date
  const sortedPayments = [...repayments].sort((a, b) => 
    parseLocalDate(b.payment_date).getTime() - parseLocalDate(a.payment_date).getTime()
  );
  
  let lastPaymentDate = startDate;
  if (sortedPayments.length > 0) {
    const parsedLast = parseLocalDate(sortedPayments[0].payment_date);
    if (!isNaN(parsedLast.getTime())) {
      lastPaymentDate = parsedLast;
    }
  }
  
  let nextDueDate: Date;
  
  switch (debt.repayment_freq) {
    case 'daily':
      nextDueDate = new Date(lastPaymentDate);
      nextDueDate.setDate(nextDueDate.getDate() + 1);
      break;
      
    case 'weekly':
      nextDueDate = new Date(lastPaymentDate);
      nextDueDate.setDate(nextDueDate.getDate() + 7);
      break;
      
    case 'monthly':
      nextDueDate = new Date(lastPaymentDate);
      nextDueDate.setMonth(nextDueDate.getMonth() + 1);
      break;
      
    case 'custom':
      if (debt.custom_freq_days) {
        nextDueDate = new Date(lastPaymentDate);
        nextDueDate.setDate(nextDueDate.getDate() + debt.custom_freq_days);
      } else {
        // Default to monthly if custom_freq_days is not set
        nextDueDate = new Date(lastPaymentDate);
        nextDueDate.setMonth(nextDueDate.getMonth() + 1);
      }
      break;
      
    default:
      nextDueDate = new Date(lastPaymentDate);
      nextDueDate.setMonth(nextDueDate.getMonth() + 1);
  }
  
  const daysOverdue = Math.floor((currentDate.getTime() - nextDueDate.getTime()) / (1000 * 60 * 60 * 24));
  
  return {
    nextDueDate: format(nextDueDate, 'yyyy-MM-dd'),
    daysOverdue: daysOverdue > 0 ? daysOverdue : undefined
  };
};

// --- PAYOFF PROJECTION ---

export const calculatePayoffProjection = (
  debt: DebtRecord,
  currentBalance: number,
  asOfDate: string
): DebtCalculation['payoffProjection'] => {
  // Simplified projection - assumes fixed monthly payment based on repayment frequency
  let monthlyPayment = 0;
  
  switch (debt.repayment_freq) {
    case 'daily':
      monthlyPayment = currentBalance / 30; // Rough estimate
      break;
    case 'weekly':
      monthlyPayment = (currentBalance / 52) * 4; // 4 weeks per month
      break;
    case 'monthly':
      monthlyPayment = currentBalance / 12; // 1 year estimate
      break;
    case 'custom':
      if (debt.custom_freq_days) {
        monthlyPayment = (currentBalance / 365) * (30 / debt.custom_freq_days);
      } else {
        monthlyPayment = currentBalance / 12;
      }
      break;
  }
  
  // If no meaningful payment can be calculated, return undefined
  if (monthlyPayment <= 0) return undefined;
  
  let projectedBalance = currentBalance;
  let totalInterestPaid = 0;
  let monthsToPayoff = 0;
  const maxMonths = 360; // 30 years max to prevent infinite loops
  const monthlyInterestRate = debt.interest_rate / 12 / 100;
  
  while (projectedBalance > 0 && monthsToPayoff < maxMonths) {
    monthsToPayoff++;
    
    // Calculate interest for this month
    const interestForMonth = projectedBalance * monthlyInterestRate;
    if (monthlyPayment <= interestForMonth) {
      return undefined;
    }
    
    // Apply payment
    const principalPayment = Math.min(monthlyPayment - interestForMonth, projectedBalance);
    totalInterestPaid += interestForMonth;
    projectedBalance -= principalPayment;
  }
  
  const baseDate = parseLocalDate(asOfDate);
  const projectedPayoffDate = isNaN(baseDate.getTime()) ? new Date() : new Date(baseDate);
  projectedPayoffDate.setMonth(projectedPayoffDate.getMonth() + monthsToPayoff);
  
  const roundedInterest = roundToDecimal(totalInterestPaid);
  return {
    projectedPayoffDate: format(projectedPayoffDate, 'yyyy-MM-dd'),
    totalInterestToBePaid: roundedInterest,
    totalAmountToBePaid: roundToDecimal(currentBalance + roundedInterest)
  };
};

// --- INTEREST PREVIEW FOR FORM ---

export const calculateInterestPreview = (
  principal: number,
  rate: number,
  type: DebtRecord['interest_type'],
  years: number = 1
): { totalAmount: number; interestAmount: number } => {
  const interestAmount = computeInterest(principal, rate, type, years);
  const totalAmount = principal + interestAmount;
  
  return {
    totalAmount,
    interestAmount
  };
};

// --- DEBT SUMMARY CALCULATIONS ---

export const calculateDebtSummary = (debts: DebtRecord[], repayments: DebtRepayment[]) => {
  const activeBorrowed = debts.filter(d => d.direction === 'borrowed' && d.status === 'active');
  const activeLent = debts.filter(d => d.direction === 'lent' && d.status === 'active');
  
  let totalBorrowedBalance = 0;
  let totalLentBalance = 0;
  let overdueCount = 0;
  
  activeBorrowed.forEach(debt => {
    const debtRepayments = repayments.filter(r => r.debt_id === debt.id);
    const calculation = calculateCurrentBalance(debt, debtRepayments);
    totalBorrowedBalance += calculation.currentBalance;
    if (calculation.isOverdue) overdueCount++;
  });
  
  activeLent.forEach(debt => {
    const debtRepayments = repayments.filter(r => r.debt_id === debt.id);
    const calculation = calculateCurrentBalance(debt, debtRepayments);
    totalLentBalance += calculation.currentBalance;
  });
  
  return {
    totalOwed: totalBorrowedBalance,
    totalOwedToMe: totalLentBalance,
    overdueCount,
    activeBorrowedCount: activeBorrowed.length,
    activeLentCount: activeLent.length
  };
};

// --- PAYMENT HISTORY ANALYSIS ---

export const analyzePaymentHistory = (debt: DebtRecord, repayments: DebtRepayment[]) => {
  const sortedRepayments = [...repayments].sort((a, b) => 
    parseLocalDate(a.payment_date).getTime() - parseLocalDate(b.payment_date).getTime()
  );
  
  const balanceHistory: { date: string; balance: number; payment: number }[] = [];
  let runningBalance = debt.principal;
  
  // Add starting point
  balanceHistory.push({
    date: debt.start_date,
    balance: debt.principal,
    payment: 0
  });
  
  // Calculate balance after each payment
  sortedRepayments.forEach(payment => {
    runningBalance = Math.max(0, runningBalance - payment.amount);
    balanceHistory.push({
      date: payment.payment_date,
      balance: runningBalance,
      payment: payment.amount
    });
  });
  
  // Calculate payment composition
  const totalPaid = repayments.reduce((sum, r) => sum + r.amount, 0);
  const principalPaid = repayments
    .filter(r => r.payment_type === 'principal' || r.payment_type === 'both')
    .reduce((sum, r) => sum + r.amount, 0);
  const interestPaid = repayments
    .filter(r => r.payment_type === 'interest' || r.payment_type === 'both')
    .reduce((sum, r) => sum + r.amount, 0);
  
  // Monthly payment analysis
  const monthlyPayments: Record<string, number> = {};
  repayments.forEach(payment => {
    const month = payment.payment_date.substring(0, 7); // YYYY-MM
    monthlyPayments[month] = (monthlyPayments[month] || 0) + payment.amount;
  });
  
  return {
    balanceHistory,
    totalPaid,
    principalPaid,
    interestPaid,
    monthlyPayments
  };
};
