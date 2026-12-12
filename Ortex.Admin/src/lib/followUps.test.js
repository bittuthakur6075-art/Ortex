import { describe, it, expect } from "vitest"
import { buildFollowUps, summarize, nextDate, messages, QUIET_DAYS, STALE_DAYS } from "./followUps"
import { DAY } from "./salesWork"

const now = new Date("2026-12-12T11:00:00+05:30").getTime()
const iso = (t) => new Date(t).toISOString()
const cust = { name: "Ravi Kumar", company: "Kumar Gifts", phone: "9810012345", email: "ravi@example.com" }

describe("buildFollowUps", () => {
  it("an old new lead is an overdue first call", () => {
    const [x] = buildFollowUps({ enquiries: [{ id: "e1", status: "new", createdAt: iso(now - 3 * DAY), customer: cust, productInterest: "Lanyards" }], now })
    expect(x.kind).toBe("lead")
    expect(x.group).toBe("overdue")
    expect(x.action).toBe("First call")
    expect(x.href).toBe("/enquiries/e1")
    expect(x.message).toContain("Lanyards")
  })

  it("won and lost leads are not in the queue", () => {
    expect(buildFollowUps({ enquiries: [{ id: "a", status: "won", customer: cust }, { id: "b", status: "lost", customer: cust }], now })).toHaveLength(0)
  })

  it("a sent quotation three days old needs a decision; a draft needs sending", () => {
    const items = buildFollowUps({
      quotations: [
        { id: "q1", number: "QTN-1", status: "sent", sentAt: iso(now - 4 * DAY), customer: cust, totals: { grandTotal: 50000 } },
        { id: "q2", number: "QTN-2", status: "draft", createdAt: iso(now - DAY), customer: cust },
      ],
      now,
    })
    expect(items.map((x) => x.action).sort()).toEqual(["Ask for a decision", "Send the quotation"])
    expect(items.find((x) => x.record.id === "q1").amount).toBe(50000)
  })

  it("an invoice past due is a chase, with the days and balance in the message", () => {
    const inv = { id: "i1", number: "INV-1", status: "sent", dueDate: iso(now - 10 * DAY), customer: cust, totals: { grandTotal: 20000 } }
    const [x] = buildFollowUps({ invoices: [inv], payments: [{ type: "inflow", invoiceId: "i1", amount: 5000 }], now })
    expect(x.action).toBe("Chase the payment")
    expect(x.amount).toBe(15000)
    expect(x.message).toContain("₹15,000")
    expect(x.message).toContain("10 days")
  })

  it("an invoice far from due, a paid one and a draft stay out", () => {
    const base = { customer: cust, totals: { grandTotal: 1000 } }
    const items = buildFollowUps({
      invoices: [
        { ...base, id: "far", status: "sent", dueDate: iso(now + 20 * DAY) },
        { ...base, id: "paid", status: "sent", dueDate: iso(now - DAY) },
        { ...base, id: "draft", status: "draft", dueDate: iso(now - DAY) },
      ],
      payments: [{ type: "inflow", invoiceId: "paid", amount: 1000 }],
      now,
    })
    expect(items).toHaveLength(0)
  })

  it("thirty days overdue is a final reminder", () => {
    const [x] = buildFollowUps({ invoices: [{ id: "i", number: "INV-9", status: "sent", dueDate: iso(now - 35 * DAY), customer: cust, totals: { grandTotal: 9000 } }], now })
    expect(x.action).toBe("Final reminder for payment")
  })

  it("a customer quiet for 90 days is asked for a repeat order", () => {
    const customers = [{ id: "c1", ...cust }]
    const invoices = [{ id: "i", status: "paid", issueDate: iso(now - (QUIET_DAYS + 5) * DAY), customer: cust, totals: { grandTotal: 30000 } }]
    const [x] = buildFollowUps({ customers, invoices, payments: [{ type: "inflow", invoiceId: "i", amount: 30000 }], now })
    expect(x.kind).toBe("customer")
    expect(x.action).toBe("Ask for a repeat order")
    expect(x.href).toBe("/customers/c1")
  })

  it("a recent buyer, or one who already has an open lead, is left alone", () => {
    const customers = [{ id: "c1", ...cust }]
    const recent = [{ id: "i", status: "paid", issueDate: iso(now - 10 * DAY), customer: cust, totals: { grandTotal: 1 } }]
    expect(buildFollowUps({ customers, invoices: recent, payments: [{ type: "inflow", invoiceId: "i", amount: 1 }], now })).toHaveLength(0)
    const old = [{ id: "i", status: "paid", issueDate: iso(now - 200 * DAY), customer: cust, totals: { grandTotal: 1 } }]
    const items = buildFollowUps({ customers, invoices: old, payments: [{ type: "inflow", invoiceId: "i", amount: 1 }], enquiries: [{ id: "e", status: "contacted", customer: cust, createdAt: iso(now - DAY) }], now })
    expect(items.map((x) => x.kind)).toEqual(["lead"])
  })

  it("a person's own follow-up date wins and can push an item out of the week", () => {
    const e = { id: "e", status: "new", createdAt: iso(now - 5 * DAY), followUpAt: iso(now + 30 * DAY), customer: cust }
    expect(buildFollowUps({ enquiries: [e], now })).toHaveLength(0)
  })

  it("is ordered overdue, then today, then upcoming", () => {
    const items = buildFollowUps({
      enquiries: [
        { id: "later", status: "new", createdAt: iso(now), followUpAt: iso(now + 3 * DAY), customer: cust },
        { id: "old", status: "new", createdAt: iso(now - 4 * DAY), customer: cust },
        { id: "today", status: "new", createdAt: iso(now), followUpAt: iso(now + 60000), customer: cust },
      ],
      now,
    })
    expect(items.map((x) => x.record.id)).toEqual(["old", "today", "later"])
    expect(summarize(items)).toMatchObject({ all: 3, lead: 3, overdue: 1, today: 1 })
  })
})

describe("nextDate and messages", () => {
  it("moves to 10 am, never into the past", () => {
    const d = new Date(nextDate(3, now))
    expect(d.getHours()).toBe(10)
    expect(d.getTime()).toBeGreaterThan(now)
    expect(new Date(nextDate(0, now)).getTime()).toBeGreaterThan(now)
  })
  it("messages carry no dashes and use the first name", () => {
    for (const m of [messages.lead("Ravi Kumar", "keychains"), messages.quote("Ravi Kumar", "QTN-1", 100), messages.invoice("Ravi", "INV-1", 100, 2), messages.customer("Ravi Kumar")]) {
      expect(m).not.toMatch(/[–—]/)
      expect(m).toContain("Ravi")
    }
  })

  it("a follow-up overdue by over a month is gone cold and sorts last", () => {
    const items = buildFollowUps({
      enquiries: [
        { id: "cold", status: "new", createdAt: iso(now - (STALE_DAYS + 5) * DAY), customer: cust },
        { id: "recent", status: "new", createdAt: iso(now - 2 * DAY), customer: cust },
      ],
      now,
    })
    expect(items.map((x) => [x.record.id, x.group])).toEqual([["recent", "overdue"], ["cold", "stale"]])
    expect(summarize(items)).toMatchObject({ overdue: 1, stale: 1 })
  })

  it("inside a group a starred lead, then money owed, comes first", () => {
    const items = buildFollowUps({
      enquiries: [
        { id: "plain", status: "new", createdAt: iso(now - 9 * DAY), customer: cust },
        { id: "star", status: "new", starred: true, createdAt: iso(now - 2 * DAY), customer: cust },
      ],
      invoices: [{ id: "i1", number: "INV-1", status: "sent", dueDate: iso(now - 3 * DAY), customer: cust, totals: { grandTotal: 5000 } }],
      now,
    })
    expect(items.map((x) => x.record.id)).toEqual(["star", "i1", "plain"])
  })
})
