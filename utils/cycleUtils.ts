import { format, differenceInCalendarDays } from 'date-fns';
import { addDays, addMonths, parseDate } from './dateUtils';

export interface CycleRange {
  startDate: Date;
  endDate: Date;
  startStr: string;
  endStr: string;
  totalDays: number;
  elapsedDays: number;
  daysRemaining: number;
  label: string;
}

/**
 * Clamps configured salary day strictly to 1..28 so February and 30-day months never skip cycles.
 */
export function clampSalaryDay(day: number | null | undefined): number {
  const parsed = Math.round(Number(day) || 1);
  if (isNaN(parsed)) return 1;
  return Math.max(1, Math.min(28, parsed));
}

/**
 * Computes the active salary cycle containing `dateInput` for a given `salaryDay` (1..28).
 */
export function getCycleRange(
  dateInput: Date | string = new Date(),
  salaryDayInput: number = 1,
  referenceNow: Date = new Date()
): CycleRange {
  const salaryDay = clampSalaryDay(salaryDayInput);
  const d = typeof dateInput === 'string' ? parseDate(dateInput) || new Date() : new Date(dateInput);
  const localRef = new Date(d.getFullYear(), d.getMonth(), d.getDate());

  let startDate: Date;
  if (localRef.getDate() >= salaryDay) {
    startDate = new Date(localRef.getFullYear(), localRef.getMonth(), salaryDay);
  } else {
    const prevMonth = addMonths(new Date(localRef.getFullYear(), localRef.getMonth(), 1), -1);
    startDate = new Date(prevMonth.getFullYear(), prevMonth.getMonth(), salaryDay);
  }

  const nextStart = addMonths(startDate, 1);
  const endDate = addDays(nextStart, -1);

  const totalDays = Math.max(1, differenceInCalendarDays(endDate, startDate) + 1);
  const today = new Date(referenceNow.getFullYear(), referenceNow.getMonth(), referenceNow.getDate());
  const rawElapsed = differenceInCalendarDays(today, startDate) + 1;
  const elapsedDays = Math.max(0, Math.min(totalDays, rawElapsed));
  const daysRemaining = today > endDate ? 0 : Math.max(1, differenceInCalendarDays(endDate, today) + 1);

  return {
    startDate,
    endDate,
    startStr: format(startDate, 'yyyy-MM-dd'),
    endStr: format(endDate, 'yyyy-MM-dd'),
    totalDays,
    elapsedDays,
    daysRemaining,
    label: `${format(startDate, 'd MMM')} – ${format(endDate, 'd MMM')}`,
  };
}

/**
 * Returns the previous N sequential salary cycle ranges before `currentStartStr`.
 */
export function getPreviousCycleRanges(
  currentStartStr: string,
  salaryDayInput: number,
  count: number = 6
): CycleRange[] {
  const salaryDay = clampSalaryDay(salaryDayInput);
  const curStart = parseDate(currentStartStr) || new Date();
  const ranges: CycleRange[] = [];

  for (let i = 1; i <= count; i++) {
    const prevStart = addMonths(new Date(curStart.getFullYear(), curStart.getMonth(), salaryDay), -i);
    ranges.push(getCycleRange(prevStart, salaryDay, prevStart));
  }
  return ranges;
}
