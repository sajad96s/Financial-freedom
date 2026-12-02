# Receipt folders: design

Date: 2026-12-02 · Status: draft, for approval · Scope: `index.html` (single-file PWA, vanilla JS, Firebase modular SDK 10.12.2 loaded by `fbLoad()`), `firestore.rules`

## Intent

The owner and their wife want to look back at their receipt photos, sorted into folders, from either phone. They want it to work the way it does in their Haul Ledger app (`sajad96s/Haul-ledger`, `docs/superpowers/specs/2026-12-02-receipt-folders-design.md`), and the app's current look must stay.

This app already keeps photos. **Scan receipt** compresses the photo (`storageImage()`), stores it on the phone in IndexedDB (`ff-receipts`/`imgs`), queues it for upload (`queueUpload()` → `households/family/receipts/{rid}`, field `data`), and sets `rid` on the purchase. Purchases with a photo show a paperclip (`clipMark`), and an opened purchase shows its photo. What's missing is a way to *find* receipts, plus a few ways to attach them.

## Goals

- Browse receipt photos in folders by category, for any week (Friday to Thursday, `weekStart()`) or calendar month, past or present.
- Folders open quickly on either phone, even on cellular: the grid downloads small previews, not full photos.
- Attach a photo without OCR, attach one to a purchase that's already logged, and replace or remove a photo.
- Show how much of the free Firestore storage the photos use.
- Work on the free Firebase plan (Spark).

## Non-goals

- More than one photo per purchase.
- Photos in the backup file. The backup stays numbers-only (the Accounts copy already says so).
- Export, sharing, tax-year grouping, search.
- Shrinking older photos. A later feature, named only in the storage warning.
- The MacBook layout. It's designed separately, after this.

## Anti-goals

- **Must not break the ledger sync.** No photo bytes (full or preview) in the shared household document.
- Must not change any total, budget, chart or the backup format.
- Must not change the look: reuse the existing tokens, `.card`, `.label`, `seg()`, `.calnav` arrows, `catIco()`, the bottom sheet, the `.zoom` viewer.
- Must not need the paid plan.

## Volume and storage budget

- About 10 receipts a week, kept forever (owner's answer).
- `storageImage()` caps a photo at 700 KB as a data URL. A typical receipt at 1100 px wide, JPEG 0.7, is far smaller, about 200 to 400 KB. At 10 a week that's roughly 100 to 200 MB a year, so the free 1 GiB (shared with the household document) lasts roughly 5 to 10 years, and about 2½ years if every photo hit the cap.
- **Decision (owner asked, builder's call on the outcome):** keep the current photo size. The storage line shows the real number, and the warning gives years of notice.

## Approaches

| | Approach | Trade-off | Verdict |
|---|---|---|---|
| A | Save a small preview (about 30 KB) of each receipt in its own Firestore document next to the full photo | Folders are fast on either phone. The owner pastes one rules addition. | **Chosen by the owner** |
| B | No previews: folders load the full photos and cache them on the phone | No setup, but the first open on the other phone downloads every full photo | Rejected |
| — | Firebase Storage, or photos on each phone only | Paid plan, or no sharing | Ruled out (same as Haul Ledger) |

Folder grouping: the owner picked one folder per category, per week or month, over two Haul-Ledger-style folders (Gas / Everything else) or all-time category folders.

## The design

### Data

- **Full photo:** unchanged. `households/family/receipts/{rid}`, fields `data` (JPEG data URL), `u` (ms timestamp).
- **Preview:** new document `households/family/thumbs/{rid}`, fields `data` (JPEG data URL, about 320 px long edge, quality about 0.6, aim under 40 KB) and `u`. It's a sibling collection, not a field on the receipt document, because Firestore downloads whole documents.
- **On the phone:** previews are cached in IndexedDB too, alongside the full photos. The builder picks how: a second object store (bump the DB version) or a key prefix such as `t:` + rid in the existing store.
- **On the purchase:** `rid`, which already exists. Add `rbytes`: the characters written for the full photo plus the preview. It's an ordinary ledger field, so it syncs and backs up.
- **Upload queue:** `queueUpload()`/`uploadPending()` also write the preview. Writing the preview is best-effort: if it fails with `permission-denied` (rules not pasted yet), the full photo still uploads and the rid leaves the queue.
- **Delete:** `forgetReceipt()` also deletes the preview doc and the cached preview.

### Old receipts (no preview yet)

The first time a folder needs a preview that doesn't exist, the app builds it from the full photo (`loadReceipt()`, then downscale on a canvas). It caches the preview on the phone, uploads it to `thumbs/{rid}` (best-effort), and sets `rbytes` on the purchase if it's missing. So each old receipt's full photo downloads once, on one phone, ever.

### Receipts card (Spending tab)

- Placed directly after "Spending by category" (`ringCard()`), in the same card style.
- Header: label "Receipts" and a Week/Month `seg()` toggle.
- Under it, a period line with ‹ › arrows in the existing `.calnav` style:
  - Week: "Fri Nov 27 – Thu Dec 3".
  - Month: "December 2026".
  - The › arrow is disabled on the current period, like the calendar card.
- **Folder tiles:** one per category that has at least one purchase with `rid` in the period. Each tile shows the category icon (`catIco`), name and count ("Groceries · 4"). Order: `CATS` order, then any extra categories.
- **Empty period:** "No receipt photos this week." (or "this month").
- Counts come from `state.spending` alone (purchases with `rid`, selected with `purchasesIn(a, b)`), so showing the card reads no photos.
- New `ui` state: `rcptRange` (`'week'`/`'month'`), `rcptOffset` (0 = current period, −1 = previous, and so on). It isn't persisted, matching the other `ui` fields.

### Folder view

- Tapping a tile opens a bottom sheet (`openSheet`). Header: category icon and name, the period label, and a close button.
- Below that, a grid of previews, newest first (by date, then by the order they were added). Each preview is labelled with the amount and short date.
- Previews show a placeholder until they load. Cache first, then the `thumbs` doc, then build from the full photo.
- A receipt whose photo isn't available yet ("isn't on this phone yet", same wording as today) shows a placeholder tile with that line.

### Photo viewer

- Tapping a preview opens the full photo (`loadReceipt`) in the existing `.zoom` overlay. Under the photo: store/note, amount, date and category, plus a visible close button.
- Tapping the backdrop or the close button closes it, and so does Esc. Focus returns to the preview that opened it.
- Opening a purchase from the viewer is not required.

### Attaching photos

- **Scan receipt:** unchanged.
- **Add photo:** a new button next to Scan receipt on the Spending card (and optionally in the scan sheet; builder's call, keeping the current look). It takes or picks a photo, compresses it with `storageImage()`, and opens the same confirm form as a failed OCR read with the photo attached (`sheetConfirm` with `status:'failed'` and a neutral "Type the details in below." line). No OCR runs.
- **Log spending sheet and opened purchase (`open-exp`):**
  - With no photo, the sheet shows an **Add photo** button.
  - With a photo, it shows the preview plus **Replace** and **Remove**.
  - Changes apply on Save. Replace writes a new rid and deletes the old one. Remove deletes the photo and clears `rid`/`rbytes`. Cancel discards them.
- **Deleting a purchase:** deletes its photo and preview (as today, plus the preview).
- **Not signed in:** photos are kept on the phone and upload after sign-in (`signedIn()` already queues every `rid`). This differs from Haul Ledger, deliberately.

### Storage line (Accounts)

- In the Backup card, under the hint: "Receipt photos: 212, about 84 MB of the free 1 GB".
- The MB figure is the sum of `rbytes`. Purchases with a `rid` and no `rbytes` yet are estimated at the average of those with it, or 300 KB if none have it.
- At 80% or more, the line turns yellow and adds: "Storage is getting full. Ask Claude to shrink older photos."

### Security rules

Add to `firestore.rules`, inside `match /households/family`:

```
match /thumbs/{receiptId} {
  allow read, write: if isFamily();
}
```

The handoff tells the owner to paste the updated file into the Firebase console. Until then, previews fall back to being built from full photos on each phone, and nothing errors visibly.

### Copy

- The Accounts sharing hint "Receipt photos load on the other phone when you open them" becomes "Receipt photos and previews sync between your phones." *(Builder may tune.)*

## Testing

Haul Ledger has a `tests/` harness (`helpers.mjs`, Node test files run against `index.html`). Mirror it here for the pure pieces:
- period selection (week offsets, month offsets, Friday boundaries)
- folder grouping and counts
- storage estimate and the 80% threshold
- preview sizing

Browser behaviour (sheet, viewer, Esc/focus) is checked with Playwright.

## Left to the builder

- The preview cache layout in IndexedDB (store vs. key prefix).
- The exact grid sizing (3 columns on a phone is the expectation), placeholder look and labels, within existing tokens.
- Where Add photo appears in the scan sheet, if at all, beyond the Spending card and the purchase sheets.
- Cleaning up orphaned preview/receipt docs is optional. A stray doc costs storage, never correctness.
- Wording beyond what's given here.
