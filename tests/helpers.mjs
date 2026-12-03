// Test helpers: open index.html in Chromium with Firebase and Tesseract blocked,
// a fake cloud store installed through window.__FF_TEST__, and seeded data.
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const APP = pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'index.html')).href;

export async function openApp({ state = null, signedIn = true, cloud = 'ok', width = 375, height = 812, scale = 1, push = null } = {}) {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale });
  const blocked = [];
  await page.route(/gstatic\.com|jsdelivr\.net|unpkg\.com/, (r) => { blocked.push(r.request().url()); r.abort(); });
  await page.addInitScript(([state, cloud, push]) => {
    if (state) localStorage.setItem('financial-freedom-v1', JSON.stringify(state));
    const m = new Map();
    window.__FF_TEST__ = {
      cloud: {
        m,
        put(col, rid, data) {
          if (cloud === 'deny-thumbs' && col === 'thumbs') return Promise.reject({ code: 'permission-denied' });
          m.set(col + '/' + rid, data); return Promise.resolve();
        },
        get(col, rid) { const k = col + '/' + rid; return Promise.resolve(m.has(k) ? m.get(k) : null); },
        del(col, rid) { m.delete(col + '/' + rid); return Promise.resolve(); },
      },
    };
    if (push) { // fake Web Push: records calls and saved docs
      const o = { supported: true, permission: 'default', sub: null, failSave: false, failRemove: false, grant: 'granted', ...push };
      const f = { saved: new Map(), calls: [], removed: [], sub: o.sub, perm: o.permission };
      const rec = (n) => f.calls.push(n);
      Object.assign(f, {
        supported: () => o.supported,
        permission: () => f.perm,
        request: () => { rec('request'); f.perm = o.grant; return Promise.resolve(o.grant); },
        getSub: () => Promise.resolve(f.sub),
        subscribe: () => { rec('subscribe'); f.sub = { endpoint: 'https://push.example/abc', keys: { p256dh: 'p', auth: 'a' } }; return Promise.resolve(f.sub); },
        unsubscribe: () => { rec('unsubscribe'); f.sub = null; return Promise.resolve(); },
        save: (id, d) => { rec('save'); if (o.failSave) return Promise.reject(new Error('denied')); f.saved.set(id, { ...d, createdAt: 1 }); return Promise.resolve(); },
        remove: (id) => { rec('remove'); f.removed.push(id); if (o.failRemove) return Promise.reject(new Error('offline')); f.saved.delete(id); return Promise.resolve(); },
      });
      window.__FF_TEST__.push = f;
    }
  }, [state, cloud, push]);
  await page.goto(APP);
  await page.evaluate((signedIn) => {
    pushNow = async () => {}; // no real Firestore in tests
    if (signedIn) { sync.cfg = { email: 'test@example.com' }; sync.ref = {}; }
    else { sync.cfg = null; sync.ref = null; }
  }, signedIn);
  page.blocked = blocked;
  return { browser, page };
}

export async function withApp(opts, fn) { const { browser, page } = await openApp(opts); try { await fn(page); } finally { await browser.close(); } }

// A receipt-like JPEG data URL drawn on a canvas, with noise so it compresses like a photo.
export function makeImageDataUrl(page, w, h) {
  return page.evaluate(([w, h]) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d'); x.fillStyle = '#f4efe4'; x.fillRect(0, 0, w, h);
    const d = x.getImageData(0, 0, w, h); for (let i = 0; i < d.data.length; i += 4) { const n = (Math.random() - .5) * 30; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; } x.putImageData(d, 0, 0);
    x.fillStyle = '#111'; x.font = Math.round(w / 14) + 'px sans-serif'; x.fillText('KROGER  $42.10', w / 12, h / 3);
    return c.toDataURL('image/jpeg', 0.7);
  }, [w, h]);
}

// The same image as a PNG file buffer, for setInputFiles.
export async function makeImageFile(page, w, h) {
  const url = await page.evaluate(([w, h]) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = '#eee'; x.fillRect(0, 0, w, h); x.fillStyle = '#111'; x.fillText('RECEIPT', 10, 20); return c.toDataURL('image/png'); }, [w, h]);
  return { name: 'r.png', mimeType: 'image/png', buffer: Buffer.from(url.split(',')[1], 'base64') };
}

export const isoDay = (d) => d.toISOString().slice(0, 10);
export const longEdge = (page, url) => page.evaluate((u) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(Math.max(i.naturalWidth, i.naturalHeight)); i.src = u; }), url);
export const idbKeys = (page) => page.evaluate(() => new Promise((ok) => { const r = indexedDB.open('ff-receipts', 1); r.onsuccess = () => { const q = r.result.transaction('imgs').objectStore('imgs').getAllKeys(); q.onsuccess = () => { ok(q.result); r.result.close(); }; }; }));
export const cloudKeys = (page) => page.evaluate(() => [...window.__FF_TEST__.cloud.m.keys()].sort());
export const queue = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('ff-uploads') || '[]'));

// A typical week: 3 debts, 10 purchases (3 with photos), 3 subscriptions, 4 Fridays of history.
export async function seedTypicalWeek(page, { purchases = 10, debts = 3 } = {}) {
  await page.evaluate(([n, nd]) => {
    const kinds = [['Visa', 'card', 500, 900, 50], ['Car', 'loan', 8000, 12000, 300], ['Phone', 'bill', null, null, 80]];
    for (let i = 0; i < nd; i++) { const [name, kind, balance, start, payment] = kinds[i % 3]; state.debts.push({ id: 'd' + i, name: name + (i > 2 ? ' ' + i : ''), kind, balance, start, payment, freq: 'monthly', day: 3 + i * 3, history: [] }); }
    const ws = weekStart(), stores = ['Kroger', 'Shell', 'Chipotle', 'Target', 'Aldi', 'Walgreens', 'Costco'];
    for (let i = 0; i < n; i++) state.spending.push({ id: 'tw' + i, amount: 12 + i * 4.5, cat: CATS[i % CATS.length], note: stores[i % stores.length], date: iso(addDays(ws, i % 6)), ...(i < 3 ? { rid: 'twr' + i, rbytes: 250000 } : {}) });
    state.subs.push({ id: 's1', name: 'Netflix', amount: 15.49, day: 5 }, { id: 's2', name: 'Spotify', amount: 11.99, day: 12 }, { id: 's3', name: 'iCloud', amount: 2.99, day: 20 });
    for (let i = 1; i <= 4; i++) { const d = 1800 + i * 50; state.weeks.push({ week: iso(addDays(ws, -7 * i)), date: iso(addDays(ws, -7 * i)), deposit: d, bills: 430, family: 150, truck: 100, personal: d - 680 }); }
    saveQuiet();
  }, [purchases, debts]);
}

export function cardSig(el) {
  return el.id || (el.querySelector('.label') && el.querySelector('.label').textContent.trim()) || (el.tagName.toLowerCase() + '.' + [...el.classList].join('.') + (el.tagName === 'H2' ? ':' + el.textContent : ''));
}

// Card signatures in DOM order for a tab, flattening .cols/.pcol/.dgroup wrappers.
export function cardOrder(page, tab) {
  return page.evaluate(([tab, sigSrc]) => {
    const sig = new Function('return ' + sigSrc)();
    ui.tab = tab; render();
    const out = [], walk = (p) => { for (const el of p.children) { if (el.matches('.cols, .pcol, .dgroup')) walk(el); else out.push(sig(el)); } };
    walk(document.querySelector('#view'));
    return out;
  }, [tab, cardSig.toString()]);
}
