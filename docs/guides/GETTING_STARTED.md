# Getting Started

Local setup and orientation for the Ortex repo: four independent npm projects (no root workspace). Read the root `CLAUDE.md` first, then `.ortex/map/INDEX.md` for a short map of each app.

## Prerequisites

- Node.js 22.11+ and npm (the phone app needs 22.11; the web apps run on 20+).
- For the phone app: Android Studio and a JDK (see `Ortex.Mobile/README.md` and `docs/guides/MOBILE_RELEASE.md`).

## Setup

```bash
cd Ortex.Admin && npm install && npm run dev   # console; with no .env it runs on browser demo data
cd Ortex.Web && npm install && npm run dev     # bizgift.ortexindustries.in
cd Ortex.Web.Main && npm install && npm run dev
cd Ortex.Mobile && npm install && npm start    # then npm run android
```

**There is one Supabase project and it is production.** The web apps' `.env.development` and the phone's `.env` point at it, so a dev server writes live leads. See "Environments" in the root `CLAUDE.md`.

## Commands

| App | Check before committing | Other useful scripts |
|---|---|---|
| Ortex.Admin | `npm run lint`, `npm test`, `npm run build:staging` | `test:db` (all migrations in PGlite), `check:functions`, `backup` |
| Ortex.Mobile | `npm run lint`, `npm run typecheck`, `npm test` | `sync` (the decision engine), `release:android` |
| Ortex.Web | `npm run lint`, `npm run build:ci` | `preview` |
| Ortex.Web.Main | `npm run lint`, `npm run build:ci` | `check:anu` |

And from the repo root:

```bash
node .ortex/engine/sync.mjs              # write decided values, generated modules and copies into every app
node .ortex/checks/check-mirrors.mjs     # warn when you changed one side of a cross-app pair
node .ortex/checks/check-ortex.mjs       # .ortex facts against the code
node .ortex/checks/gen-map.mjs --check   # app maps up to date
```

CI (`.github/workflows/ci.yml`) runs all of these, plus a gitleaks secret scan.

## Where things live

| You want to change… | Go to |
|---|---|
| Brand colours, phone numbers, sales email, Instagram | `.ortex/decisions.json`, then `node .ortex/engine/sync.mjs` |
| GST, pricing, addresses, attendance logic | `Ortex.Mobile/src/domain/*.ts` (the source; the console's copy is generated) |
| The website voice assistant (Alisha) | `Ortex.Web/src/components/ui/live-orty/`, then sync copies it to Ortex.Web.Main |
| Any AI feature | `.ortex/ai.md` and `.ortex/ai.json` |
| The database (tables, RLS, RPCs) | a new migration in `Ortex.Admin/supabase/migrations` |
| Edge functions | `Ortex.Admin/supabase/functions` |
| A website page | `Ortex.Web/src/pages/` or `Ortex.Web.Main/src/pages/`, routes in `src/App.jsx` |
| How to deploy each app, and where the keys live | `.ortex/deploy.md` |

## Further reading

- `.ortex/README.md`: the index of operational facts (migrations, production log, hosting, jobs).
- `docs/architecture/ARCHITECTURE.md`: narratives, data flows, design system.
- `docs/pm/PRODUCT_BACKLOG.md`: product backlog.
- `CLAUDE.md` (repo root, plus one per app): the condensed guide for working in this repo.
