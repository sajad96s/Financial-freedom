# Financial Freedom: setup

## Requirements

- Any modern browser to run the app. iPhone with **iOS 16.4+** for push reminders (app must be opened from the Home Screen).
- For tests: **Node 22+**, and Playwright with Chromium available to `require('playwright')`.

## Run locally

There is no build step. Either open `index.html` directly, or serve the folder (better, because the service worker and Firebase sign-in need `http(s)`):

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000. Without signing in, the app works fully on that browser's `localStorage`.

## Configuration

- `firebase-config.js`: public Firebase web config for project `financial-freedom-e3997`. Not a secret.
- `firestore.rules`: the repo holds **placeholder emails** (`your-email@example.com`, `wife-email@example.com`). The owner pastes the file into Firebase console → Firestore Database → Rules with the two real emails (lowercase), then publishes. Do not commit the real emails unless the owner asks.
- `VAPID_PUBLIC` constant in `index.html`: public key for Web Push (public by design).

## Load private Affirm starting loans

Open **Debts → Affirm loans → Import starting loans**. Enter one line per plan using `name | remaining | payment | payments left | next due`. Use YYYY-MM-DD or leave the final field empty. Review the count and confirm once. The app skips repeat imports or known matching rows. The household sync shares the confirmed records. Keep real balances out of GitHub. For OCR, choose the Overview and Plan timeline screenshots for one plan at a time and review the fields before saving.

## Tests

```bash
cd push && npm ci --no-audit --no-fund && cd ..
```

```bash
for f in tests/*.test.mjs; do node --test "$f"; done
```

The push sender tests import `push/send.mjs`, so `push/node_modules` must exist (`npm ci` above). UI tests open `index.html` in Chromium with Firebase and Tesseract CDNs blocked and a fake cloud installed through `window.__FF_TEST__` (see `tests/helpers.mjs`).

Last full run: 2026-12-03, **147 passed, 0 failed** across 11 files (see `DEVELOPMENT_LOG.md`).

## Deploy

- Merge to `main`; GitHub Pages publishes https://sajad96s.github.io/Financial-freedom within minutes. (*Pages settings could not be checked from the AI session.*) Merging to `main` needs the owner's approval.
- After changing `firestore.rules`, the owner must paste and publish them in the Firebase console; the repo file alone does nothing.

## Bill reminders (one-time owner setup)

Follow `docs/push-setup.md`. In short: publish the rules; add GitHub Actions secrets `FIREBASE_SERVICE_ACCOUNT`, `VAPID_PUBLIC`, `VAPID_PRIVATE`, `VAPID_SUBJECT`; re-add the app to each Home Screen; turn on the Bill reminders card on each phone; test with Actions → reminders → Run workflow with **force**.

Never commit the service-account JSON or the VAPID private key.

## Run the sender by hand (optional)

```bash
cd push && FIREBASE_SERVICE_ACCOUNT='...' VAPID_PUBLIC='...' VAPID_PRIVATE='...' VAPID_SUBJECT='mailto:...' FORCE=true node send.mjs
```

Only with the real secrets in your own shell; never write them to a file in the repo.
