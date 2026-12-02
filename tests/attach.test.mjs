import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withApp, makeImageFile, makeImageDataUrl, idbKeys, cloudKeys, queue } from './helpers.mjs';

const settle = (page) => page.waitForFunction(() => JSON.parse(localStorage.getItem('ff-uploads') || '[]').length === 0 && !uploading);
const purchase = (page, id) => page.evaluate((id) => JSON.parse(JSON.stringify(state.spending.find((e) => e.id === id) || null)), id);
const toSpending = (page) => page.evaluate(() => { ui.tab = 'spending'; render(); });

async function withExisting(page) { // purchase p1 with photo 'old', in IDB and in the cloud
  const full = await makeImageDataUrl(page, 600, 1200);
  await page.evaluate(async (f) => {
    const r = await keepPhoto(f); state.spending.push({ id: 'p1', amount: 9, cat: 'Groceries', note: 'Kroger', date: iso(today()), ...r }); saveQuiet();
  }, full);
  await settle(page);
  return (await purchase(page, 'p1')).rid;
}

test('add photo only: no OCR call, confirm form shows the photo, save → purchase has rid and rbytes', () => withApp({}, async (page) => {
  await toSpending(page);
  await page.click('[data-act="photo-only"]');
  await page.setInputFiles('#photoFile', await makeImageFile(page, 600, 900));
  await page.waitForSelector('#sheetBody img.rcpt');
  assert.match(await page.locator('#sheetBody').innerText(), /Type the details in below\./);
  await page.fill('#rAmt', '7.25');
  await page.click('[data-act="save-receipt"]');
  await page.waitForFunction(() => state.spending.some((e) => e.amount === 7.25 && e.rid && e.rbytes > 0));
  assert.equal(page.blocked.filter((u) => /tesseract/i.test(u)).length, 0);
}));

test('log spending + photo: saved purchase has rid, cloud has receipts/rid and thumbs/rid', () => withApp({}, async (page) => {
  await page.evaluate(() => actions['add-exp']());
  await page.click('#photoSlot [data-act="photo-pick"]');
  await page.setInputFiles('#photoFile', await makeImageFile(page, 600, 900));
  await page.waitForSelector('#photoSlot img.rcpt');
  await page.fill('#eAmt', '15');
  await page.click('[data-act="save-exp"]');
  await page.waitForFunction(() => state.spending.some((e) => e.amount === 15 && e.rid));
  await settle(page);
  const rid = await page.evaluate(() => state.spending.find((e) => e.amount === 15).rid);
  assert.deepEqual(await cloudKeys(page), ['receipts/' + rid, 'thumbs/' + rid]);
}));

async function openP1(page) { await page.evaluate(() => actions['open-exp']('p1')); await page.waitForSelector('#photoSlot img.rcpt'); }

test('replace: new rid on the purchase, old rid gone from IDB and cloud', () => withApp({}, async (page) => {
  const old = await withExisting(page);
  await openP1(page);
  await page.click('#photoSlot [data-act="photo-pick"]');
  await page.setInputFiles('#photoFile', await makeImageFile(page, 500, 700));
  await page.waitForFunction(() => document.querySelector('#photoSlot img.rcpt')?.src.startsWith('data:'));
  await page.click('[data-act="update-exp"]');
  await page.waitForFunction((old) => { const e = state.spending.find((x) => x.id === 'p1'); return e.rid && e.rid !== old; }, old);
  await settle(page);
  const rid = (await purchase(page, 'p1')).rid;
  await page.waitForFunction((old) => !window.__FF_TEST__.cloud.m.has('receipts/' + old), old);
  assert.deepEqual(await cloudKeys(page), ['receipts/' + rid, 'thumbs/' + rid]);
  assert.deepEqual((await idbKeys(page)).sort(), [rid, 't:' + rid].sort());
}));

test('remove: rid and rbytes deleted, photo gone', () => withApp({}, async (page) => {
  await withExisting(page);
  await openP1(page);
  await page.click('#photoSlot [data-act="photo-remove"]');
  assert.equal(await page.locator('#photoSlot img').count(), 0);
  await page.click('[data-act="update-exp"]');
  const e = await purchase(page, 'p1');
  assert.equal(e.rid, undefined); assert.equal(e.rbytes, undefined);
  await page.waitForFunction(() => window.__FF_TEST__.cloud.m.size === 0);
  await page.waitForTimeout(100);
  assert.deepEqual(await idbKeys(page), []);
}));

test('replace then cancel: rid unchanged, no new IDB keys, upload queue unchanged', () => withApp({}, async (page) => {
  const old = await withExisting(page);
  const before = (await idbKeys(page)).sort();
  await openP1(page);
  await page.click('#photoSlot [data-act="photo-pick"]');
  await page.setInputFiles('#photoFile', await makeImageFile(page, 500, 700));
  await page.waitForTimeout(300);
  await page.click('#sheetBody [data-act="close"]');
  assert.equal((await purchase(page, 'p1')).rid, old);
  assert.deepEqual((await idbKeys(page)).sort(), before);
  assert.deepEqual(await queue(page), []);
  assert.deepEqual(await cloudKeys(page), ['receipts/' + old, 'thumbs/' + old]);
}));

test('remove then cancel: photo still there', () => withApp({}, async (page) => {
  const old = await withExisting(page);
  await openP1(page);
  await page.click('#photoSlot [data-act="photo-remove"]');
  await page.click('#sheetBody [data-act="close"]');
  assert.equal((await purchase(page, 'p1')).rid, old);
  await openP1(page);
}));

test('category change: purchase moves from the Groceries folder to the Household folder on the card', () => withApp({}, async (page) => {
  await withExisting(page);
  await toSpending(page);
  assert.match(await page.locator('#rcptCard').innerText(), /Groceries · 1/);
  await openP1(page);
  await page.selectOption('#xCat', 'Household');
  await page.click('[data-act="update-exp"]');
  const t = await page.locator('#rcptCard').innerText();
  assert.match(t, /Household · 1/); assert.doesNotMatch(t, /Groceries/);
}));
