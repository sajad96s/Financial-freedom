# Turning on the morning bill reminder

Financial Freedom can send both of your iPhones one notification every morning at 9 a.m. Pacific when a bill is due in the next 3 days. On days when nothing is due, nothing is sent.

The notification is sent by a small schedule on GitHub, for free. Setting it up takes about 15 minutes, once. You need:

- the Google account that owns the Firebase project, and
- your GitHub account.

Do steps 2 to 4 in Safari. If a page is cramped, use "Request desktop site". The GitHub app can't add secrets.

## 1. Wait for the change to be live

This only works after this change is merged into the main branch. GitHub Pages then publishes it within a few minutes. To check, open the app and look in **Accounts**, under **Share with your wife**. If there's a **Bill reminders** card, it's live.

## 2. Paste the updated Firestore rules

The rules now also allow each phone to save its reminder sign-up. Open console.firebase.google.com and the **financial-freedom-e3997** project. Go to **Firestore Database**, then **Rules**. Paste the whole contents of `firestore.rules` from the repo, with your two email addresses in place of the placeholders, then tap **Publish**.

## 3. Give GitHub a Firebase key

The schedule needs to read your bills to know what to say.

1. Open console.firebase.google.com and the **financial-freedom-e3997** project.
2. Tap the gear icon, then **Project settings**, then the **Service accounts** tab.
3. Tap **Generate new private key**, then **Generate key**. A file ending in `.json` downloads.
4. Open that file and copy **all** of its text. On iPhone: open the Files app, go to **Downloads**, tap the file, then select all and copy. If your phone won't show the text, do this step on a computer.
5. Open github.com/sajad96s/Financial-freedom. Go to **Settings**, then **Secrets and variables**, then **Actions**, then **New repository secret**.
6. Name: `FIREBASE_SERVICE_ACCOUNT`. Secret: paste the text. Tap **Add secret**.
7. Delete the downloaded file from your phone. Anyone with that file can read and change your budget.

## 4. Add the three notification keys

Add each of these the same way, under **New repository secret**:

| Name | Secret |
|---|---|
| `VAPID_PUBLIC` | `BGpkFiOioftKAHIPW5l_ZBuTtQZmbw5GdnARf5vuhMXnb_WCwOGEBeqIhoOpaWhGx_B0kJ47XMGbJKjGeGuYb9s` |
| `VAPID_PRIVATE` | The private key Claude gave you once, in chat. It's never stored in the repo. |
| `VAPID_SUBJECT` | `mailto:` followed by your own email, for example `mailto:you@example.com` |

The public key is meant to be public. It's also in the app's code. Keep the private key to yourself. If it's ever lost, ask Claude to make a new pair. You'd both then turn reminders off and on again.

## 5. Turn it on, on each phone

Do this on your phone and on your wife's.

1. **If Financial Freedom is already on your Home Screen, delete it.** Deleting it also deletes whatever the app has only on that phone, so first open the app, go to **Accounts**, and check the **Share with your wife** card says "On as ... · synced" with a recent time. To be safe, also tap **Save backup** on the Accounts tab. Then press and hold the icon, tap **Remove App**, then **Delete from Home Screen**. iPhone only offers notifications to a Home Screen app added after this change.
2. In Safari, open sajad96s.github.io/Financial-freedom, tap **Share**, then **Add to Home Screen**.
3. Open Financial Freedom **from the Home Screen** and sign in.
4. Go to **Accounts**, find **Bill reminders** under **Share with your wife**, tap **Turn on**, and tap **Allow**.
5. The card should now say "On for this phone."

You need iOS 16.4 or newer: **Settings**, then **General**, then **About**, then **iOS Version**.

## 6. Send a test

1. On github.com/sajad96s/Financial-freedom, tap **Actions**, then **reminders** in the list of workflows.
2. Tap **Run workflow**, tick **force**, then tap the green **Run workflow** button.
3. Both phones should get a notification within a minute or two.

A test like this doesn't use up that morning's reminder.

## Good to know

- **It arrives at 9 a.m. Pacific, sometimes up to half an hour late.** GitHub runs schedules when it can. In Arizona in winter, that's 10 a.m. on your clock. From March to November it's 9 a.m. there too.
- **Only on days a bill is due.** If nothing is due in the next 3 days, no notification is sent.
- **GitHub pauses the schedule if the repo goes 60 days with no changes.** It emails you first. To turn it back on: **Actions**, then **reminders**, then **Enable workflow**.
- **Signing out turns reminders off on that phone.** Turn them on again in Accounts after you sign back in.
- **To stop them for a while:** switch Financial Freedom off in iPhone **Settings**, then **Notifications**.

## If a notification doesn't arrive

1. **Check the card on that phone:** Accounts, then **Bill reminders**. It should say "On for this phone."
   - "Notifications are blocked": go to iPhone **Settings**, then **Notifications**, then **Financial Freedom**, and allow them.
   - "Open Financial Freedom from your Home Screen to get reminders": you're in a Safari tab, or the app was added before this change. Redo step 5.
   - "Could not save. Check the Firestore rules are published.": redo step 2.
2. **Check the run on GitHub:** **Actions**, then **reminders**, then the latest run, then **send**, then the `node send.mjs` step.
   - "Missing GitHub secret(s)" names the secret to add (steps 3 and 4).
   - "Reminder run failed (…)" says which step failed, the real reason, and what to check next. Keys are never printed: they show as `[hidden]`. To fix a secret, open it and use **Update secret** to paste it again.
   - `"sent":0,"failed":0` means no phone has turned reminders on yet, or the phones' sign-ups expired. Turn reminders off and on again on each phone.
   - `"failed":1` or more: `"errors"` shows each push service's host, status and reply. A 403 almost always means one of the three VAPID settings doesn't match.
   - `"skipped":"nothing-due"` means no bill was due in the next 3 days, so nothing was sent. That's normal.
   - `"skipped":"hour"` or `"skipped":"sent-today"` on one of the two morning runs is normal. GitHub runs it twice so a late start is still covered, and only one run sends.
