import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withApp, makeImageDataUrl } from './helpers.mjs';

// Seeds purchases dated relative to the app's own weekStart(); offsets are days from this week's Friday.
async function seed(page, rows) {
  await page.evaluate((rows) => {
    const ws = weekStart();
    for (const [id, cat, day, rid, amount] of rows) state.spending.push({ id, cat, amount: amount || 10, note: id, date: iso(addDays(ws, day)), ...(rid ? { rid } : {}) });
    saveQuiet(); ui.tab = 'spending'; render();
  }, rows);
}

test('period: week label is "Fri … – Thu …" and b - a = 7 days', () => withApp({}, async (page) => {
  const r = await page.evaluate(() => { const p = rcptPeriod('week', 0); return { label: p.label, days: Math.round((p.b - p.a) / 864e5), a: +p.a, ws: +weekStart(), exp: 'Fri ' + short(p.a) + ' – Thu ' + short(addDays(p.b, -1)) }; });
  assert.equal(r.days, 7); assert.equal(r.a, r.ws); assert.equal(r.label, r.exp); assert.match(r.label, /^Fri \w{3} \d+ – Thu \w{3} \d+$/);
}));

test('period: a Thursday purchase is in its own week, the next Friday starts the following week', () => withApp({}, async (page) => {
  const r = await page.evaluate(() => {
    const p = rcptPeriod('week', -1), thu = addDays(p.b, -1), fri = p.b;
    const inP = (d) => d >= p.a && d < p.b;
    return [inP(thu), inP(fri), thu.getDay(), fri.getDay()];
  });
  assert.deepEqual(r, [true, false, 4, 5]);
}));

test('period: month offset -1 from January → December of previous year', () => withApp({}, async (page) => {
  const r = await page.evaluate(() => { const p = rcptPeriod('month', -1, new Date(2027, 0, 15)); return [p.label, iso(p.a), iso(p.b)]; });
  assert.deepEqual(r, ['December 2026', '2026-12-01', '2027-01-01']);
}));

test('folders: 3 Groceries + 1 Gas with rid, 1 Groceries without → [{Groceries,3},{Gas,1}]', () => withApp({}, async (page) => {
  await seed(page, [['a', 'Gas', 0, 'r1'], ['b', 'Groceries', 1, 'r2'], ['c', 'Groceries', 2, 'r3'], ['d', 'Groceries', 0, 'r4'], ['e', 'Groceries', 1, null]]);
  const f = await page.evaluate(() => { const p = rcptPeriod('week', 0); return receiptFolders(p.a, p.b).map((x) => [x.cat, x.items.map((e) => e.id)]); });
  assert.deepEqual(f, [['Groceries', ['c', 'b', 'd']], ['Gas', ['a']]]);
}));

test('card: shows "Groceries · 3", › is disabled at offset 0, ‹ then shows the previous week label', () => withApp({}, async (page) => {
  await seed(page, [['b', 'Groceries', 0, 'r2'], ['c', 'Groceries', 0, 'r3'], ['d', 'Groceries', 0, 'r4']]);
  const card = page.locator('#rcptCard');
  assert.match(await card.innerText(), /Groceries · 3/);
  assert.ok(await card.locator('[data-act="rcpt-nav"][data-id="1"]').isDisabled());
  await card.locator('[data-act="rcpt-nav"][data-id="-1"]').click();
  const exp = await page.evaluate(() => rcptPeriod('week', -1).label);
  assert.match(await page.locator('#rcptCard').innerText(), new RegExp(exp));
  assert.match(await page.locator('#rcptCard').innerText(), /No receipt photos this week\./);
}));

test('card: month toggle shows "No receipt photos this month." for an empty month', () => withApp({}, async (page) => {
  await seed(page, []);
  assert.match(await page.locator('#rcptCard').innerText(), /No receipt photos this week\./);
  await page.click('#rcptCard [data-act="rcpt-range"][data-id="month"]');
  assert.match(await page.locator('#rcptCard').innerText(), /No receipt photos this month\./);
}));

async function seedWithPhotos(page) {
  const full = await makeImageDataUrl(page, 600, 1200);
  await page.evaluate(async (f) => { for (const r of ['r2', 'r3', 'r4']) { await idb.put(r, f); } }, full);
  await seed(page, [['b', 'Groceries', 0, 'r2', 11], ['c', 'Groceries', 2, 'r3', 12], ['d', 'Groceries', 1, 'r4', 13]]);
}

test('folder: tapping a tile opens a sheet with 3 tiles, newest first', () => withApp({}, async (page) => {
  await seedWithPhotos(page);
  await page.click('#rcptCard [data-act="rcpt-folder"][data-id="Groceries"]');
  const tiles = page.locator('#sheetBody .rthumb');
  assert.equal(await tiles.count(), 3);
  assert.deepEqual(await tiles.evaluateAll((els) => els.map((e) => e.dataset.id)), ['c', 'd', 'b']);
  await page.waitForSelector('#sheetBody .rthumb img');
}));

test('viewer: opens, Esc closes, focus returns to the tile', () => withApp({}, async (page) => {
  await seedWithPhotos(page);
  await page.click('#rcptCard [data-act="rcpt-folder"][data-id="Groceries"]');
  const tile = page.locator('#sheetBody .rthumb[data-id="d"]');
  await tile.focus(); await page.keyboard.press('Enter');
  await page.waitForSelector('.zoom img');
  assert.match(await page.locator('.zoom').innerText(), /\$13\.00/);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.zoom').count(), 0);
  assert.equal(await page.evaluate(() => document.activeElement.dataset.id), 'd');
  assert.ok(await page.evaluate(() => sheetOpen()));
}));

test('missing: purchase with rid and no photo anywhere → tile and viewer show the missing-photo copy', () => withApp({}, async (page) => {
  await seed(page, [['m', 'Kids', 0, 'gone']]);
  await page.click('#rcptCard [data-act="rcpt-folder"][data-id="Kids"]');
  await page.waitForSelector('#sheetBody .rthumb.missing');
  await page.click('#sheetBody .rthumb');
  await page.waitForSelector('.zoom .hint');
  assert.match(await page.locator('.zoom').innerText(), /isn't on this phone yet/);
  await page.click('.zoom [data-act="unzoom"]');
  assert.equal(await page.locator('.zoom').count(), 0);
}));
