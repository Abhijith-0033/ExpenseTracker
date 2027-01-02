import assert from 'node:assert/strict';
import {
  addPaise,
  computeBalanceFromLedger,
  formatPaise,
  paiseToRupees,
  rupeesToPaise,
  subPaise,
  sumPaise,
} from '../utils/money.ts';

let passed = 0;
function test(name, fn) {
  fn();
  console.log(`PASS  ${name}`);
  passed++;
}

test('eliminates IEEE-754 drift (0.1 + 0.2 === 0.30)', () => {
  const total = addPaise(rupeesToPaise(0.1), rupeesToPaise(0.2));
  assert.equal(total, 30);
  assert.equal(paiseToRupees(total), 0.3);
});

test('handles rounding, strings, null, undefined, and NaN safely', () => {
  assert.equal(rupeesToPaise(19.99), 1999);
  assert.equal(rupeesToPaise(1.005), 101);
  assert.equal(rupeesToPaise('250.5'), 25050);
  assert.equal(rupeesToPaise(-70.25), -7025);
  assert.equal(rupeesToPaise(null), 0);
  assert.equal(rupeesToPaise(undefined), 0);
  assert.equal(rupeesToPaise(NaN), 0);
  assert.equal(rupeesToPaise(Infinity), 0);
});

test('addPaise, subPaise, sumPaise, and computeBalanceFromLedger', () => {
  assert.equal(addPaise(rupeesToPaise(70), rupeesToPaise(30)), 10000);
  assert.equal(subPaise(10000, 2550), 7450);
  assert.equal(sumPaise([100, 250, null, undefined, NaN, -50]), 300);
  assert.equal(computeBalanceFromLedger(100000, [50000, -20000, -500]), 129500);
});

test('formatPaise formats INR cleanly', () => {
  assert.equal(formatPaise(10000), '₹100');
  assert.equal(formatPaise(10050), '₹100.50');
  assert.equal(formatPaise(-2550), '-₹25.50');
  assert.equal(formatPaise(0), '₹0');
});

console.log(`\nAll ${passed} money utility tests passed.`);
