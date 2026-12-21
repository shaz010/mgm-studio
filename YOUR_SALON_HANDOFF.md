# YOUR SALON PRO — HANDOFF
**Last updated: Dec 21, 2026**
Read this first in any new session about Your Salon Pro (the live app and the site).

This file is the canonical handoff. An older copy was **not** rewritten on Nov 16 and still describes September:

- `your-salon-apple-handoff.md` — Sep 29 App Store notes. It still says the app was rejected / waiting on review. That is out of date. Use this file for current status.
- `Claude outputs/SHAHZAD_GAME_HANDOFF.md` is the Grain game, not this app.

---

## Current state

**App Store: 1.1 is live**, released around Oct 18–23, 2026. It is not in review. The old rule “hands off App Store Connect until Apple replies” applied while 1.0 was in the queue. That queue is finished. Do not treat “Waiting for Review” as the current state.

**Local Xcode: 1.2, build 8, is on the Mac and is not uploaded.** It is not the live App Store build.

**Web is what the installed app loads.** `main` on GitHub deploys to GitHub Pages at getcommissionpro.com. Merging to `main` goes live. Live on `main` (PR #52 merged 2026-12-21 3:25 PM PT, `4e305b0`, Pages deploy succeeded, verified live): Earnings v3.02, Appointments v6.45, salon v0.59, service worker `yoursalon-v131`, booking v3.57. The home-screen manifest orientation is `any`.

| Room | File | Live version |
|---|---|---|
| Earnings | `app.html` | v3.02 (live, PR #52) |
| Appointments | `appt.html` | v6.45 (live, PR #46) |
| Shell | `salon.html` | v0.59 (live, PR #46) |
| Service worker | `sw.js` | `yoursalon-v131` (live, PR #52) |
| Booking page | `book.html` | v3.57 |

Shared settlement math: `yoursalon-settle.js`. Check: `yoursalon-settle.test.js`.

Web-only edits show up in TestFlight and the installed app after the page reloads (about a couple of minutes, then swipe-kill and reopen). A native Swift change still needs a new Xcode archive. The next archive would be after the unreleased 1.2 build 8, not “build 8” itself.

App Review mail goes to **shahbazmirshahi@mac.com**, not the Gmail.

---

## Nov 16, 2026 — what PR #2 changed

Settlement only. No native build. No partial payments, no frozen rates, no audit log (those are the next steps).

**Owner’s rule.** Only appointments whose status is `done` count toward what the salon owes him. That is commission **and tips**. Cancelled, no-show, and still-confirmed appointments do not change the owed total, the month rows, the invoice, tax-year income, or the Insights money cards.

**Manual Earnings entries still count.** Rows in `cp_appts` (typed in on the Earnings form) usually have no status. They were logged as finished charges, not as scheduled appointments, so a blank status still counts and old totals stay put. If one of those rows has an explicit status, that status is respected. An Appointments row (`ap_appts`) with no status is treated as confirmed, the way that room already did, and does not count until it is closed.

**Needs closing.** A confirmed appointment whose local date and time have already passed shows a short list in Earnings (under “Salon owes me”) and in Appointments. Each row has one tap: Mark Done, No-show, Cancelled. The tap writes `ap_appts` through the Appointments save path, including the stock update when that room is open, so sync keeps working. If the booking has a duration, the list waits until that window ends, so a client still in the chair is not flagged as forgotten.

**Local dates.** A calendar day or month uses the device’s local date, not `toISOString()`. The owner is in Pacific time. This covers “today”, the default date on a new earnings entry, the week and month filters, and the same date helper in Appointments. “Mark this month paid” was removed when payments were added. The week filter still starts on Sunday, and it starts at local midnight instead of “now”, so a Sunday booking stays in “this week” after noon. `book.html` already used local dates.

**Cents and the split.** “Salon owes me” shows cents and matches the breakdown under it. The stylist’s share is rounded to the cent. The salon’s share is the remainder, so the two shares add up to the charge (a 50% split of $33.33 is $16.67 and $16.66, not two rounded halves). Appointments `takeHome()` uses that same split. The math is integer cents in `yoursalon-settle.js`.

**Small fixes in the same PR.** Changing the commission rate uses the in-app confirm, because `confirm()` can fail silently in the iOS web view. The shell version string was corrected to match the page.

Run the check with `node yoursalon-settle.test.js`. Run it again with `TZ=America/Los_Angeles` to cover the evening of the last day of the month (local November, UTC already December).

---

## Roadmap — not in PR #2

**Step 2 — running-balance ledger. Shipped and live (PR #5).**

Clarified Nov 16, 2026: salon payments are not a monthly settlement. They may arrive daily, weekly, or monthly, for any amount. A payment is the date the money was received and the amount received. It is not tied to a settlement month. A month label, if shown, is derived from that date. It is not required.

- `cp_payments` records, in integer cents: id, `amountCents`, date received (local `YYYY-MM-DD`), method (`cash` / `check` / `transfer` / `other`), optional note, `createdAt`.
- Balance = total owed for Done work (commission + tips) minus payments that have not been voided. The Salon owes me screen shows owed, paid, and still due. A negative balance is a credit.
- Day, week, and month are views of what was earned and what was received in that period. The headline balance stays the all-time number.
- Record a payment defaults the amount to whatever is still due and the date to local today. “Mark this month paid” is gone.
- Void a payment. Do not delete it. A voided row stays in the history (`voided`, reason, `voidedAt`) and drops out of the balance.
- Each old `cp_paid` flag becomes one payment so the balance does not jump. The flag meant that month’s Done total was paid and stored only a timestamp, so the amount is that total and the date is the timestamp already saved. The month is only an optional label. Note: `Migrated from Mark paid`. Id: `mig-cp_paid-YYYY-MM`. Running it again, or on another device, does not add a second copy. New payments do not need a month.
- The split is frozen when an earnings entry is saved or an appointment is marked Done (`splitPct` plus the cent amounts). A later rate change does not rewrite that work. The first time this version runs, existing finished work is stamped with the **current** rate, because nothing older stored a rate and the app had been showing today’s rate on all history. That keeps the numbers he already sees, and only new work follows a new rate.
- Invoices list payments received that month and the all-time balance still due.
- `cp_payments` is in the shell `SYNC_KEYS`. Records merge by id. If both devices have the same payment, the one with the later `updatedAt` wins, so a void is not undone by an older copy.

**Step 3 — audit log. Built in the audit pull request (lands on `main` when that pull request is merged).**

Follow the money for a date: what changed, who was paid, and the balance before and after.

- Append-only. Events are never edited or deleted. They are stored by month (`ys_audit_YYYY-MM`) so one cloud document does not grow without a bound. Months are listed in `ys_audit_months`. Sync unions events by id and keeps the original if both devices have the same id.
- Each event has an id, a timestamp, the device’s local date and time, a type, what it refers to, a plain summary, before/after for the fields that matter, a source (`earn`, `appt`, or `shell`), and an actor (the signed-in email, or “this device”).
- Recorded: creating, editing, and deleting an appointment; status changes, including the needs-closing taps; price and tip changes; a payment recorded or voided; the one-time mark-paid migration; split and name/salon setting changes; backup restore; erasing data on the device; deleting the account.
- “What happened” on the Salon owes me screen: pick a date, and optionally an end date. Events are in time order. That range also shows Done work with the frozen split, tips, payments received, and the running balance before the first day and after the last day.
- CSV export of payments, appointments (with the frozen split and cent amounts), and the audit log, filtered to the same dates. It uses the share sheet when the phone allows files, and a single download otherwise. It does not use `alert()` or `confirm()`.
- Deleted appointments get a tombstone (`ys_tombstones`). Sync unions those by id. After a merge, a tombstoned appointment is removed again, so another device or an older cloud copy does not bring it back. The deletion is also in the audit log.

The existing owner unlock is unchanged. It is not synced, not written into the audit log, and not described in the app.

**Add form date (live, PR #14).** The main Add button starts on today, in the device’s local date. It no longer copies the day you were just looking at, which is how a run of past jobs could silently keep the previous job’s date. Tapping an empty cell in the week grid still prefills that day on purpose. The form spells the weekday under the date. If that day is not today, a notice says so, for example “Not today: Thu 30 Oct”. Saving a new job more than one day in the past asks “Save for Thu 30 Oct?” with Save and Change date. Existing appointments are not rewritten.

**Edit a client from their bookings (live, PR #14).** Tapping a client on the phone opens their bookings. That sheet now has an Edit button in the header. It closes the bookings and opens the existing Edit client sheet. Save client stays pinned to the bottom of that sheet, including in landscape and when the keyboard is up. Saved clients are not rewritten by this change.

**iPhone date edit (live, PR #15).** On the iPhone app, the appointment date field did not open its picker. Every text field on the form uses `-webkit-appearance: none`, and iOS WKWebView will not open the wheel for a date input styled that way. Desktop Chrome still does. The weekday line under the field does not cover it, and nothing resets the date on blur. Date and time now sit at the top of the add and edit form, above Quick picks. The date input uses the normal iOS appearance again. A large button shows the day, for example “Tue 3 Nov 2026”, and opens the picker. −1 day and +1 day change the date even if the picker does not open. Saving a Done appointment keeps its status and writes an appointment.edit audit event with the old date and the new date. The same `ap_appts` save is what the shell already syncs. On Earnings, What happened sits just under the Salon owes me numbers, and the To date no longer spills out of the card.

**Edit a client’s bookings in place (live, PR #16).** Edit on the client bookings sheet turns the name, phone, email, saved price, and each listed booking into fields. The date uses the same iPhone controls as the appointment form. Save writes the client the same way Save client does, and writes each changed booking through the same appointment save. A Done visit stays Done and keeps its frozen split.

**Status sheet after a new booking (PR #22, live 2026-11-21 11:48 AM PT).** Saving a new appointment on the Add form opens the same quick status sheet (Confirmed, Done, No-show, Cancelled) so it can be marked right away. Editing an existing appointment does not open it. Closing the sheet leaves the booking Confirmed. A confirmed card on the day view says “Tap to mark Done.” The past-time needs-closing list is unchanged.

**Client identity repair (live since 2026-11-21 11:06 AM PT, PR #20).** Changing a client’s name or phone now updates that client and every booking that belongs to them, and writes a client edit to the audit log. The Clients list no longer makes a second card when a booking’s phone differs but the name, or the client id, already matches. Delete client is on the bookings sheet, including Edit. Done visits stay in Earnings. Bookings that are not Done are removed only if that box is ticked, and each removed booking is tombstoned so sync cannot bring it back. A restored visit wins over an older tombstone. One repair pass, matched by exact id and fields, puts Abbas’s Oct 29 haircut back, drops the duplicate Abbas, Kori, Joni V, and Azita cards, fixes Kori’s and Azita’s phones on the named bookings, and renames Joni V’s card back. After that, Salon still owes me stays $287. Sample tombstones are not touched.

**Name and phone reveal above the date (live since 2026-11-21 10:17 AM PT, PR #19).** The orange CHOOSE SERVICE(S) pill is back. Name and phone stay hidden until that pill is tapped, then they rise into view with the same animation as before. They now live directly under the New appointment title, above the date, so the reveal puts them at the top. Edit and Book again open them already filled. Typing a saved name still fills the phone. Saving still requires a name, a phone, a service, a date, and a time.

**Sample bookings removed, and two sheet fixes (live since 2026-11-18 1:35 PM PT, PR #18, Appointments v6.33, shell v0.55, sw yoursalon-v91).** A fresh device used to write six sample clients (Jessica Miller through Emma Wilson, phones 555-0101 through 555-0106, ids dc1–dc6 and da1–da6) whenever `_ys_demo_seen` was missing and there were no appointments yet. That flag lived only on the device, so a reinstall or a new phone seeded them again, and sync then copied them to the cloud. Nothing seeds them now. On every load, an exact sample row (id and name and phone) is removed, tombstoned, and kept out of the cloud merge. A real client who happens to be named Lisa Park, with any other id or phone, is left alone. The first removal writes one audit line, “Removed sample bookings.”

Tapping a booking on the client sheet opens the quick status sheet again (Done, No-show, Cancelled), not the full edit form. The pencil on the client list opens the same in-place Edit mode as the Edit button on the bookings sheet. Save checks every booking first and saves nothing if any card is missing a date or time, and it marks the card that failed. A booking set to Cancelled stays on the sheet, marked cancelled, so it can be set back.

**Smoke test before merge.** `tests/smoke.spec.js` loads the pages from a local server. A fresh device must show no sample names. A device that already has the six sample rows plus real bookings must drop only the samples, and Earnings must total the real bookings only. It also checks that Add opens on today, a booking tap opens the status sheet, both edit paths change a date once and write an audit line, a new booking on a fresh device and on a device that already has data opens the status sheet, dismissing that sheet leaves the booking Confirmed, marking it Done puts it in Earnings, and Done still works, with no console errors. Run `npm run test:smoke` before merging an Appointments or Earnings change.

**Settlements.** A closed settlement groups finished visits that were not already in one, up to a chosen end date (today if you leave the date). The record keeps an id, start date, end date, the owed cents at close, when it was closed, and the visit ids. Appointments and payments are not rewritten. Nothing is closed automatically. Until the first close, the whole balance stays in the current period.

Payments are poured into the oldest settlement first. Whatever is left pays the open period. Anything beyond that is a credit. That split is calculated each time, so editing or voiding a payment recalculates it. The headline balance stays the same running balance as before: all Done work minus payments that are not voided.

The Salon owes me screen lists each past settlement as Paid, Partly paid, or Unpaid, with what is still owed on it, and separately the current period since the last close (done, and how much of the payments landed there). Undo is only for the latest close, and only until a payment is recorded after it. Closing and undoing are written to the audit log and show on What happened. Settlements are in the CSV export and in cloud sync (`cp_settlements`, owner-only, same per-record merge as payments, and an undo is not undone by an older copy).

**Before and new.** Once any payment is on the books, the top of Salon owes me is its own block: “Still owed from before” and “New work since last payment,” with a smaller total. The panel under it repeats that same previous-unpaid amount in a gold row, then Owed, Paid, and Still due for the new work only. Owed is the Done work since the last payment. Paid is whatever was left after the older work was covered, usually $0. Still due is what remains of that new work, the same figure as the big “New work” number. “Total due” is previous unpaid plus that still due, and it matches the running balance and the smaller total above. With no payments yet, both the top block and the previous-unpaid row stay hidden, and the panel is the single number plus the all-time Owed / Paid / Still due line.

**Appointment list boxes.** On the Appointments list, finished visits that payments have fully covered sit in one outlined box, “Paid / settled” (muted green). Finished visits the salon still owes, including one the last payment only partly covered, sit in a gold box, “Salon still owes me,” with that box’s total. A partly covered visit says how much is left. Inside the gold box, “From before last payment” and “New since last payment” match the headline numbers. Bookings that are not Done stay grey, outside both boxes.

**Oldest job date (live since 2026-11-18 12:02 PM PT, PR #17, Earnings v2.71, sw yoursalon-v90).** Inside each of those two groups, the payment now covers the oldest job date first, then the earlier start time, then the earlier Done time, then the id. It used to cover whoever was marked Done first, so a November visit marked Done early could be paid ahead of an October visit marked Done later. With $268 paid, Kori through Abbas ($260) are covered, Ronak (Oct 30, $21) is partly paid with $13 left, and Nick Webb ($15) and Hidi ($55), both Nov 3, stay unpaid. The before total stays $83 and the new-work total stays $204. Which group a visit belongs to is unchanged: “before last payment” is still the work marked Done before that payment (or, with no Done time, a job date on or before the payment date). Closed settlements still count as before. The Previous unpaid row, the two headline numbers, and the gold-box subtotals stay the same sums. Only which visit carries the partial amount changes. Nothing is written back onto the visits.

A visit is “new” when it was marked Done after that payment. The time comes from the audit log (the status change to Done) or from a `doneAt` time on the visit if one is stored. Nothing is written back onto old visits to invent that time. If neither time exists, the visit date is compared with the payment date, and the payment’s own calendar day counts as before. Visits already inside a closed settlement stay in “before,” so a closed unpaid settlement is not mixed into the new work.

## Nov 16, 2026 — Stripe and booking deposits removed

Shahbaz sells Your Salon only through the App Store. He does not take booking deposits. The booking page is a request form again: name, phone, service, time, then send. There is no card step.

- `book.html` no longer loads Stripe.js, no longer has a publishable key, and no longer calls `createPaymentIntent`.
- Appointments publish still writes the public salon profile (hours, services, prices, taken slots). That write also deletes `stripeSk`, `stripePk`, `depositAmount`, and any other field whose name contains “stripe” or “whsec”, so those names cannot sit on the public document again.
- `functions-index.js` no longer contains `createPaymentIntent`. The deployed function has been deleted from Firebase.
- The App Store paywall stays. On iPhone it buys `com.yoursalon.pro.monthly` through StoreKit. `thankyou.html` no longer links to a Stripe payment page.
- The five-tap owner unlock is unchanged.

**Stripe is fully unused.** The app sells through the App Store only. As of Nov 16, 2026: `stripeSk` and `stripePk` are gone from the live `public/mgm-studio` document, `createPaymentIntent` is deleted, and Shahbaz rolled both Stripe live standard keys (secret and publishable). No restricted keys remain (`rk_live_…Z84J` is gone). Do not put a Stripe secret on `public/{salonId}`. Rules cannot hide one field of a document people are allowed to read.

**Later.**

- Sync delete-tombstones, so a delete on one device is not brought back by an older copy on another.
- A secret must not be stored on `public/{salonId}`. Rules are already deployed and cannot hide one field.
- Google Cloud billing free trial may have expired around **Oct 8, 2026**. If sign-in or sync is down, check billing. The Spark free tier was expected to cost nothing at this scale, but the trial itself needed a billing account on the project.
- The app is on the Apple App Store for iPhone and iPad.

Account deletion that Apple asked for shipped in the shell (salon v0.50, still in the live app): cloud pill → Delete account. The Earnings “Delete my account” button still only clears local storage. It does not delete the Firebase user.

---

## How we test

- iPhone checks happen in the TestFlight build (internal group “Shaz Dev”), which loads getcommissionpro.com/salon.html.
- A web push does not need a new Xcode build.
- Native changes: archive from the real Xcode project, then TestFlight, then the store. Local unreleased build is 1.2 (8).
- Screen recordings for Apple: record in the TestFlight app. App Store Connect rejects an uppercase `.MP4` extension; use lowercase `.mp4`.

---

## App Store Connect facts

- App ID **6796050684** · bundle `com.getcommissionpro.yoursalon`
- Subscription product `com.yoursalon.pro.monthly` (group 22292515), **$4.99/mo, first month free**
- Live store version is **1.1** (about Oct 18–23, 2026). Store builds through 7 were the 1.0 submission. Local Xcode is **1.2 build 8**, not shipped.
- Privacy Policy URL https://getcommissionpro.com/privacy.html · EULA is the Apple standard
- Privacy label: Email Address, Other User Content, User ID (app functionality, linked to the user, no tracking)
- Team `M9N8RZNXP3` · Apple ID on the project is shahbazmirshahi@mac.com
- Don’t use an “Apple Distribution” cert with automatic signing on Xcode 26; it rejects that. A registered device is required to archive.

The September 2026 review (submission `2e5902ac-e4fd-4c4d-8aa5-513b73907f3c`) is history: Sep 14 rejected 3.1.2(c) and 2.1(a); Sep 24 rejected 5.1.1(v) for missing account deletion; salon v0.50 added in-app deletion and 1.1 later shipped. Do not follow the old “upload v0.50, then do not touch App Store Connect” checklist.

---

## Firestore rules (deployed)

`firestore.rules` from `main` was deployed to `telemetry-eagle` on Nov 16, 2026, about 12:06 PM PT, with Shahbaz’s approval. Checked live: a public read returned 200, an anonymous write to a public salon doc returned 403, and an anonymous list of pending requests returned 200. The previous open rules were backed up off-repo so they can be rolled back. Keep the deployed rules permanent (no expiring test rules).

Appointments (`appt.html` v6.27) loads Firebase Auth, the same project as the shell. The shell’s email sign-in is optional — the top bar says “Sign in to sync” until the owner signs in, including inside the iOS app, which loads this same site. The owner does not have to sign in to use appointments on the device. Auth persistence is the Firebase default (kept on the device). The appointments frame is the same origin as `salon.html`, so a sign-in in the shell is the sign-in in the frame. Booking publish, the full inbox, and approve / decline / dismiss wait for that sign-in. If there is no user, the booking panel says “Sign in to sync bookings” and those cloud writes are not attempted. Appointments already on the device stay. Someone who never signs in keeps the app on the device and loses cloud booking sync until they tap Sign in to sync.

The approve price is stored on the appointment on the device. Nothing writes `price` onto a `requests` document. The deployed rules do not allow a `price` update on a request.

What the rules allow, matching the pages that are actually live:

- `users/{uid}` and anything under it — only that signed-in owner. This is the cloud copy of the salon’s own books.
- `public/{salonId}` — anyone can read one salon profile (the booking page does). Only a signed-in owner can publish it. A client cannot add `stripeSk`, `stripePk`, or the other secret field names. The owner can delete those fields (the appointments publish does that). A write that sets a new value is refused. Rules cannot hide a field that is already stored, so a secret must not be kept on this document at all.
- `requests` — a visitor can create one pending request and can read that one document by its id (the confirmation watcher). A visitor cannot list requests, so names and phone numbers are not available as a query. The signed-in owner can list the inbox and change status to approved, declined, or dismissed.
- `busySlots` — anyone can read these. Each document is only a salon id, a date, a start time, a duration, and the request id. A visitor can create one only in the same save as their own pending request, and the time has to match that request. Only the signed-in owner can change or delete one. The booking page shades taken times from this list. It does not read other people’s requests.
- `trial_requests`, `founder_unlocks`, `trial_activations` — the paywall can create a log row. Nobody can read them back.
- Everything else is denied. There is no Cloud Function left in this project.

**Booking privacy — deploy rules before merging this pull request.** The rules on `main` still let anyone list pending requests, which includes names and phones. This pull request stops that, and adds `busySlots`.

Deploy order, so live booking does not break:

1. Deploy these rules first, from this branch, before the new pages are on `main`:

```
firebase deploy --only firestore:rules --project telemetry-eagle
```

2. Then merge. The new booking page writes the request and its busy slot together, and reads only busy slots to shade times. Appointments, once the owner is signed in, writes a busy slot for each pending request already in the inbox (one-time backfill, no separate script). Declining or dismissing a request removes its busy slot. Approving keeps the slot in step with that time, and the public profile’s taken list still covers the appointment.

If the pages were merged first, a new booking still saves the request alone when the busy-slot write is refused, so the request is not lost. Slot shading for those requests waits until the rules are deployed and the owner opens Appointments. Do not deploy until Shahbaz says so.

The same checks can be re-run locally without touching production:

```
npm install
npm run test:rules
```

---

## Ops

- Domain getcommissionpro.com renews about June 2027 (Namecheap).
- Firestore rules in `firestore.rules` are deployed on `telemetry-eagle` (Nov 16, 2026, ~12:06 PM PT). Keep them permanent (no expiring test rules). Another deploy still needs Shahbaz’s approval.
- `privacy.html` still opens with “does not collect any personal data”. Optional Firebase sync does collect an email. Soften that line sometime.

---

## Mac and the old push notes

The logged-in Mac user `shahbazmirshahimac.com` has an empty Xcode shell under Desktop. The real project (Swift files) is under the other account `shahbazmirshahi`, at `~/Desktop/Your Salon/Your Salon Pro/`.

The Sep 29 “copy files into ~/Downloads/mgm-push and push from Terminal” bridge is how edits were shipped from that Mac. It is not how this repo’s cloud sessions push. Cloud sessions commit on a branch and open a pull request. **Do not merge to `main` unless the owner asked** — `main` deploys the live site.

Harmless leftovers on the Mac, delete whenever: `project.pbxproj.bak-*` and `web-push/` under the Xcode project, and `~/Downloads/_to_delete/` from a broken clone on Sep 29.

---

## Nov 27, 2026 — edited self-booking price, and the request text stays

**Live.** PR #24 squash-merged 2026-11-27 12:58 PM PT with Shahbaz’s OK. Merge commit `fff927541eb45d3cedc9bdbc73357949cd82fa07`. GitHub Pages deploy of that commit succeeded (run 46067238675). Checked live on getcommissionpro.com: Appointments v6.37, service worker `yoursalon-v95`, booking page still v3.57 and still writes a pending `requests` document, shell banner wording unchanged, five-tap unlock still on the Your Salon icon. Earnings stays v2.71. The shell stays v0.56. No production data repair was run.

**The price bug.** A self-booking is stored on the request with price 0. The pending card was painting the price-book preset (`combinedHairPrice`) every time, so a $55 service still showed $55 after the appointment had been edited to $35. Approving again after a reload could also add a second appointment at that preset. The price the owner types is now the appointment’s price. The pending card, the day card, the client booking row, and Earnings (once it is Done) all read that same price. A replay of an approval keeps the edited price and does not add another row. Other bookings are not rewritten. The request document still does not get a price — the rules do not allow it.

**Ronak, if her row is still $55.** Check that one appointment in `ap_appts`. If its `price` is already 35, nothing is wrong with the stored row; the list was showing the preset. If it is still 55, change only that row’s `price` to 35. If that visit is already Done, recompute its frozen cent amounts from 35 at the split already stored on it. Do not change any other appointment, payment, settlement, or the $287 total’s other rows. Do not run that edit against production from a cloud session.

**The request text is permanent.** Shahbaz gets a text when a client self-books, before he opens the app. This repo does not call an SMS API. The only signal that leaves the client’s phone is `_sendRec` in `book.html`: it creates the pending `requests` document with the name, phone, service, date, time, and status `pending`. That write is what the text depends on. Do not remove it or change that payload. Inside the app the wording stays exactly `New booking request — tap to review` (and `booking requests waiting — tap to review` when there is more than one), from `renderReqBadge` to the shell banner. `node yoursalon-request-text.test.js` fails if the write or that wording is taken out. The five-tap unlock on the Your Salon icon is still there.

**Confirmation text is live.** PR #25 squash-merged 2026-11-27 1:10 PM PT with Shahbaz’s OK. Merge commit `f73ba171127a818dd021f4815006ca12ff34d038`. GitHub Pages deploy of that commit succeeded (run 46068513456). Checked live on getcommissionpro.com: Appointments v6.38, service worker `yoursalon-v96`. Approving a request opens the “let them know” sheet once. It was opening again because that sheet had no memory of already being shown, and focusing the message restarted its slide-up. A later approve of the same request, or a dismiss, does not bring it back. The message wording and Send in Messages are unchanged. The booking page is still v3.57 and still writes a pending request. The request banner wording is unchanged. The five-tap unlock is still on the Your Salon icon. The edited-price fix is still in the live appointments page. No production data was changed.

---

## Dec 8, 2026 — monthly statements are live

On Salon owes me, **Monthly statements** is a read-only sheet for each calendar month. The month is the job’s stored date (`YYYY-MM-DD` already saved in local time, which is Pacific on Shahbaz’s phone). It is not the day the money arrived and not `toISOString()`.

A payment is not given a new “this check is for November” field. That would be a second ledger and could count the same dollar twice. The statement uses the same pour as the green Paid box and the gold Salon-still-owes box (`allocateJobs`): live payments, oldest received first, fill jobs that were finished before the latest payment, then jobs finished after it. Inside each of those groups the oldest job date is first. A check dated December 4 therefore lands on whichever unpaid jobs that order already covers. If those jobs are November’s, the November sheet shows the December 4 check as applied there. If October is still unpaid and sorts ahead of November, part of the check covers October and only the rest covers November. The slices add up to the check. Whatever is left after every finished job is credit, shown on the month the money was received, and it is not also treated as pay for a job.

Each month lists Done work (date, client, service, your share, tip, owed), then the service total, tips that came through the salon, and the total owed for that month. It shows the payments applied to that month, what is still owed, and Fully paid, Partly paid, or Unpaid. Brought forward is what earlier months still owe after that same pour, so the sheet stands alone. Balance through the month is brought forward plus this month’s remainder, minus credit received this month. A payment dated in a later month is also mentioned on that later month as “already counted,” and it is not subtracted again.

Cancelled, no-show, and anything not Done (including a booking that is still only confirmed) sit in a smaller list and are not in the totals.

Proof opens a page he can share, copy, or print. Share uses the phone share sheet with the statement text, which is what the iOS shell can hand to Messages. Print opens a print view (Save as PDF) when the web view allows a window. Nothing is written to appointments, payments, settlements, or the audit log. The old invoice, What happened, CSV export, and the Paid / Salon-still-owes boxes are unchanged. The invoice still lists a payment on the day it was received; the statement is the place that shows which month’s jobs it covered.

**Live.** PR #31 squash-merged 2026-12-08 10:39 AM PT with Shahbaz’s OK. Merge commit `46b13dbab6ee2e30980d4bca7070e6df5539edd6`. GitHub Pages deploy of that commit succeeded (run 48132814947). Checked live on getcommissionpro.com: Earnings `app v2.73 · monthly statements`, service worker `yoursalon-v101`, and the Monthly statements section is in Salon owes me (`stmtList`, `monthlyStatements`). The five-tap unlock was not changed. No production data was changed.

---

## Dec 8, 2026 — month dates on the owed totals are live

Shahbaz could not tell, at a glance, which month “Earned from Done work” belonged to, or what November still owed versus what was already paid. The first numbers were “still owed from before the last payment,” with no calendar dates. The date span, if it appeared, was small. Monthly statements sat below What happened and Settlements.

Salon owes me now opens with the previous month and this month. Each card names the month and the job-date span in large type (for example “November 2026” and “Nov 1 – Nov 30, 2026”), then Earned from Done work, Paid, and Still owed. Paid names the date the money was received, including a check dated the 4th of the next month when that check covered this month’s jobs. Under those two cards, “All Done work” shows the same three figures for every finished job, with the first job date through the last. That same span is on the older Salon owes me total and on the Earned from Done work line.

The old month chips no longer show a December check as if December were overpaid. Each month lists earned, paid toward that month (the jobs it covered), received in that month (the day the money arrived), and still owed, with the date span on the card. The payments line does the same for All, today, this week, and this month.

When nothing was finished after the last payment, the three $0 lines (Owed, Paid, Still due) stay hidden, and the before-last-payment number is labeled with that payment’s date in the heading. Those lines come back when there is new work, labeled as new work since that date. The before-last-payment split stays. Monthly statements sit directly under the total, above What happened.

**Live.** PR #32 squash-merged 2026-12-08 11:34 AM PT with Shahbaz’s OK. Merge commit `a02de9bbf8014cae17770edf91f2826a4aa5de77`. GitHub Pages deploy of that commit succeeded (run 48143611907). Checked live on getcommissionpro.com: Earnings `app v2.74 · month dates on what is owed`, service worker `yoursalon-v102`, the previous-month and this-month cards (`monthGlance`), and month rows that say paid toward this month and received in this month. The five-tap unlock, the green Paid box, the gold Salon-still-owes box, settlements, the audit log, and CSV export are unchanged. No production data was changed. Shahbaz is re-entering the Nov 3 $268 payment he voided by mistake himself. Do not edit that payment from a cloud session.

---

## Dec 8, 2026 — period totals and sheets that stay on the screen are live

Earnings has a Totals panel. The chips are Today, This week, This month, each earlier month, All time, and a From/To range. The panel prints that exact span and, in large type, Done jobs, the service total, his share, the salon share, tips through the salon, earned (share plus tips), money received on dates in the span, money paid toward jobs in the span, and what is still owed on that work. Cancelled, no-show, and not-done visits are left out, with a count. The same function, `periodTotals`, feeds the panel, the month-by-month cards under it, and What happened. A full month matches that month’s statement, so a check dated the 4th is paid toward the jobs it covered and received in the month of its own date.

What happened groups by month. Each group has the month and its date span, the days inside the selected range, and a subtotal (jobs, share, tips, earned, received, paid toward, still owed). The top of the list is the total for the whole range, the same figures as the panel.

On an iPhone, the invoice and the payment proof stayed put in landscape and slid sideways in portrait. The same thing could happen on any sheet that held a table or a wide image. One rule did it: every table was forced to 660 pixels wide, and each sheet scrolled up and down, which also let it scroll left and right. The ledger still uses that wide table on a desktop. Every preview, form, and image sheet now stays inside the screen width, in portrait and in landscape, and the close control stays on the screen. The same fit is in the printed tax summary, the monthly statement, the invoice, and the client consent sheet.

Sheets that now stay on the screen: payment-request invoice, monthly statement proof, tax-year summary and its print, price book, client cards, new-client form and signature, consent print, booking QR, insights, client search, message composer, erase confirmation, confirm sheet, paywall, settings, trade picker, tour and feedback. In Appointments: the visit sheet, add-visit form, client sheet, client bookings, inventory item, settings, diagnostics, price approval, confirm, erase, reorder, trades, booking requests, price book, booking confirmation, insights, booking QR, search, colour wheel, section help, and the tutorial sheets. The sign-in card on the home screen uses the same lock. The five-tap unlock on the Your Salon icon is unchanged.

**Live.** PR #33 squash-merged 2026-12-08 1:51 PM PT with Shahbaz’s OK (“g”). Merge commit `edbbc6e005c543fcb891c948fa9a6f62cf93aa8a`. GitHub Pages deploy of that commit succeeded (run 48169969008). Checked live on getcommissionpro.com: Earnings `app v2.76 · sheets stay on the screen`, Appointments `v6.40 · sheets stay on the screen`, home screen `salon v0.57 · sheets stay on the screen`, service worker `yoursalon-v104`, and the Totals panel (`totalsCard`, `totHero`). On a 390×844 phone the invoice and the November statement proof each measured 390 pixels wide, a sideways swipe left them at scroll 0, and the close button stayed in the top corner. The five-tap unlock, the green Paid box, the gold Salon-still-owes box, settlements, the audit log, and CSV export are unchanged. No production data was changed.

---

## Dec 9, 2026 — Show this date keeps the dates he typed

Shahbaz set What happened to Nov 1 through Nov 30 and pressed Show this date. The list stayed on this month. Show this date did write those dates, then the first totals render, if the panel had not initialised yet, replaced both From/To pairs with this month and cleared the status line. The list still said December, so the button looked like it did nothing. The panel stays uninitialised when Earnings opens on the Appointments tab, when an earlier part of Salon owes me throws before the totals render, or when a cached copy of the shared math is missing the date-span function. Use these dates had the same reset.

Show this date and Use these dates now keep the dates that were typed, even on that first render. The What happened list scrolls into view and says which span is showing, for example “Showing Nov 1, 2026 – Nov 30, 2026”. If both dates are empty, it says to pick a date instead of leaving the list alone. The five-tap unlock is unchanged.

**Merged.** PR #36 squash-merged by Shahbaz. Merge commit `40dcf26`. Earnings `app v2.77 · show the dates you picked` and service worker `yoursalon-v106` are on `main`.

---

## Dec 9, 2026 — the balance he shows the salon

Shahbaz did not want the salon to see a November payment of $199 when the check was $212. Thirteen dollars of that Dec 4 check covered October. He also did not want All Done work to mix this month, which is not finished, into the amount due now.

Tapping a month — the previous-month card, this month, a month chip, or a month row — opens that month in place. It lists each finished job (date, client, share, tip, earned) and each salon payment at the full amount paid. A finished month shows that month’s own work, any unpaid amount carried from the month before, the full checks, and what is still owed. The check is shown whole. The open month is labeled in progress and paid next month, and it is not part of Due now. Due now is the finished months only. For his books that is November work $321, unpaid from October $13, the Dec 4 check $212, and $122 still owed. December so far is $27 and is coming, not due now. The oldest-first allocation is unchanged, and nothing stored was edited. The five-tap unlock is unchanged.

The extra copies on Salon owes me are gone. Totals for a single span, such as This month, is one card. It no longer repeats December underneath, and it no longer adds Due now or In progress lines on that card. A span that covers more than one month still lists each month under the total, because those cards are not the same as the hero. The Due now card under the month glance is gone, and so is the Due now sentence that had been added to the older “still owed from before the last payment” card. That older card stays.

Tapping Previous month still opens that month inside the card: each finished job, each salon payment at the full amount, that month’s work, anything unpaid from the month before, and what is still owed. Tap again to close it. This month does the same and stays labeled in progress.

The split lines stay off the month card. Tapping Previous month lists that month’s finished jobs, the checks dated in that month, and the check that paid for that month even when it arrived the next month. Each check is the full amount. November lists the Nov 3 check of $268 and the Dec 4 check of $212. It does not say unpaid from the month before, paid later, or that $199 of the $212 landed on November. Salon owes me is one number: finished months’ work, minus every check in full. The month that is still going is not in that number. On the statement he already sent, with no $5 tip, that is $117. The second $117 that sat on the right of that box, beside Record a payment, is gone. The button stays. If Ronak’s $5 tip is in the saved jobs, the same sum is $122. The tip is not removed from the data. The older “still owed from before Dec 4” card stays hidden. Settlements stay on their own card.

**Live.** PR #37 squash-merged 2026-12-09 1:22 PM PT with Shahbaz’s OK (“Go”). The merged head was `b3fbea0`. Merge commit `695ab2349cbcbf3bb55df1d936215b563ed9fd47`. GitHub Pages deploy of that commit succeeded (run 48408322918). Checked live on getcommissionpro.com: Earnings `app v2.81 · the check inside the month`, service worker `yoursalon-v110`. On the no-tip sample, Salon owes me reads $117 once, and tapping Previous month lists Ronak plus the Nov 3 check of $268 and the Dec 4 check of $212. His stored jobs, tips, and payments were not changed.

After that went live, October’s row said Fully paid. The Dec 4 check of $212 was being split so $13 of it closed October, and November’s remainder showed as $117. He reads it the other way: the Nov 3 check of $268 was $13 short of October’s $281, so October still owes $13. The Dec 4 check of $212 pays November in full, so November still owes $104. Those two leftovers are the $117. A check now counts on the latest earlier month that still has unfinished work, and what is left of that check does not reach back and mark an older month paid. Salon owes me through November stays $117 on the no-tip sample. If Ronak’s $5 tip is stored, that total is $122 and November’s own remainder is $109. Nothing stored is edited. Settlements still use the older job-by-job order.

**Live.** PR #38 squash-merged 2026-12-09 1:49 PM PT with Shahbaz’s OK (“go”). The merged head was `a85e090`. Merge commit `52e4227dbf68c08baa083f79abdb7fd6f87fc780`. GitHub Pages deploy of that commit succeeded (run 48413390365). Checked live on getcommissionpro.com: Earnings `app v2.82 · October still owes the 13`, service worker `yoursalon-v111`. On the no-tip sample, October is Partly paid and still owes $13, November is paid $212 and still owes $104, and Salon owes me is $117. His stored jobs, tips, and payments were not changed.

The proof and the invoice on screen now use the same near-black as the rest of the app. Titles are gold, labels and the table header are the light cyan already used on Salon owes me, and the job rows are light text on the dark table. A printed or saved PDF is a separate light page, dark text on white, so it still reads on paper. The money is unchanged.

On a phone, Date, Client, and Service were breaking in the middle of a word because the columns were too narrow. Those columns are wider now. A word stays whole. A header wraps only at a space, such as “Salon” and then “0%”. A proof date is the weekday and month on one line, and the year on the next. The sheet stays dark. The page still does not slide sideways.

Portrait is unchanged: the year stays on its own line, and the columns stay sized for a narrow phone. In landscape the proof and the invoice widen to the screen, with a small margin. The date and the year sit on one line, and Service, the client, and the amounts stay whole. A very long service still wraps at a space, so the sheet does not slide sideways.

A tip can be marked Left off salon statement. He sets that himself, on the visit, one tip at a time. The tip stays on the visit, in history, and in the income-by-year list. It is not added to Salon owes me, the month statement, the proof, or the invoice. Nothing is hardcoded to one client.

The $117 he received on Dec 11 is a payment, not a settlement. On Salon owes me, tap Record a payment. Under Payments from the salon, enter Amount 117, Date received 2026-12-11, a Method, and Save payment. Close settlement only groups finished visits. It does not record money the salon paid.

A payment that fits in the latest unfinished month stays on that month. That is why the Dec 4 check of $212 stays on November and does not close October. The Dec 11 payment of $117 is larger than what November alone still owed, so it is a catch-up: it pays the oldest unfinished work first. October’s $13 is cleared, and November keeps only Ronak’s $5 tip if that tip is still counted. If the tip is marked Left off salon statement, both months go to $0. The check is shown at the full $117, not as $13 and $104. He does not need to record the payment again. After this ships, reload the app once so the new page replaces the saved copy.

**Live.** PR #40 squash-merged 2026-12-11 12:45 PM PT with Shahbaz’s OK (“Go”). The merged head was `79ff35a`. Merge commit `d4fc5476e8608306da0efbea1bcad92589f03de4`. GitHub Pages deploy of that commit succeeded (run 48872148199). Checked live on getcommissionpro.com: Earnings `app v2.88 · the catch-up payment clears October first`, Appointments `v6.41 · tip left off the statement`, service worker `yoursalon-v117`. With the tip still counted, October is $0 and November still owes $5. With that tip marked Left off salon statement, both are $0. He reloads once. He does not record the $117 again. His stored jobs, tips, and payments were not changed.

He had already set Ronak’s tip to $0 on both visits in Appointments. Earnings also keeps its own log. When that log still has the old $5 for the same visit, Salon owes me was reading the log and ignoring the $0 he saved. The appointment is now the visit that counts. The old log line stays stored and is not added again. If the appointment itself still says $5, that $5 still shows, because that is the tip on the visit. Nothing stored was edited.

Left off salon statement was one long line, so on a phone the words were cut off at the right edge. The line now wraps on whole words inside the screen, in the appointment form and on the history tip row, in portrait and landscape.

**Live.** PR #41 squash-merged 2026-12-11 1:02 PM PT with Shahbaz’s OK (“Go”). The merged head was `556d63a`. Merge commit `126c64c7c90143750c7ba833dd1cf58c304efa50`. GitHub Pages deploy of that commit succeeded (run 48875066080). Checked live on getcommissionpro.com: Earnings `app v2.89 · the appointment tip is the one that counts`, Appointments `v6.42 · the statement line fits on the phone`, service worker `yoursalon-v118`. He reloads once. His stored jobs, tips, and payments were not changed.

Each month card under Earnings breakdown shows the worked amount, and under it a compact “still owes” line. That number is the month’s remaining balance after payments are applied oldest month first, the same way Salon owes me does it. With the payments already recorded, October $281 still owes $0, November $316 still owes $0, and December $27 still owes $27. December is the month still going, so its $27 is not in the finished-month total.

The invoice table has a Tip column. It shows recorded tips only. A tip marked Left off salon statement is $0 in that column, the same way the tip total underneath leaves it out. Portrait keeps the columns tight. Landscape gives them room and uses the full screen width, including the notch safe area. Portrait stays as it was.

**Live.** PR #42 squash-merged 2026-12-12 10:19 AM PT with Shahbaz’s OK (“Go”). The merged head was `e2d1d01`. Merge commit `3a560aace3e2ec46f7b56772d3b3fc4bdd3b3ea1`. GitHub Pages deploy of that commit succeeded (run 49009171718). Checked live on getcommissionpro.com: Earnings `app v2.90 · still owes on each month`, Appointments `v6.43 · landscape fills the screen`, service worker `yoursalon-v119`. He reloads once. His stored jobs were not changed.

The installed app was still locked to portrait. `manifest.json` said `"orientation": "portrait"`, and that file is kept by the service worker until the cache name changes. On his iPhone, turning the phone sideways left the portrait page in the middle. The status bar was also opaque, so the page could not paint into the side notch. The manifest now allows any orientation. The shell, Earnings, and Appointments each keep one notch inset: the larger of the system safe area and the inset the shell passes in, not both added together. The page background still runs to the screen edge.

**Live.** PR #43 squash-merged 2026-12-12 12:42 PM PT with Shahbaz’s OK (“Go”). The merged head was `fe85b01`. Merge commit `b52c3b748b02c3d04b7cf0563e9104f5abbcf62d`. GitHub Pages deploy of that commit succeeded (run 49023854616). Checked live on getcommissionpro.com: Earnings `app v2.91 · landscape can fill the screen`, Appointments `v6.44 · landscape can rotate`, shell `salon v0.58 · landscape fills the screen`, service worker `yoursalon-v120`. Both manifests say `"orientation": "any"`. He reloads once. If the home-screen icon still stays a portrait column, remove that icon and add the site again so the phone reads the new orientation. His stored jobs were not changed.

On Salon owes me, the amount stays on screen while the rest of the page scrolls. It is a short row under the header: “Salon owes me” and the amount. Tap that row to open the range, the note, and Record a payment. The row is sticky, just below the header, and it uses the screen’s top safe area when the phone reports one. The row is solid, so the list does not show through it. It sits under the New version ready pill and under the learn button. Opening Record a payment, or tapping a date field, closes the extra detail so the row does not cover the form or the keyboard. In landscape the open detail stays short and scrolls inside itself.

**Live.** PR #44 squash-merged 2026-12-12 2:30 PM PT with Shahbaz’s OK (“Go”). The merged head was `17e699a`. Merge commit `876c1ec4bacee63a426c99a82260907424f58e8a`. GitHub Pages deploy of that commit succeeded (run 49034675369). Checked live on getcommissionpro.com: Earnings `app v2.92 · salon owes me stays on screen`, Appointments `v6.44 · landscape can rotate`, shell `salon v0.58 · landscape fills the screen`, service worker `yoursalon-v121`. He reloads once. His stored jobs were not changed.

The public pages now talk about the App Store for iPhone and iPad. The terms, the old beta page, and the thank-you page no longer name any other store. The privacy page had no such line. There is no separate support page. The contact lines in the terms and the privacy page were already about this app. The Earnings, Appointments, and shell screens had no such sentence. The “one-time purchase” lines in the terms and on the thank-you page are unchanged. Earnings, Appointments, the shell, and the service worker stay at the versions above.

`Master_Vault.html` was removed from the public site on Dec 12, 2026 because it exposed passwords. It was not linked from the other pages and it was not in the service worker cache.

**Live.** PR #45 squash-merged 2026-12-12 3:05 PM PT with Shahbaz’s OK (“Go”). The merged head was `4220eb2`. Merge commit `92c98e06da92efbed4025e7c2ca0d2bc4a9b272e`. GitHub Pages deploy of that commit succeeded (run 49038067264). Checked live on getcommissionpro.com: `Master_Vault.html` returns 404. The beta page says the free-for-life tester offer has ended and the app is for iPhone and iPad on the App Store. The thank-you page says “No lifetime or one-time purchase.” The terms no longer name any other store, and the terms date is December 12, 2026. Earnings, Appointments, the shell, and the service worker are unchanged. His stored jobs were not changed.

On Earnings, the box that holds New booking, Appointments, and Salon owes me stays at the top while the rest of the page scrolls. On Salon owes me, the amount row sits in that same box. It is not pinned on its own. The box is solid, so the list does not show through it. It stays under the header, under the learn button, and under the New version ready pill.

The web page already stretches to the width of its window in landscape. A wide short window is no longer held to the old narrow column. The installed iPhone app can still show a portrait column, because that lock is in the Xcode project, which is not in this repository. That project lives on the Mac at `~/Desktop/Your Salon/Your Salon Pro/`. In `viewController.swift`, the WKWebView has to be pinned to the view edges, not the safe-area guide, and `webView.scrollView.contentInsetAdjustmentBehavior` has to be `.never`. In the target’s Info.plist, `UISupportedInterfaceOrientations` has to include landscape left and landscape right. That native change is not in this pull request.

Earnings no longer shows the “Earnings breakdown — what's owed” card or the month list under it. October and November stay in the math. December’s $27 still shows on This month. The pinned Salon owes me box is unchanged, and it still counts finished months only. Payments still apply to the oldest unfinished month. The totals no longer say “Received in these dates.” The appointments list and What happened no longer say “Left off salon statement” on a row. Marking a tip that way, on the visit form, still keeps it out of what the salon owes. Nothing stored is changed.

**Live.** PR #46 squash-merged 2026-12-13 12:48 PM PT with Shahbaz’s OK (“Go”). The merged head was `e24eaaa`. Merge commit `24c60f5313bebeb42561d370758519f28adb232a`. GitHub Pages deploy of that commit succeeded (run 49161989079). Checked live on getcommissionpro.com: Earnings `app v2.94 · the owed list is just the pinned box`, Appointments `v6.45 · landscape uses the full width`, shell `salon v0.59 · landscape uses the full width`, service worker `yoursalon-v123`. The New booking, Appointments, and Salon owes me box stays pinned under the header while the page scrolls. He reloads once. His stored jobs were not changed.

The pinned box says Salon owes me once. The same arrow folds the whole box to a slim bar and opens it again. That choice is remembered on the device. Each figure under Totals for this month has its own color.

**Live.** PR #47 squash-merged 2026-12-13 2:59 PM PT with Shahbaz’s OK (“Go”). The merged head was `d186933`. Merge commit `0f2d92228be4d52baa641411c743fc4b495be609`. GitHub Pages deploy of that commit succeeded (run 49175870281). Checked live on getcommissionpro.com: Earnings `app v2.95 · the top box can fold`, service worker `yoursalon-v124`. Appointments stay `v6.45` and the shell stays `salon v0.59`. He reloads once. His stored jobs were not changed.

Totals for every record is labeled All time. Under that, the line is the earliest record date through today, such as Oct 1, 2026 – today. If there are no records, that line is left off. The figures are unchanged.

**Live.** PR #48 squash-merged 2026-12-14 11:06 AM PT with Shahbaz’s OK (“Go”). The merged head was `0922193`. Merge commit `5f1597933da9bd5e04918627bc932d04ba9273eb`. GitHub Pages deploy of that commit succeeded (run 49368511536). Checked live on getcommissionpro.com at 11:07 AM PT: Earnings `app v2.96 · all time shows its dates`, service worker `yoursalon-v125`. All time shows `Oct 1, 2026 – today` under the heading. Appointments stay `v6.45` and the shell stays `salon v0.59`. He reloads once. His stored jobs were not changed.

The New booking Earnings breakdown shows Total charge again, the amount typed in Charge amount. PR #46 had hidden the other card, “Earnings breakdown — what's owed,” and that card stays hidden. The charge line on the booking breakdown was only inside the small hint, not its own row.

The All time date line from PR #48 is off. Salon owes me totals match v2.95 again: Today, This week, This month, and All time stay above the From and To fields, and the line under All time is that period’s own dates. The pinned box, the colored figures, and the five-tap unlock stay as they were. Nothing stored is changed, and the totals math is unchanged.

**Live.** PR #49 squash-merged 2026-12-14 2:06 PM PT with Shahbaz’s OK (“Go”). Merge commit `f913867cc7f74dc48c56b6bdd0aa06b739c85030`. GitHub Pages deploy of that commit succeeded (run 49404712105). Checked live on getcommissionpro.com at 2:08 PM PT: Earnings `app v2.99 · total charge is back on the breakdown`, service worker `yoursalon-v128`. New booking shows Total charge. Appointments stay `v6.45` and the shell stays `salon v0.59`. He reloads once. His stored jobs were not changed.

On Salon owes me, tapping This month or Previous month opens the finished jobs in that month: the client, the date and time, the service, and what the salon owes. Hide jobs, or tapping the month again, closes the list. The totals, the period chips, the pinned box, and the five-tap unlock are unchanged. Nothing stored is changed.

**Live.** PR #50 merged 2026-12-21 2:14 PM PT by Shahbaz. Merge commit `59ce619b2bb3954fa7560a08b8ec77d85b5d4b2f`. GitHub Pages deploy of that commit succeeded (run 50912012856). Checked live on getcommissionpro.com at 2:15 PM PT: Earnings `app v3.00 · tap a month to see its jobs`, service worker `yoursalon-v129`. Appointments stay `v6.45` and the shell stays `salon v0.59`. He reloads once. His stored jobs were not changed.

In Salon owes me, the Done jobs row in Totals opens the finished jobs for whichever period is selected: Today, This week, This month, All time, or the dates he applied. Each job shows the client, the date and time, the service, and what the salon owes. Hide jobs, or tapping Done jobs again, closes the list. The month cards further down still open the same way.

The From and To fields had no Reset control. Clearing one date and tapping Use these dates left the previous range in place. Reset now clears both dates and shows This month again. The totals math, the period chips, the pinned box, and the five-tap unlock are unchanged. Nothing stored is changed.

**Live.** PR #51 merged 2026-12-21 2:37 PM PT by Shahbaz. Merge commit `d36e103a4acfd034a4f017cb0aa60eafb3c1bd24`. GitHub Pages deploy of that commit succeeded (run 50916320871). Checked live on getcommissionpro.com at 2:39 PM PT: Earnings `app v3.01 · done jobs open in totals`, service worker `yoursalon-v130`. Appointments stay `v6.45` and the shell stays `salon v0.59`. He reloads once. His stored jobs were not changed.

Done jobs in Totals is bright cyan text with a light underline, in dark and light, so it reads as a link. The Totals dates and the What happened dates are one range. Reset on either card clears all four date fields, including the way iPhone keeps a date on screen, and hides the What happened list. This month’s totals stay. Nothing stored is changed.

**Live.** PR #52 merged 2026-12-21 3:25 PM PT by Shahbaz. Merge commit `4e305b031c505c94e88a23d0a99d6b4254647b5a`. GitHub Pages deploy of that commit succeeded (run 50924821152). Checked live on getcommissionpro.com at 3:27 PM PT: Earnings `app v3.02 · reset clears both date ranges`, service worker `yoursalon-v131`. Done jobs is cyan underlined text. Reset on either card clears all four date fields and hides the What happened list. Appointments stay `v6.45` and the shell stays `salon v0.59`. He reloads once. His stored jobs were not changed.
