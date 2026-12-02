import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withApp, makeImageDataUrl, longEdge, idbKeys, cloudKeys, queue } from './helpers.mjs';

const waitQueueEmpty = (page) => page.waitForFunction(() => JSON.parse(localStorage.getItem('ff-uploads') || '[]').length === 0 && !uploading);

test('preview: 1100x2600 photo → long edge ≤ 320 and length < 40000', () => withApp({}, async (page) => {
  const full = await makeImageDataUrl(page, 1100, 2600);
  const t = await page.evaluate((f) => makePreview(f), full);
  assert.ok(t.startsWith('data:image/jpeg'));
  assert.ok((await longEdge(page, t)) <= 320);
  assert.ok(t.length < 40000, 'length ' + t.length);
}));

test('keepPhoto: stores full and preview in IDB, rbytes = full.length + preview.length, rid queued', () => withApp({ signedIn: false }, async (page) => {
  const full = await makeImageDataUrl(page, 800, 1600);
  const r = await page.evaluate(async (f) => { const r = await keepPhoto(f); return { ...r, t: (await idb.get('t:' + r.rid)).length, f: (await idb.get(r.rid)).length }; }, full);
  assert.equal(r.f, full.length);
  assert.equal(r.rbytes, full.length + r.t);
  assert.deepEqual(await queue(page), [r.rid]);
  assert.deepEqual((await idbKeys(page)).sort(), [r.rid, 't:' + r.rid].sort());
}));

test('upload: writes receipts/rid and thumbs/rid to the cloud fake, queue empties', () => withApp({}, async (page) => {
  const full = await makeImageDataUrl(page, 800, 1600);
  const rid = await page.evaluate(async (f) => (await keepPhoto(f)).rid, full);
  await waitQueueEmpty(page);
  assert.deepEqual(await cloudKeys(page), ['receipts/' + rid, 'thumbs/' + rid]);
}));

test('upload: deny-thumbs → receipts/rid written, thumbs/rid absent, queue empties', () => withApp({ cloud: 'deny-thumbs' }, async (page) => {
  const full = await makeImageDataUrl(page, 800, 1600);
  const rid = await page.evaluate(async (f) => (await keepPhoto(f)).rid, full);
  await waitQueueEmpty(page);
  assert.deepEqual(await cloudKeys(page), ['receipts/' + rid]);
  assert.deepEqual(await queue(page), []);
}));

test('loadThumb: purchase with rid, only receipts/rid in cloud → returns a preview, writes thumbs/rid, sets rbytes', () => withApp({}, async (page) => {
  const full = await makeImageDataUrl(page, 800, 1600);
  const r = await page.evaluate(async (f) => {
    window.__FF_TEST__.cloud.m.set('receipts/old', f);
    state.spending.push({ id: 'p1', amount: 5, cat: 'Groceries', note: 'Kroger', date: iso(today()), rid: 'old' });
    const t = await loadThumb('old');
    return { t: t && t.length, cloud: window.__FF_TEST__.cloud.m.get('thumbs/old'), rbytes: state.spending.find((e) => e.id === 'p1').rbytes };
  }, full);
  assert.ok(r.t > 0 && r.t < 40000);
  assert.equal(r.cloud && r.cloud.length, r.t);
  assert.equal(r.rbytes, full.length + r.t);
}));

test('forgetReceipt: removes receipts/rid, thumbs/rid and both IDB keys', () => withApp({}, async (page) => {
  const full = await makeImageDataUrl(page, 800, 1600);
  const rid = await page.evaluate(async (f) => (await keepPhoto(f)).rid, full);
  await waitQueueEmpty(page);
  await page.evaluate((rid) => forgetReceipt(rid), rid);
  await page.waitForFunction(() => window.__FF_TEST__.cloud.m.size === 0);
  await page.waitForTimeout(100);
  assert.deepEqual(await idbKeys(page), []);
}));

test('smoke: scan with the reader blocked still saves the purchase with its photo', { timeout: 60000 }, () => withApp({}, async (page) => {
  const { makeImageFile } = await import('./helpers.mjs');
  await page.setInputFiles('#libFile', await makeImageFile(page, 600, 900));
  await page.waitForSelector('#rAmt', { timeout: 40000 });
  await page.fill('#rAmt', '12.34');
  await page.click('[data-act="save-receipt"]');
  await page.waitForFunction(() => state.spending.some((e) => e.amount === 12.34 && e.rid && e.rbytes > 0));
}));
