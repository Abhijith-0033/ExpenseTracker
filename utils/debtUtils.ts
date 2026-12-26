export interface CappedInputResult {
  text: string;
  numeric: number;
  exceeded: boolean;
}

/**
 * Formats a numeric amount cleanly for editable text fields (max 2 decimals, no trailing .00).
 */
export function formatEditableAmount(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return '';
  const rounded = Math.round(amount * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/\.?0+$/, '');
}

/**
 * Sanitizes and enforces a strict upper limit on debt repayment / received-back inputs.
 * Prevents entering values larger than the remaining debt balance.
 */
export function sanitizeCappedAmountInput(
  rawText: string,
  maxAmount: number,
  prevValidText: string = ''
): CappedInputResult {
  const safeMax = Math.max(0, Math.round(maxAmount * 100) / 100);
  if (safeMax <= 0) {
    return { text: '', numeric: 0, exceeded: rawText.trim().length > 0 };
  }

  // Strip everything except digits and dot, allowing at most one decimal point and 2 decimal places
  const cleanedRaw = rawText.replace(/[^0-9.]/g, '');
  const parts = cleanedRaw.split('.');
  let normalizedText =
    parts.length > 1
      ? `${parts[0]}.${parts.slice(1).join('').slice(0, 2)}`
      : parts[0];

  // Collapse leading zeroes like "005" -> "5" while preserving "0." or "0"
  if (normalizedText.length > 1 && normalizedText.startsWith('0') && normalizedText[1] !== '.') {
    normalizedText = normalizedText.replace(/^0+/, '') || '0';
  }

  if (normalizedText === '' || normalizedText === '.') {
    return {
      text: normalizedText === '.' ? '0.' : '',
      numeric: 0,
      exceeded: false,
    };
  }

  const parsed = parseFloat(normalizedText);
  if (!Number.isFinite(parsed)) {
    return { text: prevValidText, numeric: parseFloat(prevValidText) || 0, exceeded: false };
  }

  if (parsed > safeMax + 0.0001) {
    // Reject single-keystroke overflow when prior valid text fits; clamp on multi-char paste
    const isSingleCharIncrease = Math.abs(rawText.length - prevValidText.length) <= 1;
    const prevNumeric = parseFloat(prevValidText) || 0;
    if (isSingleCharIncrease && prevValidText !== '' && prevNumeric <= safeMax) {
      return {
        text: prevValidText,
        numeric: prevNumeric,
        exceeded: true,
      };
    }

    const cappedText = formatEditableAmount(safeMax);
    return {
      text: cappedText,
      numeric: safeMax,
      exceeded: true,
    };
  }

  return {
    text: normalizedText,
    numeric: parsed,
    exceeded: false,
  };
}

/**
 * Picks an ergonomic drag step size based on total remaining balance.
 */
export function getSliderStep(maxAmount: number): number {
  if (maxAmount <= 100) return 1;
  if (maxAmount <= 500) return 5;
  if (maxAmount <= 2500) return 10;
  if (maxAmount <= 10000) return 50;
  if (maxAmount <= 50000) return 100;
  return 500;
}

/**
 * Converts a horizontal drag ratio [0..1] into a snapped amount strictly within [0..maxAmount].
 */
export function sliderRatioToAmount(ratio: number, maxAmount: number): number {
  const safeMax = Math.max(0, Math.round(maxAmount * 100) / 100);
  if (safeMax <= 0) return 0;

  const clampedRatio = Math.max(0, Math.min(1, ratio));
  if (clampedRatio <= 0.005) return 0;
  if (clampedRatio >= 0.995) return safeMax;

  const step = getSliderStep(safeMax);
  const raw = clampedRatio * safeMax;
  const snapped = Math.round(raw / step) * step;
  return Math.min(safeMax, Math.max(0, Math.round(snapped * 100) / 100));
}

export interface RepaymentValidation {
  valid: boolean;
  reason?: 'INVALID_AMOUNT' | 'ALREADY_SETTLED' | 'EXCEEDS_REMAINING';
  cappedAmount: number;
  isFullSettlement: boolean;
  newRemaining: number;
}

/**
 * Validates whether a repayment / received-back amount is permitted against remaining debt.
 */
export function validateSettlementAmount(
  amount: number,
  remaining: number
): RepaymentValidation {
  const safeRemaining = Math.max(0, Math.round(remaining * 100) / 100);
  if (safeRemaining <= 0.005) {
    return {
      valid: false,
      reason: 'ALREADY_SETTLED',
      cappedAmount: 0,
      isFullSettlement: true,
      newRemaining: 0,
    };
  }

  const normalized = Math.round(amount * 100) / 100;
  if (!Number.isFinite(normalized) || normalized <= 0) {
    return {
      valid: false,
      reason: 'INVALID_AMOUNT',
      cappedAmount: 0,
      isFullSettlement: false,
      newRemaining: safeRemaining,
    };
  }

  if (normalized > safeRemaining + 0.005) {
    return {
      valid: false,
      reason: 'EXCEEDS_REMAINING',
      cappedAmount: safeRemaining,
      isFullSettlement: false,
      newRemaining: safeRemaining,
    };
  }

  const effective = Math.min(normalized, safeRemaining);
  const nextRem = Math.max(0, Math.round((safeRemaining - effective) * 100) / 100);
  return {
    valid: true,
    cappedAmount: effective,
    isFullSettlement: nextRem <= 0.01,
    newRemaining: nextRem <= 0.01 ? 0 : nextRem,
  };
}

/**
 * Computes resulting account balance preview after a debt operation.
 */
export function computeProjectedAccountBalance(
  currentBalance: number,
  amount: number,
  isReceivable: boolean,
  action: 'increase' | 'reduce'
): number {
  const delta =
    action === 'reduce'
      ? isReceivable
        ? amount
        : -amount
      : isReceivable
        ? -amount
        : amount;
  return Math.round((currentBalance + delta) * 100) / 100;
}
