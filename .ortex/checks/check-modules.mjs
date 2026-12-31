// Checks .ortex/modules.json against the code, so every product and module is
// accounted for end to end and every NEW development is registered:
//
//   * module keys and names equal the console's registry (Admin data/domain/modules.js)
//     and the phone's (Mobile domain/modules.ts)
//   * every console route (Admin src/App.jsx), phone screen (Mobile src/navigation),
//     database table (migrations, replayed in order, minus dropped tables), edge
//     function and website page belongs to exactly one module or platform entry
//   * everything modules.json lists exists
//
// Only files git knows count (another session's untracked work is checked once staged).
//   node .ortex/checks/check-modules.mjs

import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..")
const tracked = execFileSync("git", ["ls-files"], { cwd: root, encoding: "utf8" }).split("\n").filter(Boolean)
const read = (rel) => readFileSync(join(root, rel), "utf8")
const reg = JSON.parse(read(".ortex/modules.json"))
const errors = []
const all = (re, text, group = 1) => [...text.matchAll(re)].map((m) => m[group])

// 1. Module keys and names, against both clients.
const adminText = read("Ortex.Admin/src/data/domain/modules.js")
const adminLabels = Object.fromEntries(all(/\{\s*key: "([a-z-]+)"[^}]*?label: "([^"]+)"/g, adminText, 0).map((m) => [m.match(/key: "([a-z-]+)"/)[1], m.match(/label: "([^"]+)"/)[1]]))
const mobileKeys = new Set(all(/key: "([a-z-]+)"/g, read("Ortex.Mobile/src/domain/modules.ts")))
const keys = Object.keys(reg.modules)
for (const k of Object.keys(adminLabels)) if (!reg.modules[k]) errors.push(`Module "${k}" (${adminLabels[k]}) is in the console's modules.js but not in .ortex/modules.json`)
for (const k of mobileKeys) if (!reg.modules[k]) errors.push(`Module "${k}" is in the phone's modules.ts but not in .ortex/modules.json`)
for (const k of keys) {
  if (!adminLabels[k]) errors.push(`modules.json: "${k}" is not a module in Ortex.Admin/src/data/domain/modules.js`)
  else if (adminLabels[k] !== reg.modules[k].name) errors.push(`modules.json: "${k}" is named "${reg.modules[k].name}" but the console calls it "${adminLabels[k]}"`)
  if (!mobileKeys.has(k)) errors.push(`modules.json: "${k}" is not a module in Ortex.Mobile/src/domain/modules.ts`)
}

// 2. What exists in the code.
const norm = (p) => (p === "/" || p === "*" || p === "/login" ? p : p.replace(/^\//, "").replace(/\/:\w+\?/g, ""))
const consoleRoutes = new Set(all(/path="([^"]+)"/g, read("Ortex.Admin/src/App.jsx")).map(norm))
const phoneScreens = new Set(
  tracked.filter((f) => /^Ortex\.Mobile\/src\/navigation\/.*\.tsx$/.test(f)).flatMap((f) => all(/<(?:Stack|Tab)\.Screen\b[^>]*?\bname="(\w+)"/g, read(f))),
)
const tables = new Set()
for (const f of tracked.filter((f) => /^Ortex\.Admin\/supabase\/migrations\/\d{4}_.*\.sql$/.test(f)).sort()) {
  const sql = read(f).replace(/--.*$/gm, "")
  const events = [
    ...[...sql.matchAll(/create table (?:if not exists )?(?:public\.)?([a-z_]+)\b/gi)].filter((m) => m[1].toLowerCase() !== "public").map((m) => [m.index, "+", m[1]]),
    ...[...sql.matchAll(/foreach \w+ in array array\[([^\]]+)\]\s*loop\s*execute format\(\$\w*\$\s*create table/gi)].flatMap((m) => all(/'([a-z_]+)'/g, m[1]).map((t) => [m.index, "+", t])),
    ...[...sql.matchAll(/drop table (?:if exists )?(?:public\.)?([a-z_]+)/gi)].map((m) => [m.index, "-", m[1]]),
  ].sort((a, b) => a[0] - b[0])
  for (const [, op, t] of events) op === "+" ? tables.add(t.toLowerCase()) : tables.delete(t.toLowerCase())
}
const functions = new Set(tracked.map((f) => f.match(/^Ortex\.Admin\/supabase\/functions\/([^_/][^/]*)\/index\.ts$/)?.[1]).filter(Boolean))
const sitePages = Object.fromEntries(["Ortex.Web", "Ortex.Web.Main"].map((a) => [a, new Set(all(/path="([^"]+)"/g, read(`${a}/src/App.jsx`)))]))

// 3. Every one of them belongs to exactly one entry, and every listed one exists.
const entries = [...Object.entries(reg.modules), ...Object.entries(reg.platform).filter(([k]) => k !== "about")]
function account(kind, existing, field) {
  const owner = new Map()
  for (const [id, e] of entries) {
    for (const x of e[field] ?? []) {
      if (owner.has(x)) errors.push(`modules.json: ${kind} "${x}" is listed under both ${owner.get(x)} and ${id}`)
      owner.set(x, id)
      if (!existing.has(x)) errors.push(`modules.json: ${id} lists ${kind} "${x}", which does not exist`)
    }
  }
  for (const x of existing) if (!owner.has(x)) errors.push(`New ${kind} "${x}" belongs to no module: add it to .ortex/modules.json (a module, or platform)`)
}
account("console route", consoleRoutes, "console")
account("phone screen", phoneScreens, "phone")
account("table", tables, "tables")
account("edge function", functions, "functions")
for (const [site, pages] of Object.entries(sitePages)) {
  const listed = reg.websites[site]?.pages ?? {}
  for (const p of pages) if (!listed[p]) errors.push(`New ${site} page "${p}" is not in .ortex/modules.json websites`)
  for (const p of Object.keys(listed)) if (!pages.has(p)) errors.push(`modules.json: ${site} page "${p}" does not exist`)
  for (const m of reg.websites[site]?.modules ?? []) if (!reg.modules[m]) errors.push(`modules.json: ${site} uses unknown module "${m}"`)
}

if (errors.length) {
  for (const e of errors) console.error(`error: ${e}`)
  console.error(`check-modules: ${errors.length} problem(s)`)
  process.exit(1)
}
console.log(`check-modules: ok (${keys.length} modules, ${consoleRoutes.size} console routes, ${phoneScreens.size} phone screens, ${tables.size} tables, ${functions.size} functions, ${Object.values(sitePages).reduce((n, s) => n + s.size, 0)} website pages)`)
