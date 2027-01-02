import { describe, expect, it } from "vitest"
import { customerStats, purchasedItems, whatsappNumber } from "./customerStats"

const now = Date.parse("2026-10-05T04:30:00Z")
const inv = (id, grandTotal, patch = {}) => ({ id, status: "sent", issueDate: "2026-09-20", dueDate: "2026-10-20", totals: { grandTotal }, ...patch })
const paid = (invoiceId, amount, type = "inflow") => ({ type, invoiceId, amount })

describe("customerStats", () => {
  it("adds up business, what is owed and what is late", () => {
    const s = customerStats([inv("a", 1000), inv("b", 500.5, { dueDate: "2026-10-01" })], [paid("a", 400), paid("b", 100)], now)
    expect(s).toMatchObject({ business: 1500.5, outstanding: 1000.5, overdue: 400.5, orders: 2, avgOrder: 750.25, status: "overdue" })
  })

  it("a cancelled invoice never counts, and a draft owes nothing", () => {
    const s = customerStats([inv("a", 1000, { status: "cancelled" }), inv("b", 200, { status: "draft", dueDate: "2026-09-01" })], [], now)
    expect(s).toMatchObject({ business: 200, outstanding: 0, overdue: 0, orders: 1, status: "active" })
  })

  it("money paid out is not money received, and a few paise left is settled", () => {
    expect(customerStats([inv("a", 100)], [paid("a", 100, "outflow")], now).outstanding).toBe(100)
    expect(customerStats([inv("a", 100, { dueDate: "2026-09-01" })], [paid("a", 99.6)], now)).toMatchObject({ outstanding: 0, status: "active" })
  })

  it("no orders is new, none for 90 days is dormant", () => {
    expect(customerStats([], [], now)).toMatchObject({ status: "new", avgOrder: 0, daysSinceOrder: null })
    expect(customerStats([inv("a", 100, { issueDate: "2026-06-01" })], [paid("a", 100)], now).status).toBe("dormant")
  })
})

describe("purchasedItems", () => {
  it("rolls one product up across documents, after its discount, biggest first", () => {
    const rows = purchasedItems([
      { lines: [{ productId: "p1", description: "Trophy", quantity: 10, rate: 100, discountPercent: 10 }, { description: "Custom box", quantity: 1, rate: 5000 }] },
      { lines: [{ productId: "p1", description: "Trophy (gold)", quantity: 5, rate: 100 }, { description: "custom BOX ", quantity: 1, rate: 1000 }] },
    ])
    expect(rows.map((r) => [r.label, r.quantity, r.value, r.times])).toEqual([["Custom box", 2, 6000, 2], ["Trophy", 15, 1400, 2]])
  })
})

describe("whatsappNumber", () => {
  it("adds 91 to a bare mobile only", () => {
    expect(whatsappNumber("98100 00001")).toBe("919810000001")
    expect(whatsappNumber("+91 98100-00001")).toBe("919810000001")
    expect(whatsappNumber("")).toBe("")
  })
})
