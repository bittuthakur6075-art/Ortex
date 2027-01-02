import { describe, expect, it } from "vitest"
import { cell, parseCsv } from "./csv"

describe("cell", () => {
  it("never lets a stored value run as a spreadsheet formula", () => {
    for (const v of ["=HYPERLINK(1)", "+1", "-1", "@SUM(A1)", "\t=1", "\r=1"]) expect(cell(v).replace(/^"/, "")).toMatch(/^'/)
  })

  it("quotes commas, quotes and new lines", () => {
    expect(cell('12" plaque, gold')).toBe('"12"" plaque, gold"')
    expect(cell(null)).toBe("")
    expect(cell(0)).toBe("0")
  })
})

describe("parseCsv", () => {
  it("reads quoted commas, doubled quotes and new lines inside a field", () => {
    const { headers, rows } = parseCsv('Name, Note\r\n"Acme, Delhi","He said ""yes""\nthen left"\r\n\r\nBeta,\r\n')
    expect(headers).toEqual(["Name", "Note"])
    expect(rows).toEqual([{ Name: "Acme, Delhi", Note: 'He said "yes"\nthen left' }, { Name: "Beta", Note: "" }])
  })

  it("an empty file is empty, not an error", () => {
    expect(parseCsv("\n \n")).toEqual({ headers: [], rows: [] })
  })
})
