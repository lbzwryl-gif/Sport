# FUTUREBODY

**YOUR BODY. YOUR DATA. YOUR EVOLUTION.**

A Hebrew-first, right-to-left, iPhone-first web app (PWA) for personal body intelligence: measurements, training, nutrition and progress, built so that every number comes from the person's own saved data.

**Status: Phase 1 of 7 is built (version 0.1.0). Phase 2 starts only after Phase 1 is approved.**

| Phase | Scope | Status |
| --- | --- | --- |
| 1 | Visual foundation, navigation, onboarding, profile, Home, PWA | Built, awaiting approval |
| 2 | Accounts and sync, full measurements, 3D body, progress photos | Not started |
| 3 | Workout engine | Not started |
| 4 | Nutrition | Not started |
| 5 | AI coach and food photo analysis | Not started |
| 6 | Future simulator | Not started |
| 7 | Analytics, testing, security, optimisation | Not started |

## Run it

Needs Node 20.19 or later.

```sh
npm install
npm run dev        # http://localhost:5173 (--host: reachable from a phone on the same Wi-Fi)
npm run build      # production build in dist/
npm run preview    # serve the production build
npm test           # unit tests (Vitest)
npm run typecheck
npm run check:he   # fails if the Hebrew dictionary contains stray English
```

Installing on an iPhone, the service worker and offline mode only work from the production build over HTTPS. See [docs/DEPLOY.md](docs/DEPLOY.md).

## What is where

```
src/
  app/          shell, routes, bottom navigation, error boundary
  design/       tokens, base styles, icons, UI components, chart kit
  i18n/         the Hebrew dictionary, number and date formatting
  domain/       pure TypeScript: types, validation, target calculations
  core/         IndexedDB schema, repositories, services (all writes), backup and restore
  pwa/          update prompt, install guide, offline notice
  features/     onboarding, home, profile, weight, restore, forms, sections (placeholder tabs)
tests/          unit tests
supabase/       SQL migration and its tests (used from Phase 2)
docs/           architecture, deployment, Phase 1 notes
design-assets/  icon sources
```

## Documents

- [docs/PHASE-1.md](docs/PHASE-1.md): what Phase 1 contains, the checklist to approve it, and an honest list of what was and was not checked.
- [docs/DEPLOY.md](docs/DEPLOY.md): putting the app on the web and installing it on an iPhone.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): layers, data model, calculations, design and RTL rules, how to extend.

## Ground rules

- No fake data shown as real. A feature that does not exist yet says so.
- No secrets in the app. Only public values ever belong in a `VITE_` variable.
- All user-visible text lives in `src/i18n/he.ts`. Layout uses logical properties; never `left` or `right`.
- Every write goes through `src/core/services.ts`. Screens never touch storage.
- One phase at a time. Finished features are preserved.

## Data and privacy in Phase 1

Everything is stored on the phone, in the app's own storage. Nothing is sent to any server. The person can export all data as a JSON file, restore from such a file (on the welcome screen or in the profile), and delete all data from the profile screen.
