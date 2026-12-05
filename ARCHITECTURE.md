# Financial Freedom: architecture

## Stack

- **Front end:** one static file, `index.html` (~1,850 lines): HTML, a `<style>` block and a `<script>` block. Vanilla JavaScript, no framework, no bundler, no build step.
- **Hosting:** GitHub Pages from `main` (per `docs/push-setup.md`).
- **Cloud data and sign-in:** Firebase (project `financial-freedom-e3997`), modular SDK **10.12.2**, loaded on demand from `https://www.gstatic.com/firebasejs/10.12.2/` by `fbLoad()`. Email/password Auth and Cloud Firestore. Spark (free) plan.
- **OCR:** Tesseract.js, loaded on demand from `https://cdn.jsdelivr.net/npm/tesseract.js` by `loadTesseract()`.
- **Push sender:** Node 22 script in `push/` (`firebase-admin` 14.5.1, `web-push` 3.6.7), run by GitHub Actions.
- **Tests:** Node's built-in test runner (`node --test`) driving Chromium through Playwright.

## Folder structure

```
index.html              the whole app
firebase-config.js      public Firebase web config (window.FF_FIREBASE_CONFIG); not a secret
firestore.rules         security rules; owner pastes them into the Firebase console with real emails
sw.js                   service worker: only shows push notifications (no caching, no fetch handler)
manifest.webmanifest    PWA manifest (standalone, portrait, theme #0a0f0c)
logo.svg, logo.png.PNG, apple-touch-icon.png, icons/   branding and icons
push/                   reminder sender: message.mjs (builds text), send.mjs (run loop), package.json
.github/workflows/reminders.yml   daily schedule that runs push/send.mjs
tests/                  *.test.mjs Playwright tests + helpers.mjs
docs/push-setup.md      owner's one-time reminder setup guide
docs/superpowers/specs/ approved feature designs (the reasons behind decisions)
docs/superpowers/plans/ step-by-step implementation plans that were followed
```

## Data

### On the phone

- `localStorage['financial-freedom-v1']`: the whole app state as JSON (`KEY`). Shape from `seed()`:
  `{v, accounts[], debts[], funds{family,truck}, spending[], limits{}, weeks[], subs[], merchantCats{}, deleted{}, mt{}}`.
  `normalize()` repairs missing parts on load.
- `localStorage['ff-sync']`: signed-in email for sharing. `localStorage['ff-uploads']`: receipt ids waiting to upload.
- IndexedDB `ff-receipts`, store `imgs`: receipt photos kept on the phone.

### In Firestore (rules in `firestore.rules`)

- `households/family`: the shared state.
- `households/family/receipts/{rid}`: compressed receipt photo (field `data`).
- `households/family/thumbs/{rid}`: small preview for folders.
- `households/family/push/{pid}`: one push subscription per phone (`pid` = 64 hex chars; fields `endpoint`, `keys{p256dh,auth}`, `by`, `createdAt`).
- Everything else is denied. Only two verified emails (placeholders in the repo) can read or write.

### Merging two phones (must be preserved)

Every list item (`debts`, `accounts`, `spending`, `subs` by `id`; `weeks` by `week`) carries a last-changed time `_u`. Removed items leave a tombstone in `deleted` (`"<list>:<id>": time`). `funds`, `limits` and `merchantCats` are last-writer-wins with times in `mt`. `stamp()` sets these on every `save()`; `mergeStates(local, shared)` combines them (shared copy wins exact ties). Do not bypass `save()` when changing state.

## Main code areas in `index.html`

- Constants and icons: `KEY`, `CATS`, `CAT_COLORS`, `CAT_ICON`, `ICONS`.
- Data: `seed`, `normalize`, `load`, `stamp`, `save`, `mergeStates`.
- Money logic: `weekStart`, `nextDue`, `payoffMonths`, `catTotals`, `weekBudget`, `upcoming`, `computeSplit`.
- Rendering: `render`, `renderTabs`, `view*` per tab, cards such as `ringCard`, `budgetCard`, `calCard`, `flowCard`, `subsCard`, `storesCard`, `dailyCard`, `receiptsCard`. A `WIDE` media query (`min-width:1024px`) switches to the desktop layout.
- Sheets: `openSheet`, `closeSheet`, `sheetDebt`, `sheetEdit`, `sheetConfirm`, `sheetBalances`, `sheetSync`.
- OCR: `runOCR`, `parseReceipt`, `parseTotal`, `parseStore`, `parseDate`, `parseBalances`, `matchBalances`.
- Photos: `storageImage`, `makePreview`, `keepPhoto`, `queueUpload`, `uploadPending`.
- Sync: `fbLoad`, `syncStart`, `applyShared`, `schedulePush`, `pushNow`, `signedIn`, `disconnect`.
- Notifications: `VAPID_PUBLIC`, `renderPush`, `pushToggle`, `pushSave`, `pushForget`.
- Test hook: `window.__FF_TEST__` lets tests replace the cloud store and Web Push.

## Friday split

`computeSplit` uses the current Friday-through-Thursday window. For an unpaid monthly bill or debt payment due in that window, the full amount replaces its weekly share. Payments due the following Friday and payments already logged for the due month keep their existing weekly shares. The split reserves negative account amounts from personal money. Logging applies the cover amounts to the recorded accounts and stores the transfers so replacing a weekly log reverses the earlier moves first. Older week logs work without a cover record.

## Affirm loans

The optional `affirm` array on the shared household is merged by loan ID with existing item timestamps and tombstones. Payments append to loan history, and settled loans keep their history and payoff date while staying out of active lists. `billsIn` includes those payments for monthly totals. The Friday split saves Affirm reservations as `affirmMoves` so re-logging reverses their account effects correctly. The reminder sender uses explicit next dates and the existing bill lead time. Private starting data is pasted locally with stable seed IDs and never checked into Git.

## Haul Ledger paycheck link

Read-only. `hlLoad()` starts a second Firebase app (`hl`) with Haul Ledger's public web config (`HL_CONFIG`), signs in with the owner's Haul Ledger account, and reads `ledgers/main` (`data` field). `hlPaycheck(ledger, friday)`: blocks dated friday−12 … friday−6 (Amazon Sun–Sat), minus `fee`% (default 12), minus `eld` (default 45) when there were blocks, minus every `card: true` expense dated friday−8 … friday−2 (fuel card Thu–Wed). This must stay identical to Haul Ledger's `summarize().arriving`; if Haul Ledger's pay rules change, change both. Results for this week's Friday and the next payday are cached on the phone in `localStorage['ff-haul-ledger']` (not synced). `hlFill()` puts it in the deposit box only when the week isn't logged and the box is empty or was filled by Haul Ledger (`ui.depositHL`). Refreshes on start-up, when the app comes back to the front, and from the sheet.

## Bank statement reader

`pdfPages(file)` loads `vendor/pdfjs` on demand and returns each page's text pieces with positions (tests replace it with `window.__FF_TEST__.pdfPages`). `parseStatement(pages)` groups pieces into lines, finds the column header (`Additions`, `Subtractions`, `balance`) and puts each amount in the column with the nearest right edge; it returns period, balances, totals, rows and returned items, plus `check.ok` when the rows add up to the statement totals. `analyzeStatement(st, account)` sorts rows into kinds (`stKind`) and matches card purchases to `state.spending` (personal spending only) and payments to `state.debts` / `state.affirm`. Parsed statements live only on the phone (`localStorage['ff-statements']`), with the account choice per last-four in `ff-statement-accounts`. Only the Add buttons change shared state, through `save()`. See `docs/superpowers/specs/2026-12-04-bank-statements.md`.

## Bill reminder sender

`.github/workflows/reminders.yml` runs at 16:05 and 17:05 UTC every day (both cover 9 a.m. Pacific across daylight saving) and on manual dispatch with a `force` option. `push/send.mjs` only sends in the 9 a.m. Los Angeles hour and once per day, reads `households/family` with a service account, builds the text with `push/message.mjs` (monthly debts with a `dueDay` due today to +3 days and not paid this month; subscriptions renewing tomorrow), and sends Web Push with VAPID. Concurrency group `reminders` stops double sends. Secrets: `FIREBASE_SERVICE_ACCOUNT`, `VAPID_PUBLIC`, `VAPID_PRIVATE`, `VAPID_SUBJECT` (GitHub Actions secrets only).

## Technical decisions to preserve

- Single file, no build step, no framework. (All features so far were built this way.)
- Free tier only: no Firebase Blaze, no Cloud Functions; scheduled work runs in GitHub Actions.
- Photos are stored as compressed data in Firestore documents (no Firebase Storage) to stay on Spark.
- The service worker does not cache or intercept fetches, so loading and syncing behave as before it existed.
- Firebase and Tesseract load lazily, only when needed.
- Per-item merge with timestamps and tombstones (above).
- Reminders: fixed 3-day lead time and 9 a.m. hour as constants in the sender, no overdue reminders.
- Secrets never in the repo; the VAPID public key and Firebase web config are public by design.
