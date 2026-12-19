// How many places in the console call each shared component, for the Owner's
// Components page (/components). vite.config.js serves the result as the module
// `virtual:kit-usage`, so the numbers are counted again at every build and
// never go stale. A use is a JSX tag `<Name` in a .jsx file under src/, outside
// the file that defines Name.

import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"

function jsxFiles(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) jsxFiles(p, out)
    else if (name.endsWith(".jsx") && !name.includes(".test.")) out.push(p)
  }
  return out
}

/** { Name: { uses, files, defined } } for every JSX tag found in src/; `defined` > 1 means the name is drawn by more than one file. */
export function kitUsage(srcDir) {
  const files = jsxFiles(srcDir)
  const defined = {}
  const texts = files.map((f) => {
    const text = readFileSync(f, "utf8")
    for (const m of text.matchAll(/^export (?:default )?(?:function|const) ([A-Z]\w*)/gm)) (defined[m[1]] ||= new Set()).add(f)
    return [f, text]
  })
  const usage = {}
  for (const [f, text] of texts) {
    const seen = new Set()
    for (const m of text.matchAll(/<([A-Z]\w*)[\s/>]/g)) {
      const name = m[1]
      if (defined[name]?.has(f)) continue
      const u = (usage[name] ||= { uses: 0, files: 0 })
      u.uses++
      if (!seen.has(name)) {
        seen.add(name)
        u.files++
      }
    }
  }
  for (const [name, where] of Object.entries(defined)) if (usage[name]) usage[name].defined = where.size
  return usage
}

// Looks drawn by hand on a screen instead of through a shared component. Each
// regex runs on one JSX file joined onto one line; the files that define the
// shared pieces (and the Components page itself) are left out.
export const CUSTOM_PATTERNS = {
  checkbox: /<input\b[^>]*type="checkbox"/g,
  radio: /<input\b[^>]*type="radio"/g,
  lineTabs: /-mb-px[^"]*\bborder-b-2\b/g,
  dropZone: /className="(?![^"]*\bborder-[tb]\b)[^"]*\bborder-dashed\b[^"]*"/g,
  fileInput: /<input\b[^>]*type="file"/g,
  accordion: /<details\b/g,
  confirmPopup: /\bwindow\.(?:confirm|alert|prompt)\(|(?<![\w.])(?:confirm|alert|prompt)\(/g,
  badge: /<span\b[^>]*className=["{][^>]*\brounded-(?:full|md|\[999px\])\b[^>]*\bpx-[12](?:\.5)?\b[^>]*\b(?:bg-[a-z-]+\/1\d|text-\[12px\]|text-xs)/g,
  emptyText: /<p\b[^>]*>\s*(?:No |Nothing )[^<{]{3,60}(?:yet|found|here)[^<]*<\/p>/g,
  card: /<(?:div|section)\b[^>]*className=["{][^>]*\b(?:rounded-(?:card|xl|2xl|\[1\dpx\])\b[^>]*\bborder\b[^>]*\bbg-card|bg-card\b[^>]*\bborder\b[^>]*\brounded-(?:card|xl|2xl))/g,
  overlay: /\bfixed inset-0\b/g,
  pulse: /\banimate-pulse\b/g,
  roundButton: /<button\b[^>]*className=["{][^>]*\bgrid h-(?:8|9|10) w-(?:8|9|10) place-items-center rounded-full/g,
  initials: /\binitials\(/g,
  // a <button> that is not a shared piece (a form's hidden submit is not UI)
  rawButton: /<button\b(?!\s+type="submit"\s+hidden)/g,
  rawField: /<(?:input|textarea|select)\b(?![^>]*\btype="(?:checkbox|radio|file)")/g,
  rawKbd: /<kbd\b/g,
}
const KIT_FILES = /^(components\/ui\/|components\/sales\/(ListParts|CrmParts|StatusTimeline)\.jsx|pages\/dashboard\/parts\.jsx|pages\/Components\.jsx|components\/documents\/)/

/** { pattern: { count, files: [path, ...] } } over src/, kit files left out. */
export function customUsage(srcDir) {
  const out = Object.fromEntries(Object.keys(CUSTOM_PATTERNS).map((k) => [k, { count: 0, files: [] }]))
  for (const file of jsxFiles(srcDir)) {
    const rel = file.slice(srcDir.length + 1).split("\\").join("/")
    if (KIT_FILES.test(rel)) continue
    const text = readFileSync(file, "utf8").replace(/\n\s*/g, " ")
    for (const [k, re] of Object.entries(CUSTOM_PATTERNS)) {
      const n = (text.match(re) || []).length
      if (n) {
        out[k].count += n
        out[k].files.push(rel)
      }
    }
  }
  return out
}

/** Vite plugin: `import usage, { custom } from "virtual:kit-usage"`. */
export function kitUsagePlugin(srcDir) {
  const id = "virtual:kit-usage"
  const resolved = "\0" + id
  return {
    name: "ortex-kit-usage",
    resolveId: (source) => (source === id ? resolved : null),
    load: (source) => (source === resolved ? `export default ${JSON.stringify(kitUsage(srcDir))}\nexport const custom = ${JSON.stringify(customUsage(srcDir))}` : null),
  }
}

