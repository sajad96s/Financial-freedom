# Financial Freedom: development log

Newest first. Each entry lists what changed, the files involved and how it was verified. History before 2026-12-03 is reconstructed from `git log` and the specs in `docs/superpowers/`.

## 2026-12-04 — Bank statement reader

- Owner request: read monthly Wells Fargo statement PDFs in the Accounts tab and flag anything that doesn't match what's logged. Design: `docs/superpowers/specs/2026-12-04-bank-statements.md` (owner asked for it to be built straight away in a voice call).
- `index.html`: Bank statements card in Accounts, `pdfPages` / `stLines` / `parseStatement` / `analyzeStatement` / `sheetStatement`, Add and Add all for missing card purchases (through `save()`), account picker remembered per account number, statements kept on the phone in `localStorage['ff-statements']`.
- Added `vendor/pdfjs/` (PDF.js 6.5.438, copied unchanged from Haul Ledger's vendored copy, Apache-2.0).
- Added `tests/statements.test.mjs` (5 tests, made-up statement). Updated `tests/layout.test.mjs` for the new card (phone: after Haul Ledger paycheck; wide: column 1).
- Checked privately with one of the owner's real statements (not committed, no figures recorded here because the repository is public): every transaction read, totals and balances matched the statement, returned payments and fees found.
- Full suite: 168 passed, 0 failed.

## 2026-12-04 — Haul Ledger paycheck link

- Owner request (voice, Dec 4): Haul Ledger already works out the exact Friday paycheck after the fuel-card cutoff, the company %, the ELD fee and expenses, so Financial Freedom should fill in "This Friday's deposit" from it automatically, with the exact amount known on Thursday.
- `index.html`: new read-only link to Haul Ledger's own Firebase project (second Firebase app named `hl`). Accounts → Haul Ledger paycheck → Connect (Haul Ledger email and password, once per phone). It reads `ledgers/main` and computes the paycheck with `hlPaycheck`, matching Haul Ledger's `summarize().arriving`. Home: on Thursday a note shows the amount landing tomorrow; from Friday until the week is logged the deposit box fills in by itself and runs the split. Typing your own number wins; a logged week is never changed. Cached per phone in `localStorage['ff-haul-ledger']`, not in shared state. Financial Freedom never writes to Haul Ledger.
- Added `tests/haul-ledger.test.mjs` (5 tests). Updated `tests/layout.test.mjs` for the new Accounts card (phone: after Bill reminders; wide: column 2 above Backup).
- Cross-checked `hlPaycheck` against Haul Ledger's own `summarize()` in its real `index.html` with the same ledger: both gave $974.50 for Fri Dec 11 2026.
- Full suite: 163 passed, 0 failed.
- No Firestore rules change in either project: Haul Ledger's existing rules already allow both owner emails to read `ledgers/main`.

## 2026-12-04 — Affirm card design

- Updated the Affirm card and summary markup in `index.html` to match Monthly bills typography and controls. Added a visible progress fill, an existing Friday-window badge, and the projected final payment month.
- Added viewport and display checks in `tests/affirm.test.mjs` and synthetic before and after comparisons in `docs/affirm-design/`. Payment handling, shared data, reminders, and Friday split logic were unchanged.
- Full suite: 157 passed and one failed. The five-pixel desktop Home overflow also reproduced in the unchanged PR #9 app and layout tests.

## 2026-12-03 — Affirm loans

- Added shared loan tracking, due-date and payoff logic, undo, Friday allocation, private seed import, and local OCR review in `index.html`. Added the existing three-day bill lead time to Affirm notifications in `push/message.mjs`.
- Added `tests/affirm.test.mjs` and updated layout expectations for the new section. The owner-provided figures were used only in a private isolated check. Checked that all loans appeared, the balance and target Friday split matched, and a second seed added nothing.
- Added the feature spec and plan, and updated the architecture, overview, setup, tasks and handover. No other project or production data was touched.
- Full suite: 155 passes and one existing desktop layout failure, reproduced on unchanged main.

## 2026-12-03 — Friday split due bills and overdrafts

- Updated the split calculation, card detail, and existing weekly log action in `index.html`.
- Added `tests/friday-split.test.mjs` for cutoff dates, paid bills, multiple negative balances, and replacement of old logs.
- Updated the overview, architecture, tasks, and handover. No production data, styles, or deployment settings changed.
- Full suite: 149 passed and one existing desktop layout failure, reproduced with identical overflow on unchanged main.

## 2026-12-03 — Documentation pull request merged

- https://github.com/sajad96s/Financial-freedom/pull/6 merged into `main` by Claude Code with the owner's written approval (merge commit `496e997`), after re-checking: GitHub merge state clean, no conflicts, 10 new Markdown files only, no app/design/database/deployment files changed, no sensitive data found.
- **Verified after merge:** all 10 documentation files on `main`; 147 passed, 0 failed (`node --test tests/*.test.mjs`).
- **Modified (follow-up docs commit):** `HANDOVER.md`, `TASKS.md`, `DEVELOPMENT_LOG.md`.

## 2026-12-03 — Documentation and handover system added

- **Why:** the owner wants to switch between Claude Code, OpenAI Codex and other assistants without losing context.
- **Created:** `PROJECT_OVERVIEW.md`, `HANDOVER.md`, `DEVELOPMENT_LOG.md`, `ARCHITECTURE.md`, `DESIGN_GUIDELINES.md`, `TASKS.md`, `KNOWN_ISSUES.md`, `SETUP.md`, `AGENTS.md`, `CLAUDE.md`. No app code changed.
- **Verified:** full test suite run before writing the docs: 147 passed, 0 failed (attach 7, balances 16, folders 9, layout 22, push-message 12, push-send 13, push-ui 25, receipts 7, restyle 23, review 8, storage 5).
- **Branch:** `claude/dreamy-ride-9rpsan` (based on `main` at `75fb2e7`).
- **Pull request:** https://github.com/sajad96s/Financial-freedom/pull/6 (opened 2026-12-03 after re-checking: 10 files present, only new Markdown files in the diff, no conflicts with `main`, no sensitive data found). Not merged.

## 2026-12-03 — Bill reminders (PR #5, merged)

- Design `docs/superpowers/specs/2026-12-03-bill-reminders-design.md` (approved: "Yes go ahead"), plan `docs/superpowers/plans/2026-12-03-bill-reminders.md`.
- Added `push/message.mjs` (reminder text), `push/send.mjs` (run loop, once a day at 9 a.m. Pacific), `push/package.json` + lock, `.github/workflows/reminders.yml`, `sw.js` (push-only service worker), `manifest.webmanifest` updates, Bill reminders card in Accounts, `firestore.rules` for `push/{pid}`, `docs/push-setup.md`, tests `push-message`, `push-send`, `push-ui`.
- Final review fixes: hidden push button, backup step in the setup doc, robust "forget" on sign-out, service worker title, exit code.

## 2026-12-03 — Restyle and balance screenshots (PR #4, merged)

- Restyle (spec `2026-12-03-finance-restyle-design.md`): solid icon tiles, sentence-case titles, pills and rows; restyled ring, weekly limits, money in vs out, calendar, subscriptions, this week's purchases, Home, Debts, Savings, Accounts; new Top stores and Daily bars cards. Test `restyle.test.mjs`.
- Read Wells Fargo balances from screenshots with a confirm step (spec `2026-12-03-balance-screenshots-design.md`, approved "Sounds right"); later fix: never use a group total, keep typed minus signs, skip emptied boxes. Test `balances.test.mjs`.

## 2026-12-02 / 03 — MacBook layout (PR #3, merged)

- Spec `2026-12-02-macbook-layout-design.md`. Sidebar, capped frame, centred sheets, columns on every screen, wider receipt folders and viewer; re-lays at once when the window crosses 1024px, keeping cursor and typed text. Test `layout.test.mjs`.

## 2026-12-02 — Receipt folders (PR #2, merged)

- Spec `2026-12-02-receipt-folders-design.md`. Receipt previews, cloud wrapper, test harness; Receipts card with category folders and photo viewer; attach, replace and remove photos on purchases; storage line; Firestore rules for previews. Review fixes: double-tap saves, sync during save, early folder opens, quiet size fill, narrow buttons. Tests `receipts`, `folders`, `attach`, `storage`, `review`.

## 2026-12-01 — Sharing and refresh

- Design refresh, receipt scanner and phone-to-phone sharing (`e3668a8`); logo, iPhone icon and web manifest; sharing with Firebase email/password accounts and one shared household; Firebase project config.

## 2026-11-29 / 30 — First versions

- Files uploaded through GitHub's web interface; logo changes; textarea for pasting backup text. (Two early commits are titled "Update print statement from 'Hello' to 'Goodbye'", which does not describe their content. **Unverified** what they changed beyond the uploaded files.)
