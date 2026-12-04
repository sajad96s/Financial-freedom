# Financial Freedom: design guidelines

The owner chose to **keep the app's own look**. New work reuses what exists; it does not introduce new colours, fonts or component styles. Full reasoning is in `docs/superpowers/specs/2026-12-03-finance-restyle-design.md` and `2026-12-02-macbook-layout-design.md`.

## Branding

- Name: **Financial Freedom** (Home Screen short name "Freedom").
- Logo: `logo.svg` (favicon/in-app), `logo.png.PNG` (source image), `apple-touch-icon.png`, `icons/` (192/512, maskable variants, 32px favicon).
- Nothing from other apps' branding (the restyle took layout ideas from screenshots of another finance app, not its branding, serif headlines or onboarding).

## Colours (`:root` in `index.html`; use the tokens, never new literals)

| Token | Value | Use |
|---|---|---|
| `--bg` | `#0a0f0c` | page background (dark, green-tinted); also manifest theme |
| `--card` | `#141b17` | cards |
| `--card2` | `#1c2520` | insets, pills, secondary surfaces |
| `--line` | `#26322b` | borders, dividers |
| `--text` | `#eef5f0` | main text |
| `--muted` | `#8c9c93` | secondary text |
| `--green` | `#22c55e` | good, under budget, savings |
| `--red` | `#f05252` | over budget, money out (reserved) |
| `--yellow` | `#f5b014` | caution, "more than last week" |
| `--blue` `--purple` `--pink` `--orange` | `#38bdf8` `#a78bfa` `#f472b6` `#fb923c` | chart and category colours |

Category colours (`CAT_COLORS`): Groceries green, Gas blue, Eating out pink, Kids purple, Household yellow, Personal orange, Other `#94a3b8`. Debt kinds (`KIND_COLOR`): card purple, loan blue, bill green.

Dark theme only. A light theme was explicitly out of scope.

## Type

System font stack only: `-apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, sans-serif`. No web fonts. Numbers use `font-variant-numeric: tabular-nums`. Headline numbers: `.big` (40px, 800), `.mid` (21px, 700).

## Components and patterns (from the restyle)

- **Card:** `.card`, rounded 20px, `--card` with a `--line` border. Structure: sentence-case title (`.label`), big headline number, optional comparison pill, then content.
- **Titles are sentence case** ("Spending by category", "Weekly limits"). No small uppercase labels.
- **Comparison pill:** green for less spending, yellow for more, "Same as last week" at 0%; omitted when there's nothing to compare. Red stays reserved for over budget and money out.
- **List rows:** solid rounded icon tile filled with the item's colour and a dark symbol, name, muted detail line, amount on the right. Lists end with a "+N View more" row or a total row in a darker inset bar.
- **Line icons** stay only in the tab bar and the quick-question tiles.
- **Bars and rings:** thick, rounded ends, small gaps.
- **Sheets:** bottom sheets on phones; centred windows on wide screens.
- **Animation:** subtle, honours `prefers-reduced-motion` (`RM`).

## Layout

- **Phone (below 1024px):** header + single column capped at 560px, bottom tab bar (Home, Debts, Savings, Spending, Accounts). Must not change when desktop work is done.
- **Wide (1024px and up):** fixed left sidebar (~220px) with logo and sync status, content frame capped around 1280px, cards in columns on every screen so a typical week fits on one screen at 1440×900. Crossing 1024px re-lays the page at once, keeping cursor and typed text.

## Copy style

Plain, friendly, specific sentences ("Left to spend until Thursday", "The receipt photo isn't on this phone yet..."). Messages say what to do next. The sharing card speaks to the owner ("Share with your wife").

## Design rules to preserve

- No information a card shows today may be lost in a redesign.
- New cards reuse `.card`, list rows, `.small.muted`, `.btn-small`/`.btn-block`.
- Anything read automatically shows a confirm sheet before saving.

## Affirm loan cards

Use the Monthly bills amount size and truncate the merchant name to one line while keeping the full name on the edit button. Show the next payment, count left, and applicable badge together. The green “Due this week” badge uses the same Friday through Thursday window as the split. The shared progress track uses a gradient based on the app's green. Use original principal when available, the plan count otherwise, and tracked balance changes when neither is known. In the summary, project the last payment month from dated active loans only. Put the green “Mark paid” button on the right.
