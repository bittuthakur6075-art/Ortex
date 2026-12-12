import { describe, it, expect } from "vitest"
import { displayNameOf, stripLegalEnding } from "./companyName"

describe("stripLegalEnding", () => {
  it("drops Private Limited and its spellings", () => {
    expect(stripLegalEnding("Ortex Industries Private Limited")).toBe("Ortex Industries")
    expect(stripLegalEnding("Ortex Industries Pvt. Ltd.")).toBe("Ortex Industries")
    expect(stripLegalEnding("Ortex Industries Pvt Ltd")).toBe("Ortex Industries")
    expect(stripLegalEnding("Aman Traders LLP")).toBe("Aman Traders")
    expect(stripLegalEnding("Nidhi Industries Limited")).toBe("Nidhi Industries")
  })
  it("leaves a name with no ending, and never returns nothing", () => {
    expect(stripLegalEnding("Aman Enterprise")).toBe("Aman Enterprise")
    expect(stripLegalEnding("Limited")).toBe("Limited")
    expect(stripLegalEnding("")).toBe("")
  })
})

describe("displayNameOf", () => {
  it("prefers the display name set on the company", () => {
    expect(displayNameOf({ name: "Ortex Industries Private Limited", doc: { company: { name: "Ortex Industries Private Limited", displayName: "Ortex" } } })).toBe("Ortex")
  })
  it("else strips the legal ending from the row name", () => {
    expect(displayNameOf({ name: "Ortex Industries Private Limited", doc: { company: {} } })).toBe("Ortex Industries")
    expect(displayNameOf({ name: "Medinetix", doc: {} })).toBe("Medinetix")
  })
  it("reads a bare company block", () => {
    expect(displayNameOf({ name: "Ortex Industries Pvt. Ltd." })).toBe("Ortex Industries")
  })
})
