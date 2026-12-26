import { roundToDecimal } from '../../utils/mathUtils';
import type { EMIRecord, EMIPayment, EMIFee } from './EMIEngine';
import { computeMonthlyFees, computeTotalOneTimeFees, computeEffectiveAPR } from './EMICalculators';

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// INTERFACES
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export interface EMIAnalysis {
  base_total_cost: number;
  one_time_fees_total: number;
  recurring_fees_total: number;
  true_total_cost: number;
  total_cost_of_borrowing: number;
  interest_to_principal_ratio: number;
  stated_rate: number;
  effective_apr: number;
  apr_premium: number;
  monthly_total_obligation: number;
  income_available: boolean;
  monthly_income: number | null;
  affordability_pct: number | null;
  affordability_tier: 'safe' | 'caution' | 'danger' | 'unknown';
  dti_all_emis_pct: number | null;
  profitability_verdict: 'neutral' | 'manageable' | 'high_cost' | 'stress';
  verdict_reason: string;
}

export interface LiberationEvent {
  emi_id: number;
  emi_name: string;
  payoff_date: string;
  monthly_amount_freed: number;
  cumulative_freed: number;
}

export interface DebtFreeTimeline {
  debt_free_date: string;
  total_current_obligation: number;
  liberation_events: LiberationEvent[];
}

export interface SmartSuggestion {
  type: 'prepay' | 'refinance' | 'foreclosure' | 'budget' | 'tax_benefit';
  priority: 'high' | 'medium' | 'low';
  title: string;
  body: string;
  savings_estimate: number | null;
  action_route: string | null;
}

export interface DebtHealthScore {
  score: number;
  label: 'Excellent' | 'Good' | 'Caution' | 'At Risk' | 'Critical';
  color: string;
  ratio_pct: number | null;
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// CALCULATION ENGINES
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

/**
 * Compute full financial & affordability analysis for an EMI record
 */
export function computeEMIAnalysis(
  record: EMIRecord,
  fees: EMIFee[] = [],
  monthlyIncome: number | null = null,
  allActiveEMIMonthlyObligations: number = 0
): EMIAnalysis {
  const principal = record.principal || 0;
  const tenure = record.tenure_months || 1;
  const emiAmount = record.emi_amount || 0;

  // Fees calculations
  const oneTimeFees = computeTotalOneTimeFees(record);
  let recurringFeesTotal = 0;
  for (let m = 1; m <= tenure; m++) {
    recurringFeesTotal += computeMonthlyFees(fees, m);
  }

  const baseTotalCost = roundToDecimal(record.total_amount || emiAmount * tenure);
  const trueTotalCost = roundToDecimal(baseTotalCost + oneTimeFees + recurringFeesTotal);
  const totalCostOfBorrowing = roundToDecimal(Math.max(0, trueTotalCost - principal));
  const interestToPrincipalRatio = principal > 0 ? roundToDecimal(totalCostOfBorrowing / principal, 2) : 0;

  // Rate comparisons
  const statedRate = record.interest_rate || 0;
  const effectiveApr = computeEffectiveAPR(record, fees);
  const aprPremium = roundToDecimal(Math.max(0, effectiveApr - statedRate), 2);

  // Monthly obligation (EMI + first month's recurring fees)
  const monthlyFee = computeMonthlyFees(fees, 1);
  const monthlyTotalObligation = roundToDecimal(emiAmount + monthlyFee);

  // Affordability metrics
  const incomeAvailable = monthlyIncome !== null && monthlyIncome > 0;
  let affordabilityPct: number | null = null;
  let affordabilityTier: 'safe' | 'caution' | 'danger' | 'unknown' = 'unknown';

  if (incomeAvailable && monthlyIncome) {
    affordabilityPct = roundToDecimal((monthlyTotalObligation / monthlyIncome) * 100, 1);
    if (affordabilityPct <= 30) {
      affordabilityTier = 'safe';
    } else if (affordabilityPct <= 50) {
      affordabilityTier = 'caution';
    } else {
      affordabilityTier = 'danger';
    }
  }

  // Debt-to-Income for all EMIs
  let dtiAllEmisPct: number | null = null;
  if (incomeAvailable && monthlyIncome && allActiveEMIMonthlyObligations > 0) {
    dtiAllEmisPct = roundToDecimal((allActiveEMIMonthlyObligations / monthlyIncome) * 100, 1);
  }

  // Profitability / Cost Verdict
  let profitabilityVerdict: 'neutral' | 'manageable' | 'high_cost' | 'stress' = 'neutral';
  let verdictReason = 'Normal borrowing terms.';

  if (affordabilityTier === 'danger') {
    profitabilityVerdict = 'stress';
    verdictReason = `Consumes ${affordabilityPct}% of monthly income. Significant financial burden.`;
  } else if (aprPremium >= 4 || effectiveApr >= 20) {
    profitabilityVerdict = 'high_cost';
    verdictReason = `High total cost: additional fees inflate APR by ${aprPremium}% (Effective: ${effectiveApr}%).`;
  } else if (effectiveApr <= statedRate + 1 && (affordabilityTier === 'safe' || affordabilityTier === 'unknown')) {
    profitabilityVerdict = 'manageable';
    verdictReason = 'Fair borrowing terms with low overhead fees and manageable monthly outflow.';
  } else {
    profitabilityVerdict = 'neutral';
    verdictReason = 'Moderate borrowing cost. Keep an eye on recurring fee additions.';
  }

  return {
    base_total_cost: baseTotalCost,
    one_time_fees_total: oneTimeFees,
    recurring_fees_total: roundToDecimal(recurringFeesTotal),
    true_total_cost: trueTotalCost,
    total_cost_of_borrowing: totalCostOfBorrowing,
    interest_to_principal_ratio: interestToPrincipalRatio,
    stated_rate: statedRate,
    effective_apr: effectiveApr,
    apr_premium: aprPremium,
    monthly_total_obligation: monthlyTotalObligation,
    income_available: incomeAvailable,
    monthly_income: monthlyIncome,
    affordability_pct: affordabilityPct,
    affordability_tier: affordabilityTier,
    dti_all_emis_pct: dtiAllEmisPct,
    profitability_verdict: profitabilityVerdict,
    verdict_reason: verdictReason,
  };
}

/**
 * Compute debt-free timeline and monthly cash-flow liberation events
 */
export function computeDebtFreeTimeline(
  allActiveRecords: EMIRecord[],
  allPaymentsMap: Record<number, EMIPayment[]> = {}
): DebtFreeTimeline {
  if (!allActiveRecords || allActiveRecords.length === 0) {
    return {
      debt_free_date: 'No Active Loans',
      total_current_obligation: 0,
      liberation_events: [],
    };
  }

  const events: { emi_id: number; emi_name: string; payoff_date: string; emi_amount: number }[] = [];
  let totalCurrentObligation = 0;

  for (const record of allActiveRecords) {
    totalCurrentObligation += record.emi_amount;
    const payments = allPaymentsMap[record.id] || [];
    let payoffDate = '';

    if (payments.length > 0) {
      const lastPayment = payments[payments.length - 1];
      payoffDate = lastPayment.due_date;
    } else {
      // Approximate from start_date + tenure_months
      const start = new Date(record.start_date);
      const endYear = start.getFullYear() + Math.floor((start.getMonth() + record.tenure_months) / 12);
      const endMonth = ((start.getMonth() + record.tenure_months) % 12) + 1;
      payoffDate = `${endYear}-${String(endMonth).padStart(2, '0')}-${String(record.due_day).padStart(2, '0')}`;
    }

    events.push({
      emi_id: record.id,
      emi_name: record.name,
      payoff_date: payoffDate,
      emi_amount: record.emi_amount,
    });
  }

  // Sort events by payoff date ascending
  events.sort((a, b) => a.payoff_date.localeCompare(b.payoff_date));

  let cumulativeFreed = 0;
  const liberationEvents: LiberationEvent[] = events.map((ev) => {
    cumulativeFreed += ev.emi_amount;
    return {
      emi_id: ev.emi_id,
      emi_name: ev.emi_name,
      payoff_date: ev.payoff_date,
      monthly_amount_freed: roundToDecimal(ev.emi_amount),
      cumulative_freed: roundToDecimal(cumulativeFreed),
    };
  });

  const finalDebtFreeDate = events.length > 0 ? events[events.length - 1].payoff_date : 'N/A';

  return {
    debt_free_date: finalDebtFreeDate,
    total_current_obligation: roundToDecimal(totalCurrentObligation),
    liberation_events: liberationEvents,
  };
}

/**
 * Generate smart financial stability suggestions
 */
export function generateSmartSuggestions(
  records: EMIRecord[],
  analyses: EMIAnalysis[],
  monthlyIncome: number | null = null
): SmartSuggestion[] {
  const suggestions: SmartSuggestion[] = [];

  // Check 1: High APR / Excessive Fees
  analyses.forEach((analysis, idx) => {
    const rec = records[idx];
    if (analysis.apr_premium >= 3) {
      suggestions.push({
        type: 'refinance',
        priority: 'high',
        title: `Hidden Fee Alert: ${rec.name}`,
        body: `Fees add ${analysis.apr_premium}% to your stated rate. Check if loan balance transfer is available at lower fees.`,
        savings_estimate: roundToDecimal(analysis.recurring_fees_total + analysis.one_time_fees_total),
        action_route: `/emi-tracker/detail?id=${rec.id}`,
      });
    }
  });

  // Check 2: Total EMI ratio too high
  const totalMonthlyObligation = analyses.reduce((sum, a) => sum + a.monthly_total_obligation, 0);
  if (monthlyIncome && monthlyIncome > 0) {
    const ratio = (totalMonthlyObligation / monthlyIncome) * 100;
    if (ratio > 50) {
      suggestions.push({
        type: 'budget',
        priority: 'high',
        title: 'High Debt Ratio Warning',
        body: `You are spending ${roundToDecimal(ratio, 1)}% of your income on EMIs. Standard financial safety benchmark is under 40%.`,
        savings_estimate: null,
        action_route: '/emi-tracker/timeline',
      });
    }
  }

  // Check 3: Prepayment Opportunity on highest interest loan
  const activeRecords = records.filter((r) => r.status === 'active');
  if (activeRecords.length > 0) {
    const sortedByRate = [...activeRecords].sort((a, b) => (b.interest_rate || 0) - (a.interest_rate || 0));
    const highestRate = sortedByRate[0];
    if (highestRate.interest_rate >= 12) {
      suggestions.push({
        type: 'prepay',
        priority: 'medium',
        title: `Prepay ${highestRate.name} (${highestRate.interest_rate}%)`,
        body: 'Prepaying even ₹10,000 on this high-interest loan will reduce your tenure and save compound interest.',
        savings_estimate: null,
        action_route: `/emi-tracker/prepayment?id=${highestRate.id}`,
      });
    }
  }

  // Check 4: Tax benefit reminder
  const taxEligibleLoans = records.filter(
    (r) => r.status === 'active' && (r.tax_section || r.category.toLowerCase().includes('home') || r.category.toLowerCase().includes('education'))
  );
  if (taxEligibleLoans.length > 0) {
    suggestions.push({
      type: 'tax_benefit',
      priority: 'low',
      title: 'Tax Deductions Available',
      body: `You have ${taxEligibleLoans.length} loan(s) eligible for 80C/24(b)/80E tax deductions. Check your tax savings report.`,
      savings_estimate: null,
      action_route: `/emi-tracker/detail?id=${taxEligibleLoans[0].id}`,
    });
  }

  return suggestions;
}

/**
 * Compute overall debt health score (0 to 100)
 */
export function computeDebtHealthScore(
  records: EMIRecord[],
  analyses: EMIAnalysis[],
  payments: EMIPayment[] = [],
  monthlyIncome: number | null = null
): DebtHealthScore {
  let score = 100;
  const activeRecords = records.filter((r) => r.status === 'active');
  if (activeRecords.length === 0) {
    return { score: 100, label: 'Excellent', color: '#10B981', ratio_pct: 0 };
  }

  const totalObligation = analyses.reduce((sum, a) => sum + a.monthly_total_obligation, 0);
  let ratioPct: number | null = null;

  if (monthlyIncome && monthlyIncome > 0) {
    ratioPct = roundToDecimal((totalObligation / monthlyIncome) * 100, 1);
    if (ratioPct > 50) {
      score -= 40;
    } else if (ratioPct > 40) {
      score -= 25;
    } else if (ratioPct > 30) {
      score -= 10;
    }
  }

  // Overdue penalty
  const overdueCount = payments.filter((p) => p.payment_status === 'overdue').length;
  score -= Math.min(30, overdueCount * 15);

  // Hidden fee penalties
  const highFeeLoans = analyses.filter((a) => a.apr_premium >= 3).length;
  score -= Math.min(15, highFeeLoans * 5);

  score = Math.max(10, Math.min(100, score));

  let label: 'Excellent' | 'Good' | 'Caution' | 'At Risk' | 'Critical' = 'Good';
  let color = '#10B981';

  if (score >= 85) {
    label = 'Excellent';
    color = '#10B981'; // Green
  } else if (score >= 70) {
    label = 'Good';
    color = '#3B82F6'; // Blue
  } else if (score >= 50) {
    label = 'Caution';
    color = '#F59E0B'; // Amber
  } else if (score >= 35) {
    label = 'At Risk';
    color = '#F97316'; // Orange
  } else {
    label = 'Critical';
    color = '#EF4444'; // Red
  }

  return {
    score,
    label,
    color,
    ratio_pct: ratioPct,
  };
}
