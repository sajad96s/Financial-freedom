# Read Balances from Screenshots Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On Accounts, the owner picks Wells Fargo screenshots, the app reads each balance on the phone, and a confirm sheet saves them.

**Architecture:**
- Pure functions `parseBalances` and `matchBalances` do the reading logic and are tested directly with OCR-like text.
- A thin flow, `handleBalanceFiles`, reuses `loadImage`, `ocrCanvas` and `runOCR`, adds a test seam for the reader, and opens `sheetBalances`.
- Built after the finance restyle, so it uses `row()`/`insetTotal()` where they fit.

**Tech Stack:** vanilla JS in `index.html`, Tesseract.js 5.1.1 (already lazy-loaded). Tests: `node --test tests/*.test.mjs` (Playwright, `tests/helpers.mjs`).

**Spec:** `docs/superpowers/specs/2026-12-03-balance-screenshots-design.md`

## Global Constraints

- **Privacy:** nothing leaves the phone. No real account digits or screenshots go in the repo; test text and images are synthetic. Use last-4 values like `1111`, `2222`, etc.
- **No saving without Save,** and Save is a single `save()`.
- **Account ids:** `business`, `payments`, `savings`, `personal`, `truck`. The new field is `account.last4` (a string of 4 digits), set only on Save.
- **Keyword order:** `truck` → truck, `business` → business, `payment` → payments, `personnel|personal|spending` → personal, `saving` → savings.
- **Copy:**
  - button: `Read from screenshots`
  - progress: `Reading screenshot ${i} of ${n}…`
  - sheet title: `Check balances`
  - missing row: `Not found, unchanged`
  - menu option: `Skip`
  - nothing found: `I couldn't find any accounts in these screenshots`
  - toast: `Updated ${n} balance(s)`

## Review Focus

1. **The second screenshot repeats an account from the first.** It counts once, with the first reading kept. Tested in Task 1.
2. **OCR noise in the account line,** such as `..2222`, `…2222`, `· · 2222` or `-- $100.00` / `~$100.00`. The account is still found, and the sign is right. Tested in Task 1.
3. **Group totals ("Personal Accounts -$50.00") directly above an account.** The group total is not taken as that account's balance. Tested in Task 1.
4. **The owner changes a row's "Matched to" so two rows point at the same account.** Save applies the later row only, and the earlier row is treated as Skip. Tested in Task 2.
5. **The sheet is closed (or Cancel tapped) while reading.** No confirm sheet pops up later. A token is checked as in `handleReceiptFile`. Tested in Task 2.

---

### Task 1: Parse and match

**Files:**
- Modify: `index.html`: add `parseBalances` and `matchBalances` after `parseReceipt`.
- Create: `tests/balances.test.mjs`

**Interfaces:**
- Produces:
  - `parseBalances(text: string) → Array<{name: string, last4: string, balance: number}>`.
    - Account line regex: `/^(.*?[A-Za-z].*?)\s*(?:\.{2,}|…|(?:[.·]\s*){2,})\s*(\d{4})\b/`.
    - Balance: the first `/([\-−–~]\s*)?\$\s?([\d,]+\.\d{2})/` match within the next 3 non-empty lines. Stop early if another account line comes first.
    - Results are deduped by `last4`, with the first reading kept.
  - `matchBalances(found, accounts) → Array<{found, id: string|null}>`.
    - First by `a.last4 === f.last4`.
    - Then by the keyword order on `f.name.toLowerCase()`.
    - Each id is used at most once. Unmatched rows get `id: null`.

- [ ] **Step 1: Write failing tests** in `tests/balances.test.mjs`, running in the page via `openApp()`:
  - `parse: two screenshots' text, totals skipped, sign kept`. The input text contains:
    - `Cash Accounts -$150.00`, `5 accounts`, `Total available balance`
    - `Example Co Accounts -$100.00`
    - `Navigate Business Checking ...1111`, `-$100.00`, `Available balance`
    - `Personal Accounts -$50.00`
    - `Payments only ...2222`, `-$50.00`
    - `Personnel spending ...3333`, `$0.00`

    Second text: `Personnel spending ...3333`, `$5.00`, `Saving only ...4444`, `$0.00`, `Adding money is easy`, `Truck  saving ...5555`, `$12.50`.

    `parseBalances(a + '\n' + b)` deep-equals the 5 rows in order. The balances are `-100.00, -50.00, 0, 0, 12.5`; for 3333, the first reading (`0`) wins (*Review Focus 1, 3*).
  - `parse: OCR variants` (*Review Focus 2*):
    - `Payments only ..2222\n~$1,204.10` gives `-1204.1`
    - `Payments only …2222\n$8.00` gives `8`
    - `Payments only · · 2222\n— $3.00` matches and gives `-3`. Treat the em dash as minus too, and add `—` to the sign class.
  - `match: by name first time, then by last4`:
    - With default accounts, the five rows above map to `business, payments, personal, savings, truck`.
    - With `truck.last4 = '1111'`, `Navigate Business Checking ...1111` maps to `truck`.
  - `match: each account used once`: two rows named `Saving only` give the second row `id: null`.
- [ ] **Step 2: Run** `node --test tests/balances.test.mjs`. Expected: FAIL (`parseBalances is not defined`).
- [ ] **Step 3: Implement** the Interfaces above.
- [ ] **Step 4: Run** `node --test tests/*.test.mjs`. Expected: all pass.
- [ ] **Step 5: Commit** `git add index.html tests/balances.test.mjs && git commit -m "Parse and match account balances from screenshot text"`

### Task 2: Button, reading flow and confirm sheet

**Files:**
- Modify: `index.html`:
  - `runOCR` (test seam)
  - add `<input type="file" id="balFile" accept="image/*" multiple>` near `#libFile`
  - `viewAccounts` total card (button `data-act="bal-scan"`)
  - add `handleBalanceFiles`, `sheetBalances`, and the actions `bal-scan`, `bal-save`, `bal-cancel`
- Modify: `tests/balances.test.mjs`

**Interfaces:**
- Consumes: `parseBalances`, `matchBalances`, `loadImage`, `ocrCanvas`, `runOCR`, `openSheet`/`closeSheet`, `scanToken`, `toast`.
- Produces:
  - **Test seam:** `runOCR(canvas, psm, onProgress)` returns `await window.__FF_TEST__.ocr(canvas)` when that function exists.
  - `handleBalanceFiles(files: File[]) → Promise<void>`:
    - Reads each file in turn with `psm '4'` and the 90-second timeout, using a `++scanToken` guard after each await.
    - Merges the parsed rows by `last4` (first wins).
    - Then calls `sheetBalances(matchBalances(rows, state.accounts))`, or opens the error sheet.
  - `sheetBalances(matches)`:
    - Rows have `class="balrow"`, one per found account, in `state.accounts` order of their match. Unmatched rows go last.
    - Each row has:
      - a keep checkbox `.bal-keep` (checked)
      - the old balance → an `<input class="bal-val" inputmode="decimal" value="-100.00">`
      - a `<select class="bal-to">` with the five accounts plus `Skip`
      - `data-last4`
    - Then one muted line per account not matched: `${name}: Not found, unchanged`.
    - Buttons: `Save` (`data-act="bal-save"`) and `Cancel` (`data-act="bal-cancel"`).
  - `bal-save`:
    - Walks the rows in order, skipping unchecked rows and `Skip`. A later row with the same target overrides an earlier one (*Review Focus 4*).
    - Sets `balance = round2(num(val))` and `last4`, then calls `save()` once, `closeSheet()`, `render()` and the toast.

- [ ] **Step 1: Write failing tests** (append), stubbing with `page.evaluate(() => window.__FF_TEST__ = {...window.__FF_TEST__, ocr: c => texts.shift()})`. Feed files via `page.setInputFiles('#balFile', [makeImageFile(), makeImageFile()])`.
  - `flow: button opens the picker`: Accounts shows `Read from screenshots`. Clicking it triggers a `filechooser` event with `isMultiple()` true.
  - `flow: two screenshots give a confirm sheet with 5 rows`: using the Task 1 texts, the sheet has the title `Check balances`, 5 `.balrow`, and the first `.bal-val` value is `-100.00`.
  - `flow: save updates only kept rows and remembers digits`: uncheck the truck row, then Save. `business.balance === -100.00`, `business.last4 === '1111'`, `truck.balance` is unchanged, the toast reads `Updated 4 balances`, and `#acctTotal` shows the new total.
  - `flow: missing account listed as unchanged`: only the first text gives 3 rows and the text `Family savings: Not found, unchanged`.
  - `flow: duplicate target, later row wins` (*Review Focus 4*): set row 1's `.bal-to` to `payments`. After Save, `payments.balance` equals row 2's value and `business` is unchanged.
  - `flow: cancel while reading shows nothing later` (*Review Focus 5*): the stub OCR waits 300ms. Click Cancel during the progress sheet, wait 600ms, and there's no `.balrow` and the sheet is hidden.
  - `flow: nothing found`: the stub returns `hello`, and the sheet shows `I couldn't find any accounts in these screenshots`.
- [ ] **Step 2: Run** `node --test tests/balances.test.mjs`. Expected: the new tests fail.
- [ ] **Step 3: Implement** the Interfaces above. Progress sheet copy is per Global Constraints. The `toast` pluralises `balance(s)`.
- [ ] **Step 4: Run** `node --test tests/*.test.mjs`. Expected: all pass.
- [ ] **Step 5: Check with real Tesseract (not committed).** In the scratchpad, render a synthetic light-mode mock of the account list (made-up names, digits and balances, at a phone-screenshot size). Run it through the real page with Tesseract allowed, and confirm the sheet shows the right 5 values. Send the owner phone and MacBook screenshots of the button and the sheet.
- [ ] **Step 6: Commit** `git commit -am "Read Wells Fargo balances from screenshots with a confirm step"`, then push.
