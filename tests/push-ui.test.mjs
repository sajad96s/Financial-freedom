import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { openApp } from './helpers.mjs';

const LINES = {
  unsupported: 'Open Financial Freedom from your Home Screen to get reminders (iPhone, iOS 16.4 or later).',
  signedout: 'Sign in to turn on reminders.',
  off: 'A heads-up at 9 a.m. when a bill is due in the next 3 days.',
  on: 'On for this phone.',
  blocked: 'Notifications are blocked. Turn them on in iPhone Settings > Notifications > Financial Freedom.',
  saveFailed: 'Could not save. Check the Firestore rules are published.',
};
const T = { timeout: 60000 };

async function withAccounts(opts, fn) {
  const { browser, page } = await openApp(opts);
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  try {
    await page.evaluate(async () => { ui.tab = 'accounts'; render(); await renderPush(); });
    await fn(page);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
}
const card = (page) => page.evaluate(() => ({ line: document.querySelector('#pushLine').textContent, btn: document.querySelector('#pushBtn').textContent, hidden: !document.querySelector('#pushBtn').checkVisibility() }));
const toggle = (page) => page.evaluate(() => pushToggle());
const calls = (page) => page.evaluate(() => window.__FF_TEST__.push.calls);
const saved = (page) => page.evaluate(() => [...window.__FF_TEST__.push.saved.entries()]);
const SUB = { endpoint: 'https://push.example/abc', keys: { p256dh: 'p', auth: 'a' } };

test('card: unsupported', T, () => withAccounts({ push: { supported: false } }, async (page) => {
  const c = await card(page); assert.equal(c.line, LINES.unsupported); assert.equal(c.hidden, true);
}));
test('card: signed out', T, () => withAccounts({ signedIn: false, push: {} }, async (page) => {
  const c = await card(page); assert.equal(c.line, LINES.signedout); assert.equal(c.hidden, true);
}));
test('card: blocked', T, () => withAccounts({ push: { permission: 'denied' } }, async (page) => {
  const c = await card(page); assert.equal(c.line, LINES.blocked); assert.equal(c.hidden, true);
}));
test('card: off', T, () => withAccounts({ push: {} }, async (page) => {
  const c = await card(page); assert.equal(c.line, LINES.off); assert.equal(c.btn, 'Turn on'); assert.equal(c.hidden, false);
}));
test('card: on', T, () => withAccounts({ push: { permission: 'granted', sub: SUB } }, async (page) => {
  const c = await card(page); assert.equal(c.line, LINES.on); assert.equal(c.btn, 'Turn off'); assert.equal(c.hidden, false);
}));

test('card sits right under the sharing card', T, () => withAccounts({ push: {} }, async (page) => {
  const r = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('#view .card')];
    const i = cards.findIndex((c) => c.querySelector('#syncLine'));
    const n = cards[i + 1];
    return { has: !!n.querySelector('#pushLine'), text: n.textContent };
  });
  assert.ok(r.has); assert.ok(r.text.includes('Bill reminders'));
}));

test('turn on: saves doc keyed by sha256(endpoint)', T, () => withAccounts({ push: {} }, async (page) => {
  await toggle(page);
  const c = await calls(page); assert.ok(c.includes('request') && c.includes('subscribe'));
  assert.equal(c[0], 'request'); // asked inside the tap, before anything else
  const docs = await saved(page);
  assert.equal(docs.length, 1);
  assert.match(docs[0][0], /^[0-9a-f]{64}$/);
  assert.equal(docs[0][0], createHash('sha256').update('https://push.example/abc').digest('hex'));
  assert.deepEqual({ ...docs[0][1], createdAt: undefined }, { endpoint: 'https://push.example/abc', keys: { p256dh: 'p', auth: 'a' }, by: 'test@example.com', createdAt: undefined });
  assert.ok('createdAt' in docs[0][1]);
  assert.equal((await card(page)).line, LINES.on);
}));

test('turn on denied: blocked, nothing saved', T, () => withAccounts({ push: { grant: 'denied' } }, async (page) => {
  await toggle(page);
  assert.equal((await card(page)).line, LINES.blocked);
  assert.equal((await saved(page)).length, 0);
}));

test('save fails: says so and unsubscribes', T, () => withAccounts({ push: { failSave: true } }, async (page) => {
  await toggle(page);
  assert.equal((await card(page)).line, LINES.saveFailed);
  assert.ok((await calls(page)).includes('unsubscribe'));
}));

test('double tap subscribes once', T, () => withAccounts({ push: {} }, async (page) => {
  await page.evaluate(() => { pushToggle(); pushToggle(); });
  await page.waitForFunction(() => window.__FF_TEST__.push.saved.size === 1);
  assert.equal((await calls(page)).filter((c) => c === 'subscribe').length, 1);
}));

test('turn off: removes doc, unsubscribes', T, () => withAccounts({ push: {} }, async (page) => {
  await toggle(page);
  const [[id]] = await saved(page);
  await toggle(page);
  assert.deepEqual(await page.evaluate(() => window.__FF_TEST__.push.removed), [id]);
  assert.ok((await calls(page)).includes('unsubscribe'));
  assert.equal((await card(page)).line, LINES.off);
}));

test('sign out cleans up even offline', T, () => withAccounts({ push: { failRemove: true } }, async (page) => {
  await toggle(page);
  await page.evaluate(async () => { window.confirm = () => true; await actions['sync-signout'](); });
  assert.ok((await calls(page)).includes('unsubscribe'));
  assert.equal(await page.evaluate(() => sync.cfg), null);
}));

test('sign out completes when the push API never settles', T, () => withAccounts({ push: { permission: 'granted', sub: SUB } }, async (page) => {
  await page.evaluate(async () => {
    window.__FF_TEST__.push.getSub = () => new Promise(() => {});
    window.confirm = () => true; await actions['sync-signout']();
  });
  assert.equal(await page.evaluate(() => sync.cfg), null);
}));

test('sign out unsubscribes even when the delete never settles', T, () => withAccounts({ push: { permission: 'granted', sub: SUB } }, async (page) => {
  await page.evaluate(async () => {
    window.__FF_TEST__.push.remove = () => new Promise(() => {});
    window.confirm = () => true; await actions['sync-signout']();
  });
  assert.ok((await calls(page)).includes('unsubscribe'));
  assert.equal(await page.evaluate(() => sync.cfg), null);
}));

test('sign out unsubscribes even when the delete throws synchronously', T, () => withAccounts({ push: { permission: 'granted', sub: SUB } }, async (page) => {
  await page.evaluate(async () => {
    window.__FF_TEST__.push.remove = () => { throw new Error('no fs'); };
    window.confirm = () => true; await actions['sync-signout']();
  });
  assert.ok((await calls(page)).includes('unsubscribe'));
  assert.equal(await page.evaluate(() => sync.cfg), null);
}));

test('sign out completes on file:// with the real push API', T, async () => {
  const { browser, page } = await openApp();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  try {
    await page.evaluate(async () => { window.confirm = () => true; await actions['sync-signout'](); });
    assert.equal(await page.evaluate(() => sync.cfg), null); assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('render() draws the card text synchronously from the cache', T, () => withAccounts({ push: {} }, async (page) => {
  const r = await page.evaluate(() => { render(); return document.querySelector('#pushLine').textContent; });
  assert.equal(r, LINES.off);
  const on = await page.evaluate(async () => { await pushToggle(); render(); return document.querySelector('#pushLine').textContent; });
  assert.equal(on, LINES.on);
}));

test('refresh on start re-saves a granted subscription', T, () => withAccounts({ push: { permission: 'granted', sub: SUB } }, async (page) => {
  await page.evaluate(() => pushRefresh());
  assert.equal((await saved(page)).length, 1);
}));

test('no service worker on file://', T, async () => {
  const { browser, page } = await openApp();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  try {
    // getRegistrations throws on file://: no worker can exist
    const n = await page.evaluate(async () => { try { return navigator.serviceWorker ? (await navigator.serviceWorker.getRegistrations()).length : 0; } catch (e) { return 0; } });
    assert.equal(n, 0); assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

function loadSw({ clients = [] } = {}) {
  const listeners = {}, shown = [], opened = [];
  const self = {
    addEventListener: (t, f) => { listeners[t] = f; },
    registration: { scope: 'https://x.github.io/Financial-freedom/', showNotification: (t, o) => { shown.push([t, o]); return Promise.resolve(); } },
    clients: { matchAll: () => Promise.resolve(clients), openWindow: (u) => { opened.push(u); return Promise.resolve(); } },
  };
  vm.runInNewContext(readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), { self, Promise, JSON });
  const fire = (type, ev) => { let p = Promise.resolve(); listeners[type]({ ...ev, waitUntil: (x) => { p = x; } }); return p; };
  return { shown, opened, fire };
}
test('sw: push shows the payload', async () => {
  const sw = loadSw();
  await sw.fire('push', { data: { json: () => ({ title: 'Bills', body: 'Rent due' }) } });
  assert.deepEqual(JSON.parse(JSON.stringify(sw.shown)), [['Bills', { body: 'Rent due', icon: 'icons/icon-192.png', tag: 'bills' }]]);
});
test('sw: no title uses the app name', async () => {
  const sw = loadSw();
  await sw.fire('push', { data: { json: () => ({ body: 'Rent due' }) } });
  assert.equal(sw.shown[0][0], 'Financial Freedom');
});
test('sw: bad payload uses fallback body', async () => {
  const sw = loadSw();
  await sw.fire('push', { data: { json: () => { throw new Error('bad'); } } });
  assert.equal(sw.shown[0][1].body, 'A bill is due soon.');
});
test('sw: click with no window opens ./', async () => {
  const sw = loadSw(); let closed = 0;
  await sw.fire('notificationclick', { notification: { close: () => { closed++; } } });
  assert.deepEqual(sw.opened, ['./']); assert.equal(closed, 1);
});

test('rules allow push in the app\'s shape', () => {
  const r = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
  for (const s of ['match /push/{pid}', "pid.matches('^[0-9a-f]{64}$')", "hasOnly(['endpoint', 'keys', 'by', 'createdAt'])", 'request.resource.data.by == request.auth.token.email'])
    assert.ok(r.includes(s), s);
  assert.ok(/match \/households\/family \{\s*allow read, write: if isFamily\(\);/.test(r));
  const block = r.slice(r.indexOf('match /push/{pid}'));
  assert.ok(block.slice(0, block.indexOf('match /receipts') > 0 ? block.indexOf('match /receipts') : 600).includes('isFamily()'));
});

test('setup doc has the public key', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const pub = html.match(/const VAPID_PUBLIC = '([^']+)'/)[1];
  const doc = readFileSync(new URL('../docs/push-setup.md', import.meta.url), 'utf8');
  assert.ok(doc.includes(pub));
  assert.ok(!doc.includes('PRIVATE KEY'));
  const tokens = (doc.match(/[A-Za-z0-9_-]{43}/g) || []).filter((t) => !pub.includes(t));
  assert.deepEqual(tokens, []);
});
