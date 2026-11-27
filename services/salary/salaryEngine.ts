import AsyncStorage from '@react-native-async-storage/async-storage';
import { addDays, format, differenceInCalendarDays } from 'date-fns';
import {
  addTransferWithinTx,
  getDatabase,
  initDatabase,
} from '../database';
import { addContributionWithinTx as addGoalContributionWithinTx } from '../savingsGoals';
import { addContributionWithinTx as addSinkingContributionWithinTx } from '../sinkingfunds/sinkingFundService';
import { recordInvestmentBuyWithinTx } from '../investments/investmentEngine';
import { BucketType, isGoalBucket } from '../../constants/bucketTypes';
import { clampSalaryDay, CycleRange, getCycleRange, getPreviousCycleRanges } from '../../utils/cycleUtils';
import { roundToDecimal, safeDivide } from '../../utils/mathUtils';
import {
  BucketEvaluationItem,
  computePlan,
  evaluatePlanAndAdherence,
  RULE_TEMPLATES,
  RuleItemInput,
} from './ruleEngine';
import { computeCycleActuals, getCycleFixedCommitments } from './salaryQueries';

const SALARY_DAY_STORAGE_KEY = '@gastos_salary_day_v1';

export interface SalaryProfile {
  id: number;
  monthly_salary: number;
  salary_day: number;
  income_source_ids: number[];
  primary_account_id: number | null;
  auto_detect_enabled: number;
  min_salary_amount: number;
  last_known_salary: number;
  is_setup_complete: number;
}

export interface SalaryRuleSet {
  id: number;
  name: string;
  template_key: string;
  is_active: number;
  income_basis: 'received' | 'manual';
  manual_income: number;
  income_category_ids: number[];
  trigger_min_amount: number;
  items: RuleItemInput[];
}

export interface SalaryCycleRow {
  id: number;
  cycle_start: string;
  cycle_end: string;
  expected_salary: number;
  actual_salary: number;
  income_transaction_id: number | null;
  rule_set_id: number | null;
  run_id: number | null;
  planned_allocation_json: string | null;
  actual_allocation_json: string | null;
  adherence_score: number | null;
  surplus_amount: number;
  surplus_swept: number;
  status: 'active' | 'pending_allocation' | 'allocated' | 'completed';
}

export interface CycleSnapshot {
  profile: SalaryProfile | null;
  activeRuleSet: SalaryRuleSet | null;
  cycleRange: CycleRange;
  cycleRecord: SalaryCycleRow | null;
  effectiveIncome: number;
  salaryReceived: number;
  allocatedTotal: number;
  unallocatedAmount: number;
  evaluations: BucketEvaluationItem[];
  adherenceScore: number;
  unmappedSpendTotal: number;
  safeToSpendToday: number;
  totalSpendableRemaining: number;
  dailyBurnSeries: Array<{ day: string; ideal: number; actual: number }>;
  upcomingCommitments: { total: number; items: Array<{ label: string; amount: number; dueDate: string; kind: string }> };
  pendingRun: { runId: number; incomeAmount: number; cycleId: number } | null;
  sweepableSurplusCycle: SalaryCycleRow | null;
  pastCycles: Array<{ label: string; startStr: string; income: number; adherenceScore: number; surplus: number; cycleId?: number }>;
}

function safeParseIdArray(raw?: string | null): number[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((n) => typeof n === 'number') : [];
  } catch {
    return [];
  }
}

export async function getConfiguredSalaryDay(): Promise<number> {
  try {
    await initDatabase();
    const db = getDatabase();
    const row = await db.getFirstAsync<{ salary_day: number }>(
      'SELECT salary_day FROM salary_profile ORDER BY id DESC LIMIT 1'
    );
    if (row?.salary_day) return clampSalaryDay(row.salary_day);

    const stored = await AsyncStorage.getItem(SALARY_DAY_STORAGE_KEY);
    if (stored) return clampSalaryDay(parseInt(stored, 10));
    return 1;
  } catch {
    return 1;
  }
}

export async function setConfiguredSalaryDay(day: number): Promise<number> {
  const clamped = clampSalaryDay(day);
  await AsyncStorage.setItem(SALARY_DAY_STORAGE_KEY, String(clamped));
  await initDatabase();
  const db = getDatabase();
  const existing = await db.getFirstAsync<{ id: number }>('SELECT id FROM salary_profile LIMIT 1');
  if (existing) {
    await db.runAsync('UPDATE salary_profile SET salary_day = ?, updated_at = ? WHERE id = ?', [
      clamped,
      Date.now(),
      existing.id,
    ]);
  } else {
    const salarySrc = await db.getFirstAsync<{ id: number }>(
      "SELECT id FROM income_sources WHERE LOWER(name) = 'salary' LIMIT 1"
    );
    const idsJson = salarySrc ? JSON.stringify([salarySrc.id]) : '[]';
    await db.runAsync(
      `INSERT INTO salary_profile
       (monthly_salary, salary_day, income_source_ids, auto_detect_enabled, min_salary_amount, last_known_salary, is_setup_complete, created_at, updated_at)
       VALUES (0, ?, ?, 1, 5000, 0, 0, ?, ?)`,
      [clamped, idsJson, Date.now(), Date.now()]
    );
  }
  return clamped;
}

export async function getSalaryProfile(): Promise<SalaryProfile | null> {
  try {
    await initDatabase();
    const db = getDatabase();
    const row = await db.getFirstAsync<any>('SELECT * FROM salary_profile ORDER BY id DESC LIMIT 1');
    if (!row) return null;
    return {
      ...row,
      income_source_ids: safeParseIdArray(row.income_source_ids),
    };
  } catch (error) {
    console.error('getSalaryProfile:', error);
    return null;
  }
}

export async function saveSalaryProfile(input: {
  monthly_salary: number;
  salary_day: number;
  income_source_ids: number[];
  primary_account_id: number | null;
  auto_detect_enabled?: boolean;
  min_salary_amount?: number;
  is_setup_complete?: boolean;
}): Promise<number> {
  await initDatabase();
  const db = getDatabase();
  const now = Date.now();
  const day = clampSalaryDay(input.salary_day);
  await AsyncStorage.setItem(SALARY_DAY_STORAGE_KEY, String(day));

  const existing = await db.getFirstAsync<{ id: number; last_known_salary: number }>(
    'SELECT id, last_known_salary FROM salary_profile ORDER BY id DESC LIMIT 1'
  );
  const srcJson = JSON.stringify(input.income_source_ids || []);

  if (existing) {
    await db.runAsync(
      `UPDATE salary_profile
       SET monthly_salary = ?, salary_day = ?, income_source_ids = ?, primary_account_id = ?,
           auto_detect_enabled = ?, min_salary_amount = ?,
           last_known_salary = CASE WHEN last_known_salary <= 0 THEN ? ELSE last_known_salary END,
           is_setup_complete = ?, updated_at = ?
       WHERE id = ?`,
      [
        input.monthly_salary,
        day,
        srcJson,
        input.primary_account_id,
        input.auto_detect_enabled === false ? 0 : 1,
        input.min_salary_amount ?? 5000,
        input.monthly_salary,
        input.is_setup_complete === false ? 0 : 1,
        now,
        existing.id,
      ]
    );
    return existing.id;
  }

  const res = await db.runAsync(
    `INSERT INTO salary_profile
     (monthly_salary, salary_day, income_source_ids, primary_account_id, auto_detect_enabled, min_salary_amount, last_known_salary, is_setup_complete, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.monthly_salary,
      day,
      srcJson,
      input.primary_account_id,
      input.auto_detect_enabled === false ? 0 : 1,
      input.min_salary_amount ?? 5000,
      input.monthly_salary,
      input.is_setup_complete === false ? 0 : 1,
      now,
      now,
    ]
  );
  return res.lastInsertRowId;
}

export async function getActiveRuleSet(): Promise<SalaryRuleSet | null> {
  try {
    await initDatabase();
    const db = getDatabase();
    const setRow = await db.getFirstAsync<any>(
      'SELECT * FROM salary_rule_sets WHERE is_active = 1 ORDER BY id DESC LIMIT 1'
    );
    if (!setRow) return null;

    const items = await db.getAllAsync<RuleItemInput>(
      'SELECT * FROM salary_rule_items WHERE rule_set_id = ? ORDER BY order_index ASC, id ASC',
      [setRow.id]
    );

    return {
      ...setRow,
      income_category_ids: safeParseIdArray(setRow.income_category_ids),
      items,
    };
  } catch (error) {
    console.error('getActiveRuleSet:', error);
    return null;
  }
}

export async function getAllRuleSets(): Promise<SalaryRuleSet[]> {
  try {
    await initDatabase();
    const db = getDatabase();
    const sets = await db.getAllAsync<any>('SELECT * FROM salary_rule_sets ORDER BY is_active DESC, updated_at DESC');
    const allItems = await db.getAllAsync<RuleItemInput & { rule_set_id: number }>(
      'SELECT * FROM salary_rule_items ORDER BY order_index ASC, id ASC'
    );
    return sets.map((s) => ({
      ...s,
      income_category_ids: safeParseIdArray(s.income_category_ids),
      items: allItems.filter((i) => i.rule_set_id === s.id),
    }));
  } catch {
    return [];
  }
}

/**
 * Saves or updates a Salary Rule Set atomically, enforcing single active rule set invariant.
 */
export async function saveRuleSet(input: {
  id?: number;
  name: string;
  template_key: string;
  is_active?: boolean;
  income_basis?: 'received' | 'manual';
  manual_income?: number;
  income_category_ids?: number[];
  trigger_min_amount?: number;
  items: RuleItemInput[];
}): Promise<number> {
  await initDatabase();
  const db = getDatabase();
  const now = Date.now();
  const makeActive = input.is_active !== false ? 1 : 0;
  let ruleSetId = input.id ?? 0;

  await db.withTransactionAsync(async () => {
    if (makeActive === 1) {
      await db.runAsync('UPDATE salary_rule_sets SET is_active = 0');
    }

    const catJson = JSON.stringify(input.income_category_ids ?? []);

    if (ruleSetId > 0) {
      await db.runAsync(
        `UPDATE salary_rule_sets
         SET name = ?, template_key = ?, is_active = ?, income_basis = ?, manual_income = ?,
             income_category_ids = ?, trigger_min_amount = ?, updated_at = ?
         WHERE id = ?`,
        [
          input.name.trim(),
          input.template_key,
          makeActive,
          input.income_basis ?? 'received',
          input.manual_income ?? 0,
          catJson,
          input.trigger_min_amount ?? 5000,
          now,
          ruleSetId,
        ]
      );
      await db.runAsync('DELETE FROM salary_rule_items WHERE rule_set_id = ?', [ruleSetId]);
    } else {
      const res = await db.runAsync(
        `INSERT INTO salary_rule_sets
         (name, template_key, is_active, income_basis, manual_income, income_category_ids, trigger_min_amount, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          input.name.trim(),
          input.template_key,
          makeActive,
          input.income_basis ?? 'received',
          input.manual_income ?? 0,
          catJson,
          input.trigger_min_amount ?? 5000,
          now,
          now,
        ]
      );
      ruleSetId = res.lastInsertRowId;
    }

    for (let idx = 0; idx < input.items.length; idx++) {
      const item = input.items[idx];
      await db.runAsync(
        `INSERT INTO salary_rule_items
         (rule_set_id, bucket_type, label, mode, value, dest_type, dest_id, order_index)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          ruleSetId,
          item.bucket_type,
          item.label.trim(),
          item.mode,
          item.value,
          item.dest_type || 'none',
          item.dest_id ?? null,
          idx,
        ]
      );
    }
  });

  return ruleSetId;
}

/**
 * Ensures there is a salary_cycles record for the active range.
 */
async function ensureCurrentCycleRow(
  range: CycleRange,
  profile: SalaryProfile | null,
  activeRule: SalaryRuleSet | null
): Promise<SalaryCycleRow> {
  const db = getDatabase();
  const existing = await db.getFirstAsync<SalaryCycleRow>(
    'SELECT * FROM salary_cycles WHERE cycle_start = ? LIMIT 1',
    [range.startStr]
  );
  if (existing) return existing;

  const now = Date.now();
  const res = await db.runAsync(
    `INSERT INTO salary_cycles
     (cycle_start, cycle_end, expected_salary, actual_salary, rule_set_id, status, created_at, updated_at)
     VALUES (?, ?, ?, 0, ?, 'active', ?, ?)`,
    [
      range.startStr,
      range.endStr,
      profile?.monthly_salary ?? activeRule?.manual_income ?? 0,
      activeRule?.id ?? null,
      now,
      now,
    ]
  );
  return {
    id: res.lastInsertRowId,
    cycle_start: range.startStr,
    cycle_end: range.endStr,
    expected_salary: profile?.monthly_salary ?? 0,
    actual_salary: 0,
    income_transaction_id: null,
    rule_set_id: activeRule?.id ?? null,
    run_id: null,
    planned_allocation_json: null,
    actual_allocation_json: null,
    adherence_score: null,
    surplus_amount: 0,
    surplus_swept: 0,
    status: 'active',
  };
}

/**
 * Builds complete dashboard snapshot for all 4 Salary Hub tabs.
 */
export async function getCurrentCycleSnapshot(): Promise<CycleSnapshot> {
  await initDatabase();
  const db = getDatabase();

  const [profile, activeRuleSet, salaryDay] = await Promise.all([
    getSalaryProfile(),
    getActiveRuleSet(),
    getConfiguredSalaryDay(),
  ]);

  const cycleRange = getCycleRange(new Date(), salaryDay);
  const cycleRecord = await ensureCurrentCycleRow(cycleRange, profile, activeRuleSet);

  const incomeSourceIds =
    profile?.income_source_ids?.length
      ? profile.income_source_ids
      : activeRuleSet?.income_category_ids ?? [];

  const ruleItems = activeRuleSet?.items ?? RULE_TEMPLATES[0].items;
  const actuals = await computeCycleActuals(
    cycleRange.startStr,
    cycleRange.endStr,
    ruleItems,
    incomeSourceIds
  );

  const salaryReceived = actuals.salaryIncomeReceived || cycleRecord.actual_salary || 0;
  let effectiveIncome = salaryReceived;
  if (activeRuleSet?.income_basis === 'manual' && activeRuleSet.manual_income > 0) {
    effectiveIncome = activeRuleSet.manual_income;
  } else if (effectiveIncome <= 0) {
    effectiveIncome = profile?.monthly_salary ?? 0;
  }

  const plan = computePlan(effectiveIncome, ruleItems);
  const { evaluations, adherenceScore } = evaluatePlanAndAdherence(plan.items, actuals.byBucket);

  // Safe-to-Spend calculation: remaining allowance across non-goal spending buckets + unallocated
  const spendPlanTotal = evaluations
    .filter((e) => !isGoalBucket(e.bucket_type))
    .reduce((s, e) => s + e.plannedAmount, 0) + plan.unallocatedAmount;
  const spendActualTotal = evaluations
    .filter((e) => !isGoalBucket(e.bucket_type))
    .reduce((s, e) => s + e.actualAmount, 0);
  const totalSpendableRemaining = Math.max(0, Math.round(spendPlanTotal - spendActualTotal));
  const safeToSpendToday = Math.round(safeDivide(totalSpendableRemaining, cycleRange.daysRemaining, 0));

  // Burn-down curve for Journey tab
  const dailyExpenseRows = await db.getAllAsync<{ day: string; total: number }>(
    `SELECT substr(date, 1, 10) as day, COALESCE(SUM(amount), 0) as total
     FROM transactions
     WHERE date >= ? AND date <= ?
       AND COALESCE(type, CASE WHEN category = 'Income' THEN 'income' WHEN category = 'Transfer' THEN 'transfer' WHEN category = 'Debt/Credit' THEN 'debt' ELSE 'expense' END) = 'expense'
     GROUP BY substr(date, 1, 10)`,
    [cycleRange.startStr, cycleRange.endStr + '\uffff']
  );
  const dailyMap = new Map(dailyExpenseRows.map((r) => [r.day, r.total]));
  const dailyBurnSeries: Array<{ day: string; ideal: number; actual: number }> = [];
  let runningActual = 0;
  const sampleStep = cycleRange.totalDays > 15 ? 3 : 2;
  for (let idx = 0; idx < cycleRange.elapsedDays; idx++) {
    const d = addDays(cycleRange.startDate, idx);
    const dStr = format(d, 'yyyy-MM-dd');
    runningActual += dailyMap.get(dStr) ?? 0;
    if (idx === 0 || idx === cycleRange.elapsedDays - 1 || idx % sampleStep === 0) {
      const ideal = Math.round((spendPlanTotal * (idx + 1)) / cycleRange.totalDays);
      dailyBurnSeries.push({
        day: format(d, 'd'),
        ideal,
        actual: Math.round(runningActual),
      });
    }
  }

  const todayStr = format(new Date(), 'yyyy-MM-dd');
  const upcomingCommitments = await getCycleFixedCommitments(todayStr, cycleRange.endStr);

  // Check pending allocation run
  let pendingRun: CycleSnapshot['pendingRun'] = null;
  if (activeRuleSet) {
    const runRow = await db.getFirstAsync<{ id: number; income_amount: number; status: string }>(
      `SELECT id, income_amount, status FROM salary_rule_runs
       WHERE rule_set_id = ? AND cycle_start = ? AND status = 'pending' LIMIT 1`,
      [activeRuleSet.id, cycleRange.startStr]
    );
    if (runRow) {
      pendingRun = { runId: runRow.id, incomeAmount: runRow.income_amount, cycleId: cycleRecord.id };
    }
  }

  // Update cycle adherence & surplus lazily for active view
  const totalOutflowAll = Object.values(actuals.byBucket).reduce((s, v) => s + v, 0);
  const currentSurplus = Math.max(0, Math.round(salaryReceived - totalOutflowAll));
  await db.runAsync(
    `UPDATE salary_cycles
     SET adherence_score = ?, surplus_amount = ?, updated_at = ?
     WHERE id = ?`,
    [adherenceScore, currentSurplus, Date.now(), cycleRecord.id]
  );

  // Previous completed unswept cycle check
  const prevUnswept = await db.getFirstAsync<SalaryCycleRow>(
    `SELECT * FROM salary_cycles
     WHERE cycle_end < ? AND surplus_amount > 100 AND surplus_swept = 0
     ORDER BY cycle_start DESC LIMIT 1`,
    [cycleRange.startStr]
  );

  // Past 6 cycles trend
  const prevRanges = getPreviousCycleRanges(cycleRange.startStr, salaryDay, 5).reverse();
  const pastCycles: CycleSnapshot['pastCycles'] = [];
  for (const pr of prevRanges) {
    const rec = await db.getFirstAsync<SalaryCycleRow>(
      'SELECT * FROM salary_cycles WHERE cycle_start = ? LIMIT 1',
      [pr.startStr]
    );
    const prActuals = await computeCycleActuals(pr.startStr, pr.endStr, ruleItems, incomeSourceIds);
    const inc = rec?.actual_salary || prActuals.salaryIncomeReceived || 0;
    const pPlan = computePlan(inc || profile?.monthly_salary || 0, ruleItems);
    const pEval = evaluatePlanAndAdherence(pPlan.items, prActuals.byBucket);
    pastCycles.push({
      label: format(pr.startDate, 'MMM'),
      startStr: pr.startStr,
      income: inc,
      adherenceScore: inc > 0 || Object.values(prActuals.byBucket).some((v) => v > 0) ? pEval.adherenceScore : 0,
      surplus: rec?.surplus_amount ?? Math.max(0, Math.round(inc - Object.values(prActuals.byBucket).reduce((s, v) => s + v, 0))),
      cycleId: rec?.id,
    });
  }
  pastCycles.push({
    label: format(cycleRange.startDate, 'MMM'),
    startStr: cycleRange.startStr,
    income: salaryReceived,
    adherenceScore,
    surplus: currentSurplus,
    cycleId: cycleRecord.id,
  });

  return {
    profile,
    activeRuleSet,
    cycleRange,
    cycleRecord,
    effectiveIncome,
    salaryReceived,
    allocatedTotal: plan.allocatedTotal,
    unallocatedAmount: plan.unallocatedAmount,
    evaluations,
    adherenceScore,
    unmappedSpendTotal: actuals.unmappedSpendTotal,
    safeToSpendToday,
    totalSpendableRemaining,
    dailyBurnSeries,
    upcomingCommitments,
    pendingRun,
    sweepableSurplusCycle: prevUnswept ?? null,
    pastCycles,
  };
}

export interface SalaryDetectionResult {
  matched: boolean;
  cycleId?: number;
  runId?: number;
  amount: number;
  isHike: boolean;
  oldSalary: number;
  newSalary: number;
  hikePct: number;
}

/**
 * Post-save hook called after an Income transaction is created (`add-income`, `add`, or `Telegram`).
 * Does not modify `addTransaction` behaviour or signature.
 */
export async function detectSalaryCredit(input: {
  txId: number;
  amount: number;
  category: string;
  subcategory: string;
  accountId: number;
  date: string;
}): Promise<SalaryDetectionResult> {
  try {
    if (input.category !== 'Income' || input.amount <= 0) {
      return { matched: false, amount: input.amount, isHike: false, oldSalary: 0, newSalary: input.amount, hikePct: 0 };
    }

    await initDatabase();
    const db = getDatabase();
    const [profile, activeRuleSet] = await Promise.all([getSalaryProfile(), getActiveRuleSet()]);

    if (!profile || profile.auto_detect_enabled === 0) {
      return { matched: false, amount: input.amount, isHike: false, oldSalary: 0, newSalary: input.amount, hikePct: 0 };
    }

    const minAmount = activeRuleSet?.trigger_min_amount ?? profile.min_salary_amount ?? 5000;
    if (input.amount < minAmount) {
      return { matched: false, amount: input.amount, isHike: false, oldSalary: 0, newSalary: input.amount, hikePct: 0 };
    }

    const sourcePrefix = (input.subcategory || '').split(' › ')[0].trim().toLowerCase();
    const sources = await db.getAllAsync<{ id: number; name: string }>('SELECT id, name FROM income_sources');
    const matchedSrc = sources.find((s) => s.name.toLowerCase() === sourcePrefix);

    const allowedIds =
      profile.income_source_ids.length > 0
        ? profile.income_source_ids
        : activeRuleSet?.income_category_ids ?? [];

    const sourceMatches =
      allowedIds.length === 0 ||
      (matchedSrc !== undefined && allowedIds.includes(matchedSrc.id)) ||
      sourcePrefix.includes('salary');

    if (!sourceMatches) {
      return { matched: false, amount: input.amount, isHike: false, oldSalary: 0, newSalary: input.amount, hikePct: 0 };
    }

    const cycleRange = getCycleRange(input.date, profile.salary_day);
    const now = Date.now();

    let cycleRow = await db.getFirstAsync<SalaryCycleRow>(
      'SELECT * FROM salary_cycles WHERE cycle_start = ? LIMIT 1',
      [cycleRange.startStr]
    );

    if (cycleRow && cycleRow.income_transaction_id === input.txId) {
      return { matched: false, amount: input.amount, isHike: false, oldSalary: 0, newSalary: input.amount, hikePct: 0 };
    }

    if (cycleRow && (cycleRow.status === 'allocated' || cycleRow.status === 'pending_allocation') && cycleRow.actual_salary > 0) {
      // Mid-cycle second income — top up actual_salary silently without re-firing wizard
      await db.runAsync(
        'UPDATE salary_cycles SET actual_salary = actual_salary + ?, updated_at = ? WHERE id = ?',
        [input.amount, now, cycleRow.id]
      );
      return { matched: false, amount: input.amount, isHike: false, oldSalary: 0, newSalary: input.amount, hikePct: 0 };
    }

    let runId: number | undefined;
    if (activeRuleSet) {
      const existingRun = await db.getFirstAsync<{ id: number }>(
        'SELECT id FROM salary_rule_runs WHERE rule_set_id = ? AND cycle_start = ? LIMIT 1',
        [activeRuleSet.id, cycleRange.startStr]
      );
      if (existingRun) {
        runId = existingRun.id;
      } else {
        const plan = computePlan(input.amount, activeRuleSet.items);
        const runRes = await db.runAsync(
          `INSERT INTO salary_rule_runs (rule_set_id, cycle_start, cycle_end, income_amount, status, created_at)
           VALUES (?, ?, ?, ?, 'pending', ?)`,
          [activeRuleSet.id, cycleRange.startStr, cycleRange.endStr, input.amount, now]
        );
        runId = runRes.lastInsertRowId;

        for (const item of plan.items) {
          if (item.id) {
            await db.runAsync(
              `INSERT INTO salary_rule_run_items (run_id, rule_item_id, planned_amount, moved_amount, transaction_id)
               VALUES (?, ?, ?, 0, NULL)`,
              [runId, item.id, item.plannedAmount]
            );
          }
        }
      }
    }

    if (cycleRow) {
      await db.runAsync(
        `UPDATE salary_cycles
         SET actual_salary = actual_salary + ?, income_transaction_id = ?, rule_set_id = ?, run_id = ?, status = 'pending_allocation', updated_at = ?
         WHERE id = ?`,
        [input.amount, input.txId, activeRuleSet?.id ?? null, runId ?? null, now, cycleRow.id]
      );
    } else {
      const cycRes = await db.runAsync(
        `INSERT INTO salary_cycles
         (cycle_start, cycle_end, expected_salary, actual_salary, income_transaction_id, rule_set_id, run_id, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'pending_allocation', ?, ?)`,
        [cycleRange.startStr, cycleRange.endStr, profile.monthly_salary, input.amount, input.txId, activeRuleSet?.id ?? null, runId ?? null, now, now]
      );
      cycleRow = {
        id: cycRes.lastInsertRowId,
        cycle_start: cycleRange.startStr,
        cycle_end: cycleRange.endStr,
        expected_salary: profile.monthly_salary,
        actual_salary: input.amount,
        income_transaction_id: input.txId,
        rule_set_id: activeRuleSet?.id ?? null,
        run_id: runId ?? null,
        planned_allocation_json: null,
        actual_allocation_json: null,
        adherence_score: null,
        surplus_amount: 0,
        surplus_swept: 0,
        status: 'pending_allocation',
      };
    }

    // Hike Detection (>= 5% over last_known_salary)
    const oldSalary = profile.last_known_salary || profile.monthly_salary || 0;
    const isHike = oldSalary > 0 && (input.amount - oldSalary) / oldSalary >= 0.05;
    const hikePct = oldSalary > 0 ? roundToDecimal(((input.amount - oldSalary) / oldSalary) * 100, 1) : 0;

    return {
      matched: true,
      cycleId: cycleRow.id,
      runId,
      amount: input.amount,
      isHike,
      oldSalary,
      newSalary: input.amount,
      hikePct,
    };
  } catch (error) {
    console.error('detectSalaryCredit:', error);
    return { matched: false, amount: input.amount, isHike: false, oldSalary: 0, newSalary: input.amount, hikePct: 0 };
  }
}

export async function applySalaryHikeUpdate(newSalary: number): Promise<void> {
  await initDatabase();
  const db = getDatabase();
  await db.runAsync(
    'UPDATE salary_profile SET monthly_salary = ?, last_known_salary = ?, updated_at = ?',
    [newSalary, newSalary, Date.now()]
  );
}

/**
 * Executes multi-destination salary allocation inside ONE atomic SQLite transaction (never nested!).
 */
export async function executeAtomicAllocation(input: {
  runId: number | null;
  cycleId: number;
  sourceAccountId: number;
  mode: 'move' | 'track_only' | 'skip';
  items: Array<{
    ruleItemId?: number;
    label: string;
    bucket_type: BucketType;
    plannedAmount: number;
    moveAmount: number;
    dest_type: RuleItemInput['dest_type'];
    dest_id: number | null;
    included: boolean;
  }>;
}): Promise<void> {
  await initDatabase();
  const db = getDatabase();
  const todayStr = format(new Date(), 'yyyy-MM-dd');
  const todayIso = new Date().toISOString();

  await db.withTransactionAsync(async () => {
    if (input.mode === 'skip') {
      if (input.runId) {
        await db.runAsync("UPDATE salary_rule_runs SET status = 'skipped' WHERE id = ?", [input.runId]);
      }
      await db.runAsync("UPDATE salary_cycles SET status = 'active', updated_at = ? WHERE id = ?", [Date.now(), input.cycleId]);
      return;
    }

    if (input.mode === 'move') {
      for (const item of input.items) {
        if (!item.included || item.moveAmount <= 0 || item.dest_type === 'none' || !item.dest_id) {
          continue;
        }

        let linkedTxId: number | null = null;
        if (item.dest_type === 'account') {
          const res = await addTransferWithinTx(
            db,
            item.moveAmount,
            input.sourceAccountId,
            item.dest_id,
            todayIso,
            `Salary Allocation: ${item.label}`,
            { source: 'salary_rule' }
          );
          linkedTxId = res.outTxId;
        } else if (item.dest_type === 'savings_goal') {
          await addGoalContributionWithinTx(
            db,
            item.dest_id,
            item.moveAmount,
            `Salary rule: ${item.label}`,
            false,
            todayIso
          );
        } else if (item.dest_type === 'sinking_fund') {
          await addSinkingContributionWithinTx(db, {
            fund_id: item.dest_id,
            amount: item.moveAmount,
            contribution_date: todayStr,
            account_id: input.sourceAccountId,
            notes: `Salary rule: ${item.label}`,
          });
        } else if (item.dest_type === 'investment') {
          await recordInvestmentBuyWithinTx(db, {
            investmentId: item.dest_id,
            amount: item.moveAmount,
            date: todayStr,
            sourceAccountId: input.sourceAccountId,
            type: 'buy',
            status: 'units_pending',
            notes: `Salary allocation: ${item.label}`,
          });
        }

        if (input.runId && item.ruleItemId) {
          await db.runAsync(
            `UPDATE salary_rule_run_items
             SET moved_amount = ?, transaction_id = ?
             WHERE run_id = ? AND rule_item_id = ?`,
            [item.moveAmount, linkedTxId, input.runId, item.ruleItemId]
          );
        }
      }
    }

    if (input.runId) {
      await db.runAsync("UPDATE salary_rule_runs SET status = 'applied' WHERE id = ?", [input.runId]);
    }
    await db.runAsync(
      "UPDATE salary_cycles SET status = 'allocated', planned_allocation_json = ?, updated_at = ? WHERE id = ?",
      [JSON.stringify(input.items), Date.now(), input.cycleId]
    );
  });
}

/**
 * Sweeps remaining end-of-cycle surplus atomically to chosen savings/emergency/investment destination.
 */
export async function executeSurplusSweep(input: {
  cycleId: number;
  amount: number;
  fromAccountId: number;
  destType: 'account' | 'savings_goal' | 'investment';
  destId: number;
}): Promise<void> {
  if (input.amount <= 0) return;
  await initDatabase();
  const db = getDatabase();
  const todayStr = format(new Date(), 'yyyy-MM-dd');
  const todayIso = new Date().toISOString();

  await db.withTransactionAsync(async () => {
    if (input.destType === 'account') {
      await addTransferWithinTx(db, input.amount, input.fromAccountId, input.destId, todayIso, 'Month-End Salary Sweep', {
        source: 'salary_sweep',
      });
    } else if (input.destType === 'savings_goal') {
      await addGoalContributionWithinTx(db, input.destId, input.amount, 'Month-End Salary Sweep', false, todayIso);
    } else if (input.destType === 'investment') {
      await recordInvestmentBuyWithinTx(db, {
        investmentId: input.destId,
        amount: input.amount,
        date: todayStr,
        sourceAccountId: input.fromAccountId,
        type: 'buy',
        status: 'units_pending',
        notes: 'Month-End Salary Sweep',
      });
    }

    await db.runAsync(
      'UPDATE salary_cycles SET surplus_swept = 1, status = \'completed\', updated_at = ? WHERE id = ?',
      [Date.now(), input.cycleId]
    );
  });
}

export interface FitnessCheckItem {
  key: string;
  title: string;
  subtitle: string;
  passed: boolean;
  actionRoute?: string;
  actionLabel?: string;
}

export async function computeSalaryFitnessChecklist(snapshot: CycleSnapshot): Promise<{
  scoreCount: number;
  checks: FitnessCheckItem[];
}> {
  await initDatabase();
  const db = getDatabase();

  // 1. Emergency fund >= 6 months avg expense (or tagged emergency balance)
  const emergencyAcc = await db.getFirstAsync<{ total: number }>(
    `SELECT COALESCE(SUM(balance), 0) as total FROM accounts
     WHERE COALESCE(is_system, 0) = 0 AND purpose = 'emergency'`
  );
  const needsMonth = snapshot.evaluations.find((e) => e.bucket_type === 'needs')?.actualAmount || 15000;
  const emergencyPassed = (emergencyAcc?.total ?? 0) >= needsMonth * 3;

  // 2. Investing >= 20% of salary
  const investedActual = snapshot.evaluations.find((e) => e.bucket_type === 'investment')?.actualAmount ?? 0;
  const invRate = safeDivide(investedActual, snapshot.effectiveIncome, 0) * 100;
  const investPassed = invRate >= 20;

  // 3. Debt <= 30% of salary
  const debtActual = snapshot.evaluations.find((e) => e.bucket_type === 'debt')?.actualAmount ?? 0;
  const debtRate = safeDivide(debtActual, snapshot.effectiveIncome, 0) * 100;
  const debtPassed = debtRate <= 30;

  // 4. Zero unmapped spending
  const unmappedPassed = snapshot.unmappedSpendTotal <= 0;

  // 5. Adherence >= 80
  const adherencePassed = snapshot.adherenceScore >= 80;

  const checks: FitnessCheckItem[] = [
    {
      key: 'emergency',
      title: 'Dedicated Emergency Buffer (3m+ Needs)',
      subtitle: emergencyPassed ? 'Emergency fund buffer looks healthy' : 'Tag or fund an Emergency account for safety',
      passed: emergencyPassed,
      actionRoute: '/manage-accounts',
      actionLabel: 'Accounts',
    },
    {
      key: 'invest',
      title: 'Wealth & Investing Rate >= 20%',
      subtitle: `Currently ${Math.round(invRate)}% of salary invested this cycle`,
      passed: investPassed,
      actionRoute: '/investments/sip-plans/add',
      actionLabel: 'Add SIP',
    },
    {
      key: 'debt',
      title: 'EMI & Debt Load <= 30%',
      subtitle: `Current obligations at ${Math.round(debtRate)}% of salary`,
      passed: debtPassed,
      actionRoute: '/emi-tracker',
      actionLabel: 'View EMIs',
    },
    {
      key: 'unmapped',
      title: 'Zero Unmapped Categories',
      subtitle: unmappedPassed
        ? '100% of spending mapped cleanly to rules'
        : `₹${Math.round(snapshot.unmappedSpendTotal).toLocaleString('en-IN')} unmapped spending`,
      passed: unmappedPassed,
      actionRoute: '/categories/review-buckets',
      actionLabel: 'Map Types',
    },
    {
      key: 'adherence',
      title: 'Rule Adherence Score >= 80',
      subtitle: `Current cycle score: ${snapshot.adherenceScore}/100`,
      passed: adherencePassed,
      actionRoute: '/salary-hub/rules',
      actionLabel: 'Edit Rules',
    },
  ];

  return {
    scoreCount: checks.filter((c) => c.passed).length,
    checks,
  };
}

export async function getAllSalaryCycles(): Promise<SalaryCycleRow[]> {
  try {
    await initDatabase();
    const db = getDatabase();
    return await db.getAllAsync<SalaryCycleRow>(
      'SELECT * FROM salary_cycles ORDER BY cycle_start DESC LIMIT 24'
    );
  } catch {
    return [];
  }
}

export async function getSalaryCycleById(id: number): Promise<SalaryCycleRow | null> {
  try {
    await initDatabase();
    const db = getDatabase();
    return (await db.getFirstAsync<SalaryCycleRow>('SELECT * FROM salary_cycles WHERE id = ?', [id])) ?? null;
  } catch {
    return null;
  }
}
