import { round2 } from "@/domain/format"
import type { Line } from "@/domain/schema"

// Central pricing + GST engine.
//
// SOURCE of Ortex.Admin/src/lib/pricing.js, which node .ortex/engine/sync.mjs
// GENERATES from this file: edit here only, then run it.
// A quotation raised on the phone and the same quotation opened in the console
// must total identically, and now they run the same code.

export type ComputedLine = {
  gross: number
  discount: number
  taxable: number
  gstRate: number
  gstAmount: number
  total: number
}

export type DocumentTotals = {
  lines: ComputedLine[]
  subTotal: number
  lineDiscount: number
  docDiscount: number
  totalDiscount: number
  taxable: number
  taxByRate: Record<string, number>
  gstTotal: number
  cgst: number
  sgst: number
  igst: number
  interState: boolean
  roundOff: number
  grandTotal: number
}

// Per-line math: gross → line discount → taxable → GST amount.
export function computeLine(line: Partial<Line>): ComputedLine {
  const quantity = Number(line.quantity) || 0
  const rate = Number(line.rate) || 0
  const discountPercent = Number(line.discountPercent) || 0
  const gstRate = Number(line.gstRate) || 0

  const gross = round2(quantity * rate)
  const discount = round2((gross * discountPercent) / 100)
  const taxable = round2(gross - discount)
  const gstAmount = round2((taxable * gstRate) / 100)
  const total = round2(taxable + gstAmount)

  return { gross, discount, taxable, gstRate, gstAmount, total }
}

// Document totals.
//
// `interState` decides the GST split: within the same state the tax is halved
// into CGST + SGST; across states it is a single IGST. `extraDiscountPercent` is
// an optional whole-document discount applied after line discounts, before tax
// is recomputed proportionally.
export function computeDocument(
  lines: Partial<Line>[] = [],
  {
    interState = false,
    extraDiscountPercent = 0,
    roundOff = true,
  }: { interState?: boolean; extraDiscountPercent?: number; roundOff?: boolean } = {},
): DocumentTotals {
  const computed = lines.map(computeLine)

  const subTotal = round2(computed.reduce((s, l) => s + l.gross, 0))
  const lineDiscount = round2(computed.reduce((s, l) => s + l.discount, 0))
  let taxable = round2(computed.reduce((s, l) => s + l.taxable, 0))

  // Whole-document discount spread proportionally across taxable value.
  const docDiscount = round2((taxable * (Number(extraDiscountPercent) || 0)) / 100)
  const factor = taxable > 0 ? (taxable - docDiscount) / taxable : 1
  taxable = round2(taxable - docDiscount)

  // Re-apply the discount factor to each line's tax so GST is charged on the
  // actually-discounted taxable value, and bucket by rate for the tax summary.
  const taxByRate: Record<string, number> = {}
  let gstTotal = 0
  computed.forEach((l) => {
    const adjTax = round2(l.gstAmount * factor)
    gstTotal = round2(gstTotal + adjTax)
    if (l.gstRate > 0) {
      taxByRate[l.gstRate] = round2((taxByRate[l.gstRate] || 0) + adjTax)
    }
  })

  const cgst = interState ? 0 : round2(gstTotal / 2)
  const sgst = interState ? 0 : round2(gstTotal - cgst)
  const igst = interState ? gstTotal : 0

  const preRound = round2(taxable + gstTotal)
  const rounded = roundOff ? Math.round(preRound) : preRound
  const roundOffAmount = round2(rounded - preRound)

  return {
    lines: computed,
    subTotal,
    lineDiscount,
    docDiscount,
    totalDiscount: round2(lineDiscount + docDiscount),
    taxable,
    taxByRate, // { "18": amount, ... }
    gstTotal,
    cgst,
    sgst,
    igst,
    interState,
    roundOff: roundOffAmount,
    grandTotal: rounded,
  }
}

// The tax lines a document prints. One rate: the classic CGST/SGST or IGST rows,
// named by that rate (0% lines beside it must not dilute it); with no taxByRate
// (an imported document) the rate is derived from the money.
// Several rates: one row per rate, as a GST tax invoice must show the rate of
// each supply (CGST 9% / SGST 9%, CGST 2.5% / SGST 2.5%; or IGST 18%, IGST 5%).
export function taxRows(t: Partial<DocumentTotals> = {}): { label: string; amount: number }[] {
  const pct = (part?: number) => ((t.taxable || 0) > 0 ? String(Math.round(((part || 0) / (t.taxable as number)) * 10000) / 100) : "0")
  const rates = Object.keys(t.taxByRate || {}).map(Number).filter((r) => r > 0 && (t.taxByRate as Record<string, number>)[r] > 0).sort((a, b) => b - a)
  if (rates.length <= 1) {
    const full = rates.length ? String(rates[0]) : pct(t.igst)
    const half = (part?: number) => (rates.length ? String(rates[0] / 2) : pct(part))
    if (t.interState) return (t.igst || 0) > 0 ? [{ label: `IGST (${full}%)`, amount: t.igst as number }] : []
    return [
      (t.cgst || 0) > 0 && { label: `CGST (${half(t.cgst)}%)`, amount: t.cgst as number },
      (t.sgst || 0) > 0 && { label: `SGST (${half(t.sgst)}%)`, amount: t.sgst as number },
    ].filter(Boolean) as { label: string; amount: number }[]
  }
  return rates.flatMap((r) => {
    const amount = (t.taxByRate as Record<string, number>)[r]
    if (t.interState) return [{ label: `IGST (${r}%)`, amount }]
    const half = round2(amount / 2)
    return [
      { label: `CGST (${r / 2}%)`, amount: half },
      { label: `SGST (${r / 2}%)`, amount: round2(amount - half) },
    ]
  })
}
