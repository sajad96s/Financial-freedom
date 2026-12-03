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

test('parse: names wrapped onto two lines', () => withApp({}, async (page) => {
  const r = await page.evaluate(() => parseBalances('EXAMPLE CO LLC -$100.00\nAccounts\nNavigate Business\nChecking ...1111\n-$100.00\nAvailable balance\nPersonnel spending\n...3333\n$0.00\nAvailable balance\nadd money.\n...4444\n$2.00'));
  assert.deepEqual(r.map((x) => [x.name, x.last4, x.balance]), [['Navigate Business Checking', '1111', -100], ['Personnel spending', '3333', 0], ['', '4444', 2]]);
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

// ---------- Task 2 ----------
const stubOCR = (page, texts, delay = 0) => page.evaluate(([texts, delay]) => { window.__FF_TEST__.ocr = async () => { if (delay) await new Promise((r) => setTimeout(r, delay)); return texts.shift(); }; }, [texts, delay]);
const openAccounts = (page) => page.evaluate(() => { ui.tab = 'accounts'; render(); });
const feed = async (page, n) => { const files = []; for (let i = 0; i < n; i++) files.push(await makeImageFile(page, 400, 800)); await page.setInputFiles('#balFile', files); };

test('flow: button opens the picker', () => withApp({}, async (page) => {
  await openAccounts(page);
  const btn = page.getByRole('button', { name: 'Read from screenshots' });
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), btn.click()]);
  assert.equal(fc.isMultiple(), true);
}));

test('flow: two screenshots give a confirm sheet with 5 rows', () => withApp({}, async (page) => {
  await openAccounts(page); await stubOCR(page, [SHOT_A, SHOT_B]); await feed(page, 2);
  await page.waitForSelector('.balrow');
  assert.match(await page.locator('#sheetBody').innerText(), /Check balances/);
  assert.equal(await page.locator('.balrow').count(), 5);
  assert.equal(await page.locator('.bal-val').first().inputValue(), '-100.00');
}));

test('flow: save updates only kept rows and remembers digits', () => withApp({}, async (page) => {
  await page.evaluate(() => { state.accounts.find((a) => a.id === 'truck').balance = 77; saveQuiet(); });
  await openAccounts(page); await stubOCR(page, [SHOT_A, SHOT_B]); await feed(page, 2);
  await page.waitForSelector('.balrow');
  await page.locator('.balrow[data-last4="5555"] .bal-keep').uncheck();
  await page.click('[data-act="bal-save"]');
  const r = await page.evaluate(() => ({ b: state.accounts.find((a) => a.id === 'business'), t: state.accounts.find((a) => a.id === 'truck'), toast: document.querySelector('#toast').textContent, total: document.querySelector('#acctTotal').textContent, want: fmt(state.accounts.reduce((s, a) => s + a.balance, 0)) }));
  assert.equal(r.b.balance, -100); assert.equal(r.b.last4, '1111');
  assert.equal(r.t.balance, 77); assert.equal(r.t.last4, undefined);
  assert.equal(r.toast, 'Updated 4 balances');
  assert.equal(r.total, r.want);
}));

test('flow: missing account listed as unchanged', () => withApp({}, async (page) => {
  await openAccounts(page); await stubOCR(page, [SHOT_A]); await feed(page, 1);
  await page.waitForSelector('.balrow');
  assert.equal(await page.locator('.balrow').count(), 3);
  assert.match(await page.locator('#sheetBody').innerText(), /Family savings: Not found, unchanged/);
}));

test('flow: duplicate target, later row wins', () => withApp({}, async (page) => {
  await page.evaluate(() => { state.accounts.find((a) => a.id === 'business').balance = 9; saveQuiet(); });
  await openAccounts(page); await stubOCR(page, ['Navigate Business Checking ...1111\n$10.00\nPayments only ...2222\n$20.00']); await feed(page, 1);
  await page.waitForSelector('.balrow');
  await page.locator('.balrow').first().locator('.bal-to').selectOption('payments');
  await page.click('[data-act="bal-save"]');
  const r = await page.evaluate(() => [state.accounts.find((a) => a.id === 'payments').balance, state.accounts.find((a) => a.id === 'business').balance]);
  assert.deepEqual(r, [20, 9]);
}));

test('flow: cancel while reading shows nothing later', () => withApp({}, async (page) => {
  await openAccounts(page); await stubOCR(page, [SHOT_A], 1500); await feed(page, 1);
  await page.click('[data-act="bal-cancel"]');
  await page.waitForTimeout(2000);
  assert.equal(await page.locator('.balrow').count(), 0);
  assert.ok(await page.evaluate(() => document.querySelector('#sheet').classList.contains('hidden')));
}));

test('flow: nothing found', () => withApp({}, async (page) => {
  await openAccounts(page); await stubOCR(page, ['hello']); await feed(page, 1);
  await page.waitForFunction(() => /couldn't find any accounts/.test(document.querySelector('#sheetBody').innerText));
  assert.match(await page.locator('#sheetBody').innerText(), /I couldn't find any accounts in these screenshots/);
}));

// ---------- Final review fixes ----------
test('parse: a group total below an account with a missing balance is not used', () => withApp({}, async (page) => {
  const r = await page.evaluate(() => parseBalances('Payments only ...2222\nAvailable balance\nBusiness Accounts -$224.79\nNavigate Business Checking ...1111\n$5.00'));
  assert.deepEqual(r.map((x) => [x.last4, x.balance]), [['1111', 5]]);
}));

test('parse: double dash before $ is negative', () => withApp({}, async (page) => {
  assert.deepEqual(await page.evaluate(() => parseBalances('Payments only ...2222\n-- $304.53').map((x) => x.balance)), [-304.53]);
}));

test('save: typed unicode minus kept, emptied box leaves the account unchanged', () => withApp({}, async (page) => {
  await page.evaluate(() => { state.accounts.find((a) => a.id === 'business').balance = 9; saveQuiet(); ui.tab = 'accounts'; render(); window.__FF_TEST__.ocr = async () => 'Navigate Business Checking ...1111\n$10.00\nPayments only ...2222\n$20.00'; });
  await page.setInputFiles('#balFile', [await makeImageFile(page, 400, 800)]);
  await page.waitForSelector('.balrow');
  await page.locator('.balrow[data-last4="1111"] .bal-val').fill('');
  await page.locator('.balrow[data-last4="2222"] .bal-val').fill('−224.79');
  await page.click('[data-act="bal-save"]');
  const r = await page.evaluate(() => [state.accounts.find((a) => a.id === 'business').balance, state.accounts.find((a) => a.id === 'payments').balance, document.querySelector('#toast').textContent]);
  assert.deepEqual(r, [9, -224.79, 'Updated 1 balance']);
}));
