# Financial Freedom: project overview

## What the app is

Financial Freedom is a private, iPhone-first web app (a PWA added to the Home Screen) for one household: the owner and their wife. It plans the family's weekly money around a **Friday deposit**, tracks spending against weekly limits, tracks debts and bills, savings goals and the balances of five Wells Fargo accounts, and keeps receipt photos. Both phones share one household through Firebase.

- Live URL (from `docs/push-setup.md`): https://sajad96s.github.io/Financial-freedom (GitHub Pages, from `main`). *Hosting settings could not be checked from the AI session; the URL comes from the docs.*
- The whole app is one file, `index.html` (vanilla HTML/CSS/JS, no build step).

## Who it is for

Two users, the owner and their wife, each on their own iPhone. The owner also uses it on a MacBook (a wide layout was added for that). Only the two email addresses listed in the published Firestore rules can sign in to the shared data.

## Features (verified in the code and tests)

Five tabs (`TABS` in `index.html`): **Home, Debts, Savings, Spending, Accounts**.

- **Weekly plan around the Friday deposit.** Weeks run Friday to Thursday (`weekStart()`). Home shows "This Friday's deposit", "Left to spend until Thursday", how the deposit splits across accounts (`computeSplit()`), what is coming up and the next 30 days.
- **Spending.** Log purchases by category (Groceries, Gas, Eating out, Kids, Household, Personal, Other). Weekly category limits, a spending ring, "Spending by category", "Money in vs out", "Top stores", daily bars, a calendar, this week's purchases.
- **Receipt scanning.** Take or pick a receipt photo; Tesseract.js (from a CDN) reads the store, date and total on the phone; a confirm sheet appears before saving. Stores are learned to suggest categories (`merchantCats`).
- **Receipt photos and folders.** One photo per purchase (attach, replace, remove, or attach without OCR). Photos are compressed, kept on the phone in IndexedDB and uploaded to Firestore. A Receipts card shows category folders for any week or month, with small previews and a photo viewer, plus how much free Firestore storage the photos use.
- **Debts and bills.** Credit cards, loans and bills with due days, payment history, "Mark as paid", payoff projections (`payoffMonths()`).
- **Subscriptions** with renewal days and a monthly total.
- **Savings goals.** Family emergency fund and Truck repair fund, with targets and weekly amounts.
- **Accounts.** Five accounts (Business checking, Payments only, Family savings, Personal spending, Truck savings) and a total across Wells Fargo.
- **Read balances from screenshots.** Pick screenshots of the Wells Fargo app's account list; the app reads each balance and shows a confirm sheet before saving.
- **Sharing between two phones.** Firebase email/password sign-in; one shared household document, merged per item so edits from both phones combine ("Share with your wife" card).
- **Backup.** Save a backup (numbers only, no photos) and restore from a file or pasted text.
- **Bill reminders (push notifications).** Each phone can turn on a 9 a.m. Pacific notification listing bills due in the next 3 days, and subscriptions that renew tomorrow. Sent by a GitHub Actions schedule (`.github/workflows/reminders.yml`, `push/send.mjs`). Needs a one-time setup by the owner: see `docs/push-setup.md`.
- **Wide (MacBook) layout** at 1024px and wider: sidebar, columns on every screen, centred sheets. Phones keep the original layout.

The Friday split sets aside an unpaid bill's full amount when it falls before the following Friday. It also deducts negative account balances from personal money and shows the coverage as a separate line.

Financial Freedom tracks active Affirm plans next to monthly bills, sets aside full amounts due in the Friday window, and includes Affirm in bill reminders. Paid-off plans stay out of the visible list. The owner imports starting balances privately.

## Requirements the owner has stated (from the design specs in `docs/superpowers/specs/`)
- Friday deposit from Haul Ledger (Dec 4 2026, owner's words): "Haul Ledger calculates exactly how much I'm getting because it cuts fuel on Wednesday, and it does the counting for Relay... let it just fill automatically every Thursday." Built as: exact amount shown on Thursday, filled into the deposit on Friday.

- Must stay free: Firebase Spark plan, GitHub Actions free minutes, no paid services.
- The app's look stays: dark green-tinted theme, green and red, rounded cards, colourful graphs. New features reuse existing styles.
- Phones must not change when desktop features are added.
- Anything read automatically (receipts, balances) goes through a confirm step before saving.
- Backups stay numbers-only.
- New features should work the way the owner's Haul Ledger app (`sajad96s/Haul-ledger`) does when the same feature exists there (receipt folders, MacBook layout and reminders were all modelled on it).

## Vision

What the owner wants it to become, as far as the repo shows: a complete household money app that both partners use daily on their phones and the owner uses on the MacBook, covering budget, spending, debts, savings, balances and receipts, with as little typing as possible (scanning receipts and balance screenshots) and with reminders so no bill is paid late.

**Unverified:** there is no written long-term roadmap in the repo. Ask the owner what comes next before starting new features.
