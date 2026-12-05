# Financial Freedom: tasks

Priorities: **P1** must do next, **P2** should do, **P3** nice to have. Update this file whenever a task starts, finishes or changes.

## Affirm loans

- Ready for review on `codex/affirm-loans`. Review the feature and privately load the starting loans after rollout. Real screenshot OCR and two-phone deployment are unverified.

## Ready for review

- Bank statement reader on `claude/bank-statement-reader`. Owner tests on iPhone with a real statement PDF: Accounts → Bank statements → Read a statement.
- Friday split due bills and negative balances on `codex/friday-split-due-bills`.

## In progress

- *(none)*

## Pending

- **P1 — Owner action, unverified:** complete the bill reminder setup in `docs/push-setup.md` (publish rules, add 4 GitHub secrets, re-add app to both Home Screens, turn on, run a forced test). The AI session cannot see whether this was done.
- **P1 — Owner decision:** what to build next. No roadmap is written down; ask before starting new features.
- **P3 — Possible later features named in specs (not approved yet):** shrinking older receipt photos (mentioned in the storage warning); weekly or "varies" bill reminders; overdue reminders. All were listed as non-goals for now.

## Completed

- Haul Ledger paycheck link, merged via PR #11 (2026-12-04). Owner connected his phone; amount matched Haul Ledger to the cent. Wife's phone still to connect.
- Documentation and handover system, merged into `main` via https://github.com/sajad96s/Financial-freedom/pull/6 (2026-12-03).
- Bill reminders via Web Push and GitHub Actions (PR #5).
- Restyle; Top stores and Daily bars cards; read balances from screenshots (PR #4).
- MacBook / wide-screen layout (PR #3).
- Receipt folders, previews, attach/replace/remove photos, storage line (PR #2).
- Sharing between two phones with Firebase; receipt scanner; logo and manifest (2026-12-01).
- Backup save/restore, including pasted text.
