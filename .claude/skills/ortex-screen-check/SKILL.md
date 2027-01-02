---
name: ortex-screen-check
description: Check every Ortex.Admin console screen visually on demo data, at phone, tablet and laptop widths. Use after a visible console change, or when asked to check the screens, the responsive layout or the UI.
---

# Check every console screen

Demo data only, never `npm run dev` with a database configured. The script also blocks calls to Supabase.

1. In `Ortex.Admin`: `npm run build:staging`, then start `npx vite preview --port 5199 --host 127.0.0.1` in the background.
2. In a scratch folder outside the repo: `npm i playwright-core` (it drives the installed Chrome).
3. From that folder, one width at a time:
   `node C:/Code/Ortex/.claude/skills/ortex-screen-check/screens.mjs w360 360`
   The widths to cover are in the phone and laptop layout rules of `Ortex.Admin/CLAUDE.md`. Add a word as the last argument to check only matching pages.
4. Read the list: `WIDE` is a page scrolling sideways, `out` something past the edge, `clipped` cut text, `errs` a page error, `FAIL` a page that did not open. `scrollers` is often meant (a register, a row that swipes).
5. **Look at the pictures too.** The list cannot see bad spacing or hierarchy.
6. Stop the preview server you started. Never commit the pictures.

Attendance, Payroll, Users, Team chat and Marketing need the database, so demo mode shows only their frames. Say so in the report.
