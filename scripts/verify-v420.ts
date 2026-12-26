import test from 'node:test';
import assert from 'node:assert/strict';

import {
  computeAdherenceScore,
  computePlan,
  evaluatePlanAndAdherence,
  getBucketStatus,
  RULE_TEMPLATES,
  validateRuleItems,
} from '../services/salary/ruleEngine';
import { clampSalaryDay, getCycleRange } from '../utils/cycleUtils';
import {
  fdMaturityValue,
  rdMaturityValue,
  safeDivide,
  sipFutureValue,
} from '../utils/mathUtils';
import {
  computeFdAccruedValue,
  computeFIFO,
  computeXIRR,
  inferAssetClass,
} from '../utils/investmentMath';
import { getBucketMeta } from '../constants/bucketTypes';
import { getAccountPurposeMeta } from '../constants/accountPurposes';
import {
  computeProjectedAccountBalance,
  sanitizeCappedAmountInput,
  sliderRatioToAmount,
  validateSettlementAmount,
} from '../utils/debtUtils';

test('safeDivide guards zero and NaN denominators', () => {
  assert.equal(safeDivide(100, 0, -1), -1);
  assert.equal(safeDivide(100, NaN, 0.5), 0.5);
  assert.equal(safeDivide(90, 100, 0), 0.9);
});

test('ruleEngine.computePlan splits 45,000 cleanly across 50/30/20', () => {
  const plan = computePlan(45000, RULE_TEMPLATES[0].items);
  assert.equal(plan.isZeroIncome, false);
  assert.deepEqual(
    plan.items.map((i) => i.plannedAmount),
    [22500, 13500, 9000]
  );
  assert.equal(plan.allocatedTotal, 45000);
  assert.equal(plan.unallocatedAmount, 0);
});

test('ruleEngine.computePlan absorbs rounding delta into largest bucket and reports unallocated remainder', () => {
  const oddPlan = computePlan(1000, [
    { bucket_type: 'needs', label: 'Needs', mode: 'percent', value: 33.33, dest_type: 'none', dest_id: null, order_index: 0 },
    { bucket_type: 'wants', label: 'Wants', mode: 'percent', value: 33.33, dest_type: 'none', dest_id: null, order_index: 1 },
    { bucket_type: 'savings', label: 'Savings', mode: 'percent', value: 33.34, dest_type: 'none', dest_id: null, order_index: 2 },
  ]);
  const sum = oddPlan.items.reduce((s, i) => s + i.plannedAmount, 0);
  assert.equal(sum, 1000);
  assert.equal(oddPlan.allocatedTotal, 1000);
  assert.equal(oddPlan.items[2].plannedAmount, 334); // Largest bucket absorbed rounding remainder

  const partial = computePlan(50000, [
    { bucket_type: 'needs', label: 'Needs', mode: 'percent', value: 50, dest_type: 'none', dest_id: null, order_index: 0 },
    { bucket_type: 'savings', label: 'Savings', mode: 'fixed', value: 10000, dest_type: 'none', dest_id: null, order_index: 1 },
  ]);
  assert.equal(partial.allocatedTotal, 35000);
  assert.equal(partial.unallocatedAmount, 15000);

  const zero = computePlan(0, RULE_TEMPLATES[0].items);
  assert.equal(zero.isZeroIncome, true);
  assert.equal(zero.allocatedTotal, 0);
});

test('ruleEngine.computeAdherenceScore matches 90 benchmark for 22.5k/13.5k/9k vs 20k/18k/9k', () => {
  const score = computeAdherenceScore([
    { bucket_type: 'needs', plannedAmount: 22500, actualAmount: 20000 },
    { bucket_type: 'wants', plannedAmount: 13500, actualAmount: 18000 },
    { bucket_type: 'savings', plannedAmount: 9000, actualAmount: 9000 },
  ]);
  assert.equal(score, 90);

  const plan = computePlan(45000, RULE_TEMPLATES[0].items);
  const evalRes = evaluatePlanAndAdherence(plan.items, { needs: 20000, wants: 18000, savings: 9000 });
  assert.equal(evalRes.adherenceScore, 90);
  assert.equal(evalRes.evaluations[0].status, 'warning'); // 20000/22500 = 88.9% -> >85%
  assert.equal(evalRes.evaluations[1].status, 'over');
  assert.equal(evalRes.evaluations[2].status, 'funded');
});

test('ruleEngine.getBucketStatus & validateRuleItems thresholds', () => {
  assert.equal(getBucketStatus('needs', 10000, 8400), 'ok');
  assert.equal(getBucketStatus('needs', 10000, 9000), 'warning');
  assert.equal(getBucketStatus('needs', 10000, 10001), 'over');
  assert.equal(getBucketStatus('savings', 10000, 9999), 'behind');
  assert.equal(getBucketStatus('investment', 10000, 10000), 'funded');

  const overPct = validateRuleItems([
    { bucket_type: 'needs', label: 'A', mode: 'percent', value: 60, dest_type: 'none', dest_id: null, order_index: 0 },
    { bucket_type: 'wants', label: 'B', mode: 'percent', value: 50, dest_type: 'none', dest_id: null, order_index: 1 },
  ]);
  assert.equal(overPct.valid, false);
  assert.equal(overPct.remainingPercent, -10);
});

test('cycleUtils.getCycleRange handles salary day 1, 15, and 28 across Feb/Dec boundaries', () => {
  assert.equal(clampSalaryDay(31), 28);
  assert.equal(clampSalaryDay(0), 1);

  const r1 = getCycleRange(new Date(2024, 1, 14), 1, new Date(2024, 1, 14)); // Leap Feb 14
  assert.equal(r1.startStr, '2024-02-01');
  assert.equal(r1.endStr, '2024-02-29');

  const r15Before = getCycleRange(new Date(2026, 2, 10), 15, new Date(2026, 2, 10)); // Mar 10 with salary day 15 -> Feb 15..Mar 14
  assert.equal(r15Before.startStr, '2026-02-15');
  assert.equal(r15Before.endStr, '2026-03-14');

  const r28Dec = getCycleRange(new Date(2026, 11, 29), 28, new Date(2026, 11, 29)); // Dec 29 with salary day 28 -> Dec 28..Jan 27
  assert.equal(r28Dec.startStr, '2026-12-28');
  assert.equal(r28Dec.endStr, '2027-01-27');
});

test('investmentMath.computeFIFO calculates lots, bonus zero-cost, and realized gains accurately', () => {
  const res = computeFIFO([
    { id: 1, type: 'buy', units: 100, price_per_unit: 10, amount: 1000, fees: 0, date: '2025-01-01', status: 'settled' },
    { id: 2, type: 'sip', units: 100, price_per_unit: 15, amount: 1500, fees: 0, date: '2025-02-01', status: 'settled' },
    { id: 3, type: 'bonus', units: 50, price_per_unit: 0, amount: 0, fees: 0, date: '2025-03-01', status: 'settled' },
    { id: 4, type: 'sell', units: 150, price_per_unit: 20, amount: 3000, fees: 0, date: '2025-04-01', status: 'settled' },
  ]);
  // FIFO sold 100 @ 10 (=1000) + 50 @ 15 (=750) = 1750 cost basis; proceeds 3000 -> realized gain 1250
  assert.equal(res.txRealizedGains[4], 1250);
  // Remaining: 50 @ 15 (=750) + 50 bonus @ 0 (=0) -> 100 units, investedAmount 750, avgBuyPrice 7.5
  assert.equal(res.totalUnits, 100);
  assert.equal(res.investedAmount, 750);
  assert.equal(res.avgBuyPrice, 7.5);
});

test('investmentMath.computeXIRR converges reliably and handles same-day null safely', () => {
  // Invest ₹10,000 -> 1 year later ₹11,200 => exact 12% XIRR
  const xirr12 = computeXIRR([
    { date: '2025-01-01', amount: -10000 },
    { date: '2026-01-01', amount: 11200 },
  ]);
  assert.ok(xirr12 !== null && Math.abs(xirr12 - 12) < 0.05);

  const sameDay = computeXIRR([
    { date: '2026-04-01', amount: -5000 },
    { date: '2026-04-01', amount: 5000 },
  ]);
  assert.equal(sameDay, null);
});

test('mathUtils SIP/FD/RD & investmentMath FD accrual formulas match financial benchmarks', () => {
  // ₹5,000 monthly SIP at 12% p.a. for 12 months: ~ ₹64,047
  const sip = sipFutureValue(5000, 12, 12);
  assert.ok(Math.abs(sip - 64046.6) < 2);

  // ₹1,00,000 FD at 7% p.a. quarterly compounding for 1 year -> 107185.90
  const fd = fdMaturityValue(100000, 7, 1, 4);
  assert.ok(Math.abs(fd - 107185.9) < 0.5);

  // ₹5,000/mo RD at 7% for 12 months: ~ ₹62,310
  const rd = rdMaturityValue(5000, 7, 12);
  assert.ok(rd > 62200 && rd < 62450);

  const accrued = computeFdAccruedValue(100000, 7, '2025-01-01', '2026-01-01', '2027-01-01', 'quarterly');
  assert.ok(Math.abs(accrued - 107185.9) < 1);
});

test('constants bucketTypes & accountPurposes & assetClass inference fallbacks work safely', () => {
  assert.equal(getBucketMeta(null).key, 'unassigned');
  assert.equal(getBucketMeta('needs').label, 'Essentials');
  assert.equal(getAccountPurposeMeta(undefined).key, 'general');
  assert.equal(inferAssetClass('mutual_fund', 'Open Ended Schemes (Equity Scheme - ELSS)'), 'equity');
  assert.equal(inferAssetClass('mutual_fund', 'Open Ended Schemes (Debt Scheme - Liquid Fund)'), 'debt');
  assert.equal(inferAssetClass('mutual_fund', 'Gold ETF'), 'gold');
});

test('debtUtils blocks inputs above remaining balance (e.g. 500 cap) and handles drag/settlement accurately', () => {
  // Cannot enter > 500 on a 500 debt
  const okTyped = sanitizeCappedAmountInput('500', 500, '50');
  assert.equal(okTyped.text, '500');
  assert.equal(okTyped.numeric, 500);
  assert.equal(okTyped.exceeded, false);

  const singleDigitOver = sanitizeCappedAmountInput('5000', 500, '500');
  assert.equal(singleDigitOver.text, '500');
  assert.equal(singleDigitOver.numeric, 500);
  assert.equal(singleDigitOver.exceeded, true);

  const overSixHundred = sanitizeCappedAmountInput('600', 500, '60');
  assert.equal(overSixHundred.text, '60');
  assert.equal(overSixHundred.numeric, 60);
  assert.equal(overSixHundred.exceeded, true);

  const pastedOver = sanitizeCappedAmountInput('1200', 500, '');
  assert.equal(pastedOver.text, '500');
  assert.equal(pastedOver.numeric, 500);
  assert.equal(pastedOver.exceeded, true);

  // Drag bar snaps cleanly within [0, 500]
  assert.equal(sliderRatioToAmount(0, 500), 0);
  assert.equal(sliderRatioToAmount(0.5, 500), 250);
  assert.equal(sliderRatioToAmount(1.4, 500), 500);

  // Validation & completion threshold
  const partial = validateSettlementAmount(200, 500);
  assert.equal(partial.valid, true);
  assert.equal(partial.isFullSettlement, false);
  assert.equal(partial.newRemaining, 300);

  const full = validateSettlementAmount(500, 500);
  assert.equal(full.valid, true);
  assert.equal(full.isFullSettlement, true);
  assert.equal(full.newRemaining, 0);

  const invalidOver = validateSettlementAmount(550, 500);
  assert.equal(invalidOver.valid, false);
  assert.equal(invalidOver.reason, 'EXCEEDS_REMAINING');

  // Projected balance: receivable reduce adds money (+), borrowed reduce deducts (-)
  assert.equal(computeProjectedAccountBalance(1000, 500, true, 'reduce'), 1500);
  assert.equal(computeProjectedAccountBalance(1000, 500, false, 'reduce'), 500);
});
