import { initDatabase, getDatabase } from '../database';
import { addDays, addMonths, addWeeks, format, startOfWeek, differenceInCalendarDays } from 'date-fns';
import { parseDate } from '../../utils/dateUtils';

export interface FutureEvent {
  date: string;          // YYYY-MM-DD
  type: 'emi' | 'recurring' | 'debt' | 'chit' | 'sinking_fund' | 'income' | 'sip';
  title: string;
  amount: number;
  icon: string;
  color: string;
  sourceId: number | null;
  isIncome?: boolean;
}

const ensureDb = async () => { await initDatabase(); return getDatabase(); };

export async function getFutureEvents(startDate: Date, endDate: Date): Promise<FutureEvent[]> {
  const db = await ensureDb();
  const events: FutureEvent[] = [];
  const startStr = format(startDate, 'yyyy-MM-dd');
  const endStr = format(endDate, 'yyyy-MM-dd');

  // SOURCE 1: EMI due dates
  const emiPayments = await db.getAllAsync<{
    due_date: string; month_number: number; name: string; emi_amount: number; id: number;
  }>(
    `SELECT ep.due_date, ep.month_number, er.name, er.emi_amount, er.id
     FROM emi_payments ep
     JOIN emi_records er ON ep.emi_id = er.id
     WHERE ep.payment_status = 'pending'
       AND ep.due_date BETWEEN ? AND ?
       AND er.status = 'active'`,
    [startStr, endStr]
  );
  for (const e of emiPayments) {
    events.push({
      date: e.due_date, type: 'emi',
      title: `${e.name} EMI`, amount: e.emi_amount,
      icon: '🏦', color: '#7C3AED', sourceId: e.id,
    });
  }

  // SOURCE 2: Debt repayment due dates (pending from debt_records)
  const debts = await db.getAllAsync<{
    id: number; name: string; principal: number; repayment_freq: string;
    custom_freq_days: number | null; start_date: string;
  }>(
    `SELECT id, name, principal, repayment_freq, custom_freq_days, start_date
     FROM debt_records WHERE status = 'active'`
  );
  for (const d of debts) {
    // Compute all occurrences in range
    const repayments = await db.getAllAsync<{ payment_date: string }>(
      'SELECT payment_date FROM debt_repayments WHERE debt_id = ? ORDER BY payment_date DESC LIMIT 1',
      [d.id]
    );
    const lastDateRaw = repayments.length > 0 ? repayments[0].payment_date : d.start_date;
    const lastDate = parseDate(lastDateRaw);
    if (!lastDate) continue;

    const stepDays = d.custom_freq_days && d.custom_freq_days > 0 ? d.custom_freq_days : 30;

    let nextDue: Date;
    switch (d.repayment_freq) {
      case 'daily':   nextDue = addDays(lastDate, 1); break;
      case 'weekly':  nextDue = addDays(lastDate, 7); break;
      case 'monthly': nextDue = addMonths(lastDate, 1); break;
      case 'custom':  nextDue = addDays(lastDate, stepDays); break;
      default:        nextDue = addMonths(lastDate, 1);
    }

    // Project forward until endDate
    while (nextDue <= endDate) {
      if (nextDue >= startDate) {
        events.push({
          date: format(nextDue, 'yyyy-MM-dd'), type: 'debt',
          title: `${d.name} repayment`, amount: 0,
          icon: '💳', color: '#EF4444', sourceId: d.id,
        });
      }
      switch (d.repayment_freq) {
        case 'daily':   nextDue = addDays(nextDue, 1); break;
        case 'weekly':  nextDue = addDays(nextDue, 7); break;
        case 'monthly': nextDue = addMonths(nextDue, 1); break;
        case 'custom':  nextDue = addDays(nextDue, stepDays); break;
        default:        nextDue = addMonths(nextDue, 1);
      }
    }
  }

  // SOURCE 4: Chit fund monthly payments
  const chitRecords = await db.getAllAsync<{
    id: number; chit_id: number; month_date: string;
    monthly_amount: number; chit_name: string;
  }>(
    `SELECT cr.id, cr.chit_id, cr.month_date, cf.monthly_amount, cf.name as chit_name
     FROM chit_monthly_records cr
     JOIN chit_funds cf ON cr.chit_id = cf.id
     WHERE cr.payment_status = 'pending'
       AND cr.month_date BETWEEN ? AND ?
       AND cf.status = 'active'`,
    [startStr, endStr]
  );
  for (const c of chitRecords) {
    events.push({
      date: c.month_date, type: 'chit',
      title: `${c.chit_name} payment`, amount: c.monthly_amount,
      icon: '🏛️', color: '#10B981', sourceId: c.chit_id,
    });
  }

  // SOURCE 5: Sinking fund contribution dates
  const sinkingFunds = await db.getAllAsync<{
    id: number; name: string; monthly_contribution: number; start_date: string; target_date: string;
  }>(
    `SELECT id, name, monthly_contribution, start_date, target_date FROM sinking_funds WHERE status = 'active'`
  );
  for (const sf of sinkingFunds) {
    const parsedStart = parseDate(sf.start_date);
    const parsedTarget = parseDate(sf.target_date);
    if (!parsedStart || !parsedTarget) continue;

    let contribDate = parsedStart;
    // Advance to first occurrence on/after startDate
    while (contribDate < startDate) { contribDate = addMonths(contribDate, 1); }
    while (contribDate <= endDate && contribDate <= parsedTarget) {
      events.push({
        date: format(contribDate, 'yyyy-MM-dd'), type: 'sinking_fund',
        title: `${sf.name} contribution`, amount: sf.monthly_contribution,
        icon: '🐷', color: '#14B8A6', sourceId: sf.id,
      });
      contribDate = addMonths(contribDate, 1);
    }
  }

  // SOURCE 6: Active SIP Plans
  try {
    const sips = await db.getAllAsync<{
      id: number;
      amount: number;
      frequency: string;
      next_due_date: string;
      end_date: string | null;
      investment_name: string;
    }>(
      `SELECT sp.id, sp.amount, sp.frequency, sp.next_due_date, sp.end_date, i.name as investment_name
       FROM sip_plans sp
       JOIN investments i ON sp.investment_id = i.id
       WHERE sp.is_active = 1`
    );
    for (const s of sips) {
      const initialCur = parseDate(s.next_due_date);
      if (!initialCur) continue;
      let cur: Date = initialCur;
      const endLimit = s.end_date ? (parseDate(s.end_date) ?? endDate) : endDate;
      while (cur <= endDate && cur <= endLimit) {
        if (cur >= startDate) {
          events.push({
            date: format(cur, 'yyyy-MM-dd'),
            type: 'sip',
            title: `SIP: ${s.investment_name}`,
            amount: s.amount,
            icon: '📈',
            color: '#059669',
            sourceId: s.id,
          });
        }
        if (s.frequency === 'weekly') cur = addWeeks(cur, 1);
        else if (s.frequency === 'quarterly') cur = addMonths(cur, 3);
        else cur = addMonths(cur, 1);
      }
    }
  } catch (_e) {
    // sip_plans table not yet populated on pre-v19 call
  }

  // Sort by date
  events.sort((a, b) => a.date.localeCompare(b.date));
  return events;
}

export function groupEventsByDate(events: FutureEvent[]): Record<string, FutureEvent[]> {
  const groups: Record<string, FutureEvent[]> = {};
  for (const e of events) {
    if (!groups[e.date]) groups[e.date] = [];
    groups[e.date].push(e);
  }
  return groups;
}

export function groupEventsByWeek(events: FutureEvent[]): { weekLabel: string; weekStart: Date; total: number; events: FutureEvent[] }[] {
  const weeks: { weekLabel: string; weekStart: Date; total: number; events: FutureEvent[] }[] = [];
  const thisMonday = startOfWeek(new Date(), { weekStartsOn: 1 });

  for (const e of events) {
    const date = parseDate(e.date);
    if (!date) continue;
    const monday = startOfWeek(date, { weekStartsOn: 1 });
    const weekKey = format(monday, 'yyyy-MM-dd');

    let week = weeks.find(w => format(w.weekStart, 'yyyy-MM-dd') === weekKey);
    if (!week) {
      const diffWeeks = Math.round(differenceInCalendarDays(monday, thisMonday) / 7);
      let weekLabel = `Week of ${format(monday, 'MMM dd')}`;
      if (diffWeeks === 0) weekLabel = 'This Week';
      else if (diffWeeks === 1) weekLabel = 'Next Week';
      week = { weekLabel, weekStart: monday, total: 0, events: [] };
      weeks.push(week);
    }
    week.events.push(e);
    week.total += e.isIncome ? 0 : e.amount;
  }
  return weeks;
}
