---
name: ortex-access-audit
description: Audit who can read, write or call what in the Ortex database and edge functions, without touching production. Use after a migration, a new table or a new edge function, or when asked for a security check.
---

# Audit access

Never query or write to production for this. The audit runs on a throwaway database built from every migration.

1. In `Ortex.Admin`: `node supabase/qa/access-audit.mjs`. Expect:
   - no table without row security, and no security-definer function without a `search_path`;
   - "RLS on, no policy" only for `sequences`, `attendance_qr` and `rate_limits` (reached through functions);
   - `true` policies only on Anu's public knowledge.
   Read the function body of anything new under "callable by anon" or "no caller check".
2. `npm run test:db`. Every new rule gets a scenario in `supabase/qa/scenarios.mjs`: one person who may, one who may not, one from another company.
3. For each changed edge function, answer from the code: who can call it, is the person active, which module, which company, what does it read with the service role, and what stops a loop. The public anon key passes the JWT check, so a JWT alone proves nothing.
4. `npx.cmd supabase functions list` (read only): compare the deployed functions and their `verify_jwt` with `Ortex.Admin/CLAUDE.md`.
5. `npm audit --omit=dev` in each app. After a fix, run a plain `npm install`, because `npm audit fix --omit=dev` removes the build tools. Never use `--force`.
6. Report the exact path: who sends what, and what they gain. Put fixes in a migration file, and do not apply or deploy without the owner's go.
