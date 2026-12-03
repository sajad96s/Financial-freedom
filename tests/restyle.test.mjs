import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withApp, seedTypicalWeek } from './helpers.mjs';

const go = (page, tab) => page.evaluate((t) => { ui.tab = t; render(); }, tab);
const css = (page, sel, prop) => page.locator(sel).first().evaluate((el, p) => getComputedStyle(el)[p], prop);
const addSpend = (page, list) => page.evaluate((list) => { for (const [amount, cat, note, date] of list) state.spending.push({ id: uid(), amount, cat, note, date: typeof date === 'number' ? iso(addDays(weekStart(), date)) : date }); saveQuiet(); }, list);

// ---------- Task 1 ----------
test('pill: wording', () => withApp({}, async (page) => {
  const r = await page.evaluate(() => ({
    less: pill(pctChange(92, 100), 'last week'), more: pill(pctChange(122, 100), 'last week'),
    same: pill(pctChange(100, 100), 'last week'), none: pctChange(50, 0), empty: pill(null, 'x'),
  }));
  assert.match(r.less, /8% less than last week/); assert.match(r.less, /class="pill green"/);
  assert.match(r.more, /22% more than last week/); assert.match(r.more, /class="pill yellow"/);
  assert.match(r.same, /Same as last week/);
  assert.equal(r.none, null); assert.equal(r.empty, '');
}));

test('tiles: a category icon is a solid tile', () => withApp({}, async (page) => {
  await seedTypicalWeek(page); await go(page, 'spending');
  const [bg, want] = await page.locator('#view .ico').first().evaluate((el) => {
    const p = document.createElement('i'); p.style.background = 'var(--c)'; el.appendChild(p);
    const w = getComputedStyle(p).backgroundColor; p.remove(); return [getComputedStyle(el).backgroundColor, w];
  });
  assert.equal(bg, want);
}));

test('tiles: quick-question icons stay line icons', () => withApp({}, async (page) => {
  assert.ok(await page.locator('.tile .ico').first().evaluate((el) => el.classList.contains('line')));
  assert.equal(await css(page, '.tile .ico', 'backgroundColor'), 'rgba(0, 0, 0, 0)');
}));

test('titles: sentence case', () => withApp({}, async (page) => {
  assert.equal(await css(page, '.label', 'textTransform'), 'none');
}));

test('spent card: pill compares with last week', () => withApp({}, async (page) => {
  await go(page, 'spending');
  assert.equal(await page.locator('#view .card').first().locator('.pill').count(), 0);
  await addSpend(page, [[100, 'Groceries', 'Kroger', -3], [92, 'Groceries', 'Kroger', 0]]);
  await go(page, 'spending');
  assert.match(await page.locator('#view .card').first().innerText(), /8% less than last week/);
}));

test('rows: long names truncate at 320px', () => withApp({ width: 320 }, async (page) => {
  const r = await page.evaluate(() => {
    const c = document.createElement('div'); c.className = 'card'; c.style.width = '288px';
    c.innerHTML = `<div class="list">${row({ icon: catIco('Groceries'), name: 'A very long store name that goes on and on', detail: '3 purchases', amount: '$1,234.56' })}</div>`;
    document.querySelector('#view').prepend(c);
    const cr = c.getBoundingClientRect(), a = c.querySelector('.amt').getBoundingClientRect();
    return { amtR: a.right, cardR: cr.right, ov: getComputedStyle(c.querySelector('.nm')).textOverflow };
  });
  assert.ok(r.amtR <= r.cardR, r.amtR + ' > ' + r.cardR);
  assert.equal(r.ov, 'ellipsis');
}));

// ---------- Task 2 ----------
test('ring: rounded segments and a list legend', () => withApp({}, async (page) => {
  await seedTypicalWeek(page); await go(page, 'spending');
  assert.equal(await page.locator('#ringCard circle.ds').first().getAttribute('stroke-linecap'), 'round');
  const cats = await page.evaluate(() => catTotals(...ringPeriod('week')).length);
  assert.equal(await page.locator('#ringCard .lrow').count(), cats);
  const t = await page.locator('#ringCard .lrow').first().innerText();
  assert.match(t, /\d+%/); assert.match(t, /\$/);
  const k = await page.locator('#ringCard .lrow').first().getAttribute('data-id');
  await page.locator('#ringCard .lrow').first().click();
  assert.equal(await page.evaluate(() => ui.ringSel), k);
}));

test('limits: amount left on the right', () => withApp({}, async (page) => {
  await page.evaluate(() => { state.limits.Groceries = 100; saveQuiet(); });
  await addSpend(page, [[60, 'Groceries', 'Kroger', 0]]); await go(page, 'spending');
  const st = page.locator('#budgetCard [data-id="Groceries"] .lstat');
  assert.equal((await st.innerText()).trim(), '$40 left'); assert.match(await st.getAttribute('class'), /green/);
  await addSpend(page, [[60, 'Groceries', 'Kroger', 0]]); await go(page, 'spending');
  assert.equal((await st.innerText()).trim(), 'Over by $20'); assert.match(await st.getAttribute('class'), /red/);
}));

test('in vs out: headline net and two bars', () => withApp({}, async (page) => {
  await page.evaluate(() => { state.weeks.push({ week: iso(weekStart()), date: iso(weekStart()), deposit: 1000, bills: 0, family: 0, truck: 0, personal: 1000 }); saveQuiet(); });
  await addSpend(page, [[400, 'Groceries', 'Kroger', 0]]); await go(page, 'spending');
  const big = page.locator('#flowCard .big');
  assert.equal((await big.innerText()).trim(), '+$600'); assert.match(await big.getAttribute('class'), /green/);
  await page.waitForTimeout(1200);
  const w = await page.locator('#flowCard .iobar > i').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().width / e.parentElement.getBoundingClientRect().width * 100));
  assert.equal(w.length, 2); assert.ok(Math.abs(w[0] - 100) <= 1, w[0]); assert.ok(Math.abs(w[1] - 40) <= 1, w[1]);
  assert.equal(await page.locator('#flowCard .vchart').count(), 1);
}));

// ---------- Task 3 ----------
test('stores: grouped case-insensitively, most recent spelling', () => withApp({}, async (page) => {
  const r = await page.evaluate(() => {
    state.spending.push({ id: 'a', amount: 10, cat: 'Groceries', note: 'Kroger', date: iso(monthStart()) }, { id: 'b', amount: 5, cat: 'Household', note: 'kroger ', date: iso(addDays(monthStart(), 1)) }, { id: 'c', amount: 20, cat: 'Groceries', note: 'Aldi', date: iso(monthStart()) });
    return storesIn(monthStart(), nextMonthStart(monthStart())).map(({ name, count, total, cat }) => ({ name, count, total, cat }));
  });
  assert.deepEqual(r, [{ name: 'Aldi', count: 1, total: 20, cat: 'Groceries' }, { name: 'kroger', count: 2, total: 15, cat: 'Household' }]);
}));

test('stores: top 3 then View more opens a sheet with all', () => withApp({}, async (page) => {
  await page.evaluate(() => { ['Kroger', 'Shell', 'Aldi', 'Target', 'Costco'].forEach((n, i) => state.spending.push({ id: 's' + i, amount: 10 + i, cat: 'Other', note: n, date: iso(monthStart()) })); saveQuiet(); });
  await go(page, 'spending');
  assert.equal(await page.locator('#storesCard .row2').count(), 3);
  assert.match(await page.locator('#storesCard').innerText(), /\+2 View more/);
  await page.click('#storesCard [data-act="stores-more"]');
  assert.equal(await page.locator('#sheetBody .row2').count(), 5);
}));

test('stores: empty month', () => withApp({}, async (page) => {
  await go(page, 'spending');
  assert.match(await page.locator('#storesCard').innerText(), /No purchases this month yet\./);
}));

test('daily: one bar per day, today highlighted, future dashed', () => withApp({}, async (page) => {
  await page.evaluate(() => { state.spending.push({ id: 'z', amount: 12, cat: 'Gas', note: 'Shell', date: iso(today()) }); saveQuiet(); });
  await go(page, 'spending');
  const r = await page.evaluate(() => { const t = today(), n = dim(t.getFullYear(), t.getMonth()), bars = [...document.querySelectorAll('#dailyCard .dbars i')];
    return { n, count: bars.length, todays: bars.filter((b) => b.classList.contains('today')).length, idx: bars.findIndex((b) => b.classList.contains('today')), want: t.getDate() - 1, fut: bars.filter((b) => b.classList.contains('fut')).length, left: n - t.getDate() }; });
  assert.equal(r.count, r.n); assert.equal(r.todays, 1); assert.equal(r.idx, r.want); assert.equal(r.fut, r.left);
}));

test('daily: comparison clamps to the shorter previous month', () => withApp({}, async (page) => {
  const r = await page.evaluate(() => [monthCompare(new Date(2027, 2, 31)).label, monthCompare(new Date(2026, 11, 3)).label]);
  assert.deepEqual(r, ['Feb 1 to 28', 'Nov 1 to 3']);
}));

test('daily: empty month draws empty bars and no pill', () => withApp({}, async (page) => {
  await go(page, 'spending');
  assert.equal(await page.locator('#dailyCard .pill').count(), 0);
  assert.ok(await page.locator('#dailyCard .dbars i').count() >= 28);
}));

// ---------- Task 4 ----------
test('calendar: day tile shows the biggest category', () => withApp({}, async (page) => {
  const r = await page.evaluate(() => {
    const d = iso(today());
    state.spending.push({ id: 'g', amount: 30, cat: 'Groceries', note: 'Kroger', date: d }, { id: 'h', amount: 10, cat: 'Gas', note: 'Shell', date: d });
    saveQuiet(); ui.tab = 'spending'; render();
    const b = document.querySelector(`#calCard .cal .d.has[data-id="${d}"]`);
    const ref = document.createElement('div'); ref.innerHTML = svg('cart');
    return { style: b.getAttribute('style'), svg: b.querySelector('svg').innerHTML, cart: ref.querySelector('svg').innerHTML, color: catColor('Groceries'), label: b.getAttribute('aria-label') };
  });
  assert.ok(r.style.includes(r.color), r.style);
  assert.equal(r.svg, r.cart);
  assert.match(r.label, /\$40/);
}));

test('calendar: today outlined and pill only for the current month', () => withApp({}, async (page) => {
  await page.evaluate(() => { const pm = new Date(today().getFullYear(), today().getMonth() - 1, 1); state.spending.push({ id: 'p', amount: 50, cat: 'Gas', note: 'Shell', date: iso(pm) }, { id: 'q', amount: 20, cat: 'Gas', note: 'Shell', date: iso(today()) }); saveQuiet(); });
  await go(page, 'spending');
  assert.equal(await page.locator('#calCard .d.today').count(), 1);
  assert.equal(await page.locator('#calCard .pill').count(), 1);
  await page.click('#calCard [data-act="cal-nav"][data-id="-1"]');
  assert.equal(await page.locator('#calCard .pill').count(), 0);
}));

test('subs: calendar-page dates and monthly total', () => withApp({}, async (page) => {
  await page.evaluate(() => { state.subs.push({ id: 's1', name: 'Netflix', amount: 15.49, day: 5 }, { id: 's2', name: 'Spotify', amount: 11.99, day: 12 }); saveQuiet(); });
  await go(page, 'spending');
  const pages = await page.locator('#subsCard .calpage').allInnerTexts();
  assert.equal(pages.length, 2);
  for (const t of pages) assert.match(t, /^[A-Z]{3}\s*\d{1,2}$/);
  assert.match(await page.locator('#subsCard .inset').innerText(), /Monthly total\s*\$27\.48/);
  assert.match(await page.locator('#subsCard').innerText(), /Monthly/);
}));

test('this week: 5 rows then View more expands with delete kept', () => withApp({}, async (page) => {
  await seedTypicalWeek(page, { purchases: 9 }); await go(page, 'spending');
  const card = page.locator('[data-card="week"]');
  assert.equal(await card.locator('.row2').count(), 5);
  assert.match(await card.innerText(), /\+4 View more/);
  await card.locator('[data-act="week-more"]').click();
  assert.equal(await page.locator('[data-card="week"] .row2').count(), 9);
  assert.equal(await page.locator('[data-card="week"] .row2 [data-act="del-exp"]').count(), 9);
  await go(page, 'home'); await go(page, 'spending');
  assert.equal(await page.locator('[data-card="week"] .row2').count(), 9, 'go() does not reset; tab action does');
  await page.evaluate(() => actions.tab('home')); await page.evaluate(() => actions.tab('spending'));
  assert.equal(await page.locator('[data-card="week"] .row2').count(), 5);
}));

// ---------- Task 5 ----------
test('home accounts: list rows with a total bar', () => withApp({}, async (page) => {
  await page.evaluate(() => { state.accounts[0].balance = 100; state.accounts[1].balance = 250; saveQuiet(); ui.tab = 'home'; render(); });
  const card = page.locator('[data-card="accts"]');
  assert.equal(await card.locator('.row2').count(), 5);
  assert.match(await card.locator('.inset').innerText(), /Total\s*\$350\.00/);
  await card.locator('.row2').first().click();
  assert.equal(await page.evaluate(() => ui.tab), 'accounts');
}));

test('home coming up: rows keep open-debt', () => withApp({}, async (page) => {
  await page.evaluate(() => { state.debts.push({ id: 'd1', name: 'Visa', kind: 'card', balance: 500, start: 900, payment: 50, freq: 'monthly', dueDay: addDays(today(), 3).getDate(), history: [] }); saveQuiet(); ui.tab = 'home'; render(); });
  assert.equal(await page.locator('.row2[data-act="open-debt"]').count(), 1);
}));

test('debts: total owed headline and solid large tiles', () => withApp({}, async (page) => {
  await seedTypicalWeek(page); await go(page, 'debts');
  const owed = await page.evaluate(() => fmt(state.debts.reduce((s, x) => s + (x.balance || 0), 0)));
  assert.equal((await page.locator('#view .card .big').first().innerText()).trim(), owed);
  const lg = page.locator('.card.debt .ico.lg');
  assert.ok(await lg.count() >= 3);
  assert.notEqual(await lg.first().evaluate((el) => getComputedStyle(el).backgroundColor), 'rgba(0, 0, 0, 0)');
}));

test('debts: group headings are sentence case', () => withApp({}, async (page) => {
  await seedTypicalWeek(page); await go(page, 'debts');
  assert.equal(await css(page, '#view h2', 'textTransform'), 'none');
}));
