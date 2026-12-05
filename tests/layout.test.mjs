import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withApp, cardOrder, seedTypicalWeek } from './helpers.mjs';

const WIDE = { width: 1440, height: 900 };
const box = (page, sel) => page.locator(sel).first().evaluate((el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, r: r.right, b: r.bottom }; });

test('phone: card order per tab is unchanged', () => withApp({}, async (page) => {
  await seedTypicalWeek(page);
  assert.deepEqual(await cardOrder(page, 'home'), ["This Friday's deposit", 'div.qa', 'div.tiles', 'Wells Fargo accounts', 'Savings progress', 'Coming up']);
  assert.deepEqual(await cardOrder(page, 'debts'), ['Total owed', 'div.chips', 'h2.:Credit cards', 'div.card.debt', 'h2.:Loans', 'div.card.debt', 'h2.:Monthly bills', 'div.card.debt', 'affirm', 'button.btn-block']);
  assert.deepEqual(await cardOrder(page, 'spending'), ['Spent this week', 'ringCard', 'storesCard', 'rcptCard', 'budgetCard', 'dailyCard', 'calCard', 'flowCard', 'subsCard', 'This week']);
  assert.deepEqual(await cardOrder(page, 'accounts'), ['Total across Wells Fargo', 'div.acct-grid', 'div.card', 'div.card', 'div.card', 'div.card', 'Backup']);
  assert.deepEqual((await cardOrder(page, 'savings')).slice(0, 3), ['div.card.debt', 'div.card.debt', 'Saved per week']);
}));

test('phone: tabs are fixed at the bottom', () => withApp({}, async (page) => {
  const b = await box(page, '#tabs');
  assert.ok(Math.abs(b.b - 812) <= 1, 'bottom ' + b.b);
}));

test('wide: sidebar on the left', () => withApp(WIDE, async (page) => {
  const b = await box(page, '#tabs');
  assert.ok(b.x <= 1440 / 2 - 640 + 1, 'x ' + b.x);
  assert.ok(Math.abs(b.w - 220) <= 1, 'w ' + b.w);
  assert.ok(b.h > 400, 'h ' + b.h);
  const tops = await page.locator('#tabs button').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().top));
  for (let i = 1; i < tops.length; i++) assert.ok(tops[i] > tops[i - 1]);
}));

test('wide: header sits in the sidebar', () => withApp(WIDE, async (page) => {
  const h = await box(page, 'header'), t = await box(page, '#tabs');
  assert.ok(h.r <= t.r + 1, h.r + ' > ' + t.r);
  assert.ok(h.w <= 221 && h.x >= t.x - 1, 'header ' + h.x + '/' + h.w);
  const first = await box(page, '#tabs button');
  assert.ok(h.b <= first.y + 1, 'header above the first tab');
}));

test('wide: content starts right of the sidebar and ends within 1280px', () => withApp(WIDE, async (page) => {
  const v = await box(page, '#view'), t = await box(page, '#tabs');
  assert.ok(v.x >= t.r - 1); assert.ok(v.r - t.x <= 1280 + 1, 'span ' + (v.r - t.x));
}));

test('wide: sheet opens centred', () => withApp(WIDE, async (page) => {
  await page.evaluate(() => actions['add-exp']());
  await page.waitForTimeout(400);
  const c = await box(page, '.sheet-card');
  assert.ok(Math.abs(c.x + c.w / 2 - 720) <= 2, 'centre ' + (c.x + c.w / 2));
  assert.ok(c.y > 20, 'top ' + c.y);
  const radii = await page.locator('.sheet-card').evaluate((el) => { const s = getComputedStyle(el); return [s.borderTopLeftRadius, s.borderTopRightRadius, s.borderBottomLeftRadius, s.borderBottomRightRadius]; });
  assert.deepEqual(radii, ['24px', '24px', '24px', '24px']);
  assert.equal(await page.locator('.sheet-card .grab').isVisible(), false);
}));

test('wide: toast sits near the bottom', () => withApp(WIDE, async (page) => {
  const b = await page.locator('#toast').evaluate((el) => parseFloat(getComputedStyle(el).bottom));
  assert.ok(b <= 32, 'bottom ' + b);
}));

// ---------- Task 2: columns ----------
import { cardSig } from './helpers.mjs';
const colsOf = (page, tab, sel) => page.evaluate(([tab, sel, src]) => {
  const sig = new Function('return ' + src)(); ui.tab = tab; render();
  return [...document.querySelectorAll(sel + ' > .pcol')].map((c) => [...c.children].map(sig));
}, [tab, sel, cardSig.toString()]);

test('wide: spending has 3 columns with the listed cards', () => withApp(WIDE, async (page) => {
  await seedTypicalWeek(page);
  assert.deepEqual(await colsOf(page, 'spending', '.cols.n3'), [['Spent this week', 'budgetCard'], ['ringCard', 'storesCard', 'rcptCard', 'flowCard'], ['This week', 'dailyCard', 'calCard', 'subsCard']]);
}));

test('wide: home, savings, debts and accounts columns', () => withApp(WIDE, async (page) => {
  await seedTypicalWeek(page);
  assert.deepEqual(await colsOf(page, 'home', '.cols.n2'), [["This Friday's deposit", 'div.qa', 'div.tiles', 'Coming up'], ['Wells Fargo accounts', 'Savings progress']]);
  assert.deepEqual(await colsOf(page, 'savings', '.cols.n2'), [['div.card.debt', 'div.card.debt'], ['Saved per week', 'Friday history']]);
  const d = await colsOf(page, 'debts', '.cols.n2');
  assert.deepEqual(d[0], ['Total owed', 'div.chips', 'button.btn-block']);
  assert.deepEqual(d[1], ['h2.:Credit cards', 'div.dgroup', 'h2.:Loans', 'div.dgroup', 'h2.:Monthly bills', 'div.dgroup', 'affirm']);
  // Ruling: debt cards sit 2 per row only when each gets at least 320px; narrower ones are unreadable.
  assert.equal(await page.locator('.dgroup').first().evaluate((el) => getComputedStyle(el).display), 'grid');
  for (const w of await page.locator('.dgroup .card').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().width))) assert.ok(w >= 320, 'debt card ' + w);
  const a = await colsOf(page, 'accounts', '.cols.n2');
  assert.deepEqual(a, [['div.card', 'div.card', 'div.card'], ['div.card', 'Backup']]);
  const tops = await page.locator('.acct-grid .acard').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
  assert.equal(new Set(tops).size, 1);
  assert.ok(await page.evaluate(() => document.querySelector('.acct-grid').getBoundingClientRect().bottom <= document.querySelector('.cols.n2').getBoundingClientRect().top));
}));

test('wide: typical week fits', () => withApp(WIDE, async (page) => {
  await seedTypicalWeek(page);
  for (const t of ['home', 'debts', 'savings', 'spending', 'accounts']) {
    const r = await page.evaluate((t) => { ui.tab = t; render(); const se = document.scrollingElement; return { page: se.scrollHeight - innerHeight, cols: [...document.querySelectorAll('.pcol')].map((c) => c.scrollHeight - c.clientHeight) }; }, t);
    assert.ok(r.page <= 1, t + ' page overflows by ' + r.page);
    // Ruling: Spending's cards are taller than 900px in every arrangement, so its columns scroll on their own; the page still doesn't.
    if (t !== 'spending') r.cols.forEach((o, i) => assert.ok(o <= 1, t + ' col' + (i + 1) + ' overflows by ' + o));
  }
}));

test('wide: busy week scrolls inside the column', () => withApp(WIDE, async (page) => {
  await seedTypicalWeek(page, { purchases: 20, debts: 8 });
  const r = await page.evaluate(() => { ui.tab = 'spending'; render(); const c = document.querySelectorAll('.cols.n3 > .pcol')[2]; return { page: document.scrollingElement.scrollHeight - innerHeight, col: c.scrollHeight - c.clientHeight, ov: getComputedStyle(c).overflowY }; });
  assert.ok(r.page <= 1, 'page ' + r.page); assert.ok(r.col > 0); assert.equal(r.ov, 'auto');
}));

for (const width of [1024, 1280]) test(`wide: no horizontal overflow at ${width}`, () => withApp({ width, height: 800 }, async (page) => {
  await seedTypicalWeek(page);
  for (const t of ['home', 'debts', 'savings', 'spending', 'accounts']) {
    const r = await page.evaluate((t) => { ui.tab = t; render();
      const bad = [...document.querySelectorAll('.pcol > .card, .pcol > div')].filter((el) => { const c = el.parentElement.getBoundingClientRect(), b = el.getBoundingClientRect(); return b.left < c.left - 1 || b.right > c.right + 1; }).length;
      return { sx: document.scrollingElement.scrollWidth - innerWidth, bad }; }, t);
    assert.ok(r.sx <= 0, t + ' scrolls sideways by ' + r.sx); assert.equal(r.bad, 0, t + ' has cards wider than their column');
  }
}));

test('wide: ring arrows keep the card in its column', () => withApp(WIDE, async (page) => {
  await seedTypicalWeek(page);
  await page.evaluate(() => { ui.tab = 'spending'; render(); });
  await page.click('#ringCard [data-act="ring-range"][data-id="month"]');
  assert.ok(await page.evaluate(() => document.querySelectorAll('.cols.n3 > .pcol')[1].contains(document.getElementById('ringCard'))));
}));

test('resize: crossing 1024 with Log spending open keeps the sheet and the typed amount', () => withApp(WIDE, async (page) => {
  await page.evaluate(() => actions['add-exp']());
  await page.fill('#eAmt', '15');
  await page.setViewportSize({ width: 800, height: 900 });
  await page.waitForTimeout(200);
  assert.ok(await page.evaluate(() => sheetOpen()));
  assert.equal(await page.inputValue('#eAmt'), '15');
  await page.evaluate(() => { ui.tab = 'spending'; document.activeElement.blur(); });
  await page.waitForTimeout(200);
  assert.equal(await page.locator('.cols').count(), 0);
}));

// ---------- Task 3: receipts ----------
import { makeImageDataUrl } from './helpers.mjs';
async function sixReceipts(page) {
  const full = await makeImageDataUrl(page, 600, 1200);
  await page.evaluate(async (f) => {
    const ws = weekStart();
    for (let i = 0; i < 6; i++) { await idb.put('g' + i, f); state.spending.push({ id: 'g' + i, amount: 10 + i, cat: 'Groceries', note: 'Kroger', date: iso(addDays(ws, i % 3)), rid: 'g' + i }); }
    saveQuiet(); ui.tab = 'spending'; render();
  }, full);
  await page.click('#rcptCard [data-act="rcpt-folder"][data-id="Groceries"]');
  await page.waitForTimeout(300);
}

test('wide: folder window is 760px and shows ≥ 4 previews per row', () => withApp(WIDE, async (page) => {
  await sixReceipts(page);
  const c = await box(page, '.sheet-card');
  assert.ok(Math.abs(c.w - 760) <= 2, 'width ' + c.w);
  const tops = await page.locator('#sheetBody .rthumb').evaluateAll((els) => els.slice(0, 4).map((e) => Math.round(e.getBoundingClientRect().top)));
  assert.equal(new Set(tops).size, 1);
}));

test('wide: viewer covers the sidebar', () => withApp(WIDE, async (page) => {
  await sixReceipts(page);
  await page.click('#sheetBody .rthumb');
  await page.waitForSelector('.zoom img');
  assert.ok(await page.evaluate(() => !!document.elementFromPoint(100, 450).closest('.zoom')));
}));

test('phone: folder sheet unchanged', () => withApp({}, async (page) => {
  await sixReceipts(page);
  assert.equal(await page.locator('.sheet-card').evaluate((el) => el.classList.contains('wide')), false);
  assert.equal(await page.locator('.rgrid').evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length), 3);
}));

// ---------- final review ----------
test('resize while typing: widening with the deposit focused shows columns at once and keeps focus and text', () => withApp({ width: 900, height: 900 }, async (page) => {
  await page.click('#deposit'); await page.keyboard.type('1850');
  await page.setViewportSize({ width: 1440, height: 900 }); await page.waitForTimeout(150);
  assert.equal(await page.locator('.cols').count(), 1);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'deposit');
  assert.equal(await page.inputValue('#deposit'), '1850');
}));

test('resize while typing: narrowing with an account balance focused drops the columns at once', () => withApp(WIDE, async (page) => {
  await page.evaluate(() => { ui.tab = 'accounts'; render(); });
  await page.click('.acct-input >> nth=1'); await page.keyboard.type('12');
  await page.setViewportSize({ width: 900, height: 900 }); await page.waitForTimeout(150);
  assert.equal(await page.locator('.cols').count(), 0);
  // Re-rendering counts as leaving the field: the balance is saved and shown formatted, as on blur.
  assert.equal(await page.evaluate(() => state.accounts[1].balance), 12);
  assert.equal(await page.evaluate(() => document.activeElement.value), '12.00');
  assert.equal(await page.evaluate(() => document.activeElement.classList.contains('acct-input') && document.activeElement.dataset.id), await page.evaluate(() => state.accounts[1].id));
}));

test('resize while typing: the first click after widening still logs the week', () => withApp({ width: 900, height: 900 }, async (page) => {
  const before = await page.evaluate(() => state.weeks.length);
  await page.click('#deposit'); await page.keyboard.type('1850');
  await page.setViewportSize({ width: 1440, height: 900 }); await page.waitForTimeout(150);
  const b = await page.locator('[data-act="log-week"]').boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.waitForTimeout(120); await page.mouse.up();
  await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() => state.weeks.length), before + 1);
}));

test('wide: home fits with three debts coming up', () => withApp(WIDE, async (page) => {
  await seedTypicalWeek(page);
  const r = await page.evaluate(() => { state.debts.forEach((d, i) => { d.dueDay = Math.min(28, today().getDate() + 2 + i * 3); }); state.accounts.forEach((a) => { a.balance = 1000; }); saveQuiet(); ui.tab = 'home'; render();
    return { page: document.scrollingElement.scrollHeight - innerHeight, cols: [...document.querySelectorAll('.cols.n2 > .pcol')].map((c) => c.scrollHeight - c.clientHeight) }; });
  assert.ok(r.page <= 1, 'page overflows by ' + r.page);
  r.cols.forEach((o, i) => assert.ok(o <= 1, 'col' + (i + 1) + ' overflows by ' + o));
}));
