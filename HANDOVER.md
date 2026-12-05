# Financial Freedom: handover

_Last updated: 2026-12-04, by Claude Code._

## Current checkpoint — Bank statement reader

Branch `claude/bank-statement-reader` from `main` at `dd1d093` (after PR #11). Accounts → Bank statements reads a Wells Fargo statement PDF on the phone, checks its totals and lists fees, returned payments, card spending missing from the app (with Add), bills and Affirm payments and whether they're marked paid. Design: `docs/superpowers/specs/2026-12-04-bank-statements.md`.

**Verification:** full suite 168 passed, 0 failed. One of the owner's real statements read correctly in a private check (totals and balances matched); it is not in the repo. Reading on an iPhone (Safari, PDF.js worker) is **unverified**.

**Single next step:** owner merges the pull request and reads a real statement on his iPhone. Then possibly the business account: compare Friday deposits with Haul Ledger.

## Earlier checkpoint — Haul Ledger paycheck link (merged, PR #11)

Owner connected his phone on 2026-12-04 and the amount matched Haul Ledger to the cent. His wife's phone still needs Accounts → Haul Ledger paycheck → Connect.

## Current checkpoint — Haul Ledger paycheck link

Branch `claude/haul-ledger-paycheck` from `main` at `18bb510`. Financial Freedom reads the Haul Ledger ledger (read-only, second Firebase app) and fills "This Friday's deposit" with Haul Ledger's exact paycheck: shown as a note on Thursday, filled in on Friday until the week is logged. Connect once per phone in Accounts → Haul Ledger paycheck. See `ARCHITECTURE.md` → Haul Ledger paycheck link.

**Verification:** full suite 163 passed, 0 failed. `hlPaycheck` matched Haul Ledger's own `summarize().arriving` ($974.50) on the same test ledger. Real sign-in to the Haul Ledger Firebase project from the Financial Freedom page is **unverified** (no network in the session); same domain (`sajad96s.github.io`) as Haul Ledger, so it should already be an authorised domain.

**Single next step:** owner merges the pull request, opens Financial Freedom on his iPhone, Accounts → Haul Ledger paycheck → Connect with his Haul Ledger email and password, and checks the Friday amount matches Haul Ledger's "Arriving in your account". Then: bank statement reader (see `TASKS.md`).


## Current checkpoint — Affirm card design

Branch `codex/affirm-card-design` starts from `main` at `a32f6b1`, which includes the merged Affirm feature (PR #9). The scoped changes in `index.html` style the cards like Monthly bills, show payoff progress and the existing Friday allocation window, and estimate the final payment month from dated active loans. Payment handling, the five-second Undo, storage, and Friday split calculations are unchanged. The captures in `docs/affirm-design/` use synthetic loans and Chromium at iPhone and MacBook viewport widths.

**Verification:** Full suite: 157 passed and one failed. Affirm tests passed at 375px and 1440px. The known desktop Home overflow is reproducible in the unchanged PR #9 code at the same five pixels.

**Single next step:** review the design pull request and compare the before and after screenshots.

## Current checkpoint — Affirm loans

Branch `codex/affirm-loans` is based on main at `511608f`, after the Friday split fix. The new Affirm section is on Debts beside monthly bills. It saves household records through the existing sync, hides paid-off plans while retaining payment history, and supports five-second undo. Friday reserves full payments per destination before savings, and the existing push sender includes Affirm due dates. The starting-loan importer is duplicate-safe, with private values supplied separately.

**Verification:** 155 application tests passed, including six new Affirm cases. One existing five-pixel desktop Home overflow failed identically on current main. The screenshot test exercised file selection and confirmation with stubbed OCR.

**Single next step:** review the pull request. After approved release, paste the private starting list once, then verify sharing and the screenshot flow on an iPhone. Progress tracks payments against the starting balance when the original principal is unavailable. No actual screenshots, balances, or production records were added to GitHub.

## Current checkpoint — Friday split

The owner requested two changes on `codex/friday-split-due-bills`, based on `main` at `3224a87`. `computeSplit` reserves full unpaid monthly bills due before the next Friday and subtracts negative account balances from personal money. The split card uses its existing items and text sizing. Logging updates the app's recorded balances via `save()`, with cover allocations saved so re-logging does not repeat them. No bank transfer is made.

**Verification:** all three new split tests passed. The full suite reported 149 passed and one failure. The same five-pixel desktop Home overflow reproduces on unchanged main at `3224a87`. No layout changes were made.

**Single next step:** review the pull request. Existing savings priorities, reminders, and styles are unchanged.

## Prior main-branch handover

## Current status

- **Stable.** All features listed in `PROJECT_OVERVIEW.md` are merged into `main` (latest merge: PR #5, bill reminders, commit `75fb2e7`).
- **Tests:** 147 passed, 0 failed on 2026-12-03 (`node --test` per file in `tests/`, after `npm ci` in `push/`).
- **Documentation system merged:** https://github.com/sajad96s/Financial-freedom/pull/6 was merged into `main` on 2026-12-03 with the owner's approval (merge commit `496e997`). All 10 documentation files are on `main`.
- **Tests on the merged `main`:** 147 passed, 0 failed (`node --test tests/*.test.mjs`).
- **Open pull requests:** only the small follow-up that records this merge in the docs (if it is still open, it just needs the owner's approval). Other remote branches (`claude/fervent-heisenberg-oshbu8`, `claude/festive-goodall-is1rrl`, `claude/nice-davinci-ofanny`) are fully merged into `main` and hold no extra work.

## What was done in the last session

Only documentation: added the full handover document set and `AGENTS.md` / `CLAUDE.md` with the permanent workflow. No code changed.

## Working branch

`claude/dreamy-ride-9rpsan`. Its documentation was merged into `main` through https://github.com/sajad96s/Financial-freedom/pull/6. A new session should start from `main` on a new branch.

## Unfinished work

- None in code.
- Owner-side setup for bill reminders may be incomplete (**unverified**; see `TASKS.md` P1).

## Exact stopping point

The documentation system is merged into `main` (https://github.com/sajad96s/Financial-freedom/pull/6, merge commit `496e997`) and synchronised with GitHub. No code work is in progress. The repository is ready for any assistant (Claude Code, OpenAI Codex and others) to continue: read `AGENTS.md`, then this file.

## Next step

1. Ask the owner (a) whether the bill reminder setup in `docs/push-setup.md` is finished and the forced test notification arrived, and (b) what feature they want next.
2. For a new feature, follow the existing pattern: write a short design in `docs/superpowers/specs/`, get the owner's approval, write a plan in `docs/superpowers/plans/`, build in small tested steps, keep these docs updated.

## Decisions that must not be undone

See `ARCHITECTURE.md` → "Technical decisions to preserve" and `DESIGN_GUIDELINES.md` → "Design rules to preserve". In short: single `index.html`, no build step, free tier only, keep the look, phones unchanged by desktop work, confirm before saving anything read automatically, per-item sync merge, no secrets in the repo.
