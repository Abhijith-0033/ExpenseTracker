/**
 * Validation utilities for forms and models.
 */

export function isValidAmount(value: unknown): boolean {
    if (value === null || value === undefined || typeof value === 'boolean') return false;
    if (typeof value !== 'number' && typeof value !== 'string') return false;
    if (typeof value === 'string' && value.trim() === '') return false;
    const num = Number(value);
    return Number.isFinite(num) && num > 0;
}

const BARE_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isValidDate(dateInput: Date | string | null | undefined): boolean {
    if (!dateInput) return false;
    if (dateInput instanceof Date) {
        return !isNaN(dateInput.getTime());
    }
    if (typeof dateInput !== 'string') return false;
    const trimmed = dateInput.trim();
    if (!trimmed) return false;

    const bareMatch = BARE_DATE_REGEX.exec(trimmed);
    if (bareMatch) {
        const year = Number(bareMatch[1]);
        const month = Number(bareMatch[2]);
        const day = Number(bareMatch[3]);
        if (month < 1 || month > 12 || day < 1 || day > 31) return false;
        const d = new Date(year, month - 1, day);
        return d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day;
    }

    const d = new Date(trimmed);
    return !isNaN(d.getTime());
}

export function isValidEmail(email: string): boolean {
    if (!email) return false;
    const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return re.test(email);
}

export function isNotEmpty(value: string | null | undefined): boolean {
    if (value === null || value === undefined) return false;
    return value.trim().length > 0;
}

export interface TransactionForm {
    amount: number;
    categoryId: string;
    accountId: number | null;
    date: Date | string;
}

export function validateTransaction(form: TransactionForm): Record<string, string> {
    const errors: Record<string, string> = {};
    if (!isValidAmount(form.amount)) {
        errors.amount = 'Amount must be greater than 0';
    }
    if (!isNotEmpty(form.categoryId)) {
        errors.categoryId = 'Category is required';
    }
    if (!form.accountId) {
        errors.accountId = 'Account is required';
    }
    if (!isValidDate(form.date)) {
        errors.date = 'Valid date is required';
    }
    return errors;
}
