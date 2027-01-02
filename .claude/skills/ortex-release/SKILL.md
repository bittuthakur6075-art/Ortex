---
name: ortex-release
description: Prepare an Ortex.Admin console release, with version, release note, docs and every check. Use when a console change is ready, or when asked to release, ship or publish the console.
---

# Prepare a console release

The rules are in the root `CLAUDE.md` and `Ortex.Admin/CLAUDE.md`. This is the order of work.

1. `git status`: know which files are yours. Another session may be editing the same repo.
2. Bump `version` in `Ortex.Admin/package.json` and `package-lock.json`. Add the release at the top of `src/data/domain/whatsNew.js`, in the words of the people using it. Update `TOUR_STEPS` if something visible was added, moved or removed.
3. Correct the sentence in the owning `CLAUDE.md` that the change makes untrue.
4. Run together, in `Ortex.Admin`: `npm run lint`, `npm test`, `npm run build:staging`. Add `npm run test:db` for a migration and `npm run check:functions` for an edge function.
5. From the repo root: `node .ortex/check.mjs`. Answer each warning.
6. For a visible change, use the `ortex-screen-check` skill.
7. Show what will be committed and stop. **Commit only when asked. A push to `Development` puts the console live, so it needs the owner's go for that push.**
8. Commit by naming each path, never `git add -A` or `-u`.
9. Migrations and edge functions do not go out with the push. Each needs its own go: back up, apply, verify by querying, redeploy with the right JWT flag, then record it in `.ortex/`.
