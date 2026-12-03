# Read account balances from screenshots: design

Date: 2026-12-03 · Status: approved by the owner ("Sounds right") · Scope: `index.html` · Size: a small feature

## Intent

Today the owner types each of the five Wells Fargo balances into the Accounts screen by hand. They want to take screenshots of the Wells Fargo app's account list instead, and have this app read each balance and fill it in. A confirm step comes before anything is saved.

## What the screenshots look like (from the owner's two examples)

- **The first screen** starts with a "Cash Accounts" summary card (a total and "5 accounts"). Below it are the group cards: one per account group (business and personal), each with its own total.
- **Each account** shows:
  - its name and last 4 digits on one line: "Navigate Business Checking ...1111"
  - the balance on the next line, sometimes negative
  - "Available balance" below that
- **Some accounts** also have an "Adding money is easy" box.
- **The five accounts span two screenshots,** and the second repeats one account from the first.
- **Light mode,** with negative balances.

## Goals

- On Accounts, a **Read from screenshots** button lets the owner pick one or more screenshots at once.
- **The app finds each account's balance and shows a confirm sheet.** Each row has:
  - the app account
  - the old balance → the read balance, with an editable box
  - a menu to change which app account the row matches
  - a keep checkbox, on by default
- **Accounts not found** are listed as "Not found, unchanged".
- **Save** updates only the kept rows, in one `save()`.
- **Matching:**
  - The first time, matching is by name.
  - After a save, each account remembers the last 4 digits it was matched with (`account.last4`), so later scans match by digits first.
- **Reading is done on the phone** with the existing Tesseract reader. Nothing is sent anywhere.

## Non-goals

- Other banks, or other Wells Fargo screens (account details, transactions).
- Any automatic saving without the confirm step.
- Changing how Friday logging updates balances.

## Anti-goals

- Counting a total or group line as an account balance.
- Dropping the minus sign on a negative balance.
- Putting the owner's account digits or screenshots into the repository. Test images are synthetic.

## Approaches

| | Approach | Trade-off | Verdict |
|---|---|---|---|
| A | Reuse the on-phone Tesseract reader, parse lines, match by last-4 then name | Free, private, works like the receipt scanner. OCR mistakes are caught by the confirm step. | **Chosen** |
| B | Send the screenshot to an AI vision API | More accurate, but needs an API key in a public web page, costs money, and sends bank screenshots off the phone | Ruled out |
| C | Manual typing only (today) | No work, but it's what the owner wants to stop doing | Ruled out |

## The design

- **Reading:**
  - Each picked file goes through `ocrCanvas` and `runOCR` (page mode 4, one column), in sequence.
  - A progress sheet shows "Reading screenshot 1 of 2…".
  - A Cancel button and the same 90-second timeout apply as for receipts.
  - A test seam, `window.__FF_TEST__.ocr(canvas) → text`, replaces Tesseract in tests.
- **Parsing:** `parseBalances(text) → [{name, last4, balance}]`.
  - An account line is a name followed by 2 or more dots or an ellipsis, then 4 digits. OCR variants count: `...1111`, `..1111`, `…1111`, `·· 1111`.
  - Its balance is the first money amount in the next 3 lines. Leading `-`, `−`, `–` or `~` before `$` means negative.
  - Lines without the dots and digits are never accounts, so "Cash Accounts", group lines and "Total available balance" are skipped.
  - Results from all screenshots are merged by `last4`, so the first reading wins.
- **Matching:** `matchBalances(found, accounts)`.
  - First by `account.last4`.
  - Then by keyword in this order: `truck` → truck, `business` → business, `payment` → payments, `personnel|personal|spending` → personal, `saving` → savings.
  - Each app account is used once.
  - A found row with no match shows the menu set to "Skip".
- **Confirm sheet:**
  - Title: "Check balances".
  - Rows are in app account order.
  - The read balance is editable, and the "Matched to" menu can be changed.
  - Save sets `balance = round2(value)` and `last4` for each kept row, then calls `save()`, closes the sheet, re-renders and shows a toast: "Updated 5 balances".
- **Errors:**
  - If the reader can't load (offline), the sheet says so and offers Close.
  - If no account lines are found, the sheet says "I couldn't find any accounts in these screenshots" and offers Try again or Close.

## Left to the builder

The button's placement on the Accounts total card, the copy of the hints, and the row layout. The row layout uses the restyle's `row()` and `insetTotal()` if they exist when this is built.
