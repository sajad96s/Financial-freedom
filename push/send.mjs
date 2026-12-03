// Sends the morning bill reminder to every phone that turned notifications on.
// Run by .github/workflows/reminders.yml. Logs counts only: never endpoints, keys or emails.
import { pathToFileURL } from 'node:url';
import { localParts, buildMessage } from './message.mjs';

const GONE = new Set([404, 410]);

// Why one send failed: the push service's host, HTTP status and reply. The full endpoint is a private
// address for that phone, so it is cut down to its host wherever it appears.
function sendError(endpoint, e) {
  let host = '';
  try { host = new URL(endpoint).host; } catch { /* not a URL */ }
  const raw = (e && e.body != null && String(e.body).trim()) || (e && e.message) || String(e);
  const reason = String(raw).split(endpoint).join(host || '[endpoint]').slice(0, 300);
  return { host, status: e && Number.isInteger(e.statusCode) ? e.statusCode : null, reason };
}

// What to check, from the push services' replies. Empty when nothing failed.
export function sendHint(errors) {
  if (!errors.length) return '';
  if (errors.some((x) => x.status === 401 || x.status === 403 || /BadJwtToken|VapidPkHashMismatch|BadAuth/i.test(x.reason))) {
    return 'The push service refused the sender\'s signature. Check VAPID_PUBLIC is exactly the key in index.html, VAPID_PRIVATE is the private key from the same pair, and VAPID_SUBJECT is mailto: followed by a real email address.';
  }
  return 'A push service refused the notification. Ask Claude about the reason shown above.';
}

// db: { getState, listSubs, deleteSub, getLastSent, setLastSent }; send(sub, payload) rejects with { statusCode } on failure.
export async function run({ db, send, now, tz, force }) {
  const { ymd, hour } = localParts(now, tz);
  const out = { sent: 0, removed: 0, failed: 0, errors: [] };
  // 9 a.m. is the target; 10 a.m. catches a run GitHub started late. lastSent keeps it to one a day.
  if (!force && hour !== 9 && hour !== 10) return { skipped: 'hour', ...out };
  if (!force && (await db.getLastSent()) === ymd) return { skipped: 'sent-today', ...out };
  let message = buildMessage(await db.getState(), ymd);
  if (!message) {
    if (!force) { await db.setLastSent(ymd); return { skipped: 'nothing-due', ...out }; }
    message = { title: 'Financial Freedom', body: 'Nothing due in the next 3 days.' };
  }
  const payload = JSON.stringify(message);
  const subs = await db.listSubs();
  const results = await Promise.allSettled(subs.map((s) => send({ endpoint: s.endpoint, keys: s.keys }, payload)));
  for (let i = 0; i < subs.length; i++) {
    const r = results[i];
    if (r.status === 'fulfilled') out.sent++;
    else if (GONE.has(r.reason && r.reason.statusCode)) {
      try { await db.deleteSub(subs[i].id); out.removed++; } catch (e) { out.failed++; out.errors.push(sendError(subs[i].endpoint, e)); }
    } else { out.failed++; out.errors.push(sendError(subs[i].endpoint, r.reason)); }
  }
  if (!force) await db.setLastSent(ymd);
  return out;
}

// The real store: the household doc at households/family (field `state` is a JSON string),
// subscriptions at households/family/push/{sha256(endpoint)}, send state at households/family/push/_state.
export function firestoreDb(fs) {
  const main = fs.collection('households').doc('family'), push = main.collection('push'), state = push.doc('_state');
  return {
    async getState() {
      const s = await main.get(); // a read failure propagates; only a corrupt state string counts as "nothing due"
      if (!s.exists) return null;
      try { return JSON.parse(s.get('state')); } catch { return null; }
    },
    async listSubs() {
      const q = await push.get();
      return q.docs.filter((d) => d.id !== '_state').map((d) => ({ id: d.id, endpoint: d.get('endpoint'), keys: d.get('keys') }))
        .filter((s) => typeof s.endpoint === 'string' && s.keys);
    },
    async deleteSub(id) { await push.doc(id).delete(); },
    async getLastSent() { const s = await state.get(); return s.exists ? (s.get('lastSent') || null) : null; },
    async setLastSent(ymd) { await state.set({ lastSent: ymd }, { merge: true }); },
  };
}

// The pieces of a secret that must never reach the log: the whole value, each line of it,
// and for the Firebase key (JSON), every string inside it and each line of those.
function secretPieces(value) {
  const out = new Set();
  const add = (s) => {
    if (typeof s !== 'string') return;
    if (s.trim().length >= 6) out.add(s.trim());
    for (const line of s.split(/\r?\n/)) if (line.trim().length >= 6) out.add(line.trim());
  };
  add(value);
  try { const j = JSON.parse(value); if (j && typeof j === 'object') Object.values(j).forEach(add); } catch { /* not JSON */ }
  return [...out].sort((a, b) => b.length - a.length);
}

// Replaces every piece of every secret in msg with [hidden].
export function hideSecrets(msg, secrets = []) {
  let out = String(msg);
  for (const s of secrets) for (const p of secretPieces(s)) out = out.split(p).join('[hidden]');
  return out;
}

// One log line saying what failed and why, with every secret value replaced by [hidden].
export function describeError(e, secrets = []) {
  let msg = String((e && e.message) || (e && e.code) || e || 'unknown error');
  if (e && e.code != null && !msg.includes(String(e.code))) msg = e.code + ': ' + msg;
  msg = hideSecrets(msg, secrets);
  return 'Reminder run failed' + (e && e.stage ? ' (' + e.stage + ')' : '') + ': ' + msg + (e && e.hint ? '\n' + e.hint : '');
}

// Runs one setup step, labelling any error with where it happened and what to check.
async function step(stage, hint, fn) {
  try { return await fn(); } catch (e) {
    const err = e instanceof Error ? e : new Error(String(e));
    err.stage = stage; err.hint = hint; throw err;
  }
}

async function main() {
  const env = process.env;
  const need = ['FIREBASE_SERVICE_ACCOUNT', 'VAPID_PUBLIC', 'VAPID_PRIVATE', 'VAPID_SUBJECT'];
  const missing = need.filter((k) => !env[k]);
  if (missing.length) { console.error('Missing GitHub secret(s): ' + missing.join(', ')); process.exit(1); }
  const { initializeApp, cert } = await import('firebase-admin/app');
  const { getFirestore } = await import('firebase-admin/firestore');
  const webpush = (await import('web-push')).default;
  const account = await step('reading FIREBASE_SERVICE_ACCOUNT', 'Paste the whole text of the key file you downloaded from Firebase, from the first { to the last }.', () => {
    // JSON.parse's own message quotes part of the input, so it is replaced, never printed.
    try { return JSON.parse(env.FIREBASE_SERVICE_ACCOUNT); } catch { throw new Error('it is not valid JSON.'); }
  });
  await step('loading the Firebase key', 'Generate a new key in Firebase (Project settings > Service accounts) and paste the whole file into FIREBASE_SERVICE_ACCOUNT.',
    () => initializeApp({ credential: cert(account) }));
  await step('checking the notification keys', 'Check that VAPID_SUBJECT starts with mailto:, and that VAPID_PUBLIC and VAPID_PRIVATE are the right way round, with no spaces, quotes or line breaks.',
    () => webpush.setVapidDetails(env.VAPID_SUBJECT, env.VAPID_PUBLIC, env.VAPID_PRIVATE));
  const result = await step('reading the household data or sending', 'PERMISSION_DENIED or UNAUTHENTICATED means the Firebase key is not for the financial-freedom project.', () => run({
    db: firestoreDb(getFirestore()),
    send: (sub, payload) => webpush.sendNotification(sub, payload, { TTL: 6 * 3600, urgency: 'normal' }),
    now: new Date(),
    tz: 'America/Los_Angeles',
    force: env.FORCE === 'true',
  }));
  const secrets = need.map((k) => env[k]).filter(Boolean);
  // The replies come from Apple's or Google's push service, but hide setting values anyway in case one is echoed back.
  console.log(hideSecrets(JSON.stringify(result), secrets));
  const hint = sendHint(result.errors || []);
  if (hint) console.log(hint);
  if (result.failed > 0 && result.sent === 0) process.exitCode = 1; // every send failed: show red in Actions
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    const secrets = ['FIREBASE_SERVICE_ACCOUNT', 'VAPID_PUBLIC', 'VAPID_PRIVATE', 'VAPID_SUBJECT'].map((k) => process.env[k]).filter(Boolean);
    console.error(describeError(e, secrets));
    process.exit(1);
  });
}
