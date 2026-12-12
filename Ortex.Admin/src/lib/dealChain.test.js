import { describe, it, expect } from "vitest"
import { dealChain } from "./dealChain"

const lead = { id: "e1" }
const q1 = { id: "q1", enquiryId: "e1", status: "sent", createdAt: "2026-12-01" }
const q2 = { id: "q2", enquiryId: "e1", status: "invoiced", invoiceId: "i1", createdAt: "2026-11-01" }
const inv = { id: "i1", quotationId: "q2", status: "sent", totals: { grandTotal: 1000 } }
const pay = { id: "p1", invoiceId: "i1", type: "inflow", amount: 400 }
const data = { quotations: [q1, q2], invoices: [inv], payments: [pay], enquiries: [lead] }

describe("dealChain", () => {
  it("from a lead, follows the quotation that went furthest to its invoice and payments", () => {
    const c = dealChain({ lead }, data)
    expect(c.quote.id).toBe("q2")
    expect(c.invoice.id).toBe("i1")
    expect(c.paid).toBe(400)
    expect(c.balance).toBe(600)
    expect(c.invStatus).toBe("partial")
    expect(c.paymentCount).toBe(1)
  })
  it("from an invoice, walks back to its quotation and lead", () => {
    const c = dealChain({ invoice: inv }, data)
    expect(c.quote.id).toBe("q2")
    expect(c.lead.id).toBe("e1")
  })
  it("a lead with only a sent quotation has no invoice yet", () => {
    const c = dealChain({ lead }, { ...data, quotations: [q1], invoices: [] })
    expect(c.quote.id).toBe("q1")
    expect(c.invoice).toBeNull()
    expect(c.balance).toBe(0)
  })
  it("ignores a cancelled invoice when finding the live one", () => {
    const c = dealChain({ quote: { id: "q3", status: "accepted" } }, { invoices: [{ id: "i9", quotationId: "q3", status: "cancelled", totals: { grandTotal: 5 } }] })
    expect(c.invoice).toBeNull()
  })
})
