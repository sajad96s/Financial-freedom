# Bill reminders (push notifications): design

Date: 2026-12-03 · Status: approved by the owner ("Yes go ahead") · Size: a project
Scope: `index.html` (single-file PWA, vanilla JS, Firebase modular SDK 10.12.2), `firestore.rules`, plus new files: `sw.js`, `push/` (sender script), `.github/workflows/reminders.yml`, `docs/push-setup.md`, tests.

## Intent

The owner and their wife want their iPhones to remind them before a bill is due, so nothing is paid late. They want it built the same way as their Haul Ledger app's reminders (`sajad96s/Haul-ledger`, `docs/superpowers/specs/2026-12-03-push-reminders-design.md`): a free GitHub Actions schedule on Pacific time, Web Push to each phone that turned it on. The app's look must not change beyond one new card.

## Goals

- **At most one notification per morning, around 9 a.m. Pacific**, to every phone that turned notifications on. No notification on days with nothing due.
- **Bills:** each debt with `freq === 'monthly'` and a `dueDay`, not paid this month, whose due date is today or in the next 3 days, adds a line: "Car loan $412.00 due today", "… due tomorrow", "… due in 2 days". Soonest first.
  - Repeats every morning until a payment is logged for that bill this month (the app's existing `paidThisMonth`: any `history` entry dated in the current month).
- **Subscriptions** (`state.subs`, `{name, amount, day}`) add one line the day before they charge only: "Netflix $15.49 renews tomorrow". *(Owner approved: they renew on their own, so one heads-up is enough.)*
- **Title:** "Financial Freedom". Body: the lines joined with newlines.
- **Each person turns it on for their own phone** with a card on the Accounts tab, under "Share with your wife".
- **Free:** Firebase Spark plan, GitHub Actions free minutes.
- **The look doesn't change:** the new card reuses `.card`, `.li`/`ico(...)`, `.small.muted`, `.btn-small`/`.btn-block` exactly like the sharing card next to it.

## Non-goals

- Weekly bills, "varies" bills, and monthly bills without a due day: no reminders.
- Overdue reminders after the due date passes. The app's `nextDue` rolls to next month once the day has passed, and the sender matches the app. *(Builder's call; matches what the Home screen shows.)*
- Per-person times, a time picker, a lead-time setting. Lead time (3 days) and hour (9) are constants in the sender.
- Offline caching in the service worker.
- Android/desktop as targets.

## Anti-goals

- **Must not break or slow the household sync.** Subscriptions never go into `households/family`'s `state`. They live in their own documents.
- **Must not need the Blaze plan.**
- **Must not change any number on screen or the backup file.**
- **Must not leak a secret.** The service-account key and VAPID private key live only in GitHub secrets. Logs print counts, never endpoints, keys, emails, bill names or amounts (Actions logs on a public repo are public).
- **Must not nag strangers.** Only the two family accounts can subscribe (Firestore rules).

## Constraints

- **iPhone web push:** iOS 16.4+, app opened from the Home Screen, a manifest with `display: standalone` (already present: `manifest.webmanifest`), a service worker at the app's origin (missing). Permission only from a tap. Every push must show a notification. A Home Screen app added before the service worker existed may need removing and re-adding; the setup doc says so.
- **GitHub cron** is UTC and can run 5–30 minutes late. Disabled after 60 days with no repo activity (email first, one tap to re-enable); the setup doc says so.
- **Data:** the household is `households/family`, field `state` = JSON string of the app state (`debts`, `subs`, `accounts`, …). Debts: `{id, name, kind, payment, freq, dueDay, history:[{date, amount}]}`. Dates are local `YYYY-MM-DD`. The sender computes "today" in `America/Los_Angeles`.
- **Rules** (`firestore.rules`) require `email_verified` and an email allow-list, and lock everything except `households/family` and its `receipts` and `thumbs`. A new `push` subcollection rule is needed.
- **Tests:** Node test runner + Playwright, `index.html` from `file://`, Firebase blocked, fakes through `window.__FF_TEST__`. No service worker or push on `file://`, so the card must handle "not supported" and be fakeable through the same hook.
- **Hosting:** assumed GitHub Pages at `https://sajad96s.github.io/Financial-freedom/` (not verifiable from the build environment). All paths relative (`./sw.js`, `./`).

## Approaches

1. **GitHub Actions schedule + Node sender (chosen by the owner).** Same as Haul Ledger. Free, in the same repo. Can run late; pauses after 60 idle days; one-time secrets setup.
2. **Firebase Cloud Functions + Cloud Scheduler.** Punctual, but needs the Blaze plan and a card. Rejected.
3. **Cloudflare Workers cron.** Free and punctual, but a new account to look after. Rejected.

## The design

### In the app

- **`sw.js`** (new, repo root): `push` shows `title`/`body` from the JSON payload (fallbacks: "Financial Freedom" / "A bill is due soon."), icon `icons/icon-192.png`, `tag: 'bills'`. `notificationclick` focuses an open window in scope or opens `./`. No `fetch` handler, no caching.
- **Registration:** on load, `navigator.serviceWorker.register('./sw.js')` when supported and `location.protocol !== 'file:'`.
- **VAPID public key** constant in `index.html` (a fresh pair, generated by the builder; private key handed to the owner once in chat, never committed).
- **"Bill reminders" card** on Accounts, directly under "Share with your wife", same structure as that card (icon `clock`, yellow `#f5b014`, title, status line, one small button on the right). States:
  - **Not supported** (no `serviceWorker`/`PushManager`/`Notification`, or not standalone on iPhone): "Open Financial Freedom from your Home Screen to get reminders (iPhone, iOS 16.4 or later)." No button.
  - **Not signed in:** "Sign in to turn on reminders." No button.
  - **Off:** "A heads-up at 9 a.m. when a bill is due in the next 3 days." Button **Turn on**.
  - **On:** "On for this phone." Button **Turn off**.
  - **Blocked** (`Notification.permission === 'denied'`): "Notifications are blocked. Turn them on in iPhone Settings > Notifications > Financial Freedom." No button.
  - Errors while turning on/off replace the status line with the reason (e.g. "Could not save. Check the Firestore rules are published.").
- **Turn on:** request permission (from the tap) → `pushManager.subscribe({userVisibleOnly: true, applicationServerKey})` → write the subscription doc.
- **Turn off:** unsubscribe in the browser and delete this phone's doc.
- **Sign out** (`sync-signout`): delete this phone's doc and unsubscribe *before* `authM.signOut`; the unsubscribe always runs and sign-out always proceeds even if the delete fails.
- **Keep fresh:** after `syncStart` succeeds, if permission is granted and a subscription exists, re-save it (covers rotated subscriptions or docs removed after a 404/410).
- **Testability:** all browser push calls go through a small `push` object that uses `window.__FF_TEST__.push` when present (like `cloud`).

### Subscription storage

- `households/family/push/{id}`, `id` = SHA-256 hex of the endpoint (64 chars), via `crypto.subtle`.
- Shape `{endpoint, keys: {p256dh, auth}, by, createdAt}`; `by` = signed-in email, `createdAt` = server timestamp.
- **Rule** added to `firestore.rules` under `households/family`: `isFamily()` may read and delete; create/update only with `pid` matching `^[0-9a-f]{64}$`, keys exactly those four, `endpoint` an `https://` string ≤ 1000 chars, `keys` a map with only `p256dh` (≤ 200) and `auth` (≤ 100) strings, `by == request.auth.token.email`.

### The sender (`push/message.mjs`, `push/send.mjs`, `push/package.json` + lockfile)

- **`message.mjs`** (pure): `localParts(date, tz)` → `{ymd, hour}`; `buildMessage(state, ymd)` → `{title, body}` or `null` when nothing is due. Due-date math mirrors the app: clamp `dueDay` to the month's length; `paid` = any history entry in the current month; bill included when unpaid and `0 <= daysUntil(due) <= 3` where due is this month's date (if today is past this month's day, nothing — next month's is > 3 days away unless month-end wrap, handled by computing the next occurrence on or after today). Subscriptions included when their next charge date (same clamping) is tomorrow. Amounts formatted `$1,234.56`.
- **`send.mjs`:** same structure as Haul Ledger's — `run({db, send, now, tz, force})`:
  1. Unless `force`, exit unless local hour is 9 or 10 (10 catches a late run).
  2. Unless `force`, exit if `push/_state.lastSent === today`.
  3. Build the message from `households/family` (`JSON.parse(state)`). If `null`: write `lastSent` (unless force) and exit with `{skipped: 'nothing-due'}`. A forced run with nothing due sends "Nothing due in the next 3 days." so the owner can test.
  4. Send to every subscription doc; delete docs answered 404/410; log counts and per-failure host/status/reason only.
  5. Write `lastSent` (unless force).
  - Keeps Haul Ledger's `hideSecrets`, `describeError`, `sendHint`, step labels.
- Dependencies pinned as in Haul Ledger: `firebase-admin` 14.5.1, `web-push` 3.6.7. Node 22.

### Workflow (`.github/workflows/reminders.yml`)

- 9:05 a.m. Pacific: `5 16 * * *` (daylight) and `5 17 * * *` (standard). Plus `workflow_dispatch` with a `force` boolean.
- `concurrency: reminders`, `permissions: contents: read`, `npm ci` in `push/`, `node send.mjs` with secrets `FIREBASE_SERVICE_ACCOUNT`, `VAPID_PUBLIC`, `VAPID_PRIVATE`, `VAPID_SUBJECT`.

### Setup doc (`docs/push-setup.md`)

Phone-friendly, adapted from Haul Ledger's: wait for the change to be live; paste the updated `firestore.rules`; create a service-account key → `FIREBASE_SERVICE_ACCOUNT`; add the three VAPID secrets; on each phone, remove/re-add the Home Screen app, sign in, Accounts → Bill reminders → Turn on; test with Run workflow + force; good-to-know (timing, 60-day pause, sign-out turns it off); troubleshooting.

## Left to the builder

- Exact card copy within the app's voice; CSS reuses existing classes only.
- How tests fake push through `window.__FF_TEST__.push`. Covered: all five card states, turn on, turn off, sign-out cleanup. `buildMessage` unit tests: nothing due, due today/tomorrow/in 3 days, 4 days (excluded), paid this month (excluded), weekly/no-day (excluded), day 31 in a 30-day month, month-end wrap (due the 1st seen from the 29th), subscription tomorrow vs. in 2 days, time-zone "today". `run` tests: hour gate, once-a-day, nothing-due, 404/410 cleanup, force.
- Existing tests must keep passing (layout/restyle snapshots of Accounts may need the new card accounted for without changing other styles).
