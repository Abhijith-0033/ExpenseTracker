import { format, isValid, startOfMonth, endOfMonth, isSameDay as dateFnsIsSameDay, differenceInCalendarDays } from 'date-fns';

const BARE_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Parses a string into a Date object safely.
 * Bare YYYY-MM-DD strings are constructed in local time with calendar validity checks.
 */
export function parseDate(dateString: string | null | undefined): Date | null {
    if (!dateString || typeof dateString !== 'string') return null;
    const trimmed = dateString.trim();
    if (!trimmed) return null;

    const bareMatch = BARE_DATE_REGEX.exec(trimmed);
    if (bareMatch) {
        const year = Number(bareMatch[1]);
        const month = Number(bareMatch[2]);
        const day = Number(bareMatch[3]);
        if (month < 1 || month > 12 || day < 1 || day > 31) {
            return null;
        }
        const localDate = new Date(year, month - 1, day);
        if (
            localDate.getFullYear() !== year ||
            localDate.getMonth() !== month - 1 ||
            localDate.getDate() !== day
        ) {
            return null;
        }
        return localDate;
    }

    const date = new Date(trimmed);
    if (!isValid(date) || isNaN(date.getTime())) {
        return null;
    }
    return date;
}

/**
 * Returns a consistent formatted date display.
 */
export function formatDate(dateInput: string | Date | number, formatStr: string = 'dd MMM yyyy'): string {
    const date = typeof dateInput === 'string'
        ? parseDate(dateInput)
        : typeof dateInput === 'number'
            ? new Date(dateInput)
            : dateInput;
    if (!date || !isValid(date)) return '';
    return format(date, formatStr);
}

/**
 * Calculates calendar days between two dates safely.
 */
export function daysBetween(date1: Date | string, date2: Date | string): number {
    const d1 = typeof date1 === 'string' ? parseDate(date1) : date1;
    const d2 = typeof date2 === 'string' ? parseDate(date2) : date2;
    if (!d1 || !d2 || !isValid(d1) || !isValid(d2)) return 0;
    return differenceInCalendarDays(d1, d2);
}

/**
 * Safe month arithmetic (avoids month-end leap errors).
 */
export function addMonths(dateInput: Date | string, months: number): Date {
    const date = typeof dateInput === 'string' ? parseDate(dateInput) || new Date() : dateInput;
    
    // Explicit logic as requested:
    // This handles month-end correctly.
    const d = new Date(date);
    const day = d.getDate();
    d.setMonth(d.getMonth() + months);
    if (d.getDate() < day) d.setDate(0);
    return d;
}

/**
 * Safe day arithmetic.
 */
export function addDays(dateInput: Date | string, days: number): Date {
    const d = typeof dateInput === 'string' ? parseDate(dateInput) || new Date() : new Date(dateInput);
    d.setDate(d.getDate() + days);
    return d;
}

export function isSameDay(date1: Date | string, date2: Date | string): boolean {
    const d1 = typeof date1 === 'string' ? parseDate(date1) : date1;
    const d2 = typeof date2 === 'string' ? parseDate(date2) : date2;
    if (!d1 || !d2) return false;
    return dateFnsIsSameDay(d1, d2);
}

export { startOfMonth, endOfMonth };

export function getWeekRange(dateInput: Date | string): { start: Date, end: Date } {
    const date = typeof dateInput === 'string' ? parseDate(dateInput) || new Date() : new Date(dateInput);
    const day = date.getDay();
    const diff = date.getDate() - day + (day === 0 ? -6 : 1); // Adjust when day is sunday
    const start = new Date(date.setDate(diff));
    start.setHours(0,0,0,0);
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    end.setHours(23,59,59,999);
    return { start, end };
}
