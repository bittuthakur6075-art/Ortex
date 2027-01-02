import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { KEPT_VARIANTS, slimIcon } from "./slimIcons.mjs"

const root = join(import.meta.dirname, "..")
const sources = readdirSync(join(root, "src"), { recursive: true })
  .filter((f) => /\.jsx?$/.test(f) && !f.includes(".test."))
  .map((f) => [f, readFileSync(join(root, "src", f), "utf8")])

describe("slimIcons", () => {
  it("keeps the three styles the console shows and removes the other branches", () => {
    const out = slimIcon(readFileSync(join(root, "node_modules/iconsax-react/dist/esm/Add.js"), "utf8"))
    const cases = [...out.matchAll(/case '(\w+)'/g)].map((m) => m[1]).sort()
    expect(cases).toEqual([...KEPT_VARIANTS].sort())
    expect(out).toMatch(/default:\s*return/)
  })

  it("no screen asks for an icon style the build removes", () => {
    const bad = sources.filter(([, text]) => /["'](Broken|Outline|TwoTone)["']/.test(text)).map(([f]) => f)
    expect(bad).toEqual([])
  })
})
