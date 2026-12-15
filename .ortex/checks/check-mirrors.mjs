// Cross-app mirror check, driven by .ortex/mirrors.json.
//
//   node .ortex/checks/check-mirrors.mjs                  # your uncommitted changes (warns)
//   node .ortex/checks/check-mirrors.mjs --range A..B     # a push's commits (CI; fails)
//
// 1. Every path in mirrors.json exists.
// 2. Groups of kind "identical" are byte-for-byte the same (line endings
//    normalised), side by side, file by file.
// 3. In the changed files, a group with one side changed and another side
//    untouched is reported. With --range it fails unless a commit in the
//    range carries the trailer "Mirror-ok: <group id>".
//
// Plain Node, no dependencies, run from the repo root.

import { execFileSync } from "node:child_process"
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative } from "node:path"

const root = process.cwd()
const manifest = JSON.parse(readFileSync(join(root, ".ortex/mirrors.json"), "utf8"))
const args = process.argv.slice(2)
const range = args.includes("--range") ? args[args.indexOf("--range") + 1] : null

const git = (...a) => execFileSync("git", a, { cwd: root, encoding: "utf8" }).trim()
const lines = (s) => s.split("\n").map((l) => l.trim()).filter(Boolean)
const errors = []
const warnings = []

const listDir = (dir) =>
  readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) => {
    const p = `${dir}${e.name}`
    return e.isDirectory() ? listDir(`${p}/`) : [p]
  })
const expand = (path) => (path.endsWith("/") ? listDir(path).sort() : [path])
const read = (p) => {
  const buf = readFileSync(join(root, p))
  return /\.(jpe?g|png|webp|gif|woff2?)$/i.test(p) ? buf.toString("base64") : buf.toString("utf8").replace(/\r\n/g, "\n")
}

// 1 + 2: paths exist, identical groups match.
for (const g of manifest.groups) {
  for (const [side, paths] of Object.entries(g.sides)) {
    for (const p of paths) {
      const ok = existsSync(join(root, p)) && (p.endsWith("/") ? statSync(join(root, p)).isDirectory() : true)
      if (!ok) errors.push(`[${g.id}] ${side}: ${p} does not exist (update .ortex/mirrors.json)`)
    }
  }
  if (g.kind !== "identical" || errors.some((e) => e.startsWith(`[${g.id}]`))) continue
  const sides = Object.entries(g.sides)
  const [firstName, firstPaths] = sides[0]
  for (const [name, paths] of sides.slice(1)) {
    firstPaths.forEach((a, i) => {
      const b = paths[i]
      if (!b) return errors.push(`[${g.id}] ${name} has no counterpart for ${a}`)
      const left = expand(a)
      const right = expand(b)
      const rel = (list, base) => list.map((f) => relative(base, f).replace(/\\/g, "/"))
      if (a.endsWith("/")) {
        const l = rel(left, a), r = rel(right, b)
        for (const f of l.filter((x) => !r.includes(x))) errors.push(`[${g.id}] ${b}${f} missing (exists in ${firstName})`)
        for (const f of r.filter((x) => !l.includes(x))) errors.push(`[${g.id}] ${b}${f} has no original in ${a}`)
        for (const f of l.filter((x) => r.includes(x))) if (read(a + f) !== read(b + f)) errors.push(`[${g.id}] ${b}${f} differs from ${a}${f}`)
      } else if (read(a) !== read(b)) {
        errors.push(`[${g.id}] ${b} differs from ${a}`)
      }
    })
  }
}

// 3: one side changed, another not.
let changed
let allowed = new Set()
if (range) {
  changed = lines(git("diff", "--name-only", range))
  for (const m of git("log", "--format=%B", range).matchAll(/^Mirror-ok:\s*(.+)$/gim)) {
    for (const id of m[1].split(/[\s,]+/)) if (id) allowed.add(id)
  }
} else {
  changed = [...new Set([...lines(git("diff", "--name-only", "HEAD")), ...lines(git("ls-files", "--others", "--exclude-standard"))])]
}
const touches = (paths) => paths.some((p) => changed.some((c) => (p.endsWith("/") ? c.startsWith(p) : c === p)))
for (const g of manifest.groups) {
  const sides = Object.entries(g.sides)
  const hit = sides.filter(([, paths]) => touches(paths)).map(([n]) => n)
  if (!hit.length || hit.length === sides.length) continue
  const missed = sides.map(([n]) => n).filter((n) => !hit.includes(n))
  const msg = `[${g.id}] changed on ${hit.join(", ")} but not on ${missed.join(", ")}: ${sides
    .filter(([n]) => missed.includes(n))
    .flatMap(([, p]) => p)
    .join(", ")}${g.note ? ` (${g.note})` : ""}`
  if (!range) warnings.push(msg)
  else if (allowed.has(g.id)) console.log(`ok (Mirror-ok): ${msg}`)
  else errors.push(`${msg}. Update the other side, or add the trailer "Mirror-ok: ${g.id}" to a commit if it truly needs nothing.`)
}

for (const w of warnings) console.warn(`warning: ${w}`)
if (errors.length) {
  for (const e of errors) console.error(`error: ${e}`)
  process.exit(1)
}
console.log(`check-mirrors: ${manifest.groups.length} groups ok${range ? ` for ${range}` : ""}${warnings.length ? `, ${warnings.length} warning(s)` : ""}`)
