import { describe, it, expect } from "vitest"
import { isRecordId, listPath, pageKey, recordPath } from "./recordLinks"

const ID = "3f2b8c1e-7a90-4d55-9c1e-0a1b2c3d4e5f"

describe("record addresses", () => {
  it("gives each kind its own address, and its list to fall back to", () => {
    expect(recordPath("quotation", ID)).toBe(`/quotations/${ID}`)
    expect(recordPath("invoice", ID)).toBe(`/billing/invoices/${ID}`)
    expect(recordPath("invoice", null)).toBe("/billing?tab=invoices")
    expect(listPath("customer")).toBe("/customers")
  })

  it("escapes whatever is passed as an id", () => {
    expect(recordPath("product", "../users?x=1")).toBe("/catalog/products/..%2Fusers%3Fx%3D1")
  })

  it("accepts only the shape of an id", () => {
    expect([ID, "quo_mybq1", "new"].every(isRecordId)).toBe(true)
    expect(["", null, undefined, "a b", "<script>", "../x", "1' or 1=1", "a".repeat(65)].some(isRecordId)).toBe(false)
  })

  it("keeps a list mounted while one of its records is open, and nothing else", () => {
    expect(pageKey(`/quotations/${ID}`)).toBe("/quotations")
    expect(pageKey("/billing/invoices/x")).toBe(pageKey("/billing"))
    expect(pageKey("/enquiries/a")).not.toBe(pageKey("/enquiries/b"))
    expect(pageKey("/crmx")).toBe("/crmx")
  })
})
