import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withApp } from './helpers.mjs';

// Ledger for the Fri Dec 11 2026 paycheck: blocks Nov 29 - Dec 5, fuel card Dec 3 - Dec 9.
const LEDGER = {
  fee: 12, eld: 45,
  blocks: [
    { date: '2026-11-28', pay: 999 },        // previous week
    { date: '2026-11-29', pay: 1000 },
    { date: '2026-12-05', pay: 500 },
    { date: '2026-12-06', pay: 999 },        // next week
  ],
  expenses: [
    { date: '2026-12-02', amt: 77, card: true, cat: 'Diesel' },   // before the Thursday start
    { date: '2026-12-03', amt: 200, card: true, cat: 'Diesel' },
    { date: '2026-12-09', amt: 100.5, card: true, cat: 'Diesel' },
    { date: '2026-12-10', amt: 88, card: true, cat: 'Diesel' },   // after the Wednesday cutoff
    { date: '2026-12-04', amt: 50, card: false, cat: 'Diesel' },  // cash fuel is not taken from pay
  ],
};
// 1500 - 12% (180) - 45 ELD - 300.50 fuel card = 974.50

const fakeHL = (ledger, connected = true) => ({ state: null, async init(page) {
  await page.evaluate(([ledger, connected]) => {
    let user = connected ? { email: 'me@example.com' } : null;
    window.__FF_TEST__.hl = {
      user: async () => user,
      signIn: async (e, p) => { if (p !== 'pw') throw { code: 'auth/invalid-credential' }; user = { email: e }; return user; },
      signOut: async () => { user = null; },
      read: async () => ledger,
    };
  }, [ledger, connected]);
} });

test('paycheck matches Haul Ledger: blocks Sun-Sat, company %, ELD, fuel card Thu-Wed', () => withApp({}, async page => {
  const r = await page.evaluate(l => hlPaycheck(l, parseISO('2026-12-11')), LEDGER);
  assert.deepEqual(r, { amount: 974.5, blocks: 2 });
  const none = await page.evaluate(l => hlPaycheck(l, parseISO('2027-01-08')), LEDGER);
  assert.deepEqual(none, { amount: 0, blocks: 0 });
}));

test('on Friday the deposit fills in from Haul Ledger and runs the split; typing overrides it', () => withApp({}, async page => {
  await page.clock.setFixedTime(new Date('2026-12-11T09:00:00'));
  await page.evaluate(() => { state.weeks = []; ui.deposit = ''; render(); });
  await fakeHL(LEDGER).init(page);
  await page.evaluate(() => { localStorage.setItem('x', '1'); hl.cache = { email: 'me@example.com', at: 0, pays: {} }; return hlRefresh(); });
  assert.equal(await page.locator('#deposit').inputValue(), '974.50');
  assert.equal(await page.evaluate(() => computeSplit().dep), 974.5);
  assert.match(await page.locator('#hlNote').textContent(), /Filled in from Haul Ledger/);
  await page.locator('#deposit').fill('900');
  await page.evaluate(() => hlRefresh());
  assert.equal(await page.locator('#deposit').inputValue(), '900');
  assert.match(await page.locator('#hlNote').textContent(), /Haul Ledger worked out \$974\.50/);
}));

test('on Thursday Home shows the exact amount landing tomorrow', () => withApp({}, async page => {
  await page.clock.setFixedTime(new Date('2026-12-10T19:00:00'));
  await page.evaluate(() => render());
  await fakeHL(LEDGER).init(page);
  await page.evaluate(() => { hl.cache = { email: 'me@example.com', at: 0, pays: {} }; return hlRefresh(); });
  assert.match(await page.locator('#hlNote').textContent(), /Haul Ledger: \$974\.50 lands tomorrow \(Fri Dec 11\)/);
}));

test('a logged week is never overwritten', () => withApp({}, async page => {
  await page.clock.setFixedTime(new Date('2026-12-11T09:00:00'));
  await page.evaluate(() => { state.weeks = [{ week: iso(weekStart()), date: iso(today()), deposit: 950, bills: 0, family: 0, truck: 0, personal: 950 }]; ui.deposit = ''; render(); });
  await fakeHL(LEDGER).init(page);
  await page.evaluate(() => { hl.cache = { email: 'me@example.com', at: 0, pays: {} }; return hlRefresh(); });
  assert.equal(await page.locator('#deposit').inputValue(), '950');
}));

test('connect and disconnect from Accounts; wrong password shows an error', () => withApp({}, async page => {
  await page.clock.setFixedTime(new Date('2026-12-11T09:00:00'));
  await fakeHL(LEDGER, false).init(page);
  await page.evaluate(() => { state.weeks = []; ui.tab = 'accounts'; render(); });
  await page.locator('#hlBtn').click();
  await page.locator('#hEmail').fill('me@example.com');
  await page.locator('#hPass').fill('nope');
  await page.locator('[data-act="hl-signin"]').click();
  await page.getByText('Wrong email or password.').waitFor();
  await page.locator('#hPass').fill('pw');
  await page.locator('[data-act="hl-signin"]').click();
  await page.getByText('Fri Dec 11 paycheck').waitFor();
  assert.match(await page.locator('#sheetBody').textContent(), /\$974\.50/);
  assert.ok(await page.evaluate(() => JSON.parse(localStorage.getItem('ff-haul-ledger')).pays['2026-12-11'].amount === 974.5));
  page.once('dialog', d => d.accept());
  await page.locator('[data-act="hl-signout"]').click();
  assert.equal(await page.evaluate(() => localStorage.getItem('ff-haul-ledger')), null);
  assert.equal(await page.locator('#hlBtn').textContent(), 'Connect');
}));
