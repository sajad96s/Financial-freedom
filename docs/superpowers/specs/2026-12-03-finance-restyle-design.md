# Finance-app restyle: design

Date: 2026-12-03 · Status: draft, for approval · Scope: `index.html`

## Intent

The owner wants the app to look like the screenshots of a personal-finance app they shared. They want its layout and style, while keeping their own look: a dark green-tinted background, green and red, rounded cards and colourful graphs. Every card in their list already exists (from the earlier design refresh, commit `e3668a8`). The gap is how the cards look, plus two new cards.

## What we take from the screenshots

- **Card structure:**
  - a sentence-case title (no small uppercase labels)
  - a big headline number
  - a small comparison pill under it ("8% less than last week")
  - then the content
- **List rows:** a solid rounded icon tile, a name with a muted detail line under it, and the amount on the right. Lists end with a "+N View more" row or a total row in a darker inset bar ("Monthly total $41.40").
- **Solid icon tiles:** a rounded square filled with the item's colour and a dark symbol, like app icons.
- **Thicker, rounded bars** and rings with rounded ends and gaps.

## What we keep

- **Colours:** the existing `:root` tokens (`--bg #0a0f0c`, `--card`, `--card2`, `--line`, `--green`, `--red`, `--yellow`, `--blue` and the others), `CAT_COLORS`, and the existing font stack. No neutral-charcoal palette, and no new font.
- **Rounded cards:** the existing radius stays.
- **Branding:** the app's own name and logo. Nothing from the screenshots' branding, serif headlines or onboarding screen.
- **Behaviour:** every action, sheet, calculation, sync path, the receipt features and the MacBook layout. All 57 tests stay green. The phone card order changes only to insert the two new cards (see Order).

## Goals

- Every card listed below follows the card structure and uses the shared pieces.
- Two new cards: **Daily bars** and **Top stores**.
- It looks right at 375px and on the MacBook layout, in the existing columns.

## Non-goals

- Bank linking, AI questions or any new data source. The new cards use data already in `state`.
- A light theme.
- Changing any number the app calculates (except the new comparisons, defined below).

## Anti-goals

- Breaking any feature or test.
- Losing information a card shows today. For example, the 8-week in/out history stays, and each debt's "% paid off" and next payment stay.

## Approaches

| | Approach | Trade-off | Verdict |
|---|---|---|---|
| A | Shared building blocks (card header, list row, icon tile) used to rework each card, plus the two new cards | Touches a lot of markup, but consistently. Behaviour is untouched. | **Chosen by the owner** |
| B | Colours and spacing only, no markup changes | Safe, but can't add headlines, pills, the ring list, calendar icons or the new cards | Rejected: about a third of the look |
| C | Rewrite the screens to match | Closest match, but it re-plumbs every tap, sheet and sync path | Rejected: risk to working features |

The owner chose to keep their own colours over the screenshots' neutral charcoal.

## The design

### Shared building blocks (new helpers in `index.html`)

- `cardHead(title, big, pill)`: the sentence-case title row (it can carry the existing right-side control, such as a Week/Month toggle), then the big number, then the optional pill.
- `pill(pct, label)`: returns `''` when there is nothing to compare (the previous period is 0).
  - Less spending shows a green pill: "8% less than last week".
  - More shows a yellow pill: "22% more than last week".
  - Red stays reserved for over-budget and money out.
  - Percentages are rounded. At 0% the pill reads "Same as last week".
- `row(icon, name, detail, amount, attrs)`: the list row. It keeps whatever `data-act`/`data-id` the old row had.
- `tile(iconName, color, size)`: the solid tile, filled with `color`, with the symbol stroked in `var(--bg)`. It replaces `ico()`/`catIco()`/`debtIco()`/`acctIco()`/`subIco()` output everywhere except the quick-question tiles and the tab bar. Those keep thin line icons, as in the screenshots.

Card titles become sentence case: "Spent this week", "Spending by category", "Weekly limits", "Money in vs out", "Subscriptions", "Daily spending", "Wells Fargo accounts", "Total owed", and so on. The existing `.label` style becomes the sentence-case title style.

### Cards

**Spending tab**
- **Spent this week:**
  - Headline: the week's total.
  - Pill: compared with last week (same Friday–Thursday span, full week).
  - The Scan / Add photo / Log buttons stay.
- **Spending by category (ring):**
  - Thicker segments (about 16px), rounded ends, small gaps.
  - The total and the period sit in the middle.
  - Under it, a list: coloured dot, category, a muted %, and the amount on the right.
  - Tapping a row keeps today's select-and-show-purchases behaviour.
  - The Week/Month toggle stays.
- **Top stores (new):** placed right after Spending by category.
  - Covers this month. Purchases are grouped by store name (`note`, falling back to category), sorted by total.
  - Each row: the store's tile (in the category colour of its most recent purchase), the name, "12 purchases", and the total.
  - It shows the top 3, then a "+N View more" row that opens a sheet with every store for the month.
  - Empty state: "No purchases this month yet."
- **Receipts:** gets the header style only. Its folders and arrows are unchanged.
- **Weekly limits:**
  - Thick rounded bars (about 10px).
  - Category name on the left, and "$40 left" or "Over by $12" on the right, coloured green, yellow or red as today.
  - "No limit set" stays muted.
- **Daily bars (new):** placed before Daily spending.
  - Headline: this month's spending so far.
  - Pill: compared with the same days of last month ("8% less than Nov 1 to 3").
  - One bar per day of the month, with today in white and future days as short dashes. "Dec 1" sits under the start and "Today" under today's bar.
- **Daily spending (calendar):**
  - Headline: the month total for the month shown.
  - Pill: compared with the same day range of the previous month. Only shown for the current month.
  - A day with spending shows a small tile with the icon of that day's biggest category, tinted in its colour. The tint gets stronger with the amount, so the heat-map information is kept.
  - Today is outlined.
  - Tapping a day stays as today. The month arrows stay.
- **Money in vs out:**
  - Headline: the net for the period, "+$1,983" in green, or "−$X" in red.
  - Two thick bars, "Money in" (green) and "Money out" (red), with the amounts on the right, scaled to the larger of the two.
  - The existing 8-period chart and legend stay below, slightly restyled. The Week/Month toggle stays.
- **Subscriptions:**
  - Each row has a calendar-page icon: a red strip with the month abbreviation and the day number under it, for the next charge date. Then the name, "Monthly", and the amount.
  - A "Monthly total" inset bar sits at the bottom.
  - "+ Add subscription" stays.
- **This week (purchases):**
  - Uses `row()`, showing the 5 newest, then "+N View more", which expands the list in place.
  - The paperclip receipt mark and delete × stay.

**Home tab**
- **Wells Fargo accounts:** headline is the total, then account rows (tile, name, note as the detail, balance), then a "Total" inset bar. Tapping still goes to Accounts.
- **Quick-question tiles:** darker tiles with a thin icon in the top-left and the question below. The preview line stays.
- **This Friday's deposit, Savings progress and Coming up:** header style and `row()`; same content.

**Debts tab**
- **Total owed:** headline and pill-free. The paid-off bar stays.
- **Each debt card:** a solid tile and the header style. Its "% paid off", progress bar and next-payment line stay.

**Savings tab:** the fund cards and charts get the header style and tiles only.

**Accounts tab:**
- **Total across Wells Fargo:** header style.
- **Account cards:** solid tiles.
- **Sharing and Backup:** header style.

### Order

Phone order on Spending becomes:
1. Spent this week
2. Spending by category
3. Top stores
4. Receipts
5. Weekly limits
6. Daily bars
7. Daily spending
8. Money in vs out
9. Subscriptions
10. This week

The other tabs keep their order.

On the MacBook layout:
- **Column 1:** Spent this week, Weekly limits
- **Column 2:** Spending by category, Top stores, Receipts, Money in vs out
- **Column 3:** This week, Daily bars, Daily spending, Subscriptions

The phone-order test is updated to the new Spending order, and only that.

## Testing

- **Existing tests:** all stay green. Tests that read old text (for example uppercase labels) are updated only where the text intentionally changed.
- **New tests:**
  - pill maths and wording, including when there is no previous period
  - Top stores grouping, sorting, top 3 and View more
  - Daily bars: day count, today highlighted, future days dashed, comparison range
  - calendar tiles: the biggest category per day; today outlined
  - subscriptions: the calendar-page date and the monthly total
  - money in/out bar widths
  - "This week" shows 5 rows, then View more
  - the updated phone order
- **Screenshots** at 375×812 and 1440×900 of every tab go to the owner after each step, to compare with their reference screenshots.

## Left to the builder

- Exact sizes within the existing spacing: tile sizes (about 36px in rows, 44px in headers), bar thickness, ring gap size.
- The symbol used for each category tile, from the existing `ICONS` set. New symbols can be added where one is missing (for example a coffee cup for Eating out).
- The wording of muted detail lines beyond the examples given.
