import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withApp, makeImageFile } from './helpers.mjs';

// Synthetic text shaped like the bank app's account list (made-up names, digits and amounts).
export const SHOT_A = [
  'Cash Accounts -$150.00', '5 accounts', 'Total available balance',
  'Example Co Accounts -$100.00',
  'Navigate Business Checking ...1111', '-$100.00', 'Available balance',
  'Personal Accounts -$50.00',
  'Payments only ...2222', '-$50.00', 'Available balance',
  'Personnel spending ...3333', '$0.00', 'Available balance',
].join('\n');
export const SHOT_B = [
  'Available balance',
  'Personnel spending ...3333', '$5.00', 'Available balance',
  'Saving only ...4444', '$0.00', 'Available balance', 'Adding money is easy', 'To keep your account open, be sure there\'s money in the account.',
  'Truck  saving ...5555', '$12.50', 'Available balance',
].join('\n');

// ---------- Task 1 ----------
test('parse: two screenshots\' text, totals skipped, sign kept', () => withApp({}, async (page) => {
  const r = await page.evaluate(([a, b]) => parseBalances(a + '\n' + b), [SHOT_A, SHOT_B]);
  assert.deepEqual(r.map((x) => [x.last4, x.balance]), [['1111', -100], ['2222', -50], ['3333', 0], ['4444', 0], ['5555', 12.5]]);
  assert.equal(r[0].name, 'Navigate Business Checking');
}));

test('parse: OCR variants', () => withApp({}, async (page) => {
  const r = await page.evaluate(() => [
    parseBalances('Payments only ..2222\n~$1,204.10'),
    parseBalances('Payments only …2222\n$8.00'),
    parseBalances('Payments only · · 2222\n— $3.00'),
  ].map((x) => x.map((y) => [y.last4, y.balance])));
  assert.deepEqual(r, [[['2222', -1204.1]], [['2222', 8]], [['2222', -3]]]);
}));

test('parse: an account line right before the next one takes no balance from it', () => withApp({}, async (page) => {
  const r = await page.evaluate(() => parseBalances('Saving only ...4444\nTruck saving ...5555\n$7.00'));
  assert.deepEqual(r.map((x) => [x.last4, x.balance]), [['5555', 7]]);
}));

test('match: by name first time, then by last4', () => withApp({}, async (page) => {
  const r = await page.evaluate(([a, b]) => {
    const rows = parseBalances(a + '\n' + b), first = matchBalances(rows, state.accounts).map((m) => m.id);
    state.accounts.find((x) => x.id === 'truck').last4 = '1111';
    const second = matchBalances(parseBalances('Navigate Business Checking ...1111\n$1.00'), state.accounts).map((m) => m.id);
    return { first, second };
  }, [SHOT_A, SHOT_B]);
  assert.deepEqual(r.first, ['business', 'payments', 'personal', 'savings', 'truck']);
  assert.deepEqual(r.second, ['truck']);
}));

test('match: each account used once', () => withApp({}, async (page) => {
  const r = await page.evaluate(() => matchBalances(parseBalances('Saving only ...4444\n$1.00\nSaving only ...6666\n$2.00'), state.accounts).map((m) => m.id));
  assert.deepEqual(r, ['savings', null]);
}));
