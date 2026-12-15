# .ortex

The repo's operational facts in one place: what runs where, what was done to
production and when, and which migrations are live. The `CLAUDE.md` files hold
rules and architecture; anything that changes with time lives here instead, so
the instructions stay short and this stays current.

| File | What it holds | Update it when |
|---|---|---|
| `settings.json` | The apps, where their versions live, branches, what was removed from the repo | An app or branch is added or removed |
| `modules.json` | Every product and module end to end: name, purpose, console routes, phone screens, tables, edge functions, website pages, and the document that holds its rules. `checks/check-modules.mjs` fails on a module the clients disagree about and on any new route, screen, table, function or page that belongs to no module | A module, route, screen, table, function or page is added, renamed or removed |
| `check.mjs`, `owners.json` | The one check for every change (pre-commit hook and CI): runs the engine, the facts, maps and mirror checks, and warns when an area changed without the document that owns its rules (`owners.json`) | A rule moves to another document, or a new area gets rules |
| `decisions.json`, `engine/` | The decision engine: values decided once (brand colours, contact details) and `engine/sync.mjs`, which writes them, the generated console modules and the owned copies into every app (`--check` in CI). `engine/applied.json` is written by sync | A shared value changes: edit decisions.json, run sync |
| `ai.md`, `ai.json` | AI across the products: the names people see (Alisha, Orty, Sneha) against the code names, models, how each connects, tools, data and guards; the rules every AI feature follows | An AI feature, model or name changes |
| `deploy.md` | How each app, the database and the functions go live, in order; every key and password by name, where it lives and what to do if it is lost (never the values) | A deploy step or a key changes |
| `log.json` | One dated entry per change made to production (database, functions, hosting, data fixes, owner decisions) | You change production. Newest first. |
| `open.json` | Follow-ups that are due but not done | You find one, or finish one |
| `migrations.json` | Which migrations are applied, how, and what the recent ones hold | A migration is written, pushed or found missing |
| `security.json` | Data sensitivity, the secret-scanning setup | The secret rules change |
| `gitleaks.toml` | Secret-scanner config used by CI (`repo` job in `.github/workflows/ci.yml`) | A false positive needs allowing |
| `mirrors.json` | Files that must change together across apps (Admin/Mobile logic, legal text, contact details, Anu) | A mirrored file is added, moved or split |
| `map/INDEX.md`, `map/<app>.md` | Short generated map of each app: purpose, stack, scripts, routes or screens, every folder with its purpose and file count. Start here | Generated: edit `map/areas.json`, then run `node .ortex/checks/gen-map.mjs` |
| `checks/check-ortex.mjs` | CI check: this folder against the code (apps, edge functions, pg_cron jobs, migrations, log order) | A new kind of fact is added here |
| `checks/check-mirrors.mjs` | CI check: a push that changes one side of a mirror group and not the other fails (trailer `Mirror-ok: <id>` when the other side needs nothing); `identical` groups must match byte for byte | Rarely |
| `infra/environments.json` | Production domains, the one Supabase project, what dev builds touch | A domain or environment changes |
| `infra/deployables.json` | Every deployable unit: where it runs, how it deploys, its secrets by name | A function, site or app is added, moved or removed |
| `infra/jobs.json` | Scheduled work: pg_cron jobs, Windows scheduled tasks | A schedule is added, changed or dropped |
| `infra/integrations.json` | Outside services and the keys they need (names only) | A provider is added or dropped |

Rules:

* **Never put a secret value here.** Name the secret and where it is set.
* A fact lives in one file. If `CLAUDE.md` and this folder disagree, fix the
  wrong one rather than adding a third copy.
* Run `node .ortex/checks/check-ortex.mjs`, `node .ortex/checks/gen-map.mjs --check` and `node .ortex/checks/check-mirrors.mjs` from the repo root before committing; CI runs all three.
* Verify before trusting: `migrations.json` records what was checked and when;
  run `npx.cmd supabase migration list` and query the objects before relying on it.
