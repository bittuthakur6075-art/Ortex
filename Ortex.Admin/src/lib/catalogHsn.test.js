import { describe, expect, it } from "vitest"
import { linesWithProductHsn, withCategoryHsn } from "./catalogHsn"

const cats = [{ name: "Lanyards", hsn: "6307" }, { name: "Writing Pad", hsn: "" }]

describe("withCategoryHsn", () => {
  it("fills a blank HSN from the category, matching the name loosely", () => {
    const [p] = withCategoryHsn([{ id: "a", category: " lanyards ", hsn: "" }], cats)
    expect(p.hsn).toBe("6307")
  })
  it("never overwrites a product's own HSN", () => {
    const [p] = withCategoryHsn([{ id: "a", category: "Lanyards", hsn: "4821" }], cats)
    expect(p.hsn).toBe("4821")
  })
  it("leaves a product alone when its category has no HSN either", () => {
    const list = [{ id: "a", category: "Writing Pad" }, { id: "b", category: "Unknown" }]
    expect(withCategoryHsn(list, cats)).toEqual(list)
  })
})

describe("linesWithProductHsn", () => {
  const products = [{ id: "p1", hsn: "4910" }, { id: "p2", hsn: "" }]
  it("fills a blank line HSN from its product only", () => {
    const doc = { lines: [{ productId: "p1", hsn: "" }, { productId: "p1", hsn: "4420" }, { productId: "p2", hsn: "" }, { productId: null, hsn: "" }] }
    expect(linesWithProductHsn(doc, products).lines.map((l) => l.hsn)).toEqual(["4910", "4420", "", ""])
  })
  it("returns the same doc when nothing changes", () => {
    const doc = { lines: [{ productId: "p1", hsn: "4420" }] }
    expect(linesWithProductHsn(doc, products)).toBe(doc)
  })
})
