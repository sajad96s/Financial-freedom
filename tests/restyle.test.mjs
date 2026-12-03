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
