# Financial Freedom: known issues

No failing tests and no open bug reports were found on 2026-12-03 (147/147 tests pass, no open pull requests or issues seen). The items below are limitations and risks taken from the code and docs, not confirmed bugs.

## Desktop layout test baseline

On the current test date, `wide: home fits with three debts coming up` reports five pixels of overflow in the first Home column. Reproduced with the same Chromium on unchanged `main` at `3224a87` and on the Friday split branch. The Friday split PR leaves the layout and existing assertion unchanged.

## Limitations by design

- **Reminders can arrive up to ~30 minutes late.** GitHub Actions schedules run when GitHub can. Two runs (16:05 and 17:05 UTC) cover daylight saving; only one sends.
- **GitHub pauses the reminders schedule after 60 days with no repo activity.** Re-enable in Actions → reminders → Enable workflow.
- **Push needs iOS 16.4+ and the app opened from the Home Screen.** A Home Screen app added before the manifest/service worker existed must be removed and re-added.
- **Signing out turns reminders off on that phone.**
- **Backups do not include receipt photos** (numbers only, by design).
- **Only one photo per purchase.**
- **Free Firestore storage is limited;** photos are stored in Firestore documents. The Receipts card shows usage. Shrinking older photos is not built.
- **OCR is heuristic.** Receipt and balance reading can misread; the confirm sheet is the safeguard. Balance reading only supports the Wells Fargo account-list screen.

## Things that cannot be verified from the repo

- Whether the published Firestore rules contain the real emails (the repo copy has placeholders, on purpose).
- Whether the four reminder secrets are set and the reminders workflow is enabled and succeeding.
- GitHub Pages settings (the API path is blocked from the AI session).

## Resolved (for reference)

- Receipt review findings (double-tap saves, sync during save, early folder opens) — fixed in PR #2.
- Balance reader using group totals / dropping minus signs — fixed in `cc05b17`.
- Push sign-out and toggle robustness, hidden push button — fixed in PR #5.
