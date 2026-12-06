import { describe, expect, it } from "vitest"
import { formatReceived } from "./format"

describe("formatReceived", () => {
  it("gives the date with its year, and the time", () => {
    const r = formatReceived(new Date(2026, 11, 5, 15, 42).getTime())
    expect(r.date).toBe("5 Dec 2026")
    expect(r.time).toBe("3:42 pm")
    expect(r.full).toBe("5 Dec 2026, 3:42 pm")
  })

  it("shows the year for an earlier year too", () => {
    expect(formatReceived(new Date(2025, 2, 9, 9, 5).getTime()).date).toBe("9 Mar 2025")
  })

  it("reads a blank or bad value as a dash", () => {
    expect(formatReceived(null).full).toBe("-")
    expect(formatReceived("nope").full).toBe("-")
  })
})
