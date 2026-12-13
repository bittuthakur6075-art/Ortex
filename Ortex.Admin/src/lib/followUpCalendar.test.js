import { describe, expect, it } from "vitest"
import { dayKey, monthCells, groupByDay } from "./followUpCalendar"

describe("follow-up calendar", () => {
  it("keys a day in local time with zero padding", () => {
    expect(dayKey(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05")
    expect(dayKey(new Date(2026, 11, 13, 0, 1))).toBe("2026-12-13")
  })

  it("covers a month with six Monday-first weeks", () => {
    const cells = monthCells(new Date(2026, 11, 20)) // December 2026 starts on a Tuesday
    expect(cells).toHaveLength(42)
    expect(cells[0].getDay()).toBe(1)
    expect(dayKey(cells[0])).toBe("2026-11-30")
    expect(cells.some((d) => dayKey(d) === "2026-12-31")).toBe(true)
  })

  it("starts on the 1st when the month begins on a Monday", () => {
    const cells = monthCells(new Date(2026, 5, 1)) // 1 June 2026 is a Monday
    expect(dayKey(cells[0])).toBe("2026-06-01")
  })

  it("groups follow-ups by their due day", () => {
    const a = { id: 1, due: new Date(2026, 11, 13, 9).getTime() }
    const b = { id: 2, due: new Date(2026, 11, 13, 18).getTime() }
    const c = { id: 3, due: new Date(2026, 11, 14, 9).getTime() }
    const m = groupByDay([a, b, c])
    expect(m.get("2026-12-13")).toEqual([a, b])
    expect(m.get("2026-12-14")).toEqual([c])
  })
})
