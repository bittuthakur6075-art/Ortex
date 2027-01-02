import { describe, expect, it } from "vitest"
import { mergeLists, namesToRead } from "./partialLoad"

const NAMES = ["enquiries", "quotations", "invoices"]
const all = () => true

describe("partial list loads", () => {
  it("one changed table reads one list and keeps the others", () => {
    const stale = new Set()
    const wanted = namesToRead(NAMES, ["quotations"], all, stale)
    expect(wanted).toEqual(["quotations"])
    const prev = { enquiries: [1], quotations: [2], invoices: [3] }
    expect(mergeLists(NAMES, prev, wanted, [[22]], stale)).toEqual({ enquiries: [1], quotations: [22], invoices: [3] })
    expect(stale.size).toBe(0)
  })

  it("no names (the minute timer, a reload) reads everything", () => {
    expect(namesToRead(NAMES, null, all, new Set())).toEqual(NAMES)
  })

  it("a list never loaded is read whatever changed", () => {
    expect(namesToRead(NAMES, ["quotations"], (n) => n !== "invoices", new Set())).toEqual(["quotations", "invoices"])
  })

  it("an overtaken or failed load leaves its table for the next one", () => {
    const stale = new Set()
    namesToRead(NAMES, ["enquiries"], all, stale) // never merged
    expect(namesToRead(NAMES, ["quotations"], all, stale)).toEqual(["enquiries", "quotations"])
  })

  it("a list the page stopped asking for is dropped", () => {
    expect(mergeLists(["invoices"], { enquiries: [1], invoices: [3] }, [], [], new Set())).toEqual({ invoices: [3] })
    expect(mergeLists([], { enquiries: [1] }, [], [], new Set())).toEqual({})
  })
})
