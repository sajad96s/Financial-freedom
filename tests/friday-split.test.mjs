import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withApp } from './helpers.mjs';

test('Friday split sets aside full unpaid bills through Thursday and excludes the next Friday', () => withApp({}, async page => {
  await page.clock.setFixedTime(new Date('2026-03-04T12:00:00'));
  const split = await page.evaluate(() => {
    state.debts = [
      { payment: 520, freq: 'monthly', dueDay: 1, history: [] },
      { payment: 260, freq: 'monthly', dueDay: 2, history: [] },
      { payment: 130, freq: 'monthly', dueDay: 6, history: [] },
      { payment: 104, freq: 'monthly', dueDay: 4, history: [{ date: '2026-03-03' }] },
      { payment: 26, freq: 'weekly', history: [] },
      { payment: 52, freq: 'varies', history: [] },
    ];
    ui.deposit = '1000';
    updateSplit();
    return computeSplit();
  });
  assert.equal(split.bills, 872);
  assert.equal(split.cover, 0);
  assert.equal(await page.getByText(/Cover negative balance/).count(), 0);
}));

test('Friday split covers each negative balance from personal and logs it only once', () => withApp({}, async page => {
  await page.evaluate(() => {
    state.debts = [];
    state.weeks = [];
    state.funds.family.weekly = 40;
    state.funds.truck.weekly = 60;
    acct('business').balance = -30.50;
    acct('payments').balance = -20.25;
    acct('personal').balance = 250;
    ui.deposit = '500';
    render();
  });
  assert.match(await page.locator('#split').textContent(), /Cover negative balance: \$50\.75/);
  assert.equal(await page.evaluate(() => computeSplit().personal), 349.25);
  assert.deepEqual(await page.evaluate(() => [acct('business').balance, acct('payments').balance]), [-30.50, -20.25]);
  await page.locator('[data-act="log-week"]').click();
  const balances = () => page.evaluate(() => ['business', 'payments', 'personal', 'savings', 'truck'].map(id => acct(id).balance));
  assert.deepEqual(await balances(), [0, 0, 599.25, 40, 60]);
  page.once('dialog', dialog => dialog.accept());
  await page.locator('[data-act="log-week"]').click();
  assert.deepEqual(await balances(), [0, 0, 599.25, 40, 60]);
  assert.equal(await page.evaluate(() => state.weeks.length), 1);
}));

test('Friday split can update a legacy log without a cover record', () => withApp({}, async page => {
  await page.evaluate(() => {
    state.debts = [];
    state.funds.family.weekly = state.funds.truck.weekly = 0;
    state.weeks = [{ week: iso(weekStart()), deposit: 150, bills: 0, family: 0, truck: 0, personal: 150 }];
    acct('personal').balance = 100;
    ui.deposit = '150';
    render();
  });
  assert.equal(await page.evaluate(() => computeSplit().personal), 150);
  assert.equal(await page.getByText(/Cover negative balance/).count(), 0);
  page.once('dialog', dialog => dialog.accept());
  await page.locator('[data-act="log-week"]').click();
  assert.equal(await page.evaluate(() => acct('personal').balance), 100);
}));
