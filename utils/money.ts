/**
 * Exact integer paise money utilities for Phase 6 float-free accounting.
 * 1 INR = 100 paise. All arithmetic happens on safe integers to eliminate
 * IEEE-754 drift (e.g. 0.1 + 0.2 = 0.30000000000000004).
 */

export function rupeesToPaise(rupees: number | string | null | undefined): number {
  if (rupees === null || rupees === undefined || rupees === '') return 0;
  const n = typeof rupees === 'string' ? Number(rupees) : rupees;
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + Number.EPSILON * Math.sign(n)) * 100);
}

export function paiseToRupees(paise: number | null | undefined): number {
  if (paise === null || paise === undefined || !Number.isFinite(paise)) return 0;
  return Math.round(paise) / 100;
}

export function addPaise(a: number, b: number): number {
  return Math.round(a) + Math.round(b);
}

export function subPaise(a: number, b: number): number {
  return Math.round(a) - Math.round(b);
}

export function sumPaise(values: (number | null | undefined)[]): number {
  let total = 0;
  for (const v of values) {
    if (typeof v === 'number' && Number.isFinite(v)) {
      total += Math.round(v);
    }
  }
  return total;
}

export function computeBalanceFromLedger(
  openingBalancePaise: number,
  deltasPaise: (number | null | undefined)[]
): number {
  return Math.round(openingBalancePaise) + sumPaise(deltasPaise);
}

export function formatPaise(paise: number | null | undefined, symbol = '₹'): string {
  const safe = paise !== null && paise !== undefined && Number.isFinite(paise) ? Math.round(paise) : 0;
  const sign = safe < 0 ? '-' : '';
  const abs = Math.abs(safe);
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, '0');
  const formattedWhole = whole.toLocaleString('en-IN');
  return frac === '00' ? `${sign}${symbol}${formattedWhole}` : `${sign}${symbol}${formattedWhole}.${frac}`;
}
