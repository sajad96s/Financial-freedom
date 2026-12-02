import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withApp } from './helpers.mjs';

async function seed(page, rows) {
  await page.evaluate((rows) => {
    rows.forEach(([rid, rbytes], i) => state.spending.push({ id: 's' + i, amount: 1, cat: 'Other', note: '', date: iso(today()), ...(rid ? { rid } : {}), ...(rbytes != null ? { rbytes } : {}) }));
    saveQuiet(); ui.tab = 'accounts'; render();
  }, rows);
}
const line = (page) => page.locator('#rcptStorage');

test('storage: rbytes 100000 and 300000 plus one rid without rbytes → count 3, bytes 600000', () => withApp({}, async (page) => {
  await seed(page, [['a', 100000], ['b', 300000], ['c', null], [null, null]]);
  const r = await page.evaluate(() => receiptStorage());
  assert.equal(r.count, 3); assert.equal(r.bytes, 600000);
}));

test('storage: no rbytes anywhere → 300000 each', () => withApp({}, async (page) => {
  await seed(page, [['a', null], ['b', null]]);
  assert.equal((await page.evaluate(() => receiptStorage())).bytes, 600000);
}));

test('storage line: text "Receipt photos: 3, about 1 MB of the free 1 GB"', () => withApp({}, async (page) => {
  await seed(page, [['a', 100000], ['b', 300000], ['c', null]]);
  assert.equal((await line(page).innerText()).trim(), 'Receipt photos: 3, about 1 MB of the free 1 GB');
  assert.equal(await line(page).evaluate((el) => el.classList.contains('yellow')), false);
}));

test('storage line: bytes at 0.8 GB → yellow class and the warning sentence', () => withApp({}, async (page) => {
  await seed(page, [['a', 858993460]]);
  const t = await line(page).innerText();
  assert.match(t, /^Receipt photos: 1, about 819 MB of the free 1 GB/);
  assert.match(t, /Storage is getting full\. Ask Claude to shrink older photos\./);
  assert.ok(await line(page).evaluate((el) => el.classList.contains('yellow')));
}));

test('storage line: absent with no receipts', () => withApp({}, async (page) => {
  await seed(page, [[null, null]]);
  assert.equal(await line(page).count(), 0);
}));
