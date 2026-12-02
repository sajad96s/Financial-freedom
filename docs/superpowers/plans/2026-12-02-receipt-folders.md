# Receipt Folders Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Browse receipt photos in per-category folders for any week or month, with small synced previews, plus Add photo / Replace / Remove and a storage line.

**Architecture:**
- Full photos keep their current home (`households/family/receipts/{rid}`, IndexedDB `ff-receipts`/`imgs`).
- Each receipt also gets a preview at `households/family/thumbs/{rid}`, cached in the same IndexedDB store under the key `'t:' + rid`.
- All Firestore receipt I/O goes through one small `cloud` wrapper so tests can swap in a fake.
- Folders are computed from `state.spending` alone (purchases with `rid`), so the card reads no photos.

**Tech Stack:**
- The app: vanilla JS in the single file `index.html`, Firebase modular SDK 10.12.2 via `fbLoad()`.
- Tests: Node 22 `node:test` driving the pre-installed Playwright Chromium. Run with `node --test tests/`.

**Spec:** `docs/superpowers/specs/2026-12-02-receipt-folders-design.md`

## Global Constraints

- No photo bytes, full or preview, in the shared household document.
- Totals, charts, budgets and the backup format are unchanged.
- Look unchanged:
  - reuse `.card`, `.label`, `seg()`, `.calnav` arrows, `catIco()`, `openSheet()` and the `.zoom` overlay
  - colours only from existing `:root` vars or `CAT_COLORS`
  - new CSS goes in the `/* receipts */` block
- Weeks run Friday to Thursday (`weekStart()`). Months are calendar months.
- Preview: long edge ≤ 320 px, JPEG quality 0.6, target < 40,000 characters.
- Full-photo size stays as `storageImage()` makes it today (unchanged).
- Exact copy:
  - Week label: `Fri Nov 27 – Thu Dec 3` (`'Fri ' + short(a) + ' – Thu ' + short(addDays(b,-1))`)
  - Month label: `December 2026`
  - Tile: `Groceries · 4`
  - Empty: `No receipt photos this week.` / `No receipt photos this month.`
  - Missing photo: `The receipt photo isn't on this phone yet. It shows up once sharing has synced it.`
  - Storage: `Receipt photos: 212, about 84 MB of the free 1 GB`
  - At ≥ 80%, added: `Storage is getting full. Ask Claude to shrink older photos.`
- Storage estimate: sum of `rbytes`. A purchase with `rid` and no `rbytes` counts as the average `rbytes` of those that have it, else 300,000. 1 GB = 1,073,741,824. MB = bytes / 1,048,576, rounded.
- All app code stays in `index.html`. Tests live in `tests/`.

## Review Focus

1. **A purchase whose photo exists nowhere** (deleted on the other phone, upload never happened). Its tile shows the missing-photo placeholder and the viewer shows the missing-photo line. Nothing throws. Tested in Task 2.
2. **Rules not pasted yet:** a `thumbs` write fails with `permission-denied`. The full photo still uploads and the rid leaves the upload queue. Tested in Task 1.
3. **Period edges:**
   - A purchase dated Thursday belongs to the week before the Friday that follows it.
   - Stepping a month back from January lands in December of the previous year.

   Tested in Task 2.
4. **Replace or Remove, then Cancel:** the original photo is untouched and nothing new is queued or stored. Tested in Task 3.
5. **Changing a purchase's category or date** moves its photo to the new folder on the next render. Tested in Task 3.

---

### Task 1: Test harness, cloud wrapper and previews

**Files:**
- Create: `tests/helpers.mjs`, `tests/receipts.test.mjs`
- Modify: `index.html`: the receipt-images block (~line 804), `storageImage` (~840), the sync block `uploadPending`/`forgetReceipt` (~1110–1127), and `save-receipt` (~1302)

**Interfaces:**
- Produces (globals in `index.html`):
  - `cloud = { ready(): boolean, put(col:'receipts'|'thumbs', rid, data:string): Promise, get(col, rid): Promise<string|null>, del(col, rid): Promise }`.
    - If `window.__FF_TEST__?.cloud` exists, delegate to it.
    - Otherwise use `sync.fs` with `doc(sync.db,'households',HOUSEHOLD,col,rid)` and fields `{data, u: Date.now()}`.
    - `ready()` is `!!sync.ref` (or true under the test seam).
    - Replace the direct `receiptRef` uses in `loadReceipt`, `uploadPending` and `forgetReceipt` with it.
  - `makePreview(src: string): Promise<string>`: a data URL in, a JPEG data URL out, using the constraint values.
  - `loadThumb(rid): Promise<string|null>`.
    - Order: the `thumbCache[rid]` memory cache, IDB `'t:'+rid`, `cloud.get('thumbs', rid)`, then build it from `loadReceipt(rid)` via `makePreview`.
    - When it builds one: cache it, `cloud.put('thumbs', …)` best-effort, and set `rbytes` on the purchase if it's missing (then `save()`).
  - `keepPhoto(full: string): Promise<{rid:string, rbytes:number}>`.
    - Makes the preview, stores both in IDB and the memory caches, and calls `queueUpload(rid)`.
    - `rbytes = full.length + thumb.length`.
    - `save-receipt` uses it instead of its inline rid code.
  - `uploadPending` writes `receipts` then `thumbs` for each rid. A failed `thumbs` put is swallowed. A rid leaves the queue once `receipts` succeeds.
  - `forgetReceipt(rid)` also deletes `'t:'+rid`, `thumbCache[rid]` and `cloud.del('thumbs', rid)`.
- `tests/helpers.mjs` exports:
  - `openApp({state, signedIn=true, cloud='ok'|'deny-thumbs', width=375, height=812}) → {browser, page}`
    - Blocks `gstatic.com|jsdelivr.net`.
    - Seeds `localStorage['financial-freedom-v1']` with `state` (passed through the app's `normalize`).
    - Installs `window.__FF_TEST__ = {cloud: {m: Map, put, get, del}}`, keyed `col + '/' + rid`.
    - Sets `sync.cfg`/`sync.ref` to stand-ins when `signedIn`.
  - `makeImageDataUrl(page, w, h): Promise<string>`.

- [ ] **Step 1: Write failing tests** in `tests/receipts.test.mjs`:
  - `preview: 1100x2600 photo → long edge ≤ 320 and length < 40000`
  - `keepPhoto: stores full and preview in IDB, rbytes = full.length + preview.length, rid queued`
  - `upload: writes receipts/rid and thumbs/rid to the cloud fake, queue empties`
  - `upload: deny-thumbs → receipts/rid written, thumbs/rid absent, queue empties` *(Review Focus 2)*
  - `loadThumb: purchase with rid, only receipts/rid in cloud → returns a preview, writes thumbs/rid, sets rbytes`
  - `forgetReceipt: removes receipts/rid, thumbs/rid and both IDB keys`
- [ ] **Step 2: Run** `node --test tests/`. Expected: FAIL (`keepPhoto is not defined`, etc.).
- [ ] **Step 3: Implement** the Interfaces above in `index.html`.
- [ ] **Step 4: Run** `node --test tests/`. Expected: all pass. Also open the app with Playwright, take one scan via `handleReceiptFile` with OCR blocked, and check it still saves (smoke test).
- [ ] **Step 5: Commit** `git add index.html tests && git commit -m "Receipt previews, cloud wrapper and test harness"`

### Task 2: Receipts card, folder sheet and viewer

**Files:**
- Modify: `index.html`: `ui` (~375), `viewSpending` (~664; insert after `${ringCard()}`), the actions object, the `/* receipts */` CSS, and a `keydown` listener next to the `click` listener (~1350)
- Test: `tests/folders.test.mjs`

**Interfaces:**
- Consumes: `loadThumb`, `loadReceipt`, `purchasesIn(a, b)`.
- Produces:
  - `ui.rcptRange = 'week'` and `ui.rcptOffset = 0`.
  - `rcptPeriod(range, offset) → {a: Date, b: Date, label: string}`.
    - Week: `a = addDays(weekStart(), 7*offset)`, `b = addDays(a, 7)`.
    - Month: `a = new Date(y, m+offset, 1)`, `b = nextMonthStart(a)`, label `MONTHS[a.getMonth()] + ' ' + a.getFullYear()`.
  - `receiptFolders(a, b) → [{cat, items}]`.
    - Only purchases with `rid`.
    - Folders in `CATS` order, then extra categories alphabetically.
    - Items sorted newest date first, ties by later position in `state.spending` first.
  - `receiptsCard()`: a card with `id="rcptCard"`.
    - Actions: `rcpt-range` (sets range, resets offset to 0), `rcpt-nav` (±1; › disabled when offset is 0), `rcpt-folder` (`data-id` = cat).
    - Re-render with `refreshCard('rcptCard', receiptsCard)`.
  - `sheetFolder(cat)`: a sheet with a 3-column `.rgrid` of `.rthumb` buttons (`data-act="rcpt-view"`, `data-id` = purchase id), each showing the amount and `short(date)`. Previews fill in asynchronously, guarded by checking the tile is still in the DOM.
  - `rcpt-view`: opens the `.zoom` overlay with the full photo (or the missing-photo line), a details line (`note || cat` · amount · date · category), and a close button `data-act="unzoom"`.
    - It remembers the opener.
    - Esc and close remove the overlay and `focus()` the opener.
    - Esc with no overlay open does nothing new.

- [ ] **Step 1: Write failing tests** in `tests/folders.test.mjs`:
  - `period: week label is "Fri … – Thu …" and b - a = 7 days`
  - `period: Thursday purchase is in offset 0 when today is that Thursday, and Friday's is not in offset -1` (use dates built from `weekStart()` in the page) *(Review Focus 3)*
  - `period: month offset -1 from January → December of previous year` (call `rcptPeriod` with a stubbed `today`, or compute the expected value from `new Date(y, 0-1, 1)`) *(Review Focus 3)*
  - `folders: 3 Groceries + 1 Gas with rid, 1 Groceries without → [{Groceries,3},{Gas,1}]`
  - `card: shows "Groceries · 3", › is disabled at offset 0, ‹ then shows the previous week label`
  - `card: empty week shows "No receipt photos this week."`
  - `folder: tapping a tile opens a sheet with 3 tiles, newest first`
  - `viewer: opens, Esc closes, focus returns to the tile`
  - `missing: purchase with rid and no photo anywhere → tile and viewer show the missing-photo copy` *(Review Focus 1)*
- [ ] **Step 2: Run** `node --test tests/folders.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement** the Interfaces above.
- [ ] **Step 4: Run** `node --test tests/`. Expected: all pass. Take one screenshot of the Spending tab at 375 px, check it by eye against the existing cards, and send it to the owner.
- [ ] **Step 5: Commit** `git commit -am "Receipts card with category folders and photo viewer"` (and `git add tests/folders.test.mjs`)

### Task 3: Add photo, Replace and Remove

**Files:**
- Modify: `index.html`: `viewSpending`'s button row, `'add-exp'`, `'save-exp'`, `'open-exp'`, `'update-exp'`, a new hidden `<input type="file" id="photoFile" accept="image/*">` next to `#camFile`/`#libFile`, and the file `change` listener (~1376)
- Test: `tests/attach.test.mjs`

**Interfaces:**
- Consumes: `keepPhoto`, `forgetReceipt`, `storageImage`, `loadImage`, `sheetConfirm`.
- Produces:
  - `pendingPhoto = {mode: null | 'new' | 'remove', full?: string, forId?: string}`.
    - It's cleared in `closeSheet()`.
    - Nothing is written to IDB or the cloud until Save.
  - **Spending card:** the `.grid2` gains a third button, **Add photo** (`data-act="photo-only"`, icon `image`). The row becomes three equal columns via a `.grid3` class added in CSS.
  - **`photo-only`:** picks a file through `#photoFile` with `dataset.for = 'scan'`, then `scan.img = storageImage(img)` and `sheetConfirm({status:'failed', why:'Type the details in below.'})`. No OCR. `save-receipt` handles the save, already through `keepPhoto`.
  - **`add-exp` and `open-exp` sheets:** gain a `#photoSlot`.
    - With no photo: an **Add photo** button (`data-act="photo-pick"`).
    - With a photo: the preview `<img class="rcpt">` plus **Replace** (`photo-pick`) and **Remove** (`photo-remove`).
    - Picking sets `pendingPhoto = {mode:'new', full}` and redraws the slot. Remove sets `{mode:'remove'}`.
  - **`save-exp` / `update-exp`:**
    - On `'new'`: `const {rid, rbytes} = await keepPhoto(full)`, `forgetReceipt(old rid)`, then set the fields.
    - On `'remove'`: `forgetReceipt(e.rid)` and delete `e.rid` and `e.rbytes`.

- [ ] **Step 1: Write failing tests** in `tests/attach.test.mjs`:
  - `add photo only: no OCR call (Tesseract never requested), confirm form shows the photo, save → purchase has rid and rbytes`
  - `log spending + photo: saved purchase has rid, cloud has receipts/rid and thumbs/rid`
  - `replace: new rid on the purchase, old rid gone from IDB and cloud`
  - `remove: rid and rbytes deleted, photo gone`
  - `replace then cancel: rid unchanged, no new IDB keys, upload queue unchanged` *(Review Focus 4)*
  - `remove then cancel: photo still there`
  - `category change: purchase moves from the Groceries folder to the Household folder on the card` *(Review Focus 5)*
- [ ] **Step 2: Run** `node --test tests/attach.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement** the Interfaces above.
- [ ] **Step 4: Run** `node --test tests/`. Expected: all pass.
- [ ] **Step 5: Commit** `git commit -am "Add photo, replace and remove on purchases"` (plus the new test file)

### Task 4: Storage line, rules and copy

**Files:**
- Modify: `index.html` `viewAccounts` (~688), the `sheetSync` hint (~1151), `firestore.rules`
- Test: `tests/storage.test.mjs`

**Interfaces:**
- Produces:
  - `receiptStorage() → {count, bytes, pct}`, using the estimate rule in Global Constraints.
  - The line goes under the Backup hint, in a `<div class="small">` with the `yellow` class at `pct >= 0.8`. It's hidden when `count === 0`.
  - In `firestore.rules`, inside `match /households/family`: `match /thumbs/{receiptId} { allow read, write: if isFamily(); }` with a comment `// Small previews of receipt photos, for the folders`.
  - The `sheetSync` hint sentence "Receipt photos load on the other phone when you open them." becomes "Receipt photos and previews sync between your phones."

- [ ] **Step 1: Write failing tests** in `tests/storage.test.mjs`:
  - `storage: rbytes 100000 and 300000 plus one rid without rbytes → count 3, bytes 600000`
  - `storage: no rbytes anywhere → 300000 each`
  - `storage line: text "Receipt photos: 3, about 1 MB of the free 1 GB"`
  - `storage line: bytes at 0.8 GB → yellow class and the warning sentence`
  - `storage line: absent with no receipts`
- [ ] **Step 2: Run** `node --test tests/storage.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement** the Interfaces above.
- [ ] **Step 4: Run** `node --test tests/`. Expected: all pass. `git diff firestore.rules` shows only the `thumbs` block.
- [ ] **Step 5: Commit** `git commit -am "Receipt storage line and Firestore rules for previews"` (plus the test file), then push to `claude/nice-davinci-ofanny`.
