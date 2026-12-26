import { BucketType, isGoalBucket } from '../../constants/bucketTypes';
import { clamp, roundToDecimal, safeDivide } from '../../utils/mathUtils';

export type AllocationMode = 'percent' | 'fixed';
export type DestinationType = 'none' | 'account' | 'savings_goal' | 'sinking_fund' | 'investment';

export interface RuleItemInput {
  id?: number;
  bucket_type: BucketType;
  label: string;
  mode: AllocationMode;
  value: number;
  dest_type: DestinationType;
  dest_id: number | null;
  order_index: number;
  is_daily_allowance?: number;
}

export interface PlannedAllocationItem extends RuleItemInput {
  plannedAmount: number;
  plannedPct: number;
}

export interface AllocationPlanResult {
  isZeroIncome: boolean;
  incomeAmount: number;
  items: PlannedAllocationItem[];
  allocatedTotal: number;
  unallocatedAmount: number;
}

export type BucketStatusCode = 'ok' | 'warning' | 'over' | 'funded' | 'behind';

export interface BucketEvaluationItem extends PlannedAllocationItem {
  actualAmount: number;
  remainingAmount: number;
  progressPct: number;
  status: BucketStatusCode;
  itemScore: number; // 0..1
}

export interface RuleTemplate {
  key: string;
  name: string;
  tagline: string;
  items: Array<Omit<RuleItemInput, 'id'>>;
}

export const RULE_TEMPLATES: RuleTemplate[] = [
  {
    key: 'classic_50_30_20',
    name: '50 / 30 / 20 Classic',
    tagline: 'Balanced essentials, lifestyle & steady savings',
    items: [
      { bucket_type: 'needs', label: 'Essentials', mode: 'percent', value: 50, dest_type: 'none', dest_id: null, order_index: 0, is_daily_allowance: 0 },
      { bucket_type: 'wants', label: 'Lifestyle', mode: 'percent', value: 30, dest_type: 'none', dest_id: null, order_index: 1, is_daily_allowance: 1 },
      { bucket_type: 'savings', label: 'Savings', mode: 'percent', value: 20, dest_type: 'none', dest_id: null, order_index: 2, is_daily_allowance: 0 },
    ],
  },
  {
    key: 'pay_yourself_first',
    name: 'Pay Yourself First',
    tagline: 'Lock 40% wealth-building before monthly spending',
    items: [
      { bucket_type: 'investment', label: 'Investing & SIPs', mode: 'percent', value: 20, dest_type: 'none', dest_id: null, order_index: 0, is_daily_allowance: 0 },
      { bucket_type: 'savings', label: 'Savings Cushion', mode: 'percent', value: 20, dest_type: 'none', dest_id: null, order_index: 1, is_daily_allowance: 0 },
      { bucket_type: 'needs', label: 'Essentials', mode: 'percent', value: 40, dest_type: 'none', dest_id: null, order_index: 2, is_daily_allowance: 0 },
      { bucket_type: 'wants', label: 'Lifestyle', mode: 'percent', value: 20, dest_type: 'none', dest_id: null, order_index: 3, is_daily_allowance: 1 },
    ],
  },
  {
    key: 'debt_crusher',
    name: 'Debt Crusher',
    tagline: 'Accelerated EMI & debt payoff while keeping 20% savings',
    items: [
      { bucket_type: 'needs', label: 'Essentials', mode: 'percent', value: 50, dest_type: 'none', dest_id: null, order_index: 0, is_daily_allowance: 0 },
      { bucket_type: 'debt', label: 'Debt Payoff', mode: 'percent', value: 20, dest_type: 'none', dest_id: null, order_index: 1, is_daily_allowance: 0 },
      { bucket_type: 'savings', label: 'Savings', mode: 'percent', value: 10, dest_type: 'none', dest_id: null, order_index: 2, is_daily_allowance: 0 },
      { bucket_type: 'investment', label: 'Investing', mode: 'percent', value: 10, dest_type: 'none', dest_id: null, order_index: 3, is_daily_allowance: 0 },
      { bucket_type: 'wants', label: 'Lifestyle', mode: 'percent', value: 10, dest_type: 'none', dest_id: null, order_index: 4, is_daily_allowance: 1 },
    ],
  },
  {
    key: 'salaried_family',
    name: 'Salaried + Family',
    tagline: 'Includes dedicated family support & personal growth',
    items: [
      { bucket_type: 'needs', label: 'Essentials', mode: 'percent', value: 40, dest_type: 'none', dest_id: null, order_index: 0, is_daily_allowance: 0 },
      { bucket_type: 'family', label: 'Family Support', mode: 'percent', value: 15, dest_type: 'none', dest_id: null, order_index: 1, is_daily_allowance: 0 },
      { bucket_type: 'investment', label: 'Investing', mode: 'percent', value: 15, dest_type: 'none', dest_id: null, order_index: 2, is_daily_allowance: 0 },
      { bucket_type: 'savings', label: 'Savings', mode: 'percent', value: 10, dest_type: 'none', dest_id: null, order_index: 3, is_daily_allowance: 0 },
      { bucket_type: 'wants', label: 'Lifestyle', mode: 'percent', value: 15, dest_type: 'none', dest_id: null, order_index: 4, is_daily_allowance: 1 },
      { bucket_type: 'self_growth', label: 'Self & Growth', mode: 'percent', value: 5, dest_type: 'none', dest_id: null, order_index: 5, is_daily_allowance: 0 },
    ],
  },
  {
    key: 'custom',
    name: 'Custom Blank',
    tagline: 'Build your own allocation split from scratch',
    items: [],
  },
];

export interface RuleValidationResult {
  valid: boolean;
  totalPercent: number;
  remainingPercent: number;
  totalFixed: number;
  errors: string[];
}

export function validateRuleItems(
  items: RuleItemInput[],
  referenceIncome: number = 0
): RuleValidationResult {
  const errors: string[] = [];
  let totalPercent = 0;
  let totalFixed = 0;

  for (const item of items) {
    if (!item.label || !item.label.trim()) {
      errors.push('Every rule row needs a label.');
    }
    if (isNaN(item.value) || item.value <= 0) {
      errors.push(`"${item.label || 'Bucket'}" must have a value greater than 0.`);
    }
    if (item.mode === 'percent') totalPercent += Math.max(0, item.value || 0);
    else totalFixed += Math.max(0, item.value || 0);
  }

  totalPercent = roundToDecimal(totalPercent, 2);
  totalFixed = roundToDecimal(totalFixed, 2);
  const remainingPercent = roundToDecimal(100 - totalPercent, 2);

  if (totalPercent > 100) {
    errors.push(`Total percentage (${totalPercent}%) cannot exceed 100%.`);
  }
  if (referenceIncome > 0 && totalFixed > referenceIncome) {
    errors.push(`Fixed amounts (₹${totalFixed.toLocaleString('en-IN')}) exceed expected salary.`);
  }

  return {
    valid: errors.length === 0 && items.length > 0,
    totalPercent,
    remainingPercent,
    totalFixed,
    errors: Array.from(new Set(errors)),
  };
}

/**
 * Pure planner: computes whole-rupee planned allocation per bucket, absorbing any rounding
 * remainder on the largest bucket so allocated total matches exact sum.
 */
export function computePlan(
  incomeAmount: number,
  items: RuleItemInput[]
): AllocationPlanResult {
  const sorted = [...items].sort((a, b) => a.order_index - b.order_index);

  if (!incomeAmount || incomeAmount <= 0 || isNaN(incomeAmount)) {
    return {
      isZeroIncome: true,
      incomeAmount: 0,
      items: sorted.map((item) => ({
        ...item,
        plannedAmount: 0,
        plannedPct: item.mode === 'percent' ? item.value : 0,
      })),
      allocatedTotal: 0,
      unallocatedAmount: 0,
    };
  }

  const rawRows = sorted.map((item) => {
    const raw =
      item.mode === 'percent'
        ? (incomeAmount * (item.value || 0)) / 100
        : Math.max(0, item.value || 0);
    return {
      item,
      raw,
      rounded: Math.round(raw),
    };
  });

  const exactAllocatedSum = rawRows.reduce((s, r) => s + r.raw, 0);
  const roundedAllocatedSum = rawRows.reduce((s, r) => s + r.rounded, 0);
  const targetAllocated = Math.round(exactAllocatedSum);
  const remainder = targetAllocated - roundedAllocatedSum;

  if (remainder !== 0 && rawRows.length > 0) {
    let largestIdx = 0;
    for (let i = 1; i < rawRows.length; i++) {
      if (rawRows[i].raw > rawRows[largestIdx].raw) {
        largestIdx = i;
      }
    }
    rawRows[largestIdx].rounded = Math.max(0, rawRows[largestIdx].rounded + remainder);
  }

  const allocatedTotal = rawRows.reduce((s, r) => s + r.rounded, 0);
  const unallocatedAmount = Math.max(0, Math.round(incomeAmount) - allocatedTotal);

  return {
    isZeroIncome: false,
    incomeAmount: Math.round(incomeAmount),
    items: rawRows.map((r) => ({
      ...r.item,
      plannedAmount: r.rounded,
      plannedPct: roundToDecimal(safeDivide(r.rounded, incomeAmount, 0) * 100, 2),
    })),
    allocatedTotal,
    unallocatedAmount,
  };
}

export function getBucketStatus(
  bucketType: BucketType,
  planned: number,
  actual: number
): BucketStatusCode {
  if (isGoalBucket(bucketType)) {
    return actual >= planned ? 'funded' : 'behind';
  }
  if (planned <= 0) {
    return actual > 0 ? 'over' : 'ok';
  }
  if (actual > planned) return 'over';
  if (actual > planned * 0.85) return 'warning';
  return 'ok';
}

export function computeSingleBucketScore(
  bucketType: BucketType,
  planned: number,
  actual: number
): number {
  if (isGoalBucket(bucketType)) {
    if (planned <= 0) return 1;
    return clamp(safeDivide(actual, planned, 1), 0, 1);
  }
  if (planned <= 0) {
    return actual > 0 ? 0 : 1;
  }
  return clamp(1 - safeDivide(Math.max(0, actual - planned), planned, 0), 0, 1);
}

/**
 * Evaluates planned vs actual amounts and computes weighted adherence score (0..100).
 */
export function evaluatePlanAndAdherence(
  plannedItems: PlannedAllocationItem[],
  actualsByBucket: Partial<Record<BucketType, number>>
): { evaluations: BucketEvaluationItem[]; adherenceScore: number } {
  const totalPlanned = plannedItems.reduce((s, i) => s + Math.max(0, i.plannedAmount), 0);

  const evaluations: BucketEvaluationItem[] = plannedItems.map((item) => {
    const actualAmount = Math.round(actualsByBucket[item.bucket_type] ?? 0);
    const remainingAmount = item.plannedAmount - actualAmount;
    const progressPct = roundToDecimal(
      clamp(safeDivide(actualAmount, item.plannedAmount, 0) * 100, 0, 150),
      1
    );
    const status = getBucketStatus(item.bucket_type, item.plannedAmount, actualAmount);
    const itemScore = computeSingleBucketScore(item.bucket_type, item.plannedAmount, actualAmount);

    return {
      ...item,
      actualAmount,
      remainingAmount,
      progressPct,
      status,
      itemScore,
    };
  });

  const adherenceScore = computeAdherenceScore(evaluations, totalPlanned);
  return { evaluations, adherenceScore };
}

export function computeAdherenceScore(
  evaluations: Array<{ bucket_type: BucketType; plannedAmount: number; actualAmount: number }>,
  totalPlannedOverride?: number
): number {
  const totalPlanned =
    totalPlannedOverride ?? evaluations.reduce((s, e) => s + Math.max(0, e.plannedAmount), 0);
  if (totalPlanned <= 0 || evaluations.length === 0) return 100;

  let weighted = 0;
  for (const ev of evaluations) {
    const weight = safeDivide(ev.plannedAmount, totalPlanned, 0);
    const score = computeSingleBucketScore(ev.bucket_type, ev.plannedAmount, ev.actualAmount);
    weighted += weight * score;
  }

  return Math.round(clamp(weighted * 100, 0, 100));
}

export interface DailySpendAllowance {
  bucketTypes: BucketType[];
  bucketLabels: string[];
  isFallback: boolean;
  plannedTotal: number;
  spentCycle: number;
  remainingCycle: number;
  overCycleAmount: number;
  spentToday: number;
  startOfDayRemaining: number;
  dailyLimitToday: number;
  leftToday: number;
  isOverToday: boolean;
  isOverCycle: boolean;
}

/**
 * Resolves which rule items feed the Daily Safe-to-Spend pocket.
 * Uses explicitly flagged non-goal items (`is_daily_allowance === 1`);
 * falls back to `wants` (Lifestyle) if none are flagged.
 */
export function resolveDailySpendItems<T extends { bucket_type: BucketType; is_daily_allowance?: number }>(
  items: T[]
): { selected: T[]; isFallback: boolean } {
  const flagged = items.filter(
    (i) => Number(i.is_daily_allowance ?? 0) === 1 && !isGoalBucket(i.bucket_type)
  );
  if (flagged.length > 0) {
    return { selected: flagged, isFallback: false };
  }
  const wantsFallback = items.filter((i) => i.bucket_type === 'wants');
  return { selected: wantsFallback, isFallback: true };
}

/**
 * Pure calculator for Daily Safe-to-Spend scoped strictly to the configured daily-spend bucket(s).
 * Unallocated salary is intentionally excluded.
 */
export function computeDailySpendAllowance(
  evaluations: BucketEvaluationItem[],
  spentTodayByBucket: Partial<Record<BucketType, number>>,
  daysRemaining: number
): DailySpendAllowance {
  const { selected, isFallback } = resolveDailySpendItems(evaluations);

  const uniqueBucketSet = new Set<BucketType>();
  const bucketLabels: string[] = [];
  for (const item of selected) {
    if (!uniqueBucketSet.has(item.bucket_type)) {
      uniqueBucketSet.add(item.bucket_type);
      bucketLabels.push(item.label || item.bucket_type);
    }
  }
  const bucketTypes = Array.from(uniqueBucketSet);

  const plannedTotal = Math.round(selected.reduce((s, e) => s + Math.max(0, e.plannedAmount), 0));
  const spentCycle = Math.round(selected.reduce((s, e) => s + Math.max(0, e.actualAmount), 0));
  const rawRemaining = plannedTotal - spentCycle;
  const remainingCycle = Math.max(0, rawRemaining);
  const overCycleAmount = Math.max(0, -rawRemaining);

  const spentToday = Math.round(
    bucketTypes.reduce((s, b) => s + Math.max(0, spentTodayByBucket[b] ?? 0), 0)
  );

  // Start-of-day remaining prevents today's spending from shrinking the daily limit itself
  const startOfDayRemaining = remainingCycle + spentToday;
  const dailyLimitToday = daysRemaining > 0 ? Math.round(safeDivide(startOfDayRemaining, daysRemaining, 0)) : 0;
  const leftToday = dailyLimitToday - spentToday;

  return {
    bucketTypes,
    bucketLabels,
    isFallback,
    plannedTotal,
    spentCycle,
    remainingCycle,
    overCycleAmount,
    spentToday,
    startOfDayRemaining,
    dailyLimitToday,
    leftToday,
    isOverToday: leftToday < 0,
    isOverCycle: rawRemaining < 0,
  };
}
