import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withApp, makeImageFile, makeImageDataUrl, idbKeys } from './helpers.mjs';

const settle = (page) => page.waitForFunction(() => JSON.parse(localStorage.getItem('ff-uploads') || '[]').length === 0 && !uploading);
async function withExisting(page) {
  const full = await makeImageDataUrl(page, 600, 1200);
  await page.evaluate(async (f) => { const r = await keepPhoto(f); state.spending.push({ id: 'p1', amount: 9, cat: 'Groceries', note: 'Kroger', date: iso(today()), ...r }); saveQuiet(); }, full);
  await settle(page);
  return page.evaluate(() => state.spending[0].rid);
}

test('I1: double-tapping Save with a photo adds one purchase', () => withApp({}, async (page) => {
  await page.evaluate(() => actions['add-exp']());
  await page.click('#photoSlot [data-act="photo-pick"]');
  await page.setInputFiles('#photoFile', await makeImageFile(page, 600, 900));
  await page.waitForSelector('#photoSlot img.rcpt');
  await page.fill('#eAmt', '15');
  await page.evaluate(() => { const b = document.querySelector('[data-act="save-exp"]'); b.click(); b.click(); });
  await page.waitForFunction(() => state.spending.length > 0); await page.waitForTimeout(600);
  assert.equal(await page.evaluate(() => state.spending.length), 1);
  assert.equal((await idbKeys(page)).length, 2);
}));

test('I1: double-tapping Save changes on a replaced photo leaves no orphan', () => withApp({}, async (page) => {
  await withExisting(page);
  await page.evaluate(() => actions['open-exp']('p1')); await page.waitForSelector('#photoSlot img.rcpt');
  await page.click('#photoSlot [data-act="photo-pick"]');
  await page.setInputFiles('#photoFile', await makeImageFile(page, 500, 700));
  await page.waitForFunction(() => pendingPhoto.mode === 'new');
  await page.evaluate(() => { const b = document.querySelector('[data-act="update-exp"]'); b.click(); b.click(); });
  await page.waitForTimeout(800);
  const rid = await page.evaluate(() => state.spending[0].rid);
  assert.deepEqual((await idbKeys(page)).sort(), [rid, 't:' + rid].sort());
}));

test('I2: a sync merge during Save still puts the new photo on the purchase', () => withApp({}, async (page) => {
  const old = await withExisting(page);
  await page.evaluate(() => { const orig = keepPhoto; keepPhoto = async (f) => { const r = await orig(f); state = normalize(clone(state)); return r; }; });
  await page.evaluate(() => actions['open-exp']('p1')); await page.waitForSelector('#photoSlot img.rcpt');
  await page.click('#photoSlot [data-act="photo-pick"]');
  await page.setInputFiles('#photoFile', await makeImageFile(page, 500, 700));
  await page.waitForFunction(() => pendingPhoto.mode === 'new');
  await page.fill('#xAmt', '11');
  await page.click('[data-act="update-exp"]');
  await page.waitForFunction(() => !sheetOpen());
  const e = await page.evaluate(() => JSON.parse(JSON.stringify(state.spending[0])));
  assert.notEqual(e.rid, old); assert.equal(e.amount, 11);
  assert.ok((await idbKeys(page)).includes(e.rid));
}));

test('I3: a folder opened before sync is ready waits and uses the cloud preview', () => withApp({ signedIn: false }, async (page) => {
  const full = await makeImageDataUrl(page, 600, 1200);
  const r = await page.evaluate(async (f) => {
    const m = window.__FF_TEST__.cloud.m; m.set('receipts/x', f); m.set('thumbs/x', 'data:image/jpeg;base64,CLOUDTHUMB');
    state.spending.push({ id: 'p', amount: 1, cat: 'Kids', note: '', date: iso(today()), rid: 'x', rbytes: 5 });
    let done; sync.cfg = { email: 't@x' }; sync.ref = null; sync.ready = new Promise((r) => (done = r));
    setTimeout(() => { sync.ref = {}; done(); }, 200);
    const t = await loadThumb('x');
    return { t, full: !!imgCache.x };
  }, full);
  assert.equal(r.t, 'data:image/jpeg;base64,CLOUDTHUMB');
  assert.equal(r.full, false);
}));

test('I4: filling in rbytes in the background is not stamped as an edit', () => withApp({}, async (page) => {
  const full = await makeImageDataUrl(page, 600, 1200);
  const r = await page.evaluate(async (f) => {
    window.__FF_TEST__.cloud.m.set('receipts/old', f);
    state.spending.push({ id: 'p1', amount: 5, cat: 'Groceries', note: 'K', date: iso(today()), rid: 'old', _u: 1000 }); saveQuiet();
    await loadThumb('old'); save();
    const e = state.spending[0]; return { rbytes: e.rbytes, u: e._u };
  }, full);
  assert.ok(r.rbytes > 0); assert.equal(r.u, 1000);
}));

test('M1: the three Spending buttons fit inside the card at 320px', () => withApp({ width: 320, height: 640 }, async (page) => {
  await page.evaluate(() => { ui.tab = 'spending'; render(); });
  const over = await page.evaluate(() => [...document.querySelectorAll('.grid3 button')].some((b) => b.scrollWidth > b.clientWidth + 1 || b.getBoundingClientRect().right > b.closest('.card').getBoundingClientRect().right));
  assert.equal(over, false);
}));

test('M2: one small receipt shows "about 1 MB", not 0', () => withApp({}, async (page) => {
  await page.evaluate(() => { state.spending.push({ id: 'a', amount: 1, cat: 'Other', note: '', date: iso(today()), rid: 'a', rbytes: 300000 }); saveQuiet(); ui.tab = 'accounts'; render(); });
  assert.equal((await page.locator('#rcptStorage').innerText()).trim(), 'Receipt photos: 1, about 1 MB of the free 1 GB');
}));

test('I1: double-tapping "Save purchase" after Add photo adds one purchase', () => withApp({}, async (page) => {
  await page.evaluate(() => { ui.tab = 'spending'; render(); });
  await page.click('[data-act="photo-only"]');
  await page.setInputFiles('#photoFile', await makeImageFile(page, 600, 900));
  await page.waitForSelector('#rAmt');
  await page.fill('#rAmt', '7.25');
  await page.evaluate(() => { const b = document.querySelector('[data-act="save-receipt"]'); b.click(); b.click(); });
  await page.waitForFunction(() => state.spending.length > 0); await page.waitForTimeout(600);
  assert.equal(await page.evaluate(() => state.spending.length), 1);
}));
