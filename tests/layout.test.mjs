import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withApp, cardOrder, seedTypicalWeek } from './helpers.mjs';

const WIDE = { width: 1440, height: 900 };
const box = (page, sel) => page.locator(sel).first().evaluate((el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, r: r.right, b: r.bottom }; });

test('phone: card order per tab is unchanged', () => withApp({}, async (page) => {
  await seedTypicalWeek(page);
  assert.deepEqual(await cardOrder(page, 'home'), ["This Friday's deposit", 'div.qa', 'div.tiles', 'Wells Fargo accounts', 'Savings progress', 'Coming up']);
  assert.deepEqual(await cardOrder(page, 'debts'), ['Total owed', 'div.chips', 'h2.:Credit cards', 'div.card.debt', 'h2.:Loans', 'div.card.debt', 'h2.:Monthly bills', 'div.card.debt', 'button.btn-block']);
  assert.deepEqual(await cardOrder(page, 'spending'), ['Spent this week', 'ringCard', 'rcptCard', 'budgetCard', 'calCard', 'flowCard', 'subsCard', 'This week']);
  assert.deepEqual(await cardOrder(page, 'accounts'), ['Total across Wells Fargo', 'div.acct-grid', 'div.card', 'Backup']);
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
