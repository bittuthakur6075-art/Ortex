# CLAUDE.md

Guidance for AI coding assistants. This root file holds what is true across the repo; each app has its own `CLAUDE.md` with its architecture and gotchas, loaded when you work inside that folder:

* `Ortex.Web/CLAUDE.md`: marketing site, SEO prerender, Anu (the website voice assistant)
* `Ortex.Web.Main/CLAUDE.md`: ortexindustries.in, the static company site
* `Ortex.Admin/CLAUDE.md`: back-office console, Supabase schema, edge functions
* `Ortex.Mobile/CLAUDE.md`: field-sales React Native app

Keep each fact in ONE of these files (or in `.ortex/`, which holds what changes with time: migration status, the production log, hosting). When something changes, correct the sentence that describes it instead of adding a new one beside it, and delete descriptions of code that no longer exists. Fix history belongs in commit messages, not here.

## Repository overview

**Ortex Industries** makes customised MDF/acrylic items, lanyards, corporate gifts and OEM/white-label goods. Four **independent npm projects** (no root workspace); the root `README.md` has the directory tree.

1. **`Ortex.Web`**: public marketing / lead-gen site (React 19, Vite 8, Tailwind v4, prerendered). Live at https://bizgift.ortexindustries.in.
2. **`Ortex.Web.Main`**: the company site for the bare domain https://ortexindustries.in (same stack and design language as Ortex.Web, static prerendered pages). Its contact form inserts into `enquiries` (source "Website contact form", `doc.site = "ortexindustries.in"`), and it runs the website voice assistant (Alisha) with Ortex.Web's code (her leads carry the same `doc.site`).
3. **`Ortex.Admin`**: the business console (React 19, Vite 8, Tailwind v4, Supabase). **Owns the database**: `supabase/migrations` and the Deno edge functions in `supabase/functions`.
4. **`Ortex.Mobile`**: field-sales app (React Native 0.85 bare workflow, Expo SDK 56 modules, TypeScript). A **second client of the Admin's Supabase project**: same anon key, same `profiles` roles, same RLS, no edge function of its own. Any schema change it needs is a migration in `Ortex.Admin/supabase/migrations`.

Tally data comes INTO the console only through the manual **Import from Tally** XML upload (see `Ortex.Admin/CLAUDE.md`); there is no outbound connector (owner's decision 2026-10-03; the old `Ortex.Tally.Connector` was removed from the repo 2026-12-15 and is in git history). The database keeps its write-back hooks: `doc.tally` is changed only through the service-role RPC `tally_mark()` (migration 0066), and a payment already in Tally can be changed or deleted only by the Super Admin.

## Environments: one Supabase project, and it is production

There is exactly one Supabase project and it holds the live business data (`Ortex.Admin/docs/ENVIRONMENTS.md`).

* **Admin** `npm run dev` / staging builds normally run with **no database**: without Supabase env vars `repository.js` falls back to `localStore` (localStorage + demo data; sign in with any email and `ortex@admin`). `scripts/check-env.mjs` runs before every build and refuses a production build with a missing or placeholder `.env.production`.
* **Web** `.env.development` holds the production values plus `ALLOW_SHARED_SUPABASE=true`. A Web dev server therefore reads the live catalogue and **writes live leads and analytics**; `isLocalTraffic()` drops localhost analytics rows unless `VITE_TRACK_LOCAL=true`.
* **Web.Main** has no database reads; with production values in `.env.development` its contact form **writes live leads**. Without them the form queues enquiries in the browser outbox.
* **Mobile** `.env` points at the same project. Anything you do on a dev build is real.

Never run destructive SQL, a test write or a bulk import against it casually.

## Every change is checked: `node .ortex/check.mjs`

One command checks a change against everything decided here: every product and module end to end (`.ortex/modules.json`: each module's console routes, phone screens, tables, edge functions, website pages and the document holding its rules; a NEW route, screen, table, function or page that belongs to no module fails, so every development is registered), decided values and assistant names (`.ortex/decisions.json`), generated logic and owned copies, the `.ortex` facts and AI registry, the app maps, cross-app mirrors, and the **owning documents** (`.ortex/owners.json`: which document holds the rules for each area, such as console screens -> `ProductTour.jsx` and `whatsNew.js`, migrations -> `Ortex.Admin/CLAUDE.md` and `.ortex/migrations.json`, edge functions -> `.ortex/infra` and the deploy log, AI -> `.ortex/ai.json`, design tokens -> `decisions.json`, GST and roles -> this file). Errors fail; a missing owning document is a warning to answer, not to silence. It runs before every commit (`.githooks/pre-commit`; enable once per clone with `git config core.hooksPath .githooks`) and in CI over each push. When you add a rule to any of these documents, add the area to `owners.json` too.

## Cross-app invariants: the decision engine

A fact shared by several apps is decided in ONE place, and `node .ortex/engine/sync.mjs` (`npm run sync` in Ortex.Mobile) writes it everywhere it is needed. CI runs it with `--check` and fails when anything is out of step.

* **Decided values** (`.ortex/decisions.json`): brand colours (UI primary, hover, pressed, logo blue), contact details (phones, email, Instagram) and the assistant names people see (Alisha on the websites and for call leads, Orty for staff, Sneha for the telecaller; a retired name such as Anu fails the check when it appears in on-screen text, and the stored lead source "Voice assistant (Anu)" is shown through `sourceLabel()`). Change the value there and sync rewrites every registered file in every spelling it uses (hex, HSL, rgb; a phone's ten digits). A file that uses a decided value must be listed (`sync --adopt` lists new ones), and a listed file edited by hand fails CI. These are code defaults: what a company SAVED in Settings overrides them and is changed in the console.
* **Generated logic** (`mirrors.json` kind `generated`): the console's `lib/attendance.js`, `pricing.js`, `address.js`, `companyMark.js`, `sessions.js` and `anuReply.js` are compiled from the phone's `src/domain/*.ts`. Edit the TS only, then sync; never edit a file that starts with `// GENERATED`.
* **Owned copies** (`mirrors.json` kind `identical` with an `owner`): the website Anu, the junk-enquiry validators and Anu's portrait are copied from Ortex.Web to the other apps.
* **Everything else** (the other `line-for-line` and `logic` groups in `mirrors.json`) has drifted too far to generate safely yet: CI fails a push that changes one side and not the other; run `node .ortex/checks/check-mirrors.mjs` before committing, and add the trailer `Mirror-ok: <group id>` when the other side truly needs nothing. Moving a module to `generated` needs the two sides to compile to the same code first (comments and formatting aside) and the parity tests in `Ortex.Mobile/test` to pass.

Sync never overwrites a file with uncommitted changes (another session may be editing it) and never touches the database.

What the file list cannot say:

* **team-chat-anu**: `parseTeamUpdate` (the daily update card) also follows the text of the SQL function `anu_daily_update`.
* **modules-roles** includes the company helpers in `roles.js` (`companiesOf`, `hasCompany`, `pickCompany`, `companyScope`, `inCompanies`, `companyForCreate`).
* **follow-up-log**: the Mobile version takes the entry id as an argument.
* **website-anu**: Ortex.Web owns it; change it there, then run sync.
* Anu's filler names `PLACEHOLDER_NAMES` in `Ortex.Mobile/src/domain/voice.ts` have a copy inside `upsert_customer_from()` (latest definition: migration 0050).
* A new public product/category field needs the `products_public` / `categories_public` views (migration 0020), or the site never sees it.

## Roles and access (applies to every client)

Five roles: `super_admin`, `admin`, `accounts`, `sales`, `staff` (migration 0032). **Never write `role === "admin"`**: use `isAdmin()` (true for admin and super_admin) or the Super Admin loses access. **Louis Sharma (`louis.sharma37@gmail.com`) is the permanent Owner** (`profiles.is_owner`, exactly one, migration 0067): nobody, the Owner included, can demote, deactivate, delete or replace him, and ownership never moves (`transfer_super_admin()` always refuses). There may be several Super Admins: every one has all Super Admin powers (`is_super_admin()`, payroll included), but only the Owner makes or removes a Super Admin, and only the Owner changes the Owner's account or another Super Admin's. Use `isOwner()` (both clients, `lib/roles.js` / `domain/modules.ts`) for owner-only UI, `roleLabel(profile)` shows "Super Admin · Owner". A person's modules = their role's grants (`role_permissions`) plus their own `profiles.modules`, gated by `module_controls` (migration 0053): a module switched off reaches only the Super Admin, one with `admin_access = false` reaches an Admin only through their own tick, and a key in `profiles.modules_hidden` (migration 0055, written only by the Super Admin) closes that module to that one person whatever their role gives. All of these are edited by the Super Admin in the console's Control centre, Modules & roles (`/control?section=access`). The same rule is in `has_module_access()` (SQL), `canAccess()` (both clients) and `push-notify`. Payroll is NOT implied by admin: `is_payroll()` = Super Admin or the `payroll` grant.

Security lives in the database (RLS, security-definer RPCs, triggers). A client-side role check is the second line of defence, never the only one. Migration 0050 (security audit, 2026-09-26) closed the places where the database allowed more than the console shows:

* `audit_log` rows are readable per module (`audit_can_read(table)`: whoever may open that table's module, Admins included since 0053; tables with no module, admins). It stores full docs, so a blanket staff read would leak invoices and customers.
* `profiles`: admins UPDATE; only the Super Admin (or the service role in `admin-create-user` / `admin-manage-user`) INSERTs or DELETEs.
* `settings`: admins read, only the Super Admin writes. Website analytics (`user_activities`, `event_logs`): admins only; the automation tables (rules, templates, WhatsApp and AI message logs) need `insights`, and only the service role writes them unattended (0086).
* Anonymous inserts are bounded (enquiries 32 KB with field limits, analytics 8 KB), and an anonymous enquiry never fills a customer's GSTIN, state code or address.
* Public buckets serve files by URL but cannot be LISTED anonymously; writing product photos needs a catalogue module, social media the `social` module.
* Public edge functions are rate-limited through `rate_limit_hit()` (table `rate_limits`, service role only) via `_shared/guard.ts`.
* Demo data and "delete everything" exist only without a database: `seedDemo()` and `apiStore.clearAll()` refuse on Supabase, and the console no longer copies browser storage into the live tables.

## GST and document rules (decided 2026-12-06, apply to every client)

* **Rates**: `GST_RATES` is what a NEW line, product or category may pick: 0, 5, 18, 40 (India's 22 September 2025 reform replaced 12% and 28%; production held none). `LEGACY_GST_RATES` (12, 28) are still accepted, printed and imported (Tally snaps to every known rate), with a warning on a line, never offered for a new one. Confirm any rate change with the accountant.
* **Tax split**: `interState` = the company's `stateCode` differs from the place of supply (the ship-to state, else the customer's); the customer's state is required. Same state: CGST + SGST (all four companies are in Delhi, 07). A company in a union territory without a legislature (04, 26, 31, 35, 38) would need UTGST in place of SGST: not built, because none is.
* **A company with no GSTIN cannot charge GST**: `validateDocument` takes `companyGstin` and, when it is blank (undefined = unknown, no check), makes every line with a rate above 0 an error. Nidhi has no GSTIN saved, so its documents need 0% until it is added in Settings.
* **Tax invoice checks** (`validateDocument`, kind "invoice"): a buyer with no GSTIN on an invoice of ₹50,000 or more must have an address (Rule 46); a company with no GSTIN gets a warning that the document is a Bill of Supply, not a tax invoice. Not built: e-invoicing (IRN and QR code, compulsory above ₹5 crore turnover), the Bill of Supply document itself, and the reverse-charge and place-of-supply rows (dropped by the owner, 2026-12-06).
* **State lists** hide the retired codes 25 and 28 (`RETIRED_STATE_CODES`); old records still resolve.
* **HSN** is 4, 6 or 8 digits. A business over about ₹5 crore turnover must print 6: not enforced, because the turnover is not recorded.
* **The quotation prints as "Proforma Invoice"** (title centred, no Place of supply or GSTIN row because the seller and buyer blocks carry them, no amount headline on the proforma or the tax invoice (a cancelled one still shows "cancelled"), a footer with only the saved footer line and the page number, a line saying it is not a tax invoice and no input tax credit can be claimed, the same "For <company> / Authorised signatory" block as the tax invoice; a "From" label on the seller so the three party columns start on one line, bold party names, "Payment details" for the bank box). `amountInWords` hyphenates compounds ("Seventy-Eight"); the payslip's `rupeesInWords` does not yet. A tax invoice has the same centred title and layout, with no Place of supply, GSTIN or Reverse charge row either (the party blocks carry the states; owner's decision 2026-12-06); "1 pc", not "1 pcs". The wording a company has SAVED in Settings (terms, footer) overrides the defaults, so it is edited there.

## Database migration status and operations

Live status is in `.ortex/`, not here: `.ortex/migrations.json` (what is applied, when it was last checked, what the recent migrations hold), `.ortex/log.json` (every change made to production, newest first) and `.ortex/infra/` (deployables, edge functions and their secrets by name, pg_cron and Windows jobs, integrations, environments). When you change production, add a `log.json` entry and correct the infra file in the same change.

* Never trust a recorded migration: check with `npx.cmd supabase migration list`, then query the objects with `npx.cmd supabase db query --remote --read-only "<select>"`. `db push` skips a migration already recorded even if its objects were later deleted (this happened with the `product-images` bucket). One run with `db query -f` must be recorded with `migration repair`, and an older unrecorded one then needs `db push --include-all`.
* Push after a backup (`npm run backup`, then `npm run restore:check` in Ortex.Admin: it loads the file into a throwaway database and compares every row; a real restore is `Ortex.Admin/docs/RESTORE.md`), then redeploy any edge function that reads what the migration adds.
* The CLI is linked to project `pfoeztiakqtemakfgpgs`; on Windows PowerShell call it as `npx.cmd supabase ...` (script execution is disabled).

## Repo-wide conventions

* **Style**: double quotes, no semicolons, 2-space indent (`.editorconfig`), LF endings (`.gitattributes`). `npm run lint` (oxlint, per-app `.oxlintrc.json`) before committing.
* **Naming**: components `PascalCase.jsx`; hooks `useThing.js` in `src/hooks/`; pure helpers in `src/lib/`; persistence in `src/data/`; outbound integrations in `src/services/` (Admin); static content in `src/constants/` (Web).
* **Imports**: relative paths are the norm; `@/` -> `src/` exists in all four apps for new code. No barrel `index.js` files.
* **On-screen text**: no em dashes (a full stop, comma or colon instead). Indian English.
* **Never commit** build archives, screenshots or `.env*` (except `*.example`). `Ortex.Mobile/` keeps its own `.gitignore` for Gradle/Xcode/CocoaPods output.
* **What's new**: a version bump adds a release at the top of `Ortex.Admin/src/data/domain/whatsNew.js` or `Ortex.Mobile/src/constants/whatsNew.ts`, written for the people using the app. **Product tour**: any new feature or visible change to the console also updates `TOUR_STEPS` in `Ortex.Admin/src/components/layout/ProductTour.jsx` in the same change.
* Keep these `CLAUDE.md` files and the root `README.md` in sync when adding modules, routes, dependencies or commands.

## CI

`.github/workflows/ci.yml`: Web lint + test + `build:ci`; Web.Main lint + `build:ci`; Admin lint + test + `build:staging` + `check:functions` (Deno type-check) + `test:db` (all migrations in PGlite, attendance flow scenarios); Mobile lint + typecheck + test + Android JS bundle; gitleaks on the commits each push or pull request adds (config `.ortex/gitleaks.toml`); `.ortex/checks/check-ortex.mjs` (.ortex against the code) and `check-mirrors.mjs` (cross-app mirrors) on the same range. CI holds no production credentials, so both web builds run in a non-production mode; the production `npm run build` and its credential guard run only where the keys live (Vercel, the build machine). `.github/workflows/deploy-admin.yml` deploys the Admin console to Vercel production with the Vercel CLI on every push to `Development` touching `Ortex.Admin/` (secret `VERCEL_TOKEN`); the Vercel projects have no Git link.


## Reference docs

* **Products and modules**: `.ortex/modules.json` (every module across console, phone, websites, database and functions, and where its rules live).
* **AI features**: `.ortex/ai.md` (names, shape, rules) and `.ortex/ai.json` (each assistant and helper: model, tools, files, guards).
* **Start with `.ortex/map/INDEX.md`**: a short generated map of each app (purpose, routes or screens, every folder with its purpose). A new folder needs a line in `.ortex/map/areas.json`, then `node .ortex/checks/gen-map.mjs`; CI fails otherwise.
* `README.md`: repo map, quick start.
* `.ortex/`: operational facts (migration status, production change log, hosting, jobs, integrations, secret scanning); see `.ortex/README.md`.
* `docs/architecture/ARCHITECTURE.md`: narratives, data flows, design system.
* `docs/pm/`: `PRODUCT_BACKLOG.md`, `GROWTH_ROADMAP.md`, `ATTENDANCE_LEAVE_PLAN.md`, `PAYROLL_PLAN.md`.
* `docs/guides/`: `GETTING_STARTED`, `TELECALLER_SETUP`, `PUSH_SETUP`, `MOBILE_RELEASE`.
* `Ortex.Admin/docs/`: PRD, environments, restoring a backup, growth tracking, leads & receipts.
* `Ortex.Web/docs/DEPLOY_HOSTINGER.md`, `Ortex.Mobile/README.md`.
