# Architecture (Phase 1)

FUTUREBODY is an installable web app (PWA) that keeps the person's data on their own device. Phase 1 makes no network calls for data and holds no secrets. Cloud accounts and sync are added behind the same interfaces in Phase 2.

## Principles

1. **Real data only.** Every number on screen comes from something the person saved. Where a feature does not exist yet, the screen says so. Estimates are labelled as estimates.
2. **Local first.** Reading and writing never wait for a network. The app opens offline after the first visit.
3. **Hebrew and RTL by construction.** One typed dictionary holds all text, and layout uses logical CSS properties, so nothing is hard-coded to the left or right.
4. **Small, replaceable layers.** Each layer knows only the one below it, so storage, charts or the 3D module can change without touching screens.

## Layers

```
 features/*  (screens)           what the person sees and does
      │  read                          │  write
      ▼                                ▼
 core/useLiveData              core/services.ts          ← the only code that writes
      │  loader functions              │  validates, writes in ONE transaction, then emit()
      ▼                                ▼
 core/repositories/*  ◄─────────────────  one file per store; the only code that reads/writes records
      │
      ▼
 core/db.ts                      IndexedDB schema, migrations, runTx()   ← the only file that touches IndexedDB

 domain/*      pure TypeScript (types, validation, formulas, dates). No I/O. Imported by every layer.
 design/*      tokens, base CSS, icons, UI components, chart kit.
 i18n/*        Hebrew dictionary, number and date formatting.
```

Rules that keep this true:

- A feature never imports another feature's internals. Shared pieces live in `design`, `domain`, `core`, or in a small shared feature folder (`features/forms`, `features/weight`, `features/restore`) that other features use through its exports.
- Screens never write to storage. They call a service function.
- Only repositories read and write records, and only services combine several repositories in one transaction.
- Network calls (from Phase 2) live in `core`, never inside a component.

## Data on the device

IndexedDB database `futurebody`, version 1 (`src/core/db.ts`).

| Store | Key | Index | Holds |
| --- | --- | --- | --- |
| `profile` | `id` (always `"me"`) | | Name, sex, birth date, height, goal, activity level, training days, onboarding time |
| `body_measurements` | `id` (UUID) | `by_type` | Weight now; waist, chest, arm, thigh, custom later. Soft-deleted with `deletedAt` |
| `daily_goals` | `id` (UUID) | | Calorie, macro and water targets, one record per `effectiveFrom` day, `source` is `auto` or `manual` |
| `water_logs` | `id` (UUID) | `by_day` | One record per drink. Never edited: added, or undone with `deletedAt` |
| `achievements` | `code` | | Unlocked achievements; a record is removed when an achievement is taken back |
| `meta` | `key` | | Small facts such as `lastBackupAt` |

Properties that sync (Phase 2) relies on: client-made UUIDs, `createdAt` and `updatedAt` on every record, soft deletes for logs, and a single record per day for targets. A new schema version adds an `if (oldVersion < N)` block in `upgrade()`; earlier blocks are never edited, because devices upgrade from whichever version they have.

Small interface preferences (for example "install hint dismissed") use `localStorage` through `src/core/storage.ts`, which never throws when the browser refuses storage.

## Backup and restore

`core/backup.ts` writes one JSON file with everything the app stores. Its shape, `BackupFile`, is in `domain/backup.ts`: `app`, `schemaVersion`, `appVersion`, `exportedAt`, and the five record lists, with deleted and undone records included. Restore reads it back in three steps.

1. **Check.** `readBackupFile` refuses a file over 25 MB or one the browser cannot read. `parseBackup` (pure, in `domain/backup.ts`) then checks the text and rebuilds every record field by field, so unknown fields are dropped. It refuses text that is not JSON, a file that is not an export of this app, a file from a newer schema version, a file without a profile, and any record outside the app's limits, with a repeated id, or with two sets of targets for one day (the database forbids that too). The age is judged on the day the file was written, not on the day it is restored.
2. **Agree.** `features/restore` shows what the file holds (date, name, counts) and asks for confirmation. When the device already has data, it says that data will be replaced.
3. **Write.** `restoreBackup` (a service) clears every store and writes the file's records in one transaction, so a failure leaves the previous data exactly as it was. It then announces every topic and sets `lastBackupAt` to the file's date, because the data now equals that file.

Restore replaces; it does not merge. Merging two histories needs the conflict rules that arrive with sync in Phase 2. When `DB_VERSION` rises, older files are upgraded inside `parseBackup`.

## Reading and writing

- **Reading:** `useLiveData(loader, topics, deps)` runs the loader, and reruns it when a service announces one of the topics, when the app returns to the foreground, or when `deps` change. A load that was overtaken by a newer one is discarded.
- **Writing:** every write is a function in `src/core/services.ts`. It validates, writes all affected stores in one `runTx` transaction (all or nothing), then calls `emit(...)` so open screens reload.
- **Atomicity example:** finishing onboarding writes the profile, the first weight, the first targets and the first achievement together. If any step fails, none of them is saved.

## Calculations (`src/domain`)

| Rule | Where | Notes |
| --- | --- | --- |
| Resting energy | `targets.ts` | Mifflin-St Jeor. Estimate only. |
| Daily energy | `targets.ts` | Resting energy times 1.2, 1.375, 1.55, 1.725 or 1.9 by activity level |
| Calorie target | `targets.ts` | 85% for fat loss, 100% to maintain, 108% for muscle gain, rounded to 10 |
| Safety | `targets.ts` | No deficit under 18. Floor of 1,500 kcal (men) or 1,200 kcal (women) for fat loss |
| Protein | `targets.ts` | 2.0, 1.6 or 1.8 g per kg by goal, capped at 250 g |
| Fat and carbs | `targets.ts` | Fat is 25% of calories; carbs are what is left |
| Water | `targets.ts` | 35 ml per kg, between 1,500 and 4,500 ml |
| Ranges accepted | `validation.ts` (`LIMITS`) | Repeated as check constraints in `supabase/migrations` |
| Home tips | `features/home/recommendations.ts` | Plain rules, labelled as rules on screen; at most three |
| Weight change colour | `weight.ts` | Green only for a move toward the goal; a move away is never flagged |

Worked example (also a unit test): male, 30, 180 cm, 80 kg, moderate activity, fat loss gives resting energy 1,780 kcal, daily energy 2,759 kcal, and targets of 2,350 kcal, 160 g protein, 280 g carbs, 65 g fat, 2,800 ml water.

## Screens and navigation

`App` → `ErrorBoundary` → `ToastProvider` → `BrowserRouter` → `Gate`. The gate reads the profile live: splash while loading, an explanation if storage is blocked, onboarding until a profile exists, then the app. Finishing onboarding or deleting all data switches screens by itself.

Seven tabs (`src/app/nav.ts`): Home `/`, My body `/body`, Workout `/workout`, Nutrition `/nutrition`, Scans `/scans`, AI lab `/ai-lab`, Progress `/progress`. Home and the profile (`/profile`, reached from the avatar) are real; the other six show a short "in development" page that names the phase that delivers them. Unknown addresses redirect home. The profile screen is loaded on demand.

## Design system (`src/design`)

- Tokens in `tokens.css`: black base, graphite surfaces, emerald accent, a danger red, spacing and type scales, motion timings.
- Emerald means "current": the active tab, the newest chart point, the primary button, movement toward a goal. Red is for destructive actions and errors only. Glass (blur) is only for floating layers: the navigation pill, sheets and toasts.
- Charts are a small SVG kit (`ui/charts.tsx`): meters instead of donut charts, history in gray with the newest point in emerald, a hidden text table beside every chart for screen readers, time running right to left.
- Components: `Button`, `Field`, `TextField`, `NumberField`, `BirthDateField`, `Segmented`, `ChoiceList`, `Sheet`, `Toast`, `Panel`, `Row`, `Section`, `Stack`, `Meter`, `Sparkline`, `Note`, `Skeleton`, `Spinner`, `Num`.

## Hebrew and RTL

- `index.html` sets `lang="he" dir="rtl"`. CSS uses `inline-start`, `inline-end`, `padding-inline` and similar; there is no `left` or `right` for layout.
- All text is in `src/i18n/he.ts`. `npm run check:he` fails if that file contains Latin letters beyond a short allow-list (brand and technical names). The only English on screen is the brand lockup, always shown with a Hebrew line beneath.
- Numbers are wrapped in `<Num>` (left-to-right, isolated) so digits, decimals and the real minus sign (U+2212) never jump around inside Hebrew text. Units are Hebrew: ק״ג, ס״מ, קק״ל, מ״ל, ג׳.
- Dates and numbers use `Intl` with `he-IL`. Weeks start on Sunday.
- The "back" arrow points right; "forward" arrows are mirrored with `.mirror-rtl`.

## PWA

- `vite-plugin-pwa` generates the manifest and a Workbox service worker that precaches the app. Update mode is **prompt**: when a new version is ready the person sees a banner and chooses when to reload, so a half-finished entry is never lost.
- iOS rarely restarts a Home Screen app, so `UpdatePrompt` also checks for a new version every hour and each time the app returns to the foreground.
- iOS has no install prompt. `InstallGuide` explains Share → Add to Home Screen, and says why installing first matters (Safari and the installed app keep separate storage).
- `requestPersistentStorage()` asks the browser not to clear the data, at app start and when onboarding ends. The profile shows the real answer, because iOS decides.
- `OfflinePill` appears when the connection is lost.

## Security and privacy (Phase 1)

- No keys, no secrets and no network calls for data. `.env.example` lists the only two public values that Phase 2 adds, and says never to put a service key or AI key in a `VITE_` variable.
- Hosting headers (`public/_headers`, `vercel.json`): no content sniffing, strict referrer policy, restricted permissions. A strict Content Security Policy is planned for Phase 7, when every feature is known.
- The person can export everything as JSON, restore from such a file, and delete everything from the profile. Export uses the iPhone share sheet when it can carry a file, and a download otherwise. A file chosen for restore is never trusted: see "Backup and restore".

## How to extend

| To add | Do this |
| --- | --- |
| A screen | Create `src/features/<name>/`, add a route in `AppShell.tsx`, add the tab text to `he.ts` |
| A stored record type | Add a store in a new `if (oldVersion < N)` block of `db.ts`, bump `DB_VERSION`, add a repository, a type in `domain/types.ts`, and service functions |
| A text | Add it to `he.ts` (Hebrew only), then run `npm run check:he` |
| A limit or range | Change `LIMITS` in `validation.ts` and add a new SQL migration with the same range |
| A database table | New file in `supabase/migrations`, with Row Level Security and a test in `supabase/tests` |

## Where Phase 2 attaches

Sign-in and sync go in `src/core/sync/`. Services already announce every change and repositories are the only code that touches records, so an outbox can record each change and push it when the app is open and online. iOS has no Background Sync, so a sync runs on launch, when the app returns to the foreground and when the connection returns. Field names map one to one: `heightCm` ↔ `height_cm`, `trainingDaysPerWeek` ↔ `training_days_per_week`, `effectiveFrom` ↔ `effective_from`, and so on (see `supabase/migrations/20261209000000_core_tables.sql`).

Open design questions for Phase 2: how a taken-back achievement syncs (a deleted row or a derived value), and whether last-write-wins by `updatedAt` is enough for the profile.
