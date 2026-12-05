# Bank statement reader — design

_Owner request, 2026-12-03/04 (voice): upload the monthly bank statement PDFs so the app reads and analyses the numbers and flags anything that doesn't match what's logged. Start with the personal spending account; it goes in the Accounts tab, not Home. Owner confirmed it should read any of his Wells Fargo statements._

## What it does

- Accounts → **Bank statements** → **Read a statement** picks a Wells Fargo statement PDF.
- The PDF is read on the phone with PDF.js (`vendor/pdfjs`, the same copy Haul Ledger uses). It is never uploaded.
- It reads the statement period, account's last four digits, beginning and ending balance, the Deposits and Withdrawals totals, every transaction (date, description, deposit or withdrawal, ending daily balance) and "Items returned unpaid".
- **Check:** the lines it read must add up to the statement's own totals, and beginning + in − out must equal the ending balance. It says "Totals match" or shows both sets of numbers.
- **Needs a look:** bank fees (overdraft etc.), payments returned unpaid, days that ended below $0.
- **Card spending** (personal spending account): each card purchase is matched to logged spending by amount and date (purchase date −3 days to posting date +3 days). Missing ones get **Add** or **Add all**; nothing is added without a tap.
- **Bills and Affirm:** payments matched to Debts and Affirm loans by name or amount, showing whether each is marked paid in the app.
- **Cash**, **Money moved** (transfers in from his other accounts, Zelle and similar) and **Other payments** are listed for reference.
- **In the app, not on this statement:** spending logged in the statement period that the statement doesn't show.
- "Which account is this?" defaults to Personal spending and is remembered per account number on the phone.
- What was read (not the PDF) is kept on the phone (`localStorage['ff-statements']`, last 24) so it can be reopened. Not synced.

## Not doing (yet)

- Other banks' layouts.
- Marking bills paid from the statement, or comparing the business account's Friday deposits with Haul Ledger.
- Syncing statements to the other phone.

## How the PDF is read

Wells Fargo lines up the Deposits/Additions, Withdrawals/Subtractions and Ending daily balance columns. The header row gives each column's right edge; each amount goes to the column whose right edge is nearest. A line starting with M/D begins a transaction; following lines without an amount continue its description.
