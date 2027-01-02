import assert from 'node:assert/strict';
import { TABLE_REGISTRY } from '../services/sync/tableRegistry.ts';
import {
  computeTopologicalPushOrder,
  getBlockingFailedParent,
  getParentDependencies,
  isForeignKeyViolationError,
  isRetryablePgError,
  isUniqueViolationError,
  withSyncRetry,
} from '../services/sync/syncHardening.ts';

let passed = 0;
async function test(name, fn) {
  await fn();
  console.log(`PASS  ${name}`);
  passed++;
}

// 1. Topological push order across ALL 49 SQLite tables (including pass2 FKs)
await test('topological push order puts every parent before every child', () => {
  const ordered = computeTopologicalPushOrder(TABLE_REGISTRY);
  const activeCount = TABLE_REGISTRY.filter((t) => !t.isVirtualSettings).length;
  assert.equal(ordered.length, activeCount, 'must emit every non-virtual table exactly once');

  const pos = new Map(ordered.map((t, i) => [t.name, i]));
  for (const spec of ordered) {
    for (const fk of spec.foreignKeys) {
      if (fk.refTable === spec.name) continue;
      assert.ok(pos.has(fk.refTable), `missing refTable ${fk.refTable} for ${spec.name}`);
      assert.ok(
        pos.get(fk.refTable) < pos.get(spec.name),
        `order violation: ${spec.name} (${pos.get(spec.name)}) pushed before parent ${fk.refTable} (${pos.get(fk.refTable)})`
      );
    }
  }
  // Explicitly verify pass2 FK ordering too
  assert.ok(pos.get('transactions') < pos.get('emi_payments'), 'transactions before emi_payments');
  assert.ok(pos.get('tax_deductions') < pos.get('investment_transactions'), 'tax_deductions before investment_transactions');
});

// 2. Transitive parent-failure gating
await test('transitive parent-failure gating blocks children and grandchildren', () => {
  const ordered = computeTopologicalPushOrder(TABLE_REGISTRY);
  const failed = new Set(['accounts']);
  const skipped = new Set();

  for (const spec of ordered) {
    const blocker = getBlockingFailedParent(spec, failed);
    if (blocker) {
      failed.add(spec.name);
      skipped.add(spec.name);
    }
  }

  assert.ok(skipped.has('transactions'), 'transactions blocked by accounts');
  assert.ok(skipped.has('emi_payments'), 'emi_payments transitively blocked');
  assert.ok(skipped.has('expense_book_items'), 'expense_book_items transitively blocked');
  assert.ok(skipped.has('salary_cycles'), 'salary_cycles transitively blocked');
  assert.ok(!skipped.has('categories'), 'unrelated root categories NOT blocked');
  assert.ok(!skipped.has('income_sources'), 'unrelated root income_sources NOT blocked');
});

// 3. Error classifiers
await test('error classifiers distinguish retryable, 23505, and 23503', () => {
  assert.equal(isRetryablePgError({ code: '40P01' }), true);
  assert.equal(isRetryablePgError({ code: '40001' }), true);
  assert.equal(isRetryablePgError({ code: '55P03' }), true);
  assert.equal(isRetryablePgError({ code: '23503' }), false);
  assert.equal(isRetryablePgError({ code: '23505' }), false);

  assert.equal(isUniqueViolationError({ code: '23505' }), true);
  assert.equal(isForeignKeyViolationError({ code: '23503' }), true);
  assert.equal(isForeignKeyViolationError({ message: 'insert or update violates foreign key constraint' }), true);
});

// 4. Retry behavior
await test('withSyncRetry retries transient errors and stops on non-retryable errors', async () => {
  let calls = 0;
  const delays = [];
  const res = await withSyncRetry(
    async () => {
      calls++;
      if (calls < 3) return { error: { code: '40P01', message: 'deadlock detected' } };
      return { data: 'ok', error: null };
    },
    { maxAttempts: 3, baseDelayMs: 10, sleep: async (ms) => { delays.push(ms); } }
  );
  assert.equal(calls, 3);
  assert.equal(res.error, null);
  assert.equal(delays.length, 2);

  let nonRetryCalls = 0;
  const nonRetryRes = await withSyncRetry(
    async () => {
      nonRetryCalls++;
      return { error: { code: '23503', message: 'foreign key violation' } };
    },
    { maxAttempts: 3, baseDelayMs: 10, sleep: async () => {} }
  );
  assert.equal(nonRetryCalls, 1, 'must NOT retry 23503');
  assert.equal(nonRetryRes.error.code, '23503');
});

// 5. Two-device convergence simulation matching 002_sync_safety.sql LWW trigger
await test('two-device convergence with LWW keeping OLD data + bumping server_updated_at_ms', () => {
  let serverClock = 2000;
  const nextServerTs = () => ++serverClock;

  // Simulated server store + gastos_sync_before_write() LWW logic
  const server = new Map();
  function serverUpsert(incoming) {
    const old = server.get(incoming.sync_id);
    if (!old) {
      server.set(incoming.sync_id, { ...incoming, server_updated_at_ms: nextServerTs() });
      return;
    }
    if (incoming.updated_at_ms < old.updated_at_ms) {
      // Exact mirror of 002_sync_safety.sql: preserve OLD data, bump server_updated_at_ms!
      server.set(incoming.sync_id, { ...old, server_updated_at_ms: nextServerTs() });
      return;
    }
    server.set(incoming.sync_id, { ...incoming, server_updated_at_ms: nextServerTs() });
  }

  function pullSince(cursorTs) {
    return Array.from(server.values()).filter((r) => r.server_updated_at_ms > cursorTs);
  }

  // Initial shared row on server and both devices
  serverUpsert({ sync_id: 'tx-1', amount: 100, updated_at_ms: 1000 });
  const initialServerTs = server.get('tx-1').server_updated_at_ms;

  const deviceA = { row: { sync_id: 'tx-1', amount: 100, updated_at_ms: 1000 }, cursor: initialServerTs };
  const deviceB = { row: { sync_id: 'tx-1', amount: 100, updated_at_ms: 1000 }, cursor: initialServerTs };

  // Offline concurrent edits: A is newer (2000), B is older (1500)
  deviceA.row = { sync_id: 'tx-1', amount: 250, updated_at_ms: 2000 };
  deviceB.row = { sync_id: 'tx-1', amount: 150, updated_at_ms: 1500 };

  // A pushes first -> accepted
  serverUpsert(deviceA.row);
  const afterATs = server.get('tx-1').server_updated_at_ms;
  assert.equal(server.get('tx-1').amount, 250);

  // B pushes stale edit -> OLD data preserved (250) AND server_updated_at_ms bumped (> afterATs)
  serverUpsert(deviceB.row);
  const afterBTs = server.get('tx-1').server_updated_at_ms;
  assert.equal(server.get('tx-1').amount, 250, 'server must keep winning amount 250');
  assert.equal(server.get('tx-1').updated_at_ms, 2000, 'server must keep winning updated_at_ms 2000');
  assert.ok(afterBTs > afterATs, 'stale write must still advance server_updated_at_ms');

  // Even if Device B had already advanced its cursor to afterATs before pushing,
  // it STILL pulls the winning row because afterBTs > afterATs!
  deviceB.cursor = afterATs;
  const pulledByB = pullSince(deviceB.cursor);
  assert.equal(pulledByB.length, 1, 'Device B must receive winning row on next pull');
  deviceB.row = {
    sync_id: pulledByB[0].sync_id,
    amount: pulledByB[0].amount,
    updated_at_ms: pulledByB[0].updated_at_ms,
  };
  deviceB.cursor = pulledByB[0].server_updated_at_ms;

  assert.deepEqual(deviceB.row, deviceA.row, 'Device A and Device B must converge identically');
  assert.ok(getParentDependencies(TABLE_REGISTRY.find((t) => t.name === 'transactions')).includes('accounts'));
});

console.log(`\nAll ${passed} sync hardening tests passed.`);
