# MacBook Layout Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** At 1024px and wider, show a left sidebar, lay each screen's cards out in columns, open sheets as centred windows, and widen receipt folders, with phones unchanged.

**Architecture:**
- **CSS:** one `@media (min-width:1024px)` block turns `header` and `#tabs` into a fixed sidebar, centres `.sheet-card`, and lays out columns.
- **Columns:** a small `cols(items)` helper renders each view as column wrappers only when the window is wide. On phones it returns exactly today's HTML in today's order, so the phone DOM is unchanged.
- **Crossing the breakpoint:** a `matchMedia` change listener re-renders when the window crosses 1024px.

**Tech Stack:** vanilla JS/CSS in `index.html`. Tests: `node --test tests/*.test.mjs` (Node 22 + the pre-installed Playwright Chromium, harness in `tests/helpers.mjs`).

**Spec:** `docs/superpowers/specs/2026-12-02-macbook-layout-design.md`

## Global Constraints

- **Breakpoint:** `(min-width:1024px)`. Below it the DOM and the look are unchanged, and the 36 existing tests stay green at 375px.
- **No new colours or fonts.** Existing `:root` tokens and classes only. New CSS goes in one block headed `/* wide screens (MacBook) */` just before the `prefers-reduced-motion` rule.
- **Frame:** sidebar plus content capped at 1280px total and centred. Sidebar width 220px. Column gap 14px (same as `main`).
- **Sheets on wide screens:**
  - centred both ways
  - all corners 24px
  - `max-height:85vh`
  - width 560px; 760px for the folder sheet
  - `.grab` hidden
  - open animation is a fade and scale (`@keyframes pop{from{opacity:0;transform:scale(.97)}}`)
- **Long columns:** on wide screens, `#view` fills the window height (`height: calc(100vh - <top padding>)`) and each `.col` scrolls on its own (`overflow-y:auto`). The page itself never scrolls. *(Plan's call, one of the two options the spec allows.)*
- **Columns (top to bottom; signatures as produced by `cardSig` in Task 1):**
  - Home: col1 = `This Friday's deposit`, `div.qa`, `div.tiles`; col2 = `Wells Fargo accounts`, `Savings progress`, `Coming up`
  - Debts: col1 = `Total owed`, `div.chips`, the add button, and the empty card if shown; col2 = the three groups, each in a `.dgroup` whose cards sit 2 per row
  - Savings: col1 = the two fund cards; col2 = `Saved per week`, `Friday history`
  - Spending: col1 = `Spent this week`, `budgetCard`; col2 = `ringCard`, `rcptCard`, `flowCard`; col3 = `This week`, `calCard`, `subsCard`
  - Accounts: full width = `Total across Wells Fargo`, `div.acct-grid` (5 per row); then 2 columns = sharing card | `Backup`

## Review Focus

1. **Resizing a window across 1024px while a sheet is open or an input is focused.** The sheet stays open, and no typing is lost. The re-render goes through `safeRender()`. Tested in Task 2.
2. **Windows between 1024 and 1279px wide** (half a MacBook screen). No horizontal scroll, and no card wider than its column. Tested in Task 2 at 1024 and 1280.
3. **`refreshCard` re-renders** (ring, receipts and calendar arrows) on wide screens keep the card in its column. Tested in Task 2.
4. **Toast and the full-photo view on wide screens.** The toast isn't stuck 96px up for a tab bar that isn't there. The viewer isn't hidden under the sidebar (it sits on top). Tested in Task 1 and Task 3.
5. **A busy week** (20 purchases, 8 debts) on wide screens. Columns scroll on their own and the page doesn't. Tested in Task 2.

---

### Task 1: Sidebar, frame and centred sheets

**Files:**
- Modify: `index.html` CSS (new wide block), `openSheet` (~line 812)
- Create: `tests/layout.test.mjs`
- Modify: `tests/helpers.mjs` (add `seedTypicalWeek`, `cardSig`)

**Interfaces:**
- Produces in `tests/helpers.mjs`:
  - `seedTypicalWeek(page)`. Pushes:
    - 3 debts (`Visa` card, `Car` loan, `Phone` bill, each with `history: []`)
    - 10 purchases this week across `CATS`, 3 of them with `rid`
    - 3 subs
    - 4 entries in `state.weeks` for the last 4 Fridays

    Then calls `saveQuiet()`.
  - `cardOrder(page, tab) → string[]`. Renders `tab` and maps each card in `#view`, in DOM order, through `cardSig`. Cards inside `.col`/`.cols` wrappers are flattened, and `.dgroup` wrappers are unwrapped.

    `cardSig(el)` returns the first match of:
    1. `el.id`
    2. the trimmed text of `.label`
    3. `tag.classes`, plus `':' + text` for `h2`
- Produces in `index.html`:
  - `openSheet(html, cls?)`: adds the optional class to `.sheet-card` and removes it on the next open.

- [ ] **Step 1: Write failing tests** in `tests/layout.test.mjs`:
  - `phone: card order per tab is unchanged`. At 375×812 with the 3 test debts above, `cardOrder` equals exactly:
    - home: `["This Friday's deposit","div.qa","div.tiles","Wells Fargo accounts","Savings progress","Coming up"]`
    - debts: `["Total owed","div.chips","h2.:Credit cards","div.card.debt","h2.:Loans","div.card.debt","h2.:Monthly bills","div.card.debt","button.btn-block"]`
    - spending: `["Spent this week","ringCard","rcptCard","budgetCard","calCard","flowCard","subsCard","This week"]`
    - accounts: `["Total across Wells Fargo","div.acct-grid","div.card","Backup"]`
    - savings: starts `["div.card.debt","div.card.debt","Saved per week"]`

    This test passes before the change, which is intended: it's the regression guard.
  - `phone: tabs are fixed at the bottom`. The `#tabs` bounding box bottom equals `innerHeight`.
  - `wide: sidebar on the left`. At 1440×900, `#tabs` is at x ≤ 1440/2−640+1, its width is 220±1, its height is > 400, and its buttons stack vertically (each button's top is greater than the previous one's).
  - `wide: header sits in the sidebar`. The `header` right edge is ≤ the sidebar's right edge.
  - `wide: content starts right of the sidebar and ends within 1280px`. The `#view` left edge is ≥ the sidebar's right edge, and `#view` right − sidebar left ≤ 1280.
  - `wide: sheet opens centred`. After `actions['add-exp']()`, `.sheet-card` has |centre x − 720| ≤ 2, top > 20, all four border radii 24px, and `.grab` is not visible.
  - `wide: toast sits near the bottom`. `#toast` computed `bottom` ≤ 32px.
- [ ] **Step 2: Run** `node --test tests/layout.test.mjs`. Expected: the two phone tests pass and all `wide:` tests fail.
- [ ] **Step 3: Implement** the wide CSS block. Rules:
  - `header` becomes fixed at the top of the sidebar.
  - `#tabs` becomes fixed below it, `flex-direction:column`, with buttons as rows (icon then label, `font-size:15px`, `max-width:none`, `justify-content:flex-start`).
  - `#syncDot` is pinned at the bottom of the sidebar.
  - The sidebar's left edge is `max(0px, 50vw - 640px)`.
  - `body` bottom padding becomes `24px`, and `#toast` bottom becomes `24px`.
  - `.sheet` uses `align-items:center`. `.sheet-card` gets `border-radius:24px` and `max-height:85vh`, and `.sheet-card.wide` gets `max-width:760px`.
  - The `pop` animation replaces `up` on wide screens.

  Also add the `openSheet` class parameter.
- [ ] **Step 4: Run** `node --test tests/*.test.mjs`. Expected: all pass (36 old + 7 new).
- [ ] **Step 5: Commit** `git add index.html tests && git commit -m "Wide screens: sidebar, capped frame and centred sheets"`

### Task 2: Columns on every screen

**Files:**
- Modify: `index.html`: add `wide()`/`cols()` near `refreshCard`; edit `viewHome`, `viewDebts`, `viewSavings`, `viewSpending`, `viewAccounts`; add CSS to the wide block; add a `matchMedia` listener next to the other `window` listeners (~line 1520)
- Test: `tests/layout.test.mjs` (append)

**Interfaces:**
- Consumes: the wide CSS block from Task 1.
- Produces:
  - `const WIDE = matchMedia('(min-width:1024px)')` and `wide() → boolean` (`WIDE.matches`).
  - `cols(items: Array<[html: string, col: 0|1|2|3, rank: number]>, n: 2|3) → string`.
    - Phone (`!wide()`): items joined in array order.
    - Wide: column 0 items first (full width, in array order), then `<div class="cols n${n}">` containing one `<div class="col">` per column 1..n, each with its items sorted by `rank`.
  - Each view passes its cards in phone order with [col, rank] per the Global Constraints table.
  - Debts groups are wrapped in `<div class="dgroup">…cards…</div>` only when `wide()`, so the phone DOM is unchanged.
  - `WIDE.addEventListener('change', () => safeRender())`.
  - CSS:
    - `.cols{display:grid;gap:14px;min-height:0}`, with `.cols.n2{grid-template-columns:1fr 1fr}` and `.cols.n3{grid-template-columns:repeat(3,minmax(0,1fr))}`.
    - `.col{display:flex;flex-direction:column;gap:14px;overflow-y:auto;min-height:0}`.
    - `#view` becomes a flex column filling the window height on wide screens.
    - `.dgroup{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}`.
    - `.acct-grid` gets 5 columns on wide screens.
    - Below 1200px, Spending's `.cols.n3` drops to 2 columns, with col3 moving under col2. This is the spec's allowed tuning; decide it with a screenshot at 1100px and ledger the ruling either way.

- [ ] **Step 1: Write failing tests** (append):
  - `wide: spending has 3 columns with the listed cards`. `[...document.querySelectorAll('.cols.n3 > .col')].map(c => [...c.children].map(sig))` equals `[["Spent this week","budgetCard"],["ringCard","rcptCard","flowCard"],["This week","calCard","subsCard"]]`.
  - `wide: home, savings, debts and accounts columns`. The same check per the table. Debts col2 holds `.dgroup` elements with 2 grid columns. Accounts has `.acct-grid` above `.cols.n2`, and the 5 account cards share one `top`.
  - `wide: typical week fits`. After `seedTypicalWeek`, on each tab, `scrollingElement.scrollHeight <= innerHeight + 1`, and every `.col` has `scrollHeight <= clientHeight + 1`. If Spending's col3 can't fit 10 purchases plus the calendar at 900px, don't loosen the test silently: ledger a ruling and tell the owner.
  - `wide: busy week scrolls inside the column`. With 20 purchases, on Spending the page doesn't scroll and col3 has `scrollHeight > clientHeight`. *(Review Focus 5)*
  - `wide: no horizontal overflow at 1024 and 1280`. On every tab, `scrollWidth <= innerWidth`, and every `.card` lies within its `.col`. *(Review Focus 2)*
  - `wide: ring arrows keep the card in its column`. Click `ring-range` Month, then check `#ringCard` is still inside col2. *(Review Focus 3)*
  - `resize: crossing 1024 with Log spending open keeps the sheet and the typed amount`. Open add-exp at 1440, type 15 into `#eAmt`, set the viewport to 800×900, and check the sheet is still open, `#eAmt` value is `"15"`, and `.cols` is gone after the input blurs. *(Review Focus 1)*
  - Re-run `phone: card order per tab is unchanged`. It must still pass.
- [ ] **Step 2: Run** `node --test tests/layout.test.mjs`. Expected: the new wide tests fail and the phone tests pass.
- [ ] **Step 3: Implement** the Interfaces above.
- [ ] **Step 4: Run** `node --test tests/*.test.mjs`. Expected: all pass. Take screenshots of each tab at 1440×900 with `seedTypicalWeek` (scale 2) and at 1100×800, and check them by eye.
- [ ] **Step 5: Commit** `git commit -am "Wide screens: columns on every screen"`

### Task 3: Receipt folders and viewer on wide screens

**Files:**
- Modify: `index.html` `sheetFolder` (pass `'wide'` to `openSheet`), the wide CSS block
- Test: `tests/layout.test.mjs` (append)

**Interfaces:**
- Consumes: `openSheet(html, cls)` from Task 1.
- Produces:
  - The folder sheet uses `.sheet-card.wide` on wide screens. The class is applied only when `wide()`.
  - Wide CSS: `.sheet-card.wide .rgrid{grid-template-columns:repeat(auto-fill,minmax(130px,1fr))}`, and `.zoom.zfull img{max-height:calc(100vh - 140px)}` (unchanged layout, larger cap).
  - `.zoom` keeps `z-index:40`, above the sidebar's z-index (set the sidebar at 10 or lower).

- [ ] **Step 1: Write failing tests** (append):
  - `wide: folder window is 760px and shows ≥ 4 previews per row`. Seed 6 Groceries receipts with photos in IDB and open the folder. `.sheet-card` width is 760±2, and the first 4 `.rthumb` share one `top`.
  - `wide: viewer covers the sidebar`. Open a receipt and check `document.elementFromPoint(100, 450)` is inside `.zoom`. *(Review Focus 4)*
  - `phone: folder sheet unchanged`. At 375px, `.sheet-card` doesn't have the `wide` class and `.rgrid` has 3 columns.
- [ ] **Step 2: Run** `node --test tests/layout.test.mjs`. Expected: the first test fails, and the other two may already pass (they're guards).
- [ ] **Step 3: Implement** the Interfaces above.
- [ ] **Step 4: Run** `node --test tests/*.test.mjs`. Expected: all pass. Take final screenshots at 1440×900, scale 2: each tab, Log spending open, a folder open, and the viewer. Send them to the owner.
- [ ] **Step 5: Commit** `git commit -am "Wide screens: wider receipt folders and viewer"`, then push to `claude/nice-davinci-ofanny`.
