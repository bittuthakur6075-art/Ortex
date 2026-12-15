// One command that checks a change against everything the repo has decided:
//
//   decisions + names   .ortex/decisions.json is in every app; no retired name on screen (engine/sync.mjs)
//   generated + copies  the console's generated modules and the owned copies are in step (engine/sync.mjs)
//   .ortex facts        apps, functions, jobs, migrations, AI registry match the code (checks/check-ortex.mjs)
//   app maps            .ortex/map is up to date (checks/gen-map.mjs)
//   mirrors             a cross-app pair changed on both sides (checks/check-mirrors.mjs)
//   owners              each area changed also updated the document that owns its rules (owners.json)
//
//   node .ortex/check.mjs                  your uncommitted changes
//   node .ortex/check.mjs --staged         what is staged (the git pre-commit hook)
//   node .ortex/check.mjs --range A..B     a push's commits (CI)
//
// Errors exit 1. Warnings (mirrors, owners) are questions for the person making the change.

import { execFileSync, spawnSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const args = process.argv.slice(2)
const range = args.includes("--range") ? args[args.indexOf("--range") + 1] : null
const staged = args.includes("--staged")
const git = (...a) => execFileSync("git", a, { cwd: root, encoding: "utf8" })

let failed = false
function run(label, script, extra = []) {
  const r = spawnSync(process.execPath, [join(root, script), ...extra], { cwd: root, encoding: "utf8" })
  const out = `${r.stdout || ""}${r.stderr || ""}`.trim()
  const ok = r.status === 0
  if (!ok) failed = true
  console.log(`${ok ? "ok  " : "FAIL"} ${label}`)
  if (out && (!ok || /warning/i.test(out))) console.log(out.replace(/^/gm, "     "))
}

// 1-5: the existing checks.
const haveMobileDeps = existsSync(join(root, "Ortex.Mobile/node_modules/typescript"))
run("decisions, names, copies" + (haveMobileDeps ? ", generated logic" : ""), ".ortex/engine/sync.mjs", [
  "--check",
  ...(haveMobileDeps ? [] : ["--only", "decisions,copies"]),
])
run(".ortex facts and AI registry", ".ortex/checks/check-ortex.mjs")
run("app maps", ".ortex/checks/gen-map.mjs", ["--check"])
run("cross-app mirrors", ".ortex/checks/check-mirrors.mjs", range ? ["--range", range] : [])

// 6: owners. Which files does this change touch?
let files = []
if (range) files = git("diff", "--name-only", range).split("\n")
else if (staged) files = git("diff", "--cached", "--name-only").split("\n")
else files = [...git("diff", "--name-only", "HEAD").split("\n"), ...git("ls-files", "--others", "--exclude-standard").split("\n")]
files = [...new Set(files.filter(Boolean))]

const diffOf = (f) => {
  try {
    return range ? git("diff", range, "--", f) : staged ? git("diff", "--cached", "--", f) : git("diff", "HEAD", "--", f)
  } catch {
    return ""
  }
}
const under = (f, prefixes) => prefixes.some((p) => f === p || f.startsWith(p))
const owners = JSON.parse(readFileSync(join(root, ".ortex/owners.json"), "utf8")).rules
const notes = []
for (const r of owners) {
  const touched = files.filter((f) => under(f, r.when) && !under(f, r.update))
  const hit = r.match ? touched.filter((f) => diffOf(f).split("\n").some((l) => /^[+-][^+-]/.test(l) && l.includes(r.match))) : touched
  if (!hit.length || files.some((f) => under(f, r.update))) continue
  notes.push(`${r.area}: ${hit.slice(0, 3).join(", ")}${hit.length > 3 ? ` and ${hit.length - 3} more` : ""}\n       ${r.says}.`)
}
console.log(`${notes.length ? "warn" : "ok  "} owning documents (${files.length} file(s) in the change)`)
for (const n of notes) console.log(`     ${n}`)

if (failed) {
  console.log("\ncheck: FAILED. Fix the errors above (sync.mjs writes decided values: node .ortex/engine/sync.mjs).")
  process.exit(1)
}
console.log(`\ncheck: passed${notes.length ? ", with questions above" : ""}`)
