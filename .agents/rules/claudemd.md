# Rule: Automatically Update CLAUDE.md

When a change makes a `CLAUDE.md` sentence untrue or adds something it should cover, update that file in the same change: the root file for repo-wide facts, `Ortex.Web/`, `Ortex.Web.Main/`, `Ortex.Admin/` or `Ortex.Mobile/CLAUDE.md` for that app. Correct stale sentences rather than appending new ones.

## Guidelines:
1. **When to Update**:
   - Added new pages, modules, or features.
   - Added/changed dependencies or runtime configurations.
   - Changed local development commands.
   - Shifted architectural paradigms (e.g. database schema, auth rules).
2. **Maintenance**:
   - Ensure the structure maps all active subprojects (`Ortex.Web`, `Ortex.Admin`, etc.) and their respective setup steps accurately.
3. **Commit Behavior**:
   - Modifications to `CLAUDE.md` should be staged and committed together with the code changes.
