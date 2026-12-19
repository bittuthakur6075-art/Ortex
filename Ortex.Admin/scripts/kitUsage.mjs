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

/** Vite plugin: `import usage from "virtual:kit-usage"`. */
export function kitUsagePlugin(srcDir) {
  const id = "virtual:kit-usage"
  const resolved = "\0" + id
  return {
    name: "ortex-kit-usage",
    resolveId: (source) => (source === id ? resolved : null),
    load: (source) => (source === resolved ? `export default ${JSON.stringify(kitUsage(srcDir))}` : null),
  }
}

