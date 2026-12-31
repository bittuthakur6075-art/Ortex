// Quotation -> invoice: one invoice per quotation, only from an accepted one,
// and never from a quotation whose fields the invoice editor would refuse.

import { beforeEach, describe, expect, it, vi } from "vitest"

const db = { quotations: [], invoices: [] }
let seq = 0
// The selling company as its settings hold it; a test may blank the GSTIN.
const company = { stateCode: "07", gstin: "07AADCO6923A1ZR" }

vi.mock("../store/repository", () => ({
  repo: {
    get: async (t, id) => db[t].find((r) => r.id === id) || null,
    list: async (t) => [...db[t]],
    create: async (t, doc) => {
      const row = { id: `${t}-${++seq}`, ...doc }
      db[t].push(row)
      return row
    },
    update: async (t, id, patch) => {
      const row = db[t].find((r) => r.id === id)
      Object.assign(row, patch)
      return row
    },
    nextSequence: async () => ++seq,
    getSettings: async () => ({
      company,
      numbering: { invoicePrefix: "INV" },
      documents: { invoiceTerms: "" },
      quotation: {},
      notifications: { invoiceEmailEnabled: false },
    }),
  },
}))
vi.mock("../store/supabaseClient", () => ({ hasSupabase: false }))
vi.mock("../../services/notify", () => ({ notifyInvoiceCreated: async () => ({ skipped: true }) }))

const { convertQuotationToInvoice } = await import("./domain.js")

const quote = (over = {}) => ({
  id: "q1",
  number: "QTN-1",
  status: "accepted",
  companyId: "ortex",
  customer: { name: "Rahul Verma", company: "Interglow", phone: "9812345679", email: "r@interglow.example", stateCode: "09" },
  lines: [{ description: "Badge", quantity: 100, unit: "pcs", rate: 85, gstRate: 18, discountPercent: 0 }],
  extraDiscountPercent: 0,
  ...over,
})

beforeEach(() => {
  db.quotations = []
  db.invoices = []
  seq = 0
})

describe("convertQuotationToInvoice", () => {
  it("makes one invoice from an accepted quotation and links both ways", async () => {
    db.quotations.push(quote())
    const inv = await convertQuotationToInvoice("q1")
    expect(inv.quotationId).toBe("q1")
    expect(db.quotations[0]).toMatchObject({ status: "invoiced", invoiceId: inv.id })
    expect(db.invoices).toHaveLength(1)
  })

  it("a second call returns the same invoice, even when the quotation link was never written", async () => {
    db.quotations.push(quote())
    const first = await convertQuotationToInvoice("q1")
    // the save that links the quotation failed after the invoice was created
    Object.assign(db.quotations[0], { status: "accepted", invoiceId: undefined })
    const again = await convertQuotationToInvoice("q1")
    expect(again.id).toBe(first.id)
    expect(db.invoices).toHaveLength(1)
    expect(db.quotations[0]).toMatchObject({ status: "invoiced", invoiceId: first.id })
  })

  it("a quotation left at invoiced after its invoice was deleted can be invoiced again", async () => {
    db.quotations.push(quote({ status: "invoiced", invoiceId: "gone" }))
    const inv = await convertQuotationToInvoice("q1")
    expect(inv.id).toBeTruthy()
    expect(db.quotations[0]).toMatchObject({ status: "invoiced", invoiceId: inv.id })
  })

  it("an old quotation with a thin contact record still converts", async () => {
    db.quotations.push(quote({ customer: { name: "Rahul Verma", stateCode: "09" } }))
    const inv = await convertQuotationToInvoice("q1")
    expect(inv.number).toBeTruthy()
  })

  it("refuses a quotation that is not accepted", async () => {
    for (const status of ["draft", "sent", "rejected", "expired"]) {
      db.quotations = [quote({ status })]
      await expect(convertQuotationToInvoice("q1")).rejects.toThrow(/accepted/)
    }
    expect(db.invoices).toHaveLength(0)
  })

  it("refuses a quotation with no place of supply, before using a number", async () => {
    db.quotations.push(quote({ customer: { name: "Rahul Verma", phone: "9812345679" } }))
    await expect(convertQuotationToInvoice("q1")).rejects.toThrow(/place of supply/i)
    expect(seq).toBe(0)
    expect(db.invoices).toHaveLength(0)
  })

  it("a cancelled invoice lets the quotation be invoiced again", async () => {
    db.quotations.push(quote())
    const first = await convertQuotationToInvoice("q1")
    Object.assign(db.invoices[0], { status: "cancelled" })
    Object.assign(db.quotations[0], { status: "accepted" })
    const second = await convertQuotationToInvoice("q1")
    expect(second.id).not.toBe(first.id)
    expect(db.invoices).toHaveLength(2)
  })
})

describe("a company with no GSTIN", () => {
  it("cannot turn a quotation that charges GST into an invoice", async () => {
    const kept = company.gstin
    company.gstin = ""
    try {
      db.quotations.push(quote())
      await expect(convertQuotationToInvoice("q1")).rejects.toThrow(/no GSTIN/)
      expect(db.invoices).toHaveLength(0)
    } finally {
      company.gstin = kept
    }
  })
})
