/**
 * Safe, deterministic arithmetic expression evaluator with proper operator precedence
 * (* and / before + and -). Never uses Function()/eval().
 * Handles trailing operators cleanly (ignores trailing operator instead of returning 0).
 */
export function evaluateMathExpression(expr: string): number {
  if (!expr) return 0;
  const normalized = expr.replace(/×/g, '*').replace(/÷/g, '/');
  const safe = normalized.replace(/[^0-9+\-*/.]/g, '');
  if (!safe) return 0;

  // Strip trailing operators and dots so "50+" evaluates to 50 instead of 0
  const trimmed = safe.replace(/[+\-*/.]+$/, '');
  if (!trimmed) return 0;

  const tokens = trimmed.match(/(\d+\.?\d*|\.\d+)|([-+*/])/g);
  if (!tokens || tokens.length === 0) return 0;

  const values: number[] = [];
  const ops: string[] = [];

  let i = 0;
  let firstVal = parseFloat(tokens[0]);
  if (isNaN(firstVal)) {
    if (tokens[0] === '-' && tokens[1]) {
      firstVal = -parseFloat(tokens[1]);
      i = 2;
    } else {
      firstVal = 0;
      i = 1;
    }
  } else {
    i = 1;
  }
  if (isNaN(firstVal)) firstVal = 0;
  values.push(firstVal);

  while (i < tokens.length) {
    const op = tokens[i];
    const nextStr = tokens[i + 1];
    if (!nextStr) break;
    const nextVal = parseFloat(nextStr);
    if (isNaN(nextVal)) {
      i += 2;
      continue;
    }

    if (op === '*' || op === '/') {
      const prevVal = values.pop() ?? 0;
      if (op === '*') {
        values.push(prevVal * nextVal);
      } else {
        values.push(nextVal !== 0 ? prevVal / nextVal : prevVal);
      }
    } else if (op === '+' || op === '-') {
      ops.push(op);
      values.push(nextVal);
    }
    i += 2;
  }

  let result = values[0] ?? 0;
  for (let j = 0; j < ops.length; j++) {
    const val = values[j + 1] ?? 0;
    if (ops[j] === '+') result += val;
    else if (ops[j] === '-') result -= val;
  }

  if (!isFinite(result) || isNaN(result)) return 0;
  return Math.round(result * 100) / 100;
}

/**
 * Returns today's date string in local timezone as YYYY-MM-DD (avoids UTC offset bugs).
 */
export function getLocalDateString(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Returns current month string in local timezone as YYYY-MM.
 */
export function getLocalMonthString(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}
