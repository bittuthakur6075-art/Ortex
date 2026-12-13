import { describe, it, expect } from "vitest"
import { clausesOf, termsText, hasClause, SUGGESTED_CLAUSES } from "./termsClauses"
import { DEFAULT_SETTINGS } from "../data/domain/settingsDefaults"

describe("termsClauses", () => {
  it("splits numbered, bulleted and plain lines into clauses", () => {
    expect(clausesOf("1. Valid 15 days.\n2) Pay in advance.\n• No returns.\n\nPlain line")).toEqual(["Valid 15 days.", "Pay in advance.", "No returns.", "Plain line"])
  })
  it("numbers clauses again and joins a clause typed over several lines", () => {
    expect(termsText(["One", "  ", "Two\nstill two"])).toBe("1. One\n2. Two still two")
  })
  it("round-trips the standard terms", () => {
    const t = DEFAULT_SETTINGS.quotation.terms
    expect(termsText(clausesOf(t))).toBe(t)
  })
  it("recognises a clause that is already written", () => {
    const clauses = clausesOf(DEFAULT_SETTINGS.quotation.terms)
    expect(hasClause(clauses, clauses[2])).toBe(true)
    expect(hasClause(clauses, SUGGESTED_CLAUSES[0].text)).toBe(false)
  })
  it("standard terms cover validity, GST, advance, cancellation, inspection and jurisdiction", () => {
    const t = DEFAULT_SETTINGS.quotation.terms.toLowerCase()
    for (const w of ["valid until", "gst", "advance", "cannot be cancelled", "inspect", "jurisdiction"]) expect(t).toContain(w)
  })
})
