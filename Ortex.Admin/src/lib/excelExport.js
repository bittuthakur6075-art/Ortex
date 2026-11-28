// One professional spreadsheet for every list export (invoices, quotations,
// payments, customers, leads).
//
// ExcelJS, imported only when someone asks for a file, so the ~900 KB stays out
// of the bundle. Same look as the attendance workbook: white paper, gridlines
// off, one dark ink, hairline rules, plus a dark header band so a long table
// stays readable when scrolled. Real Excel types (dates, money with Indian
// grouping, whole numbers), tinted status cells, a SUM row for money columns,
// frozen header, filter arrows and a print setup that fits the page width.
//
// `buildListWorkbook` is pure and returns the workbook, so tests build a real
// file and read it back. `downloadListWorkbook` is the thin browser wrapper.

import { companyName, companyState } from "../data/store/company"

const FONT = "Aptos Narrow"
const INK = "FF11161F"
const MUTED = "FF79818F"
const RULE = "FFE6E9EF"
const STRONG_RULE = "FF11161F"
const BAND = "FFF6F7F9"
const HEAD_FILL = "FF1E2A44"
const HEAD_INK = "FFFFFFFF"

export const TONES = {
  green: { fill: "FFE7F5EC", ink: "FF1E7B3E" },
  amber: { fill: "FFFFF4DB", ink: "FF8A5A00" },
  red: { fill: "FFFDE8E8", ink: "FFB42318" },
  blue: { fill: "FFE8F0FE", ink: "FF1D4ED8" },
  slate: { fill: "FFEEF0F4", ink: "FF4A5362" },
}

// Words the console uses for a document or lead state, mapped to a tone.
const WORD_TONE = {
  paid: "green", accepted: "green", won: "green", invoiced: "green", active: "green", received: "green", synced: "green",
  partial: "amber", pending: "amber", quoted: "amber", sent: "blue", contacted: "blue", qualified: "blue", open: "blue",
  overdue: "red", rejected: "red", lost: "red", cancelled: "red", failed: "red", inactive: "red",
  draft: "slate", expired: "slate", new: "slate", closed: "slate", "paid out": "slate",
}
export const toneForWord = (v) => WORD_TONE[String(v ?? "").trim().toLowerCase()] || null

// Indian digit grouping (12,34,567.00): Excel has no native lakh format, so the
// conditional sections switch the pattern by size.
const MONEY_FMT = '[>=10000000]"₹"##\\,##\\,##\\,##0.00;[>=100000]"₹"##\\,##\\,##0.00;"₹"#,##0.00'
const FORMATS = { money: MONEY_FMT, int: "#,##0", number: "#,##0.00", percent: "0%", date: "dd-mmm-yyyy", datetime: "dd-mmm-yyyy hh:mm" }
const IST_MS = 330 * 60 * 1000

const num = (v) => {
  if (v == null || v === "") return null
  const n = typeof v === "number" ? v : Number(String(v).replace(/[₹,\s]/g, ""))
  return Number.isFinite(n) ? n : null
}
// A date goes in as a real Excel date. Excel has no time zones, so shift to IST
// first and the cell shows the same day and time the console does.
const when = (v) => {
  if (v == null || v === "") return null
  const d = v instanceof Date ? v : new Date(v)
  return Number.isNaN(d.getTime()) ? null : new Date(d.getTime() + IST_MS)
}

const colLetter = (n) => {
  let s = ""
  for (let x = n; x > 0; x = Math.floor((x - 1) / 26)) s = String.fromCharCode(65 + ((x - 1) % 26)) + s
  return s
}

export const stampIST = (d = new Date()) =>
  d.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })

/** The cell value ExcelJS should hold for a column of this type. */
function typed(type, raw) {
  switch (type) {
    case "money":
    case "number":
    case "int":
    case "percent":
      return num(raw)
    case "date":
    case "datetime":
      return when(raw)
    default:
      return raw == null ? "" : String(raw)
  }
}

function widthFor(col, header, values) {
  if (col.width) return col.width
  const fixed = { money: 16, int: 10, number: 12, percent: 10, date: 14, datetime: 19 }[col.type]
  if (fixed) return Math.max(fixed, Math.min(header.length + 3, 24))
  let longest = header.length + 3
  for (const v of values.slice(0, 80)) {
    const first = String(v ?? "").split("\n")[0]
    if (first.length > longest) longest = first.length
  }
  return Math.max(10, Math.min(longest + 2, col.wrap ? 48 : 40))
}

/**
 * columns: [{ header, value: (row) => any, type?: "text"|"money"|"int"|"number"|"percent"|"date"|"datetime",
 *             width?, total?: true, tone?: true | ((value, row) => "green"|"amber"|"red"|"blue"|"slate"|null),
 *             align?: "left"|"center"|"right", wrap?: true }]
 */
export function buildListWorkbook(ExcelJS, { company = "Ortex Industries", title, sheetName, summaryLine = "", filterLine = "", columns, rows, generatedAt = new Date() }) {
  const wb = new ExcelJS.Workbook()
  wb.creator = company
  wb.created = generatedAt
  const name = String(sheetName || title || "Export").replace(/[\\/?*[\]:]/g, " ").slice(0, 31)
  const span = Math.max(columns.length, 4)
  const headRow = 7
  const ws = wb.addWorksheet(name, {
    views: [{ state: "frozen", ySplit: headRow, showGridLines: false }],
    pageSetup: {
      orientation: columns.length > 7 ? "landscape" : "portrait",
      paperSize: 9,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.4, right: 0.4, top: 0.6, bottom: 0.6, header: 0.25, footer: 0.25 },
      printTitlesRow: `${headRow}:${headRow}`,
    },
    headerFooter: { oddFooter: `&L&8${company}&C&8${title}&R&8Page &P of &N` },
  })
  ws.properties.defaultRowHeight = 20

  const line = (r, text, font, height) => {
    ws.mergeCells(r, 1, r, span)
    const c = ws.getCell(r, 1)
    c.value = text
    c.font = { name: FONT, ...font }
    c.alignment = { vertical: "middle", horizontal: "left" }
    ws.getRow(r).height = height
  }
  ws.getRow(1).height = 8
  line(2, company, { size: 18, bold: true, color: { argb: INK } }, 28)
  line(3, title, { size: 13, color: { argb: INK } }, 21)
  line(4, `Generated ${stampIST(generatedAt)} IST  ·  ${rows.length.toLocaleString("en-IN")} record${rows.length === 1 ? "" : "s"}`, { size: 9, color: { argb: MUTED } }, 15)
  line(5, summaryLine || " ", { size: 10, bold: true, color: { argb: INK } }, 18)
  line(6, filterLine || " ", { size: 9, italic: true, color: { argb: MUTED } }, 15)

  // The data, typed once so widths and totals read the same values the cells hold.
  const grid = rows.map((r) => columns.map((c) => typed(c.type, c.value(r))))
  columns.forEach((c, i) => {
    ws.getColumn(i + 1).width = widthFor(c, c.header, grid.map((g) => g[i]))
  })

  const head = ws.getRow(headRow)
  head.height = 26
  columns.forEach((c, i) => {
    const cell = head.getCell(i + 1)
    cell.value = c.header
    cell.font = { name: FONT, size: 10, bold: true, color: { argb: HEAD_INK } }
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: HEAD_FILL } }
    const right = ["money", "int", "number", "percent"].includes(c.type)
    cell.alignment = { vertical: "middle", horizontal: c.align || (right ? "right" : "left"), wrapText: true, indent: 1 }
  })

  grid.forEach((values, ri) => {
    const row = ws.getRow(headRow + 1 + ri)
    row.height = columns.some((c) => c.wrap) ? undefined : 20
    columns.forEach((c, i) => {
      const cell = row.getCell(i + 1)
      let v = values[i]
      if (v === "" || v == null) v = null
      cell.value = v
      cell.font = { name: FONT, size: 10, color: { argb: INK } }
      const right = ["money", "int", "number", "percent"].includes(c.type)
      cell.alignment = { vertical: "middle", horizontal: c.align || (right ? "right" : "left"), wrapText: !!c.wrap, indent: 1 }
      if (FORMATS[c.type]) cell.numFmt = FORMATS[c.type]
      cell.border = { bottom: { style: "hair", color: { argb: RULE } } }
      if (ri % 2 === 1) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: BAND } }
      if (c.tone && v != null) {
        const key = typeof c.tone === "function" ? c.tone(v, rows[ri]) : toneForWord(v)
        const tone = TONES[key]
        if (tone) {
          cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: tone.fill } }
          cell.font = { name: FONT, size: 10, bold: true, color: { argb: tone.ink } }
          cell.alignment = { vertical: "middle", horizontal: c.align || "center" }
        }
      }
    })
  })

  const first = headRow + 1
  const last = headRow + rows.length
  if (rows.length && columns.some((c) => c.total)) {
    const tr = ws.getRow(last + 1)
    tr.height = 24
    const labelCol = columns.findIndex((c) => !c.total)
    columns.forEach((c, i) => {
      const cell = tr.getCell(i + 1)
      cell.font = { name: FONT, size: 10, bold: true, color: { argb: INK } }
      cell.border = { top: { style: "thin", color: { argb: STRONG_RULE } } }
      cell.alignment = { vertical: "middle", horizontal: "right", indent: 1 }
      if (c.total) {
        const sum = grid.reduce((s, g) => s + (g[i] || 0), 0)
        const L = colLetter(i + 1)
        cell.value = { formula: `SUBTOTAL(109,${L}${first}:${L}${last})`, result: sum }
        if (FORMATS[c.type]) cell.numFmt = FORMATS[c.type]
      } else if (i === labelCol) {
        cell.value = "Total (filtered rows)"
        cell.alignment = { vertical: "middle", horizontal: "left", indent: 1 }
      }
    })
  }

  if (rows.length) ws.autoFilter = { from: { row: headRow, column: 1 }, to: { row: last, column: columns.length } }
  return wb
}

/** Build and save. The browser half, kept apart so the builder stays testable. */
export async function downloadListWorkbook({ filename, ...opts }) {
  if (!opts.company) {
    const { current } = companyState.get()
    opts = { ...opts, company: companyName(current) || "Ortex Industries" }
  }
  const mod = await import("exceljs")
  const ExcelJS = mod.default || mod
  const wb = buildListWorkbook(ExcelJS, opts)
  const buf = await wb.xlsx.writeBuffer()
  const url = URL.createObjectURL(
    new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
  )
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
