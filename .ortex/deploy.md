# Deploying Ortex, and where every key lives

How each part goes live, in order, and where each credential is kept. **No key or password is ever written in this repo**: git history keeps a committed secret for good, every clone copies it, and the CI secret scan fails the push. This file names each key, says where it lives and how to check it. Keep the values in a password manager, with a second copy somewhere that survives losing a PC.

Every production step needs the owner's go-ahead. There is no staging database: everything below touches live data.

## Keys and where they live

| Key | Used for | Lives in | Check it / if lost |
|---|---|---|---|
| Android release keystore `ortex-release.keystore` | Signing every Ortex Sales APK | `Ortex.Mobile/android/app/` on the release PC, `Documents\Ortex-signing` (written by `npm run release:setup`), and the password manager | SHA-256 must be `A1:81:74:35:6E:B2:9A:69:8A:93:6E:45:05:7D:53:AD:FF:A8:B0:DD:7D:66:98:14:1F:5B:35:38:FB:70:79:AE` (`apksigner verify --print-certs <apk>`). **Never make a new one**: a new key forces every rep to uninstall and reinstall (happened 2026-09-14 and 2026-09-18). If truly lost: docs/guides/MOBILE_RELEASE.md, "If the key really is lost" |
| `ORTEX_STORE_FILE`, `ORTEX_STORE_PASSWORD`, `ORTEX_KEY_ALIAS`, `ORTEX_KEY_PASSWORD` | Keystore path and passwords for Gradle | `C:\Users\<you>\.gradle\gradle.properties` on the release PC, and the password manager | Without them Gradle signs with the debug key; `release:android` refuses |
| `google-services.json` | Firebase push in the APK | `Ortex.Mobile/android/app/` | Missing = build succeeds with no remote push. Copy from the Firebase console |
| `Ortex.Mobile/.env` | Supabase URL and anon key for the app | Release PC | Anon key is public by design |
| `Ortex.Mobile/.env.release` `SUPABASE_SERVICE_ROLE_KEY` | Uploading the APK to the `app-releases` bucket | Release PC | `npm run release:setup` can refetch it through the logged-in Supabase CLI |
| `VERCEL_TOKEN` | Console deploy from GitHub Actions | GitHub repository secret; created at vercel.com/account/tokens (team ortex-industries) | Without it the deploy step is skipped. Replace it in GitHub settings if it leaks |
| Vercel production env vars | The console's production build (Supabase URL, anon key) | Vercel project ortex-admin, Production environment | `vercel env ls` |
| `Ortex.Admin/.env.production` | Local production builds, `npm run backup` (`SUPABASE_SERVICE_ROLE_KEY`) | Build PC | `scripts/check-env.mjs` refuses a missing or placeholder file |
| `Ortex.Web/.env.production`, `Ortex.Web.Main/.env.production` | Website builds (Supabase URL, anon key, Turnstile site key, `GOOGLE_SITE_VERIFICATION`) | Build PC | `check-env.mjs` in each site |
| Hostinger hPanel login | Uploading both websites | Password manager | Reset through Hostinger |
| Supabase account / CLI login | Migrations, functions, secrets | `npx.cmd supabase login` on the build PC | Project `pfoeztiakqtemakfgpgs` |
| Supabase service role key | Backups, APK upload, edge functions (set by Supabase) | Supabase dashboard, Settings, API; copies in the two `.env` files above | If it leaks: roll it in the dashboard, then update both `.env` files |
| Edge function secrets (`GEMINI_API_KEY`, `TURNSTILE_SECRET`, `VAPI_*`, `SMTP_*`, `MARKETING_SYNC_KEY`, `PUSH_NOTIFY_SECRET`, `FIREBASE_SERVICE_ACCOUNT`, `CLOUDFLARE_*`, `TELECALLER_WEBHOOK_SECRET`, `CONSOLE_URL`) | Edge functions | Supabase function secrets (`npx.cmd supabase secrets list` shows names only) | Which function reads which: `infra/deployables.json` |
| Vault secrets `push_notify_url`, `push_notify_secret`, `attendance_cron_secret` | Database triggers and cron calling functions | Supabase Vault | `select name from vault.secrets` |

## Console (Ortex.Admin): Vercel

1. `npm run lint` and `npm test` in Ortex.Admin; `node .ortex/checks/check-mirrors.mjs` from the root.
2. Version bump in `package.json`, a release at the top of `src/data/domain/whatsNew.js`, `TOUR_STEPS` updated for a visible change.
3. Push to `Development`. `.github/workflows/deploy-admin.yml` lints, tests and runs `vercel deploy --prod`. By hand: `vercel deploy --prod` in Ortex.Admin.

## Database and edge functions (Ortex.Admin/supabase)

1. Back up: `npm run backup` in Ortex.Admin.
2. `npx.cmd supabase db push` (or `db query -f` + `migration repair`, see root CLAUDE.md). Push migrations **before** any client build that needs them.
3. Redeploy functions that read what the migration adds: `npx.cmd supabase functions deploy <name>`, with `--no-verify-jwt` only where `infra/deployables.json` says `noVerifyJwt: true` (push-notify, marketing-sync).
4. Record it: an entry in `log.json`, `appliedThrough` in `migrations.json`.

## Websites (Ortex.Web, Ortex.Web.Main): Hostinger

1. `npm run build` in the site (needs `.env.production`; Ortex.Web prints `[live catalogue]` when it read live data).
2. Upload the **contents** of `dist/` into the domain's `public_html` over the old files, keeping the old `assets/` for a few days so open tabs still find their chunks. Never delete `googled41e542536c1f8f5.html` (Ortex.Web).
3. Details: `Ortex.Web/docs/DEPLOY_HOSTINGER.md`, `Ortex.Web.Main/CLAUDE.md` (Deploy).

## Mobile (Ortex.Mobile): self-updating APK

1. On the release PC with all the keys above in place: `git pull`, `npm install`, `npm run release:setup`.
2. `npm version patch` (or minor/major; the only version), a release at the top of `src/constants/whatsNew.ts`.
3. `npm run release:android` (forced update by default; `--optional` only offers it). It checks the signing, builds ARM-only, checks the version and uploads to the `app-releases` bucket; phones update themselves.
4. Details and the size budget: `docs/guides/MOBILE_RELEASE.md`.
