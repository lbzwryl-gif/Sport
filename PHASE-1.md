# Phase 1: visual foundation, navigation, onboarding, profile, Home, PWA

Status: **built and checked as far as this workspace allows. Waiting for your approval before Phase 2.**

## What Phase 1 contains

| Area | What you get |
| --- | --- |
| Visual foundation | Deep black base, graphite surfaces, emerald accent, subtle glass on floating layers only. A small design system (buttons, fields, sheets, toasts, meters, sparkline) |
| Brand | Wordmark, mark, and the English tagline as a lockup with the Hebrew line beneath it. App icons for the Home Screen |
| Hebrew and RTL | Everything right to left. One Hebrew dictionary. Numbers, units and minus signs stay intact inside Hebrew text |
| Navigation | Seven bottom tabs: Home, My body, Workout, Nutrition, Scans, AI lab, Progress. Home and the profile are real. The other six open a short page that says which phase delivers them |
| Onboarding | Welcome, personal details, body and goal, activity, and daily targets. Targets are calculated from your details, labelled as estimates, and fully editable |
| Profile | View and edit details and targets, record a new weight, export all data as a JSON file, restore from such a file, delete all data, persistence status, install guide |
| Home | Current weight with change and trend, today's water with quick add and undo, calories and protein targets, workout and week cards as honest empty states, real achievements, simple tips |
| PWA | Installable, works offline after the first visit, update banner you control, install guide for iPhone |
| Data | Stored on the phone (IndexedDB). Nothing is sent anywhere. An export file can be restored on the welcome screen or in the profile; the file is checked first and nothing is written unless it is valid |
| Database design | Supabase tables, limits and Row Level Security written and tested, ready for Phase 2 |

### Deliberately not in Phase 1

- Accounts, sign-in and cloud sync (Phase 2).
- Body measurements beyond weight, the 3D body, progress photos (Phase 2).
- Workouts, nutrition and meals, AI coach, simulator, analytics (Phases 3 to 7).
- Merging data from two files or two phones. Restore replaces what is on the phone; merging needs the conflict rules that come with sync in Phase 2.
- Calories and protein "eaten today": there is no meal logging yet, so the cards show the target and say meals are coming. They do not show a made-up zero.

## Acceptance checklist

Do this on your iPhone, in the **installed** app (see `docs/DEPLOY.md`). Tick what works and send me whatever does not, with a screenshot if you can.

**Install and offline**
- [ ] It opens full screen from the Home Screen icon, with no Safari bar and no white flash at start.
- [ ] In Airplane mode it still opens and shows a small offline notice.
- [ ] The icon looks right on the Home Screen.

**First run**
- [ ] The welcome screen shows the lockup, three promises and a button that is always reachable.
- [ ] Leaving fields empty shows Hebrew error messages next to the fields, and they disappear when fixed.
- [ ] Number fields open the number keyboard, and the screen does not zoom when a field is focused.
- [ ] The daily targets step shows calculated targets; editing one shows a hint and a button to restore the calculated values.
- [ ] Finishing lands on Home with your real details.

**Home**
- [ ] The weight card shows your weight, and the change after you add a new one.
- [ ] Water: +250, +500 and +1,000 add to today's total, and "undo" removes the last entry.
- [ ] Reaching your water target unlocks an achievement; undoing the entry that reached it takes it back.
- [ ] Calories, workouts and the week show honest empty states, not invented numbers.
- [ ] The tips say they are simple rules, not AI.

**Navigation**
- [ ] All seven tabs open. The active tab shows its name and a glow; the others show icons only.
- [ ] The six unfinished tabs say which phase brings them.
- [ ] Tapping the active tab again scrolls to the top.

**Profile and data**
- [ ] Editing details and targets saves, and Home reflects the change.
- [ ] "ייצוא כל הנתונים" opens the share sheet; saving to Files gives a readable JSON file.
- [ ] The persistence line shows what iOS answered.
- [ ] "מחיקת כל הנתונים" asks for confirmation, then returns to the welcome screen with nothing left.
- [ ] After export and delete, "יש לי קובץ גיבוי" on the welcome screen with the exported file brings back the same details, weights and water. (Do this only once you are happy with the rest, because it wipes the app first.)
- [ ] A file that is not an export (a photo, a text file) is refused with a reason, and nothing changes.

**Hebrew and look**
- [ ] Everything reads right to left; numbers such as −1.1 ק״ג are not scrambled.
- [ ] The only English on screen is the FUTUREBODY lockup.
- [ ] Nothing is hidden under the notch or the Home indicator, and the bottom bar floats above it.
- [ ] Emerald marks only the "current" thing: the active tab, the newest point, the main button.

## How it was checked

| Check | Result |
| --- | --- |
| Strict TypeScript, source and tests | No errors with TypeScript 6.0.3 and 7.0.2 (against type stubs, see limits below) |
| 251 unit tests: calculations, validation, dates, formatting, tips, the backup-file checker, and the data layer on a real IndexedDB | All pass in Chromium in two time zones; the 186 pure tests also pass in six time zones |
| Do the tests catch bugs? | 39 deliberate bugs put into the code (14 in the calculations and data layer, 25 in restore): all are caught. Two weak spots turned up on the way, the under-18 age limit and the size limit of a backup file, and their tests were strengthened |
| Database migration on PostgreSQL 16 | 108 checks pass: limits equal the app's limits, signed-out visitors get nothing, one user cannot read, change or move another user's rows, deleting a user deletes their data. 12 deliberate breakages of the migration (loosened policies, removed limits, removed cascade, removed trigger): all caught |
| Hebrew-only dictionary | `npm run check:he` passes |
| Browser walkthrough in Chromium, 44 steps | All pass, with no console or page errors: first run, validation, targets, Home, water and undo, weight, all tabs, profile edits, export, delete all, then restore: six kinds of bad file refused with a reason, a valid file described and restored record for record, and restore from the profile |
| Layout at 390, 375 and 320 px wide | No horizontal overflow. At 320 px the seven tab targets are 39 px wide, a little under Apple's 44 pt guidance. That width is an old phone; at 375 px and up they pass |

### What was not checked, and why it matters

This workspace has no network access to the package registry and no iPhone. So:

1. **Not built with the real toolchain.** The app was bundled with esbuild, and checked against small hand-written type stubs for React and React Router instead of the real packages. It was type-checked with TypeScript 6.0.3 and 7.0.2; the project itself pins TypeScript 5.9, which was not available here. The first `npm install && npm run build` on your side is the first real build. If it complains, the fix is likely a small version change.
2. **Not run on iOS or Safari (WebKit).** Everything was run in Chromium. Rendering, fonts, the keyboard, the share sheet and safe areas on a real iPhone are unverified. The checklist above is the real test.
3. **The service worker was not exercised.** Offline use, the update banner and installation have not been run. Export was checked through its download path and restore through the browser's file input in Chromium; the share-sheet path and the iPhone Files picker were not.
4. **`npm test` (Vitest) has not been run.** The tests use Vitest's standard API and were run through two other runners. `fake-indexeddb` supplies the database for them under Vitest.
5. **The migration was tested on plain PostgreSQL 16** with an imitation of Supabase's sign-in schema, not on a real Supabase project.
6. **Accessibility** (VoiceOver) was designed for (labels, hidden data tables beside charts, focus handling) but not tested with a screen reader.

## Running the checks yourself

```sh
npm install
npm run typecheck
npm test
npm run check:he
npm run build
```

For the database (needs `psql` and a PostgreSQL where the migration is applied; for a plain PostgreSQL, apply `supabase/tests/auth-shim.sql` first): see the header of `supabase/tests/core_tables.test.sql`.

## Ready for Phase 2

Phase 2 (cloud accounts, full measurements, 3D body, progress photos) needs these decisions from you; they are explained in the proposal document: how the code reaches GitHub and hosting, the Supabase project, the 3D model route, and the privacy rules for body photos. Work on Phase 2 does not start until you approve Phase 1.
