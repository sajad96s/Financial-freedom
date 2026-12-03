# Bill Reminders Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Each morning around 9 a.m. Pacific, phones that turned it on get one notification listing unpaid bills due in the next 3 days (and subscriptions renewing tomorrow).

**Architecture:**
- A GitHub Actions schedule runs `push/send.mjs`, which reads `households/family` with firebase-admin, builds the message with the pure `push/message.mjs`, and sends Web Push (VAPID) to every doc in `households/family/push`.
- In the app: `sw.js` shows notifications; a "Bill reminders" card on Accounts subscribes/unsubscribes this phone through a small `pushApi` seam (faked in tests via `window.__FF_TEST__.push`).
- Ported from `sajad96s/Haul-ledger` (`push/send.mjs`, `push/message.mjs`, `sw.js`, `.github/workflows/reminders.yml`, `docs/push-setup.md`). A read-only clone is at `/home/user/sajad96s/haul-ledger`; copy its structure, change what this plan says.

**Tech Stack:** vanilla JS in `index.html` (Firebase modular SDK 10.12.2 via `sync.fs`), Node 22, `firebase-admin` 14.5.1, `web-push` 3.6.7. Tests: `node --test tests/` (node:test + Playwright, `tests/helpers.mjs`).

**Spec:** `docs/superpowers/specs/2026-12-03-bill-reminders-design.md`

## Global Constraints

- **Time zone** `America/Los_Angeles`. Send hour 9 (10 accepted for a late run). Lead time 3 days.
- **Crons:** `5 16 * * *` and `5 17 * * *`, plus `workflow_dispatch` input `force` (boolean).
- **Secrets:** `FIREBASE_SERVICE_ACCOUNT`, `VAPID_PUBLIC`, `VAPID_PRIVATE`, `VAPID_SUBJECT`. Private VAPID key never committed.
- **Paths:** subscriptions `households/family/push/{sha256hex(endpoint)}`; state doc `households/family/push/_state` field `lastSent: 'YYYY-MM-DD'`. Household doc field `state` is a JSON string.
- **Logs:** counts and per-failure `{host, status, reason}` only. Never endpoints, keys, emails, bill names or amounts.
- **Look:** new card reuses existing classes only; no CSS changes; nothing else on screen moves except the new card under "Share with your wife".
- **Relative paths only** (`./sw.js`, `./`): app is served from `/Financial-freedom/`.
- **Copy (exact):**
  - title `Financial Freedom`
  - bill line `${name} ${$amount} due today` / `due tomorrow` / `due in ${n} days`
  - subscription line `${name} ${$amount} renews tomorrow`
  - forced run with nothing due: `Nothing due in the next 3 days.`
  - card title `Bill reminders`
  - unsupported `Open Financial Freedom from your Home Screen to get reminders (iPhone, iOS 16.4 or later).`
  - signed out `Sign in to turn on reminders.`
  - off `A heads-up at 9 a.m. when a bill is due in the next 3 days.` button `Turn on`
  - on `On for this phone.` button `Turn off`
  - blocked `Notifications are blocked. Turn them on in iPhone Settings > Notifications > Financial Freedom.`
  - save failed `Could not save. Check the Firestore rules are published.`

## Review Focus

1. **Due day 29–31 in a short month** — must clamp like the app (`Math.min(dueDay, daysInMonth)`), e.g. due 31 → Feb 28. Test in Task 1.
2. **Month-end wrap** — on Jan 30 a bill due the 1st is 2 days away and must appear even though it's "next month". Test in Task 1.
3. **Bill paid early in the month, before its due day** — `history` entry dated this month means no line, even if the due date is tomorrow. Test in Task 1.
4. **Corrupt or missing household data** (`state` missing, unparseable, `debts` not an array, `payment` a string) — sender must not crash; treat as nothing due. Test in Task 1 (`buildMessage` with junk) and Task 2 (`getState` returning null).
5. **Turn on tapped twice quickly / sign-out while offline** — second tap is ignored while busy; sign-out still signs out if the delete rejects. Tests in Task 3.

---

### Task 1: Message builder (`push/message.mjs`)

**Files:**
- Create: `push/message.mjs`
- Test: `tests/push-message.test.mjs`

**Interfaces:**
- Produces: `localParts(date: Date, tz: string) -> {ymd: 'YYYY-MM-DD', hour: number}` (copy from Haul Ledger); `buildMessage(state: object|null, today: 'YYYY-MM-DD') -> {title: string, body: string} | null` (null when nothing qualifies); `LEAD_DAYS = 3`.

- [ ] **Step 1: Write the failing tests** (`node:test`, import from `../push/message.mjs`). Helper `bill(o)` = `{id:'b', name:'Car loan', kind:'loan', payment:412, freq:'monthly', dueDay:15, history:[], ...o}`.
  - `nothing due → null`: `buildMessage({debts:[bill({dueDay:20})], subs:[]}, '2026-12-10')` → `null`.
  - `due today/tomorrow/in 3 days`: dueDay 10/11/13 on `'2026-12-10'` → bodies `'Car loan $412.00 due today'`, `'… due tomorrow'`, `'… due in 3 days'`; title `'Financial Freedom'`.
  - `4 days out excluded`: dueDay 14 → `null`.
  - `paid this month excluded`: dueDay 11, `history:[{date:'2026-12-02', amount:412}]` → `null`; history dated `'2026-11-11'` → included.
  - `weekly, varies, no due day excluded`: each → `null`.
  - `short month clamp`: dueDay 31 on `'2027-02-26'` → `'… due in 2 days'`.
  - `month-end wrap`: dueDay 1 on `'2026-12-30'` → `'… due in 2 days'`; with `history:[{date:'2026-12-01'}]` still included (paid month is December; due date is January). *(Wrap rule: "paid" is checked against the month of the due date.)*
  - `sorted soonest first, amounts formatted`: two bills (dueDay 13 payment 1234.5, dueDay 10 payment 85) → body `'Phone $85.00 due today\nRent $1,234.50 due in 3 days'`.
  - `subscription tomorrow only`: `subs:[{id:'s', name:'Netflix', amount:15.49, day:11}]` on `'2026-12-10'` → `'Netflix $15.49 renews tomorrow'`; day 12 → `null`; day 10 → `null`.
  - `junk input`: `buildMessage(null, …)`, `buildMessage({debts:'x'}, …)`, a bill with `payment:'abc'` (treated as 0 → line `$0.00`, not a throw) — no throws.
  - `localParts`: `new Date('2026-12-04T06:30:00Z')` in LA → `{ymd:'2026-12-03', hour:22}`.

- [ ] **Step 2: Run** `node --test tests/push-message.test.mjs`. Expected: FAIL (module not found).

- [ ] **Step 3: Implement `push/message.mjs`.** Do date math on UTC `Date`s built from the `YYYY-MM-DD` parts (no local-time drift). Next occurrence of a day-of-month on or after `today`: this month's clamped date if `>= today`, else next month's clamped date. A bill qualifies when `freq === 'monthly'`, `dueDay` 1–31, `0 <= days <= LEAD_DAYS`, and no `history` entry's `date.slice(0,7)` equals the due date's `YYYY-MM`. Subscription qualifies when its next occurrence (`day || 1`) is exactly 1 day away. Money: `'$' + n.toLocaleString('en-US', {minimumFractionDigits:2, maximumFractionDigits:2})`.

- [ ] **Step 4: Run** `node --test tests/push-message.test.mjs`. Expected: all pass.

- [ ] **Step 5: Commit** `git add push/message.mjs tests/push-message.test.mjs && git commit -m "Bill reminder message builder"`

---

### Task 2: Sender and workflow (`push/send.mjs`, workflow)

**Files:**
- Create: `push/send.mjs`, `push/package.json`, `push/package-lock.json`, `.github/workflows/reminders.yml`, `.gitignore` (add `push/node_modules/` if not present)
- Test: `tests/push-send.test.mjs`

**Interfaces:**
- Consumes: `localParts`, `buildMessage` from Task 1.
- Produces: `run({db, send, now, tz, force}) -> Promise<{sent, removed, failed, errors, skipped?}>`; `db` = `{getState(): Promise<object|null>, listSubs(): Promise<[{id, endpoint, keys}]>, deleteSub(id), getLastSent(): Promise<string|null>, setLastSent(ymd)}`; `firestoreDb(fs)`; `hideSecrets`, `describeError`, `sendHint` (as in Haul Ledger).

- [ ] **Step 1: Write the failing tests** with a fake `db` and `send` (record payloads; reject with `{statusCode}` per endpoint). `now` values: 9:05 a.m. LA = `2026-12-10T17:05:00Z`; a debt due `dueDay:11`.
  - `skips outside 9–10 a.m.`: `now` 2026-12-10T20:00Z → `skipped:'hour'`, no send.
  - `sends once a day`: first run sends to 2 subs, `setLastSent('2026-12-10')`; second run → `skipped:'sent-today'`.
  - `nothing due`: debts empty → `skipped:'nothing-due'`, no send, `lastSent` written.
  - `corrupt state`: `getState` resolves `null` → `skipped:'nothing-due'`, no throw.
  - `404/410 removed, 500 counted`: three subs → `{sent:1, removed:1, failed:1}`, `deleteSub` called with the 410 one's id; `errors[0]` has `host`, `status:500`, and no endpoint path in `reason`.
  - `force`: at 3 a.m. with `lastSent` = today → sends, does not call `setLastSent`; with nothing due → payload body `'Nothing due in the next 3 days.'`.
  - `payload`: parsed JSON equals `buildMessage(...)` result.
  - `hideSecrets`/`describeError`: copy Haul Ledger's two tests from `/home/user/sajad96s/haul-ledger/tests/push-errors.test.mjs`.

- [ ] **Step 2: Run** `node --test tests/push-send.test.mjs`. Expected: FAIL.

- [ ] **Step 3: Implement `push/send.mjs`** by porting Haul Ledger's file. Changes: hour gate `9 || 10`; nothing-due branch before listing subs; forced nothing-due sends `{title:'Financial Freedom', body:'Nothing due in the next 3 days.'}`; `firestoreDb` uses `households/family`, `getState` = `JSON.parse(doc.state)` inside try/catch returning `null`; `tz: 'America/Los_Angeles'`; error hint says "not for the financial-freedom project"; `TTL: 6 * 3600`.

- [ ] **Step 4: Add `push/package.json`** (name `financial-freedom-push`, `type: module`, engines node >=22, deps pinned as in Global Constraints), run `cd push && npm install --no-audit --no-fund` to produce the lockfile. Add `.github/workflows/reminders.yml` ported from Haul Ledger with the crons and comment `# 9:05 a.m. Pacific: 16:05 UTC in daylight time, 17:05 UTC in standard time.`

- [ ] **Step 5: Run** `node --test tests/push-send.test.mjs tests/push-message.test.mjs`. Expected: all pass. Also `node -e "import('./push/send.mjs')"` from repo root exits 0 (no top-level side effects).

- [ ] **Step 6: Commit** `git add push .github .gitignore tests/push-send.test.mjs && git commit -m "Morning bill reminder sender and schedule"`

---

### Task 3: In the app (service worker, card, sign-out)

**Files:**
- Create: `sw.js`
- Modify: `index.html` (sync section near `cloud` ~line 1325; `viewAccounts` ~line 863; `sync-signout` ~line 1678; `syncStart` success path; app start where `render()` first runs)
- Modify: `tests/helpers.mjs` (`openApp` gains `push` option)
- Test: `tests/push-ui.test.mjs`

**Interfaces:**
- Produces in `index.html`: `VAPID_PUBLIC` (string const); `pushApi` object — `supported(): boolean`, `permission(): 'default'|'granted'|'denied'`, `request(): Promise<string>`, `getSub(): Promise<PushSubscriptionJSON|null>`, `subscribe(key): Promise<PushSubscriptionJSON>`, `unsubscribe(): Promise<void>`, `save(id, data): Promise<void>`, `remove(id): Promise<void>`; each defers to `window.__FF_TEST__.push[name]` when present. `pushState(): Promise<'unsupported'|'signedout'|'blocked'|'off'|'on'>`; `renderPush(): Promise<void>` (fills `#pushLine`, `#pushBtn`); `pushToggle(): Promise<void>`; `pushForget(): Promise<void>` (delete doc + unsubscribe, never throws); `pushRefresh(): Promise<void>`; `subId(endpoint): Promise<string>` (SHA-256 hex via `crypto.subtle`).
- `openApp({push})` where `push` is `{supported=true, permission='default', sub=null, failSave=false, failRemove=false}`; fake records `saved` (Map) and `calls` (array) on `window.__FF_TEST__.push`.

- [ ] **Step 1: Generate the VAPID pair** in the scratchpad: `cd <scratchpad> && npx --yes web-push@3.6.7 generate-vapid-keys --json`. Put the public key in `VAPID_PUBLIC`. Keep the private key out of the repo; report it to the owner in chat at the end.

- [ ] **Step 2: Write the failing tests** (pattern: Haul Ledger's `tests/push-ui.test.mjs`; open Accounts with `ui.tab='accounts'; render(); await renderPush()`; collect `pageerror`s, assert none).
  - `card: unsupported / signed out / blocked / off / on`: each state's exact line from Global Constraints; button hidden for the first three, text `Turn on` / `Turn off` for the last two.
  - `card sits right under the sharing card`: the card after the one containing `#syncLine` contains `#pushLine` and text `Bill reminders`.
  - `turn on`: permission `default` → click → `calls` includes `request`, `subscribe`; `saved` has one key matching `/^[0-9a-f]{64}$/` equal to Node's `createHash('sha256').update(endpoint).digest('hex')`, value `{endpoint, keys:{p256dh, auth}, by:'test@example.com'}` (plus `createdAt`); line becomes `On for this phone.`.
  - `turn on denied`: `request` resolves `'denied'` → blocked line, nothing saved.
  - `save fails`: `failSave` → line `Could not save. Check the Firestore rules are published.`, and `unsubscribe` was called (no orphan subscription).
  - `double tap`: two `pushToggle()` calls without awaiting → `subscribe` called once.
  - `turn off`: state on → click → `unsubscribe` and `remove` called with the id; line back to off.
  - `sign out cleans up even offline`: state on, `failRemove` → run `sync-signout` with `confirm` stubbed true → `unsubscribe` called, `sync.cfg` null.
  - `refresh on start`: permission granted + sub present → `pushRefresh()` saves it.
  - `no service worker on file://`: `navigator.serviceWorker.getRegistrations()` (if present) returns 0; no errors.
  - `sw.js`: load with `vm` in a fake `self` (Haul Ledger `tests/push-sw.test.mjs` pattern): push with `{title, body}` → `showNotification('Financial Freedom', {body, icon:'icons/icon-192.png', tag:'bills'})`; bad JSON → fallback body `A bill is due soon.`; click with no window → `openWindow('./')`.

- [ ] **Step 3: Run** `node --test tests/push-ui.test.mjs`. Expected: FAIL.

- [ ] **Step 4: Implement.** `sw.js` ported from Haul Ledger with this app's names. In `index.html`: register `./sw.js` when `'serviceWorker' in navigator && location.protocol !== 'file:'`. `supported()` = serviceWorker + PushManager + Notification present, and on iOS (`/iPhone|iPad/`) also `navigator.standalone || matchMedia('(display-mode: standalone)').matches`. Real `save`/`remove` use `sync.fs.setDoc/deleteDoc` on `doc(sync.db,'households',HOUSEHOLD,'push',id)` with `createdAt: sync.fs.serverTimestamp()`. Card markup copies the sharing card's (`ico('clock','#f5b014')`, `btn-small`, id `pushBtn`, `data-act="push-toggle"`). `sync-signout` awaits `pushForget()` before `authM.signOut`. `syncStart` calls `pushRefresh().catch(()=>{})` after it sets `ok`. A module-level `pushBusy` flag guards `pushToggle`.

- [ ] **Step 5: Run** `node --test tests/`. Expected: all pass, including the existing layout/restyle tests. If a layout test counts Accounts cards, update only that count.

- [ ] **Step 6: Screenshot check** Accounts at 375×812 and 1440×900 (`deviceScaleFactor: 1`), state `off`; confirm the new card matches the sharing card's look and nothing else moved.

- [ ] **Step 7: Commit** `git add sw.js index.html tests/helpers.mjs tests/push-ui.test.mjs && git commit -m "Bill reminders card and service worker"`

---

### Task 4: Rules and setup guide

**Files:**
- Modify: `firestore.rules`
- Create: `docs/push-setup.md`
- Test: `tests/push-ui.test.mjs` (add one static test)

- [ ] **Step 1: Write the failing test** `rules allow push in the app's shape`: read `firestore.rules`; assert it contains `match /push/{pid}`, `pid.matches('^[0-9a-f]{64}$')`, `hasOnly(['endpoint', 'keys', 'by', 'createdAt'])`, `request.resource.data.by == request.auth.token.email`, and that `isFamily()` is still the gate. And `setup doc has the public key`: `docs/push-setup.md` contains `VAPID_PUBLIC` value from `index.html` and doesn't contain the string `PRIVATE KEY` or any 43-char base64url token other than the public key.

- [ ] **Step 2: Run** `node --test tests/push-ui.test.mjs`. Expected: the two new tests FAIL.

- [ ] **Step 3: Add the `push/{pid}` block** inside `match /households/family` with the exact checks from the spec (endpoint `https://` string ≤ 1000; `keys` map with only `p256dh` ≤ 200 and `auth` ≤ 100; `by` = token email); keep the file's comment style. **Write `docs/push-setup.md`** by adapting Haul Ledger's: project name `financial-freedom-e3997`, repo `sajad96s/Financial-freedom`, Pages URL `sajad96s.github.io/Financial-freedom`, card location Accounts → Bill reminders, 9 a.m. Pacific, paste rules from `firestore.rules` (Firestore Database → Rules → Publish), and the "skipped": "nothing-due" line means no bill was due.

- [ ] **Step 4: Run** `node --test tests/`. Expected: all pass.

- [ ] **Step 5: Commit** `git add firestore.rules docs/push-setup.md tests/push-ui.test.mjs && git commit -m "Rules and setup guide for bill reminders"`
