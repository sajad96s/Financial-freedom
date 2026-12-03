# Finance Restyle Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give every card the reference screenshots' structure (sentence-case title, headline number, comparison pill, solid icon tiles, list rows) in the app's own colours, and add the Top stores and Daily bars cards.

**Architecture:**
- Every icon already goes through `ico(n, c, cls)` (index.html:298). Restyling `.ico` as a solid tile changes all icons at once, and an `.ico.line` variant keeps thin icons where the spec wants them.
- Three small helpers, `cardHead`, `pill` and `row`, give the cards one structure.
- Each task reworks a group of cards and leaves every `data-act`, id and calculation as it is.

**Tech Stack:** vanilla JS/CSS in `index.html`. Tests: `node --test tests/*.test.mjs` (Node 22 + pre-installed Playwright; helpers in `tests/helpers.mjs`, including `seedTypicalWeek`, `cardOrder` and `openApp({width,height,scale})`).

**Spec:** `docs/superpowers/specs/2026-12-03-finance-restyle-design.md`

## Global Constraints

- **Colours:** only the existing `:root` tokens and `CAT_COLORS`. No new font.
- **Behaviour:** every existing `data-act`, `data-id`, element `id` and calculation is unchanged. All 57 existing tests stay green; a test is edited only where its asserted text or order changed on purpose, and each such edit gets a ledger ruling.
- **Pill copy:**
  - less: `${n}% less than ${label}` (class `pill green`)
  - more: `${n}% more than ${label}` (class `pill yellow`)
  - zero: `Same as ${label}`
  - previous period 0: no pill (`''`)
  - `n` is rounded and absolute
- **Card titles** keep the `.label` class (`cardSig` and the tests read it). Their CSS becomes sentence case: no `text-transform`, `font-size:15px`, `color:var(--text)`, `font-weight:600`, `letter-spacing:0`.
- **Solid tile:** `.ico` gets `background:var(--c)` and `color:var(--bg)`. `.ico.line` keeps the old look (transparent background, `color:var(--c)`) and is used only by the Home quick-question tiles.
- **New Spending phone order:** `Spent this week, ringCard, storesCard, rcptCard, budgetCard, dailyCard, calCard, flowCard, subsCard, This week`
- **New Spending MacBook columns:**
  - col1 `[Spent this week, budgetCard]`
  - col2 `[ringCard, storesCard, rcptCard, flowCard]`
  - col3 `[This week, dailyCard, calCard, subsCard]`
- **Screenshots** of every tab at 375×812 and 1440×900 (scale 2) are sent to the owner at the end of every task.

## Review Focus

1. **A week or month with no purchases, and the very first week of use.** Pills are hidden, Top stores shows "No purchases this month yet.", Daily bars draws all-empty days, and the ring shows its existing empty state. Tested in Task 1 and Task 3.
2. **The 31st of a month after a 30-day month, and 1–3 March.** Daily bars' comparison range clamps to the previous month's length ("Feb 1 to 28"). Tested in Task 3.
3. **A store logged under different capitalisation or with trailing spaces** ("Kroger", "kroger "). It's grouped as one store, shown with its most recent spelling. Tested in Task 3.
4. **Long store or category names** in rows and tiles at 320px. They truncate with an ellipsis and never push the amount off the card. Tested in Task 1.
5. **Many subscriptions or purchases.** "This week" collapses to 5 rows plus View more, and expanding doesn't lose the delete ×. Tested in Task 4.

---

### Task 1: Foundations: tiles, titles, pills, rows; Spent this week

**Files:**
- Modify: `index.html`:
  - CSS: `.label` (line 28), `.ico` (92–95), new `.pill`, `.row2`, `.inset`, `.big` usage
  - helpers near `ico` (~298)
  - `viewSpending` Spent card (~760)
  - `viewHome` `tile()` (~556) to use `ico(...,'line')`
- Create: `tests/restyle.test.mjs`

**Interfaces:**
- Produces (globals):
  - `pctChange(cur: number, prev: number) → number|null`: `prev > 0 ? Math.round((cur - prev) / prev * 100) : null`.
  - `pill(pct: number|null, label: string) → string`: copy and classes per Global Constraints, as `<span class="pill …">…</span>`.
  - `cardHead(title: string, big: string, pillHtml = '', right = '') → string`:
    ```html
    <div class="row"><div class="label">${title}</div>${right}</div>
    <div class="big">${big}</div>${pillHtml}
    ```
    `big` and `pill` are omitted when empty.
  - `row({icon, name, detail, amount, attrs = '', after = ''}) → string`: `<div class="item row2" ${attrs}>${icon}<div class="grow"><div class="nm ellip">${name}</div><div class="small muted ellip">${detail}</div></div><b class="amt">${amount}</b>${after}</div>`. The `.row2` grid is `auto 1fr auto auto` with gap 12px and min-width 0 throughout.
  - `insetTotal(label, amount) → string`: `<div class="inset row"><span class="muted">${label}</span><b>${amount}</b></div>` (a `--card2` background, 12px radius, padding 12px 14px, margin-top 10px).
- **Spent this week:** `cardHead('Spent this week', fmt(total), pill(pctChange(total, lastTotal), 'last week'))`. The muted "Since Friday…" line stays under the pill. The buttons are unchanged.

- [ ] **Step 1: Write failing tests** in `tests/restyle.test.mjs`:
  - `pill: wording`:
    - `pill(pctChange(92,100),'last week')` contains `8% less than last week` and class `green`
    - `pctChange(122,100)` gives `22% more than last week` with class `yellow`
    - `pctChange(100,100)` gives `Same as last week`
    - `pctChange(50,0)` is `null` and `pill(null,'x')` is `''`
  - `tiles: a category icon is a solid tile`: on Spending, the first `#ringCard .ico` has a computed `background-color` equal to its `--c` (resolve it by comparing with a probe element styled `background:var(--c)`).
  - `tiles: quick-question icons stay line icons`: on Home, `.tile .ico` has class `line` and a transparent background.
  - `titles: sentence case`: `.label` computed `text-transform` is `none`.
  - `spent card: pill compares with last week` (*Review Focus 1*):
    - Seed 100 last week and 92 this week. `#view` first card text matches `/8% less than last week/`.
    - With nothing last week, there is no `.pill` in that card.
  - `rows: long names truncate at 320px` (*Review Focus 4*): render `row({name:'A very long store name that goes on and on', amount:'$1,234.56'})` into a 320px card. The `.amt` right edge is ≤ the card's right edge, and `.nm` has `text-overflow: ellipsis`.
- [ ] **Step 2: Run** `node --test tests/restyle.test.mjs`. Expected: FAIL (`pctChange is not defined` etc.).
- [ ] **Step 3: Implement** the Interfaces above and the CSS from Global Constraints.
- [ ] **Step 4: Run** `node --test tests/*.test.mjs`. Expected: all pass. Take and check the screenshots, then send them.
- [ ] **Step 5: Commit** `git add index.html tests && git commit -m "Restyle foundations: solid icon tiles, sentence-case titles, pills and rows"`

### Task 2: Ring, weekly limits, money in vs out

**Files:**
- Modify: `index.html` `donutSVG`/`ringBlock`/`ringCard` (~640–660), `budgetCard`, `flowCard`, CSS `.donut`, `.legend`, `.bar`
- Test: `tests/restyle.test.mjs` (append)

**Interfaces:**
- Consumes: `cardHead`, `row`, `pill` from Task 1.
- Produces:
  - **Ring:**
    - `stroke-width` 16 with `stroke-linecap="round"`.
    - Each segment's dash is shortened by a gap of `min(6, len*.3)` plus the cap allowance.
    - The legend becomes a vertical list of `.lrow` buttons (keeping `data-act="ring-sel"` and `data-id`): a dot in the category colour, the name, a muted `%`, and the amount on the right.
    - The selected/dim behaviour is unchanged.
    - The title row keeps the Week/Month `seg()` as `right`.
  - **Weekly limits:**
    - `.bar` height 10px.
    - Each row: name on the left, status on the right (`$40 left` / `Over by $12` / `No limit set`), in the same colour classes as today, with the bar below. The spent `$56 / $100` moves into the detail line.
    - `data-act="edit-limit"` is unchanged.
  - **Money in vs out:**
    - `cardHead('Money in vs out', (net<0?'−':'+') + fmt0(Math.abs(net)), '', seg(...))`, with the big number in `green`/`red`.
    - Then two `.iobar` rows: label left, amount right (`+$4,830` green / `−$2,847` red), and a 10px rounded bar whose width is `amount / max(in, out) * 100%`.
    - The existing `.vchart` and legend stay below, under a muted "Last 8 weeks" (or "Last 6 months") line.

- [ ] **Step 1: Write failing tests** (append):
  - `ring: rounded segments and a list legend`: `#ringCard circle.ds` has `stroke-linecap` `round`, and `#ringCard .lrow` count equals the number of categories with spending. The first `.lrow` text matches `/\d+%/` and `/\$/`. Clicking `.lrow` still sets `ui.ringSel`.
  - `limits: amount left on the right`: set `state.limits.Groceries = 100` and spend 60. The Groceries row's last text node is `$40 left` with class `green`. With 120 spent, it reads `Over by $20` with class `red`.
  - `in vs out: headline net and two bars`: seed a deposit of 1000 this week and 400 spent. `#flowCard .big` is `+$600` with class `green`. The `.iobar` widths are 100% and 40% (±1). `.vchart` is still present.
- [ ] **Step 2: Run** `node --test tests/restyle.test.mjs`. Expected: the new tests fail.
- [ ] **Step 3: Implement** the Interfaces above.
- [ ] **Step 4: Run** `node --test tests/*.test.mjs`. Expected: all pass. Take and check the screenshots, then send them.
- [ ] **Step 5: Commit** `git commit -am "Restyle ring, weekly limits and money in vs out"`

### Task 3: New cards: Top stores and Daily bars

**Files:**
- Modify: `index.html` (add `storesIn`, `storesCard`, `sheetStores`, `dailyCard`, and the `stores-more` action), `viewSpending` items, CSS `.dbars`
- Modify: `tests/layout.test.mjs` (Spending phone order and MacBook columns, per Global Constraints)
- Test: `tests/restyle.test.mjs` (append)

**Interfaces:**
- Consumes: `cardHead`, `row`, `pill`, `pctChange`, `cols()`.
- Produces:
  - `storesIn(a, b) → [{name, count, total, cat}]`.
    - Grouped by `mkey(e.note || e.cat)`.
    - `name` is the trimmed spelling of the most recent purchase, and `cat` is that purchase's category.
    - Sorted by `total` desc, then `name`.
  - `storesCard()`, with `id="storesCard"`.
    - Title "Top stores" and a muted "This month" on the right. No big number.
    - The top 3 as `row({icon: catIco(cat), name, detail: count + (count === 1 ? ' purchase' : ' purchases'), amount: fmt(total)})`.
    - If there are more: a `.more` row `+${n} View more` with `data-act="stores-more"`, which opens `sheetStores()` (all rows, same format, title "Top stores · December").
    - Empty: `<div class="empty">No purchases this month yet.</div>`.
  - `monthCompare(now = today()) → {cur, prev, label}`.
    - `d = now.getDate()`.
    - `cur = spentIn(monthStart(now), addDays(now, 1))`.
    - The previous month's start is `pm`, and `pd = Math.min(d, dim(pm))`.
    - `prev = spentIn(pm, addDays(pm, pd))`.
    - `label = MON[pm.getMonth()] + ' 1 to ' + pd`.
  - `dailyCard()`, with `id="dailyCard"`.
    - `cardHead('Spending this month', fmt0(cur), pill(pctChange(cur, prev), label))`.
    - A `.dbars` flex row with one `<i>` per day of the month.
      - Past days: `height = max(3px, v/max*100%)`, `background:var(--muted)`.
      - Today: class `today`, `background:var(--text)`.
      - Future days: class `fut` (a 2px dashed stub).
    - Under it, `MON d` 1 on the left and "Today" under today's bar (absolutely positioned at its x%).
  - Spending `cols()` items use the new order and columns.

- [ ] **Step 1: Write failing tests** (append) and update the layout tests' Spending order and columns (ledger the edit):
  - `stores: grouped case-insensitively, most recent spelling` (*Review Focus 3*): purchases "Kroger" 10 (Dec 1), "kroger " 5 (Dec 2) and "Aldi" 20. `storesIn` gives `[{name:'Aldi',count:1,total:20},{name:'kroger',count:2,total:15}]`.
  - `stores: top 3 then View more opens a sheet with all`: 5 stores, then 3 `.row2` and the text `+2 View more`. Clicking opens a sheet with 5 `.row2`.
  - `stores: empty month`: shows `No purchases this month yet.`
  - `daily: one bar per day, today highlighted, future dashed`: `#dailyCard .dbars i` count equals `dim(y, m)`. Exactly one `.today`, at index `today.getDate() - 1`. The `.fut` count equals days remaining.
  - `daily: comparison clamps to the shorter previous month` (*Review Focus 2*): `monthCompare(new Date(2027, 2, 31)).label` is `Feb 1 to 28`, and `monthCompare(new Date(2026, 11, 3)).label` is `Nov 1 to 3`.
  - `daily: empty month draws empty bars and no pill` (*Review Focus 1*).
- [ ] **Step 2: Run** `node --test tests/*.test.mjs`. Expected: the new tests and the updated layout tests fail.
- [ ] **Step 3: Implement** the Interfaces above.
- [ ] **Step 4: Run** `node --test tests/*.test.mjs`. Expected: all pass. Take and check the screenshots, then send them.
- [ ] **Step 5: Commit** `git commit -am "Add Top stores and Daily bars cards"` (plus any new test files)

### Task 4: Calendar, subscriptions, This week

**Files:**
- Modify: `index.html` `calCard` (~700), `subsCard`, `viewSpending` "This week" item, the actions object (`week-more`), CSS `.cal .d`, `.calpage`
- Test: `tests/restyle.test.mjs` (append)

**Interfaces:**
- Consumes: `cardHead`, `row`, `pill`, `monthCompare`, `insetTotal`.
- Produces:
  - **Calendar:**
    - Title "Daily spending", with the month arrows on the right. Big number: the month total.
    - Pill only when the shown month is the current one: `pill(pctChange(cur, prev), label)` from `monthCompare()`.
    - A day with spending: `<button class="d has" style="--c:${catColor(top)};--a:${alpha}">${svg(CAT_ICON[top])}</button>`, where `top` is the category with the largest total that day and `alpha = .25 + .6*Math.pow(v/max,.7)`. The background is `color-mix(in srgb,var(--c) calc(var(--a)*100%),transparent)`, and the icon is coloured `var(--c)`.
    - Today gets class `today` (a 2px outline in `var(--green)`). Future days stay faint, and days with no spending show a small dot.
    - `data-act="cal-day"` and `data-id` are unchanged. The day number moves to an `aria-label` (`"Dec 2, $35"`) so it isn't lost to screen readers.
  - **Subscriptions:**
    - Each row uses `row({icon: calPage(d), name, detail:'Monthly', amount: fmt(s.amount), attrs: data-act="edit-sub" …})`.
    - `calPage(date)` renders `<span class="calpage"><b>${MON[m].toUpperCase()}</b><span>${date.getDate()}</span></span>`: a 36×40 rounded box with a red (`var(--red)`) top strip.
    - The rows are followed by `insetTotal('Monthly total', fmt(subsMonthly()))`, then "+ Add subscription".
  - **This week:**
    - Title "This week", with a muted `fmt(total)` on the right.
    - The first 5 rows use `purchaseRow` restyled to `row()` (keeping `clipMark`, `data-act="open-exp"` and the delete ×).
    - If there are more than 5 and `!ui.weekAll`, a `.more` row `+${n} View more` with `data-act="week-more"`. That sets `ui.weekAll = true` and refreshes, and `ui.weekAll` resets on tab change.

- [ ] **Step 1: Write failing tests** (append):
  - `calendar: day tile shows the biggest category`: Dec 2 has Groceries 30 and Gas 10. `.cal .d.has[data-id=<Dec 2>]` style contains Groceries' colour and its svg matches the cart icon markup.
  - `calendar: today outlined and pill only for the current month`: `.d.today` count is 1. After `cal-nav -1`, there is no `.pill` in `#calCard`.
  - `subs: calendar-page dates and monthly total`: with Netflix (day 5) and Spotify (day 12), each `.calpage` shows a month abbreviation and day number. `.inset` text matches `/Monthly total\s*\$27\.48/`.
  - `this week: 5 rows then View more expands with delete kept` (*Review Focus 5*): 9 purchases give 5 `.row2` and `+4 View more`. A click gives 9 `.row2`, each with `[data-act="del-exp"]`.
- [ ] **Step 2: Run** `node --test tests/restyle.test.mjs`. Expected: the new tests fail.
- [ ] **Step 3: Implement** the Interfaces above.
- [ ] **Step 4: Run** `node --test tests/*.test.mjs`. Expected: all pass. Take and check the screenshots, then send them.
- [ ] **Step 5: Commit** `git commit -am "Restyle calendar, subscriptions and this week's purchases"`

### Task 5: Home, Debts, Savings, Accounts

**Files:**
- Modify: `index.html`: `viewHome` (deposit, Wells Fargo accounts, Savings progress, Coming up), `viewDebts` (Total owed, debt cards), `viewSavings` (fund cards, charts), `viewAccounts` (total, account cards, sharing, backup)
- Test: `tests/restyle.test.mjs` (append)

**Interfaces:**
- Consumes: `cardHead`, `row`, `insetTotal`.
- Produces:
  - **Home, Wells Fargo accounts:**
    - `cardHead('Wells Fargo accounts', fmt(total))`.
    - One `row()` per account: `acctIco`, name, note, balance, with `data-act="tab" data-id="accounts"`.
    - Then `insetTotal('Total', fmt(total))`.
    - This replaces the horizontal `.mchip` scroller.
  - **Home, Coming up / Savings progress:**
    - Coming up rows use `row()`, keeping `data-act="open-debt"` and the due text as the detail.
    - Savings progress keeps the fund bars under a `cardHead`.
  - **Debts:** `Total owed` uses `cardHead('Total owed', fmt(owed))` with the paid-off bar and grid unchanged. Each debt card's top row uses `debtIco(x,'lg')` (now a solid tile) and the existing content.
  - **Savings and Accounts:** titles move to `cardHead`. Tiles change via CSS. No other markup changes.
  - **Phone order** of these tabs is unchanged (the existing layout test guards it).

- [ ] **Step 1: Write failing tests** (append):
  - `home accounts: list rows with a total bar`: with balances 100 and 250 on two accounts, the Wells Fargo card has 5 `.row2` and `.inset` text `Total $350.00`. Clicking a row switches `ui.tab` to `accounts`.
  - `home coming up: rows keep open-debt`: with 1 debt due in 3 days, the Coming up `.row2[data-act="open-debt"]` count is 1.
  - `debts: total owed headline`: `#view .card .big` first text equals `fmt(owed)`, and debt cards have `.ico.lg` with a solid background.
- [ ] **Step 2: Run** `node --test tests/restyle.test.mjs`. Expected: the new tests fail.
- [ ] **Step 3: Implement** the Interfaces above.
- [ ] **Step 4: Run** `node --test tests/*.test.mjs`. Expected: all pass. Take the final screenshots of every tab at 375×812 and 1440×900, plus 320×640 for Spending, then send them.
- [ ] **Step 5: Commit** `git commit -am "Restyle Home, Debts, Savings and Accounts"`, then push to `claude/nice-davinci-ofanny`.
