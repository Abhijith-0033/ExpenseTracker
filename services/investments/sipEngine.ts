import { Platform } from 'react-native';
import { format, addWeeks } from 'date-fns';
import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getDatabase, initDatabase } from '../database';
import { addMonths, parseDate } from '../../utils/dateUtils';
import { getCachedNavByCode } from './amfiNavService';
import { recordInvestmentBuyWithinTx, saveValuationSnapshot } from './investmentEngine';

export interface SipPlan {
  id: number;
  investment_id: number;
  investment_name?: string;
  investment_type?: string;
  symbol_or_code?: string | null;
  account_name?: string | null;
  amount: number;
  frequency: 'weekly' | 'monthly' | 'quarterly';
  day_of_month: number;
  start_date: string;
  end_date: string | null;
  step_up_percent: number;
  last_step_up_year: number | null;
  account_id: number | null;
  auto_mode: 'confirm' | 'auto_nav' | 'auto_pending';
  last_run_date: string | null;
  next_due_date: string;
  is_active: number;
  created_at: number;
  updated_at: number;
}

export const SIP_NOTIF_CATEGORY = 'SIP_DUE_ACTIONS';

/**
 * Advances a SIP due date by 1 period ('weekly' | 'monthly' | 'quarterly'), clamping day <= 28.
 */
export function advanceSipDueDate(
  currentDueStr: string,
  frequency: SipPlan['frequency'],
  dayOfMonth: number
): string {
  const cur = parseDate(currentDueStr) || new Date();
  if (frequency === 'weekly') {
    return format(addWeeks(cur, 1), 'yyyy-MM-dd');
  }
  const monthsToAdd = frequency === 'quarterly' ? 3 : 1;
  const next = addMonths(cur, monthsToAdd);
  const safeDay = Math.max(1, Math.min(28, dayOfMonth || 5));
  const clamped = new Date(next.getFullYear(), next.getMonth(), safeDay);
  return format(clamped, 'yyyy-MM-dd');
}

export async function getSipPlans(onlyActive: boolean = false): Promise<SipPlan[]> {
  try {
    await initDatabase();
    const db = getDatabase();
    const whereClause = onlyActive ? 'WHERE sp.is_active = 1' : '';
    return await db.getAllAsync<SipPlan>(
      `SELECT sp.*, i.name as investment_name, i.type as investment_type, i.symbol_or_code, a.name as account_name
       FROM sip_plans sp
       JOIN investments i ON sp.investment_id = i.id
       LEFT JOIN accounts a ON sp.account_id = a.id
       ${whereClause}
       ORDER BY sp.is_active DESC, sp.next_due_date ASC`
    );
  } catch (error) {
    console.error('getSipPlans:', error);
    return [];
  }
}

export async function createSipPlan(input: {
  investment_id: number;
  amount: number;
  frequency?: SipPlan['frequency'];
  day_of_month?: number;
  start_date: string;
  end_date?: string | null;
  step_up_percent?: number;
  account_id?: number | null;
  auto_mode?: SipPlan['auto_mode'];
}): Promise<number> {
  await initDatabase();
  const db = getDatabase();
  const now = Date.now();
  const freq = input.frequency ?? 'monthly';
  const day = Math.max(1, Math.min(28, input.day_of_month ?? 5));

  const res = await db.runAsync(
    `INSERT INTO sip_plans
     (investment_id, amount, frequency, day_of_month, start_date, end_date, step_up_percent, account_id, auto_mode, next_due_date, is_active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
    [
      input.investment_id,
      input.amount,
      freq,
      day,
      input.start_date,
      input.end_date ?? null,
      input.step_up_percent ?? 0,
      input.account_id ?? null,
      input.auto_mode ?? 'confirm',
      input.start_date,
      now,
      now,
    ]
  );

  return res.lastInsertRowId;
}

export async function toggleSipActive(sipId: number, active: boolean): Promise<void> {
  await initDatabase();
  const db = getDatabase();
  await db.runAsync(
    'UPDATE sip_plans SET is_active = ?, updated_at = ? WHERE id = ?',
    [active ? 1 : 0, Date.now(), sipId]
  );
}

export async function deleteSipPlan(sipId: number): Promise<void> {
  await initDatabase();
  const db = getDatabase();
  await db.runAsync('DELETE FROM sip_plans WHERE id = ?', [sipId]);
}

/**
 * Computes annual step-up if crossing anniversary year boundary without committing yet.
 */
function computeSteppedUpAmount(sip: SipPlan): { amount: number; steppedUpYear: number | null } {
  if (!sip.step_up_percent || sip.step_up_percent <= 0) {
    return { amount: sip.amount, steppedUpYear: sip.last_step_up_year };
  }
  const start = parseDate(sip.start_date);
  const due = parseDate(sip.next_due_date);
  if (!start || !due) {
    return { amount: sip.amount, steppedUpYear: sip.last_step_up_year };
  }

  const currentYear = due.getFullYear();
  const lastAppliedYear = sip.last_step_up_year ?? start.getFullYear();
  if (currentYear > lastAppliedYear && due.getMonth() >= start.getMonth()) {
    const stepped = Math.round(sip.amount * (1 + sip.step_up_percent / 100));
    return { amount: stepped, steppedUpYear: currentYear };
  }
  return { amount: sip.amount, steppedUpYear: sip.last_step_up_year };
}

/**
 * Headless-safe offline SIP approval (logs amount & deducts account atomically in one transaction).
 */
export async function executeSipInstallment(
  sipId: number,
  options: { useCachedNavIfAvailable?: boolean; forcePending?: boolean } = {}
): Promise<{ txId: number; status: 'settled' | 'units_pending'; amount: number }> {
  await initDatabase();
  const db = getDatabase();

  const initialSip = await db.getFirstAsync<SipPlan>(
    `SELECT sp.*, i.symbol_or_code, i.name as investment_name
     FROM sip_plans sp
     JOIN investments i ON sp.investment_id = i.id
     WHERE sp.id = ?`,
    [sipId]
  );
  if (!initialSip) throw new Error('SIP plan not found');

  let cachedNav: number | null = null;
  if (!options.forcePending && options.useCachedNavIfAvailable && initialSip.symbol_or_code) {
    const cached = await getCachedNavByCode(initialSip.symbol_or_code);
    if (cached && cached.nav > 0) {
      cachedNav = cached.nav;
    }
  }

  let txId = 0;
  let finalStatus: 'settled' | 'units_pending' = 'units_pending';
  let dueAmount = initialSip.amount;
  let processedDueDate = initialSip.next_due_date;

  await db.withTransactionAsync(async () => {
    const sip = await db.getFirstAsync<SipPlan>(
      `SELECT sp.*, i.symbol_or_code, i.name as investment_name
       FROM sip_plans sp
       JOIN investments i ON sp.investment_id = i.id
       WHERE sp.id = ?`,
      [sipId]
    );
    if (!sip) throw new Error('SIP plan not found');

    processedDueDate = sip.next_due_date;
    const stepUp = computeSteppedUpAmount(sip);
    dueAmount = stepUp.amount;

    let pricePerUnit = 0;
    let units = 0;
    let forcePending = options.forcePending ?? false;

    if (!forcePending && options.useCachedNavIfAvailable && cachedNav && cachedNav > 0) {
      pricePerUnit = cachedNav;
      units = Math.round((dueAmount / cachedNav) * 10000) / 10000;
      forcePending = false;
    } else {
      forcePending = true;
    }

    finalStatus = forcePending ? 'units_pending' : 'settled';

    txId = await recordInvestmentBuyWithinTx(db, {
      investmentId: sip.investment_id,
      amount: dueAmount,
      units: forcePending ? 0 : units,
      pricePerUnit,
      date: sip.next_due_date,
      sourceAccountId: sip.account_id,
      type: 'sip',
      status: finalStatus,
      notes: 'Scheduled SIP',
    });

    const nextDue = advanceSipDueDate(sip.next_due_date, sip.frequency, sip.day_of_month);
    const shouldDeactivate = sip.end_date && nextDue > sip.end_date ? 0 : 1;

    await db.runAsync(
      `UPDATE sip_plans
       SET amount = ?, last_step_up_year = ?, last_run_date = ?, next_due_date = ?, is_active = ?, updated_at = ?
       WHERE id = ?`,
      [
        dueAmount,
        stepUp.steppedUpYear,
        sip.next_due_date,
        nextDue,
        shouldDeactivate,
        Date.now(),
        sip.id,
      ]
    );
  });

  await saveValuationSnapshot();

  try {
    await Notifications.cancelScheduledNotificationAsync(
      `sip_due_${sipId}_${processedDueDate.replace(/-/g, '')}`
    );
  } catch {}

  return { txId, status: finalStatus, amount: dueAmount };
}

/**
 * Skips the current due cycle and moves next_due_date forward without deducting money.
 */
export async function skipSipCycle(sipId: number): Promise<void> {
  await initDatabase();
  const db = getDatabase();
  const sip = await db.getFirstAsync<SipPlan>('SELECT * FROM sip_plans WHERE id = ?', [sipId]);
  if (!sip) return;

  const nextDue = advanceSipDueDate(sip.next_due_date, sip.frequency, sip.day_of_month);
  await db.runAsync(
    `UPDATE sip_plans SET next_due_date = ?, updated_at = ? WHERE id = ?`,
    [nextDue, Date.now(), sipId]
  );

  try {
    await Notifications.cancelScheduledNotificationAsync(`sip_due_${sip.id}_${sip.next_due_date.replace(/-/g, '')}`);
  } catch {}
}

let _sipCheckPromise: Promise<void> | null = null;

/**
 * Evaluates due SIPs on launch, foreground, or BackgroundFetch.
 * Processes 'auto_nav'/'auto_pending' automatically and notifies 'confirm' plans deterministically.
 */
export async function checkDueSips(): Promise<void> {
  if (_sipCheckPromise) return _sipCheckPromise;
  _sipCheckPromise = runCheckDueSips().finally(() => {
    _sipCheckPromise = null;
  });
  return _sipCheckPromise;
}

async function runCheckDueSips(): Promise<void> {
  try {
    const sipToggle = await AsyncStorage.getItem('notif_sip_reminders');
    const remindersEnabled = sipToggle !== 'false';

    await initDatabase();
    const todayStr = format(new Date(), 'yyyy-MM-dd');
    const activeSips = await getSipPlans(true);

    for (const sip of activeSips) {
      if (sip.next_due_date > todayStr) continue;

      if (sip.auto_mode === 'auto_nav') {
        try {
          await executeSipInstallment(sip.id, { useCachedNavIfAvailable: true });
        } catch (e) {
          console.warn(`Auto SIP ${sip.id} failed:`, e);
        }
      } else if (sip.auto_mode === 'auto_pending') {
        try {
          await executeSipInstallment(sip.id, { forcePending: true });
        } catch (e) {
          console.warn(`Auto-pending SIP ${sip.id} failed:`, e);
        }
      } else if (remindersEnabled && Platform.OS !== 'web') {
        const cleanDate = sip.next_due_date.replace(/-/g, '');
        const notifId = `sip_due_${sip.id}_${cleanDate}`;
        const existing = await Notifications.getAllScheduledNotificationsAsync();
        const alreadyScheduled = existing.some((n) => n.identifier === notifId);
        if (!alreadyScheduled) {
          await Notifications.scheduleNotificationAsync({
            identifier: notifId,
            content: {
              title: `📈 SIP Due: ${sip.investment_name || 'Mutual Fund'}`,
              body: `₹${sip.amount.toLocaleString('en-IN')} SIP due today${sip.account_name ? ` from ${sip.account_name}` : ''}. Approve or skip?`,
              sound: true,
              categoryIdentifier: SIP_NOTIF_CATEGORY,
              data: {
                type: 'sip_due',
                sipId: sip.id,
                investmentId: sip.investment_id,
                dueDate: sip.next_due_date,
                screen: `/investments/${sip.investment_id}`,
              },
            },
            trigger: null, // Immediate deterministic trigger
          });
        }
      }
    }
  } catch (error) {
    console.warn('checkDueSips error:', error);
  }
}
