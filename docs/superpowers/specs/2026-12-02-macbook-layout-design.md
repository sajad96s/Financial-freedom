# MacBook layout: design

Date: 2026-12-02 · Status: draft, for approval · Scope: `index.html`

## Intent

The owner wants to do everything they do on the phone on their MacBook too, and to see more at once without scrolling, the same way as their Haul Ledger app (`sajad96s/Haul-ledger`, `docs/superpowers/specs/2026-12-02-macbook-layout-design.md`). The current look stays.

Today, wide windows show the phone layout:
- `header` and `main` are capped at 560px and centred.
- The five tabs (`#tabs`: Home, Debts, Savings, Spending, Accounts) are pinned to the bottom.
- Every add or edit opens a bottom sheet (`.sheet` / `.sheet-card`, 560px).

## Goals

- At 1440×900, a typical week fits on one screen on every tab without page scrolling. A typical week means a handful of debts, up to 10 purchases and a few subscriptions.
- Every phone feature works the same on the laptop, with the same navigation.
- Sheets open as centred windows.
- Receipt folders and the photo viewer use the extra space.

## Non-goals

- Any change on phones. Below the breakpoint, every screen looks and behaves exactly as today, in the same order.
- New features, keyboard shortcuts, a split view or side panel.
- A separate tablet design. Windows narrower than the breakpoint keep the phone layout.

## Anti-goals

- The phone layout must not regress. All 36 existing tests must still pass at the default 375px viewport.
- No new colours or fonts. Reuse the existing `:root` tokens and component classes.

## Approaches

| | Approach | Trade-off | Verdict |
|---|---|---|---|
| A | Sidebar navigation, cards in columns per screen, sheets as centred windows, all at ≥1024px | Mostly CSS. Phone code paths are unchanged. | **Chosen** (the owner agreed there's one sensible way) |
| B | Split view, with the screen on the left and the task on the right | Totals stay visible while typing, but it squeezes the columns and changes behaviour | Ruled out: the owner picked centred windows over a side panel |
| C | Widen the column and keep the bottom tabs | Cheapest, but bottom tabs feel odd on a laptop and Spending still scrolls | Dropped (as in Haul Ledger) |

The owner chose a **centred window** over a **side panel** for sheets.

## The design

### Breakpoint and frame

- **Breakpoint:** `@media (min-width:1024px)` *(builder's call, same as Haul Ledger)*. Below it, nothing changes.
- **Frame:** the content area (everything right of the sidebar) is capped at about 1280px total including the sidebar, and centred. On wider screens only the margins grow.
- **Phone padding:** the bottom padding reserved for the tab bar (`body` `86px`) and the toast's raised position (`bottom: 96px`) drop to normal spacing on wide screens.

### Sidebar

- `#tabs` (the same `<nav>`, same buttons, same `data-act="tab"`) becomes a fixed left sidebar, about 220px wide.
- The buttons stack vertically, each showing its icon and label in a row. The active tab is marked the same way as on the phone (`.on`).
- The logo and "Financial Freedom" sit at the top of the sidebar.
- The sharing status (the existing `syncLine()` text) sits at the bottom. *(Builder's call: if it's simpler, the header's week line can stay above the content instead.)*

### Screens

Columns use the existing card components and gaps (14px, as in `main`). Column contents are listed top to bottom.

- **Home** (2 columns)
  1. This Friday's deposit (with the split and quick actions)
  2. Wells Fargo accounts, Savings progress, Coming up
- **Debts** (2 columns)
  1. Total owed (with its due-this-month row)
  2. The Credit cards, Loans and Monthly bills groups. Within each group, the debt cards sit two per row. The empty state spans the column.
- **Savings** (2 columns)
  1. The Family and Truck fund cards
  2. Saved per week, Friday history
- **Spending** (3 columns)
  1. Spent this week (with Scan receipt / Add photo / Log spending), Weekly limits
  2. Spending by category, Receipts, Money in vs out
  3. This week (purchase list), Daily spending, Subscriptions
- **Accounts**
  - Full width on top: Total across Wells Fargo, with the five account cards (`.acct-grid`) in one row of five.
  - Below: Share with your wife, and Backup (with the storage line), side by side.

### Phone order

On phones, each screen keeps its exact current card order. The wide-screen grouping must not reorder the DOM as phones see it.

How to achieve this is the builder's call. Two options:
- CSS grid placement on wide screens.
- Column wrappers that are `display:contents` on phones, with `order` where needed.

A test checks the phone order of every screen's cards.

### Long columns

If a column still runs long (an unusually busy week), the builder decides between two options:
- that column scrolls on its own (as Haul Ledger does)
- the page scrolls

The goal is the typical week fitting, not a hard no-scroll rule.

### Sheets as centred windows

On wide screens:
- `.sheet` centres its card vertically and horizontally.
- `.sheet-card` gets all four corners rounded (24px), a max height of about 85vh with its own scroll, and the same width (560px).
- The grab handle (`.grab`) is hidden.
- The open animation becomes a short fade and scale, honouring `prefers-reduced-motion` as today.
- The dimmed backdrop and tap-outside-to-close work as today.

### Receipts

- **Folder window:** the folder sheet (`sheetFolder`) is wider, about 760px, and its `.rgrid` shows 4 to 5 previews per row.
- **Photo viewer** (`.zoom.zfull`): the photo fits the window height, with the details and Close beneath it, as today. Only the size grows.

### Unchanged

The sign-in and sharing flows, the scanner, all copy, all data and sync behaviour.

## Testing

Mirror Haul Ledger's `tests/layout.test.mjs`, using the existing `tests/helpers.mjs` (`openApp({width, height})`).

At 1440×900:
- The sidebar is visible on the left and the bottom tabs are not.
- Spending has three columns with the listed cards in each.
- The other screens have the listed columns.
- A sheet opens centred.
- With a seeded typical week, `document.scrollingElement.scrollHeight <= innerHeight` on each tab.

At 375×812:
- The tabs are at the bottom.
- Card order on each screen matches today's.
- The existing 36 tests stay green.

At 1024 and 1280 widths, nothing overflows horizontally (no horizontal scroll, no clipped cards).

Screenshots at 1440×900 of each tab and an open sheet go to the owner.

## Left to the builder

- Exact column widths and gaps within the existing spacing.
- Breakpoint tuning between 1024 and 1280px. For example, Spending could drop to 2 columns below about 1200px if three don't fit.
- Whether the header's week line moves into the sidebar or stays above the content.
- How phone order is preserved (see Phone order above).
