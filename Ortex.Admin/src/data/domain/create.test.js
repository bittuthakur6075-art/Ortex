// Saving a quotation, an invoice and a payment: what is written, and how many
// times the database is asked. Each read is about 330 ms from Delhi, so a
// second read of the same settings is a wait the person feels.

import { beforeEach, describe, expect, it, vi } from "vitest"

const db = { customers: [], quotations: [], invoices: [], payments: [] }
const calls = []
let seq = 0
const said = (name, value) => (calls.push(name), value)

vi.mock("../store/repository", () => ({
  repo: {
    get: async (t, id) => said(`get ${t}`, db[t].find((r) => r.id === id) || null),
    list: async (t) => said(`list ${t}`, [...db[t]]),
    create: async (t, doc) => {
      const row = { id: `${t}-${db[t].length + 1}`, ...doc }
      db[t].push(row)
      return said(`create ${t}`, row)
    },
    update: async (t, id, patch) => said(`update ${t}`, Object.assign(db[t].find((r) => r.id === id), patch)),
    nextSequence: async (series, company) => said(`number ${series} ${company}`, ++seq),
    getSettings: async () =>
      said("settings", {
        company: { stateCode: "07", gstin: "07AADCO6923A1ZR" },
        numbering: { quotationPrefix: "AMNQ", invoicePrefix: "", paymentPrefix: "AMNP" },
        documents: { invoiceTerms: "Pay on time" },
        quotation: { validityDays: 15, terms: "House terms" },
        notifications: {},
      }),
  },
}))
vi.mock("../store/supabaseClient", () => ({ hasSupabase: false }))
vi.mock("../../services/notify", () => ({ notifyInvoiceCreated: async () => ({ skipped: true }) }))

const { createInvoice, createQuotation, recordPayment } = await import("./domain.js")
const { companyState } = await import("../store/company.js")
companyState.attach({ id: "u1", role: "super_admin" }, [{ id: "ortex", name: "Ortex", active: true }, { id: "aman", name: "Aman", active: true }])

const draft = (over = {}) => ({
  companyId: "aman",
  customer: { name: "Rahul", phone: "+91 98123 45679", stateCode: "09" },
  lines: [{ description: "Badge", quantity: 100, rate: 85, gstRate: 18, discountPercent: 0 }],
  issueDate: "2026-09-20T04:30:00.000Z",
  ...over,
})
const times = (name) => calls.filter((c) => c === name).length

beforeEach(() => {
  for (const t of Object.keys(db)) db[t] = []
  calls.length = 0
  seq = 0
})

describe("createQuotation", () => {
  it("numbers it in its own company, taxes it by state and keeps the customer", async () => {
    const q = await createQuotation(draft())
    expect(q).toMatchObject({ companyId: "aman", status: "draft", terms: "House terms", validUntil: "2026-10-05T04:30:00.000Z" })
    expect(q.number).toMatch(/^AMNQ.*1$/)
    expect(q.totals).toMatchObject({ igst: 1530, cgst: 0, grandTotal: 10030 })
    expect(db.customers).toEqual([expect.objectContaining({ name: "Rahul", phone: "9812345679", companyId: "aman" })])
  })

  it("reads the settings once and takes one number", async () => {
    await createQuotation(draft())
    expect([times("settings"), times("number quotation aman")]).toEqual([1, 1])
  })

  it("fills the blanks of a known customer, never another company's", async () => {
    db.customers = [
      { id: "other", companyId: "ortex", phone: "9812345679", name: "" },
      { id: "mine", companyId: "aman", phone: "9812345679", name: "R. Verma", stateCode: "" },
    ]
    await createQuotation(draft())
    expect(db.customers).toHaveLength(2)
    expect(db.customers[0].name).toBe("")
    expect(db.customers[1]).toMatchObject({ name: "R. Verma", stateCode: "09" })
  })
})

describe("createInvoice", () => {
  it("reads the settings once; a blank prefix falls back to INV", async () => {
    const inv = await createInvoice(draft())
    expect(inv.number).toMatch(/^INV/)
    expect(inv.terms).toBe("Pay on time")
    expect([times("settings"), times("number invoice aman")]).toEqual([1, 1])
  })

  it("a typed number (a Tally import) uses up none of ours", async () => {
    const inv = await createInvoice(draft({ number: "TLY-7" }))
    expect(inv.number).toBe("TLY-7")
    expect(times("number invoice aman")).toBe(0)
  })
})

describe("recordPayment", () => {
  it("takes its number from the invoice's company", async () => {
    db.invoices = [{ id: "i1", companyId: "aman", status: "sent", totals: { grandTotal: 1000 } }]
    const p = await recordPayment({ type: "inflow", invoiceId: "i1", amount: "400.004", companyId: "ortex", date: "2026-09-21" })
    expect(p).toMatchObject({ companyId: "aman", amount: 400 })
    expect(p.number).toMatch(/^AMNP/)
    expect(times("number payment aman")).toBe(1)
  })
})
