// The list workbook, built for real and read back from the bytes.

import { describe, expect, it } from "vitest"
import ExcelJS from "exceljs"
import { buildListWorkbook, toneForWord } from "./excelExport"

const rows = [
  { n: "INV-1", d: "2026-11-27T20:00:00.000Z", who: "=HYPERLINK(\"x\")", st: "paid", amt: 125000.5, note: "" },
  { n: "INV-2", d: "2026-11-28T05:00:00.000Z", who: "Aman Traders", st: "overdue", amt: "₹2,50,000.00", note: "call" },
]
const columns = [
  { header: "Number", value: (r) => r.n },
  { header: "Date", value: (r) => r.d, type: "date" },
  { header: "Customer", value: (r) => r.who },
  { header: "Status", value: (r) => r.st, tone: true },
  { header: "Amount", value: (r) => r.amt, type: "money", total: true },
  { header: "Note", value: (r) => r.note },
]

async function build(extra = {}) {
  const wb = buildListWorkbook(ExcelJS, { company: "Ortex Industries", title: "Invoices", summaryLine: "2 invoices", filterLine: "Status: all", columns, rows, ...extra })
  const buf = await wb.xlsx.writeBuffer()
  const back = new ExcelJS.Workbook()
  await back.xlsx.load(buf)
  return back.worksheets[0]
}

describe("list workbook", () => {
  it("has a title block, a styled header and frozen panes", async () => {
    const ws = await build()
    expect(ws.getCell("A2").value).toBe("Ortex Industries")
    expect(ws.getCell("A3").value).toBe("Invoices")
    expect(String(ws.getCell("A4").value)).toContain("2 records")
    expect(ws.getCell("A5").value).toBe("2 invoices")
    expect(ws.getRow(7).getCell(1).value).toBe("Number")
    expect(ws.getRow(7).getCell(1).fill.fgColor.argb).toBe("FF1E2A44")
    expect(ws.views[0].state).toBe("frozen")
    expect(ws.views[0].ySplit).toBe(7)
    expect(ws.views[0].showGridLines).toBe(false)
    expect(ws.autoFilter).toBeTruthy()
  })

  it("writes real types: dates in IST, numbers from text, money format", async () => {
    const ws = await build()
    const r1 = ws.getRow(8)
    expect(r1.getCell(2).value instanceof Date).toBe(true)
    // 27 Nov 20:00 UTC is 28 Nov 01:30 IST
    expect(r1.getCell(2).value.toISOString().slice(0, 10)).toBe("2026-11-28")
    expect(r1.getCell(5).value).toBe(125000.5)
    expect(ws.getRow(9).getCell(5).value).toBe(250000)
    expect(r1.getCell(5).numFmt).toContain("₹")
  })

  it("keeps a formula-looking value as plain text", async () => {
    const ws = await build()
    const v = ws.getRow(8).getCell(3).value
    expect(typeof v).toBe("string")
    expect(v).toBe('=HYPERLINK("x")')
  })

  it("tints statuses and adds a SUBTOTAL row with the right result", async () => {
    const ws = await build()
    expect(ws.getRow(8).getCell(4).fill.fgColor.argb).toBe("FFE7F5EC")
    expect(ws.getRow(9).getCell(4).fill.fgColor.argb).toBe("FFFDE8E8")
    const total = ws.getRow(10).getCell(5).value
    expect(total.formula).toBe("SUBTOTAL(109,E8:E9)")
    expect(total.result).toBe(375000.5)
    expect(ws.getRow(10).getCell(1).value).toBe("Total (filtered rows)")
  })

  it("handles an empty list without crashing", async () => {
    const ws = await build({ rows: [] })
    expect(ws.getRow(7).getCell(1).value).toBe("Number")
    expect(ws.getRow(8).getCell(1).value).toBeNull()
  })

  it("maps status words to tones", () => {
    expect(toneForWord("Paid")).toBe("green")
    expect(toneForWord("draft")).toBe("slate")
    expect(toneForWord("nonsense")).toBeNull()
  })
})
