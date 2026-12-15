// The decision engine. A shared fact is decided in ONE place and this script
// writes it everywhere it is needed:
//
//   1. decisions  .ortex/decisions.json: brand colours and contact details. Change
//                 a value there, run sync, and every registered file follows.
//   2. generated  mirrors.json groups of kind "generated": the console's copy of a
//                 shared logic module is compiled from the phone's TypeScript.
//   3. copies     mirrors.json groups of kind "identical" with an "owner": the
//                 owner's files are copied to the other apps.
//
//   node .ortex/engine/sync.mjs            apply all three
//   node .ortex/engine/sync.mjs --check    change nothing; exit 1 if anything is out of step (CI)
//   node .ortex/engine/sync.mjs --adopt    register files that use a decided value but are not listed
//   --only decisions,copies                limit to some parts (CI's repo job has no node_modules)
//
// It never overwrites a file with uncommitted changes that differ from what it would
// write (another session may be working there): it stops and names the file.
// It never touches the database: values people have SAVED in Settings override the
// defaults it writes.
//
// Plain Node; "generated" loads typescript and prettier from Ortex.Mobile/node_modules.

import { execFileSync } from "node:child_process"
import { createRequire } from "node:module"
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..")
const args = process.argv.slice(2)
const CHECK = args.includes("--check")
const ADOPT = args.includes("--adopt")
const onlyArg = args.find((a) => a.startsWith("--only"))
const only = onlyArg ? (onlyArg.includes("=") ? onlyArg.split("=")[1] : args[args.indexOf(onlyArg) + 1]).split(",") : null
const runs = (part) => !only || only.includes(part)
const APPS = ["Ortex.Admin", "Ortex.Mobile", "Ortex.Web", "Ortex.Web.Main"]

const problems = []
const changed = []
const p = (rel) => join(root, rel)
const read = (rel) => readFileSync(p(rel))
const git = (...a) => execFileSync("git", a, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })
const dirty = (rel) => {
  try {
    return git("status", "--porcelain", "--", rel).trim() !== ""
  } catch {
    return false
  }
}

/** Write `content` to `rel` unless it is already there; refuses to clobber uncommitted work. */
function put(rel, content, why) {
  const next = Buffer.isBuffer(content) ? content : Buffer.from(content)
  const now = existsSync(p(rel)) ? read(rel) : null
  if (now && now.equals(next)) return
  if (CHECK) return problems.push(`${rel}: out of step (${why}). Run node .ortex/engine/sync.mjs`)
  const owned = rel.startsWith(".ortex/") || (now && now.toString("utf8", 0, 12) === "// GENERATED")
  if (now && !owned && dirty(rel)) {
    return problems.push(`${rel}: has uncommitted changes, so it was not overwritten (${why}). Move the edit to the source and run sync again`)
  }
  mkdirSync(dirname(p(rel)), { recursive: true })
  writeFileSync(p(rel), next)
  changed.push(rel)
}

// ---------------------------------------------------------------------------
// 1. Decisions
// ---------------------------------------------------------------------------

const hexToRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const fmt = (n) => String(Math.round(n * 10) / 10)
function hexToHsl(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255)
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min
  let h = 0, s = 0
  if (d) {
    s = d / (1 - Math.abs(2 * l - 1))
    h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
    h *= 60
    if (h < 0) h += 360
  }
  return [h, s * 100, l * 100]
}

/** Every spelling of a value that appears in the code, longest first. */
function forms(decision) {
  const v = decision.value
  if (decision.type === "colour") {
    const [r, g, b] = hexToRgb(v)
    const [h, s, l] = hexToHsl(v)
    const out = [v.toUpperCase(), v.toLowerCase(), `${fmt(h)} ${fmt(s)}% ${fmt(l)}%`, `${r}, ${g}, ${b}`, `${r},${g},${b}`]
    for (const t of decision.tints ?? []) out.push(`${fmt(h)} ${fmt(s)}% ${t}%`)
    return out
  }
  if (decision.type === "phone") return [v.replace(/\D/g, "").slice(-10)]
  if (decision.type === "handle") return [v.replace(/\/+$/, "").replace(/^.*\//, "")]
  return [v]
}

/** Replace each old form with the new one; hex keeps the case it was written in. */
function rewrite(text, oldForms, newForms) {
  let out = text
  oldForms.forEach((from, i) => {
    const to = newForms[i]
    if (from === to) return
    if (/^#[0-9a-f]{6}$/i.test(from)) {
      out = out.replace(new RegExp(from, "gi"), (m) => (m === m.toLowerCase() ? to.toLowerCase() : to.toUpperCase()))
    } else {
      out = out.split(from).join(to)
    }
  })
  return out
}

function grepFiles(list) {
  const flags = list.flatMap((f) => ["-e", f])
  try {
    return git("grep", "-l", "-i", "-F", ...flags, "--", ...APPS, ":!*package-lock.json").split("\n").filter(Boolean)
  } catch {
    return []
  }
}

function decisions() {
  const file = ".ortex/decisions.json"
  const appliedFile = ".ortex/engine/applied.json"
  const doc = JSON.parse(read(file))
  const applied = existsSync(p(appliedFile)) ? JSON.parse(read(appliedFile)) : {}
  const nextApplied = {}
  let adopted = false

  for (const [group, items] of Object.entries(doc.decisions)) {
    for (const [key, d] of Object.entries(items)) {
      const id = `${group}.${key}`
      const now = forms(d)
      const before = applied[id] !== undefined ? forms({ ...d, value: applied[id] }) : now
      const moved = applied[id] !== undefined && applied[id] !== d.value

      // A value that changed: rewrite every registered file.
      if (moved) {
        for (const rel of d.files) {
          if (!existsSync(p(rel))) continue
          put(rel, rewrite(read(rel).toString("utf8"), before, now), `${id} changed from ${applied[id]} to ${d.value}`)
        }
      }
      nextApplied[id] = d.value

      // Coverage: every file that spells the value must be registered (or allowed).
      const known = new Set([...d.files, ...(d.allow ?? [])])
      const loose = grepFiles(now).filter((f) => !known.has(f))
      if (loose.length && ADOPT) {
        d.files.push(...loose)
        d.files.sort()
        adopted = true
      } else {
        for (const f of loose) problems.push(`${f}: uses ${id} (${d.value}) but is not registered in ${file}. Add it to "files", or to "allow" if it must not follow (run sync --adopt to add all)`)
      }
      if (moved && !CHECK) {
        const stale = grepFiles(before.filter((f, i) => f !== now[i]))
        for (const f of stale) problems.push(`${f}: still has the old ${id} (${applied[id]})`)
      }
      // A registered file that no longer spells the value was edited by hand.
      if (!moved) {
        const hits = new Set(grepFiles(now))
        for (const rel of d.files) if (!hits.has(rel)) problems.push(`${rel}: registered for ${id} but no longer contains ${d.value}. Change the value in ${file} instead, or unregister the file`)
      }
    }
  }
  if (adopted) put(file, JSON.stringify(doc, null, 2) + "\n", "adopted files")
  put(appliedFile, JSON.stringify(nextApplied, null, 2) + "\n", "decisions.json changed")
}

// ---------------------------------------------------------------------------
// 2. Generated logic (phone TypeScript -> console JavaScript)
// ---------------------------------------------------------------------------

async function generated(groups) {
  const req = createRequire(process.env.ORTEX_MOBILE_PKG || p("Ortex.Mobile/package.json"))
  let ts, prettier
  try {
    ts = req("typescript")
    prettier = req("prettier")
  } catch {
    problems.push("generated: run npm ci in Ortex.Mobile first (typescript and prettier come from there)")
    return
  }
  for (const g of groups) {
    const [src] = g.sides[g.source]
    const [out] = Object.entries(g.sides).find(([k]) => k !== g.source)[1]
    const js = ts.transpileModule(read(src).toString("utf8"), {
      fileName: src,
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
    }).outputText
    const relinked = js.replace(/from "@\/domain\/([\w-]+)"/g, (_, m) => `from "./${m}"`)
    const pretty = await prettier.format(relinked, { parser: "babel", semi: false, printWidth: 120 })
    const banner = `// GENERATED from ${src} by node .ortex/engine/sync.mjs. Do not edit this file:\n// change the source and run sync (CI fails when the two differ).\n\n`
    put(out, banner + pretty, `generated from ${src}`)
  }
}

// ---------------------------------------------------------------------------
// 3. Copies (owner -> the other apps)
// ---------------------------------------------------------------------------

const walk = (rel) =>
  statSync(p(rel)).isDirectory() ? readdirSync(p(rel)).flatMap((n) => walk(`${rel.replace(/\/$/, "")}/${n}`)) : [rel]

function copies(groups) {
  for (const g of groups) {
    const ownerPaths = g.sides[g.owner]
    for (const [side, paths] of Object.entries(g.sides)) {
      if (side === g.owner) continue
      ownerPaths.forEach((from, i) => {
        const to = paths[i]
        for (const f of walk(from)) put(to + f.slice(from.length), read(f), `copy of ${from} (${g.id})`)
        if (from.endsWith("/") && existsSync(p(to))) {
          for (const f of walk(to)) {
            const twin = from + f.slice(to.length)
            if (existsSync(p(twin))) continue
            if (CHECK) problems.push(`${f}: not in ${from} (${g.id})`)
            else if (dirty(f)) problems.push(`${f}: extra file with uncommitted changes, not removed (${g.id})`)
            else {
              rmSync(p(f))
              changed.push(`${f} (removed)`)
            }
          }
        }
      })
    }
  }
}

// Retired display names must not reach the screen. Only strings and JSX text in app
// code count; comments, imports and console output are ignored.
function retiredNames() {
  const names = JSON.parse(read(".ortex/decisions.json")).names
  for (const r of names?.retired ?? []) {
    let out = ""
    try {
      out = git("grep", "-n", "-w", "-F", r.name, "--", ...APPS.map((a) => `${a}/src`), "Ortex.Admin/supabase/functions", ":!*.test.*", ":!*.md")
    } catch {
      continue
    }
    for (const hit of out.split("\n").filter(Boolean)) {
      const [file, line, ...rest] = hit.split(":")
      let text = rest.join(":").trim()
      if ((r.allowFiles ?? []).includes(file)) continue
      if (/^(\/\/|\*|\/\*|import |export \{)/.test(text) || /console\.(log|info|warn|error)/.test(text)) continue
      text = text.replace(/\/\/.*$/, "")
      for (const a of r.allowText ?? []) text = text.split(a).join("")
      const visible = new RegExp(`(>[^<{]*\\b${r.name}\\b[^<{]*<)|(["'\`][^"'\`]*\\b${r.name}\\b[^"'\`]*["'\`])`)
      if (visible.test(text)) problems.push(`${file}:${line}: shows the retired name "${r.name}" (use ${r.use})`)
    }
  }
}

// ---------------------------------------------------------------------------

const mirrors = JSON.parse(read(".ortex/mirrors.json"))
if (runs("decisions")) {
  decisions()
  retiredNames()
}
if (runs("generated")) await generated(mirrors.groups.filter((g) => g.kind === "generated"))
if (runs("copies")) copies(mirrors.groups.filter((g) => g.kind === "identical" && g.owner))

for (const c of changed) console.log(`wrote ${c}`)
if (problems.length) {
  for (const m of problems) console.error(`error: ${m}`)
  process.exit(1)
}
console.log(CHECK ? "sync: everything is in step" : `sync: ${changed.length} file(s) written`)
