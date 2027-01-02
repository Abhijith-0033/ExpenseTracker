/**
 * Pure, dependency-free sync hardening helpers for Gastos Cloud Sync:
 * - Topological push ordering across ALL foreignKeys (including pass2 FKs)
 * - Transitive parent-failure gating
 * - Bounded exponential-backoff retry for transient Postgres concurrency errors
 * - Error code classifiers for 23505 (unique) and 23503 (foreign key)
 */

export interface SyncDepSpec {
  name: string;
  layer: number;
  foreignKeys: { refTable: string; pass2?: boolean }[];
  isVirtualSettings?: boolean;
}

export const RETRYABLE_PG_CODES = new Set(['40P01', '40001', '55P03']);

export function isRetryablePgError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  if (err.code && RETRYABLE_PG_CODES.has(String(err.code))) return true;
  const msg = String(err.message ?? '');
  return /deadlock detected|could not serialize access|lock timeout/i.test(msg);
}

export function isUniqueViolationError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  if (err.code === '23505') return true;
  return /duplicate key value violates unique constraint/i.test(String(err.message ?? ''));
}

export function isForeignKeyViolationError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  if (err.code === '23503') return true;
  return /violates foreign key constraint/i.test(String(err.message ?? ''));
}

export function getParentDependencies(spec: SyncDepSpec): string[] {
  const deps = new Set<string>();
  for (const fk of spec.foreignKeys) {
    if (fk.refTable && fk.refTable !== spec.name) {
      deps.add(fk.refTable);
    }
  }
  return Array.from(deps);
}

/**
 * Returns a topological push order where every parent table appears before all of its
 * children (including pass2 FKs like emi_payments.transaction_sync_id -> transactions).
 * Uses Kahn's algorithm with stable (layer, originalIndex) tie-breaking.
 */
export function computeTopologicalPushOrder<T extends SyncDepSpec>(specs: T[]): T[] {
  const active = specs.filter((s) => !s.isVirtualSettings);
  const byName = new Map<string, T>();
  const orderIndex = new Map<string, number>();

  active.forEach((spec, idx) => {
    byName.set(spec.name, spec);
    orderIndex.set(spec.name, idx);
  });

  const inDegree = new Map<string, number>();
  const children = new Map<string, string[]>();

  for (const spec of active) {
    inDegree.set(spec.name, 0);
    children.set(spec.name, []);
  }

  for (const spec of active) {
    for (const parent of getParentDependencies(spec)) {
      if (!byName.has(parent)) continue;
      inDegree.set(spec.name, (inDegree.get(spec.name) ?? 0) + 1);
      children.get(parent)!.push(spec.name);
    }
  }

  const ready: T[] = active.filter((s) => (inDegree.get(s.name) ?? 0) === 0);
  const compare = (a: T, b: T) => {
    if (a.layer !== b.layer) return a.layer - b.layer;
    return (orderIndex.get(a.name) ?? 0) - (orderIndex.get(b.name) ?? 0);
  };
  ready.sort(compare);

  const result: T[] = [];
  const emitted = new Set<string>();

  while (ready.length > 0) {
    const current = ready.shift()!;
    if (emitted.has(current.name)) continue;
    emitted.add(current.name);
    result.push(current);

    for (const childName of children.get(current.name) ?? []) {
      const nextDeg = (inDegree.get(childName) ?? 1) - 1;
      inDegree.set(childName, nextDeg);
      if (nextDeg === 0) {
        const childSpec = byName.get(childName);
        if (childSpec) {
          ready.push(childSpec);
          ready.sort(compare);
        }
      }
    }
  }

  // Fallback for any theoretical cycle: append remaining in stable (layer, originalIndex) order
  if (result.length < active.length) {
    const remaining = active.filter((s) => !emitted.has(s.name)).sort(compare);
    result.push(...remaining);
  }

  return result;
}

/**
 * Checks whether pushing `spec` should be deferred because at least one parent table
 * failed (or was transitively skipped) earlier in the same push cycle.
 */
export function getBlockingFailedParent(spec: SyncDepSpec, failedTables: Set<string>): string | null {
  for (const parent of getParentDependencies(spec)) {
    if (failedTables.has(parent)) {
      return parent;
    }
  }
  return null;
}

export interface RetryOptions {
  maxAttempts?: number;
  baseDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Executes a Supabase operation returning `{ data?, error }` and retries on transient
 * Postgres concurrency errors (`40P01`, `40001`, `55P03`) with exponential backoff + jitter.
 */
export async function withSyncRetry<T extends { error: any }>(
  operation: () => PromiseLike<T>,
  opts: RetryOptions = {}
): Promise<T> {
  const maxAttempts = opts.maxAttempts ?? 3;
  const baseDelayMs = opts.baseDelayMs ?? 120;
  const sleep = opts.sleep ?? defaultSleep;

  let lastResult!: T;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    lastResult = await operation();
    if (!lastResult.error || !isRetryablePgError(lastResult.error) || attempt === maxAttempts) {
      return lastResult;
    }
    const jitter = Math.floor(Math.random() * 40);
    const delay = baseDelayMs * Math.pow(2, attempt - 1) + jitter;
    await sleep(delay);
  }
  return lastResult;
}
