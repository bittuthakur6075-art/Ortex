// Keeps .ortex honest against the code. Fails when:
//   * an .ortex JSON file does not parse;
//   * a top-level Ortex.* folder is not listed in settings.json apps (or a listed app is gone);
//   * an edge function folder is missing from infra/deployables.json, or one listed there is gone;
//   * a pg_cron job the migrations leave scheduled is missing from infra/jobs.json, or jobs.json
//     lists one no migration schedules (unless it says it was set by hand);
//   * a migration newer than migrations.json appliedThrough is not listed in its pending or exceptions;
//   * log.json is not newest first, or a date is malformed.
//
//   node .ortex/checks/check-ortex.mjs      (from the repo root; plain Node, no dependencies)

import { execFileSync } from "node:child_process"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"

const root = process.cwd()
const ortex = join(root, ".ortex")
const errors = []
const json = {}

const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]))
for (const file of walk(ortex).filter((f) => f.endsWith(".json"))) {
  const key = file.slice(ortex.length + 1).replace(/\\/g, "/")
  try {
    json[key] = JSON.parse(readFileSync(file, "utf8"))
  } catch (e) {
    errors.push(`${key}: does not parse (${e.message})`)
  }
}

const diff = (label, inCode, inDoc, where) => {
  for (const x of inCode.filter((x) => !inDoc.includes(x))) errors.push(`${label} "${x}" exists in the code but not in ${where}`)
  for (const x of inDoc.filter((x) => !inCode.includes(x))) errors.push(`${label} "${x}" is in ${where} but not in the code`)
}

// Apps.
if (json["settings.json"]) {
  const folders = readdirSync(root, { withFileTypes: true })
    .filter((e) => e.isDirectory() && e.name.startsWith("Ortex."))
    .map((e) => e.name)
  diff("App folder", folders, Object.keys(json["settings.json"].apps ?? {}), ".ortex/settings.json apps")
  for (const [name, app] of Object.entries(json["settings.json"].apps ?? {})) {
    if (app.versionFile && !existsSync(join(root, app.versionFile))) errors.push(`settings.json: ${name}.versionFile ${app.versionFile} not found`)
  }
}

// Only files git knows (committed or staged) count: another session's untracked work
// must not fail someone else's commit. It is checked when it is staged.
const tracked = new Set(
  execFileSync("git", ["ls-files", "Ortex.Admin/supabase"], { cwd: root, encoding: "utf8" }).split("\n").filter(Boolean),
)

// Edge functions.
const fnDir = join(root, "Ortex.Admin/supabase/functions")
if (json["infra/deployables.json"] && existsSync(fnDir)) {
  const inCode = readdirSync(fnDir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && !e.name.startsWith("_") && tracked.has(`Ortex.Admin/supabase/functions/${e.name}/index.ts`))
    .map((e) => e.name)
  const fns = json["infra/deployables.json"].edgeFunctions?.functions ?? {}
  diff("Edge function", inCode, Object.keys(fns), ".ortex/infra/deployables.json")
  for (const [name, f] of Object.entries(fns)) {
    if (typeof f.noVerifyJwt !== "boolean") errors.push(`deployables.json: ${name} needs noVerifyJwt true or false`)
  }
}

// pg_cron jobs, replayed in migration order (and in text order inside a file).
const migDir = join(root, "Ortex.Admin/supabase/migrations")
const migrations = existsSync(migDir) ? readdirSync(migDir).filter((f) => /^\d{4}_.*\.sql$/.test(f) && tracked.has(`Ortex.Admin/supabase/migrations/${f}`)).sort() : []
if (json["infra/jobs.json"]) {
  const active = new Set()
  const re = /cron\.schedule\(\s*'([a-z0-9_-]+)'|cron\.unschedule\(\s*'([a-z0-9_-]+)'|cron\.unschedule\(jobid\)\s+from\s+cron\.job\s+where\s+jobname\s*(=\s*'([a-z0-9_-]+)'|in\s*\(([^)]*)\))/gi
  for (const f of migrations) {
    for (const m of readFileSync(join(migDir, f), "utf8").matchAll(re)) {
      if (m[1]) active.add(m[1])
      else if (m[2]) active.delete(m[2])
      else if (m[4]) active.delete(m[4])
      else if (m[5]) for (const n of m[5].matchAll(/'([a-z0-9_-]+)'/gi)) active.delete(n[1])
    }
  }
  const pg = json["infra/jobs.json"].pgCron ?? {}
  const byHand = Object.entries(pg).filter(([, j]) => /by hand/i.test(`${j.since} ${j.schedule}`)).map(([n]) => n)
  diff("pg_cron job", [...active].sort(), Object.keys(pg).filter((n) => !byHand.includes(n)).sort(), ".ortex/infra/jobs.json pgCron")
}

// Migrations.
const m = json["migrations.json"]
if (m && migrations.length) {
  const nums = migrations.map((f) => f.slice(0, 4))
  if (!nums.includes(m.appliedThrough)) errors.push(`migrations.json appliedThrough ${m.appliedThrough} has no migration file`)
  const known = new Set([...Object.keys(m.exceptions ?? {}), ...Object.keys(m.pending ?? {})])
  for (const n of nums.filter((n) => n > m.appliedThrough && !known.has(n))) {
    errors.push(`Migration ${n} is newer than appliedThrough ${m.appliedThrough}: add it to migrations.json pending until it is applied`)
  }
  for (const n of known) if (!nums.includes(n)) errors.push(`migrations.json lists ${n}, which has no migration file`)
}

// Log order.
const entries = json["log.json"]?.entries ?? []
entries.forEach((e, i) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(e.date)) errors.push(`log.json entry ${i + 1}: date "${e.date}" is not YYYY-MM-DD`)
  if (i && e.date > entries[i - 1].date) errors.push(`log.json entry ${i + 1} (${e.date}) is newer than the one above it: newest first`)
})

// AI registry: files exist, display names really appear where people see them.
const ai = json["ai.json"]
if (ai) {
  const groups = { ...ai.assistants, ...ai.tools }
  for (const [id, a] of Object.entries(groups)) {
    if (id === "about") continue
    for (const f of [...(a.files ?? []), ...(a.file ? [a.file] : []), ...(a.shownIn ?? [])]) {
      if (!existsSync(join(root, f))) errors.push(`ai.json ${id}: ${f} does not exist`)
    }
    for (const f of a.shownIn ?? []) {
      if (existsSync(join(root, f)) && !readFileSync(join(root, f), "utf8").includes(a.displayName)) {
        errors.push(`ai.json ${id}: display name "${a.displayName}" not found in ${f}`)
      }
    }
  }
}

if (errors.length) {
  for (const e of errors) console.error(`error: ${e}`)
  console.error(`check-ortex: ${errors.length} problem(s). Fix the code or the .ortex file that is wrong.`)
  process.exit(1)
}
console.log(`check-ortex: ok (${Object.keys(json).length} files)`)
