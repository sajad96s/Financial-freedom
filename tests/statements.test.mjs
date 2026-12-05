import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withApp } from './helpers.mjs';

// A made-up Wells Fargo statement laid out like the real PDF text (positions in points).
// No real statement or account data is kept in the repository.
function fakeStatement({ broken = false } = {}) {
  const T = (x, y, s, w = s.length * 4) => ({ x, y, w, s });
  const R = (right, y, s) => T(right - s.length * 4, y, s);
  const p1 = [T(36, 750, 'Wells Fargo Everyday Checking'), T(36, 738, 'March 16, 2026')];
  const p2 = [
    T(36, 757, 'March 16, 2026'),
    T(64, 576, 'Beginning balance on 2/17'), R(327, 576, '$100.00'),
    T(64, 564, 'Deposits/Additions'), R(327, 564, '500.00'),
    T(64, 552, 'Withdrawals/Subtractions'), R(327, 552, '- 285.00'),
    T(64, 538, 'Ending balance on 3/16'), R(327, 538, '$315.00'),
    T(356, 592, 'Account number:'), T(419, 592, '0000004321 (primary account)'),
    T(404, 430, 'Deposits/', 30), T(458, 430, 'Withdrawals/', 43), T(525, 430, 'Ending daily', 40),
    T(63, 420, 'Date'), T(150, 420, 'Description'), T(403.5, 420, 'Additions', 30.5), T(462, 420, 'Subtractions', 40.5), T(540, 420, 'balance', 25.7),
    T(61.5, 400, '2/17'), T(150, 400, 'Online Transfer From Pat Sample Business Checking'), R(434, 400, '500.00'),
    T(150, 391, 'xxxxxx9999 Ref #Abc on 02/17/26'),
    T(61.5, 382, '2/18'), T(150, 382, 'Purchase authorized on 02/16 Kroger Store Anytown CA'), R(502, 382, '42.10'),
    T(150, 373, 'S123456789012 Card 0000'),
    T(61.5, 364, '2/19'), T(150, 364, 'Purchase authorized on 02/18 Shell Oil 12345 Anytown CA'), R(502, 364, broken ? '6.00' : '60.00'),
    T(61.5, 346, '2/20'), T(150, 346, 'Affirm.Com Payme Affirm.Com St-Xyz Pat Sample'), R(502, 346, '17.57'),
    T(61.5, 337, '2/20'), T(150, 337, 'American First F Ppd 021926 00000000 Pat Sample'), R(502, 337, '115.44'), R(565, 337, '364.89'),
    T(61.5, 319, '3/2'), T(150, 319, 'Overdraft Fee for a Transaction Posted on 03/01'), R(502, 319, '35.00'),
    T(61.5, 301, '3/3'), T(150, 301, 'ATM Withdrawal authorized on 03/03 100 Main St Town'), R(502, 301, '14.89'), R(565, 301, '315.00'),
    T(61.5, 280, 'Totals'), R(434, 280, '$500.00'), R(502, 280, '$285.00'),
  ];
  const p3 = [T(36, 680, 'Items returned unpaid'), T(62, 652, 'Date'), T(94, 652, 'Description'), T(537, 652, 'Amount'),
    T(60.8, 642, '3/6'), T(94.5, 642, 'Bmwfinancial Svs Bmwfs Pymt 000000 xxxxx0000'), T(361, 642, 'Reference #'), R(563, 642, '962.80'),
    T(40, 605, 'Summary of Overdraft Fees')];
  return [p1, p2, p3];
}

async function load(page, opts) {
  await page.evaluate((pages) => { window.__FF_TEST__.pdfPages = async () => pages; }, fakeStatement(opts));
  await page.evaluate(() => {
    state.debts = [{ id: 'd1', name: 'American First Finance', payment: 115.44, freq: 'weekly', history: [{ id: 'h', date: '2026-02-20', amount: 115.44 }] }];
    state.affirm = [{ id: 'a1', name: 'Phone', payment: 17.57, remaining: 40, history: [] }];
    state.spending = [{ id: 's1', amount: 42.10, cat: 'Groceries', note: 'Kroger', date: '2026-02-16' }, { id: 's2', amount: 9.99, cat: 'Other', note: 'Lunch', date: '2026-03-01' }];
    ui.tab = 'accounts'; render();
  });
  await page.locator('#stFile').setInputFiles({ name: 's.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') });
  await page.getByText('Which account is this?').waitFor();
}

test('reads the statement and checks its totals', () => withApp({}, async page => {
  await load(page);
  const st = await page.evaluate(() => stCurrent());
  assert.equal(st.last4, '4321');
  assert.equal(st.begin, '2026-02-17'); assert.equal(st.end, '2026-03-16');
  assert.deepEqual([st.beginBal, st.endBal, st.depTotal, st.wdTotal], [100, 315, 500, 285]);
  assert.equal(st.rows.length, 7);
  assert.equal(st.rows[1].desc, 'Purchase authorized on 02/16 Kroger Store Anytown CA');
  assert.equal(st.rows[1].more, 'S123456789012 Card 0000');
  assert.equal(st.rows[4].bal, 364.89);
  assert.ok(st.check.ok);
  assert.deepEqual(st.returned, [{ date: '2026-03-06', desc: 'Bmwfinancial Svs Bmwfs Pymt 000000 xxxxx0000', amount: 962.8 }]);
  const text = await page.locator('#sheetBody').textContent();
  assert.match(text, /Totals match the statement/);
  assert.match(text, /Bank fees.*\$35\.00/);
  assert.match(text, /Payment returned unpaid/);
  assert.match(text, /Card spending · 1 of 2 in the app/);
  assert.match(text, /Shell Oil.*not in the app/);
  assert.match(text, /American First Finance.*marked paid/);
  assert.match(text, /Phone.*not marked paid in the app/);
  assert.match(text, /In the app, not on this statement.*Lunch/);
}));

test('warns when the lines read do not add up to the statement totals', () => withApp({}, async page => {
  await load(page, { broken: true });
  assert.match(await page.locator('#sheetBody').textContent(), /Some lines didn't read right/);
}));

test('Add puts a missing card purchase into spending, once', () => withApp({}, async page => {
  await load(page);
  await page.locator('[data-act="st-add"]').click();
  const added = await page.evaluate(() => state.spending.find(e => e.note.startsWith('Shell')));
  assert.equal(added.amount, 60); assert.equal(added.date, '2026-02-18'); assert.equal(added.note, 'Shell Oil');
  assert.match(await page.locator('#sheetBody').textContent(), /All card spending is in the app/);
  assert.equal(await page.evaluate(() => state.spending.length), 3);
}));

test('the statement is kept on this phone, can be reopened, moved to another account and removed', () => withApp({}, async page => {
  await load(page);
  await page.locator('#stAcct').selectOption('business');
  assert.doesNotMatch(await page.locator('#sheetBody').textContent(), /not in the app/);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('ff-statement-accounts'))['4321']), 'business');
  await page.locator('[data-act="st-close"]').first().click();
  await page.locator('[data-act="st-open"]').click();
  assert.equal(await page.locator('#stAcct').inputValue(), 'business');
  page.once('dialog', d => d.accept());
  await page.locator('[data-act="st-delete"]').click();
  assert.equal(await page.locator('[data-act="st-open"]').count(), 0);
}));

test('a PDF that is not a statement shows a clear message', () => withApp({}, async page => {
  await page.evaluate(() => { window.__FF_TEST__.pdfPages = async () => [[{ x: 10, y: 10, w: 10, s: 'Hello' }]]; ui.tab = 'accounts'; render(); });
  await page.locator('#stFile').setInputFiles({ name: 'x.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') });
  await page.getByText("Couldn't read that PDF").waitFor();
}));
