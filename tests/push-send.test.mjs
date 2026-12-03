import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run, firestoreDb, hideSecrets, describeError } from '../push/send.mjs';
import { buildMessage } from '../push/message.mjs';

const TZ = 'America/Los_Angeles';
const AT9 = new Date('2026-12-10T17:05:00Z'); // 9:05 a.m. Dec 10, Pacific
const AT3 = new Date('2026-12-10T11:00:00Z'); // 3:00 a.m. Pacific
const bill = (o) => ({ id: 'b', name: 'Car loan', kind: 'loan', payment: 412, freq: 'monthly', dueDay: 11, history: [], ...o });
const DUE = { debts: [bill()], subs: [] };

function fakeDb({ state = DUE, subs = [], lastSent = null } = {}) {
  const st = { state, subs: subs.map((s) => ({ ...s })), lastSent, deleted: [] };
  st.db = {
    getState: async () => st.state,
    listSubs: async () => st.subs.map((s) => ({ ...s })),
    deleteSub: async (id) => { st.deleted.push(id); },
    getLastSent: async () => st.lastSent,
    setLastSent: async (d) => { st.lastSent = d; },
  };
  return st;
}
const sub = (id) => ({ id, endpoint: 'https://push.example/secret/' + id, keys: { p256dh: 'p', auth: 'a' } });
function fakeSend(fail = {}) {
  const calls = [];
  const send = async (s, payload) => {
    calls.push({ endpoint: s.endpoint, payload });
    const id = s.endpoint.split('/').pop();
    if (fail[id]) { const e = new Error('failed ' + s.endpoint); e.statusCode = fail[id]; throw e; }
  };
  return { send, calls };
}

test('skips outside 9-10 a.m.', async () => {
  const st = fakeDb({ subs: [sub('a')] }), f = fakeSend();
  const r = await run({ db: st.db, send: f.send, now: new Date('2026-12-10T20:00:00Z'), tz: TZ, force: false });
  assert.equal(r.skipped, 'hour');
  assert.equal(f.calls.length, 0);
});

test('10 a.m. is accepted for a late run', async () => {
  const st = fakeDb({ subs: [sub('a')] }), f = fakeSend();
  const r = await run({ db: st.db, send: f.send, now: new Date('2026-12-10T18:30:00Z'), tz: TZ, force: false });
  assert.equal(r.sent, 1);
});

test('sends once a day', async () => {
  const st = fakeDb({ subs: [sub('a'), sub('b')] }), f = fakeSend();
  const r = await run({ db: st.db, send: f.send, now: AT9, tz: TZ, force: false });
  assert.equal(r.sent, 2);
  assert.equal(st.lastSent, '2026-12-10');
  const r2 = await run({ db: st.db, send: f.send, now: AT9, tz: TZ, force: false });
  assert.equal(r2.skipped, 'sent-today');
  assert.equal(f.calls.length, 2);
});

test('nothing due', async () => {
  const st = fakeDb({ state: { debts: [], subs: [] }, subs: [sub('a')] }), f = fakeSend();
  const r = await run({ db: st.db, send: f.send, now: AT9, tz: TZ, force: false });
  assert.equal(r.skipped, 'nothing-due');
  assert.equal(f.calls.length, 0);
  assert.equal(st.lastSent, '2026-12-10');
});

test('corrupt state', async () => {
  const st = fakeDb({ state: null, subs: [sub('a')] }), f = fakeSend();
  const r = await run({ db: st.db, send: f.send, now: AT9, tz: TZ, force: false });
  assert.equal(r.skipped, 'nothing-due');
});

test('404/410 removed, 500 counted', async () => {
  const st = fakeDb({ subs: [sub('A'), sub('B'), sub('C')] }), f = fakeSend({ B: 410, C: 500 });
  const r = await run({ db: st.db, send: f.send, now: AT9, tz: TZ, force: false });
  assert.equal(r.sent, 1);
  assert.equal(r.removed, 1);
  assert.equal(r.failed, 1);
  assert.deepEqual(st.deleted, ['B']);
  assert.equal(r.errors[0].host, 'push.example');
  assert.equal(r.errors[0].status, 500);
  assert.ok(!r.errors[0].reason.includes('/secret/'), r.errors[0].reason);
});

test('force ignores hour and lastSent and does not record', async () => {
  const st = fakeDb({ subs: [sub('a')], lastSent: '2026-12-10' }), f = fakeSend();
  const r = await run({ db: st.db, send: f.send, now: AT3, tz: TZ, force: true });
  assert.equal(r.sent, 1);
  assert.equal(st.lastSent, '2026-12-10');
  const st2 = fakeDb({ state: { debts: [] }, subs: [sub('a')] }), f2 = fakeSend();
  const r2 = await run({ db: st2.db, send: f2.send, now: AT3, tz: TZ, force: true });
  assert.equal(r2.sent, 1);
  assert.equal(st2.lastSent, null);
  assert.deepEqual(JSON.parse(f2.calls[0].payload), { title: 'Financial Freedom', body: 'Nothing due in the next 3 days.' });
});

test('payload equals buildMessage', async () => {
  const st = fakeDb({ subs: [sub('a')] }), f = fakeSend();
  await run({ db: st.db, send: f.send, now: AT9, tz: TZ, force: false });
  assert.deepEqual(JSON.parse(f.calls[0].payload), buildMessage(DUE, '2026-12-10'));
});

const FAKE_SA = JSON.stringify({ type: 'service_account', private_key: '-----BEGIN PRIVATE KEY-----\nDUMMYKEYLINEONE1234\nDUMMYKEYLINETWO5678\n-----END PRIVATE KEY-----\n', client_email: 'x@dummy.iam.gserviceaccount.com' });

test('describeError: shows the real message and the stage', () => {
  const e = new Error('Vapid subject is not a valid URL. x'); e.stage = 'checking the notification keys'; e.hint = 'Check the subject.';
  assert.equal(describeError(e, []), 'Reminder run failed (checking the notification keys): Vapid subject is not a valid URL. x\nCheck the subject.');
});

test('hideSecrets/describeError: never print a secret value, a line of one, or a value inside a JSON secret', () => {
  const e = new Error('bad value AAAA-secret-BBBB and DUMMYKEYLINETWO5678 and x@dummy.iam.gserviceaccount.com');
  const s = describeError(e, ['AAAA-secret-BBBB', FAKE_SA]);
  assert.ok(!s.includes('AAAA-secret-BBBB'), s);
  assert.ok(!s.includes('DUMMYKEYLINETWO5678'), s);
  assert.ok(!s.includes('x@dummy.iam.gserviceaccount.com'), s);
  assert.ok(s.includes('[hidden]'));
  assert.equal(hideSecrets('abc SECRETVALUE def', ['SECRETVALUE']), 'abc [hidden] def');
});

test('404 is removed like 410', async () => {
  const st = fakeDb({ subs: [sub('A'), sub('B')] }), f = fakeSend({ A: 404 });
  const r = await run({ db: st.db, send: f.send, now: AT9, tz: TZ, force: false });
  assert.deepEqual([r.sent, r.removed, r.failed], [1, 1, 0]);
  assert.deepEqual(st.deleted, ['A']);
});

function fakeFs({ state, getError, pushDocs = [], lastSent } = {}) {
  const paths = [], deleted = [];
  const snap = (data) => ({ exists: data !== undefined, get: (k) => (data ? data[k] : undefined) });
  const mk = (path) => ({
    collection: (c) => mk(path + '/' + c),
    doc: (d) => mk(path + '/' + d),
    get: async () => {
      paths.push(path);
      if (path === 'households/family') { if (getError) throw getError; return snap(state === undefined ? undefined : { state }); }
      if (path === 'households/family/push/_state') return snap(lastSent === undefined ? undefined : { lastSent });
      return { docs: pushDocs.map((d) => ({ id: d.id, get: (k) => d[k] })) };
    },
    set: async () => {},
    delete: async () => { deleted.push(path); },
  });
  return { fs: { collection: (c) => mk(c) }, paths, deleted };
}

test('firestoreDb: reads households/family, skips _state, parses state', async () => {
  const f = fakeFs({ state: JSON.stringify(DUE), pushDocs: [{ id: '_state', lastSent: 'x' }, { id: 'h1', endpoint: 'https://p/1', keys: { a: 1 } }, { id: 'bad' }], lastSent: '2026-12-09' });
  const db = firestoreDb(f.fs);
  assert.deepEqual(await db.getState(), DUE);
  assert.deepEqual((await db.listSubs()).map((s) => s.id), ['h1']);
  assert.equal(await db.getLastSent(), '2026-12-09');
  await db.deleteSub('h1');
  assert.deepEqual(f.deleted, ['households/family/push/h1']);
  assert.ok(f.paths.includes('households/family') && f.paths.includes('households/family/push'));
});

test('firestoreDb: corrupt or missing state is null, a read failure rejects', async () => {
  assert.equal(await firestoreDb(fakeFs({ state: '{not json' }).fs).getState(), null);
  assert.equal(await firestoreDb(fakeFs({}).fs).getState(), null);
  await assert.rejects(firestoreDb(fakeFs({ getError: new Error('unavailable') }).fs).getState(), /unavailable/);
});
