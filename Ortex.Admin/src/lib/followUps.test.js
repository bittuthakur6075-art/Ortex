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

  it("a lead and its open quotation are ONE row, due when the latest plan says", () => {
    const lead = { id: "e1", status: "contacted", createdAt: iso(now - 9 * DAY), updatedAt: iso(now - 5 * DAY), customer: cust, followUpAt: iso(now - 2 * DAY), activity: [{ id: "a", type: "call", outcome: "spoke", at: iso(now - 5 * DAY), nextAt: iso(now - 2 * DAY) }] }
    const quote = { id: "q1", number: "QTN-1", status: "sent", sentAt: iso(now - 4 * DAY), customer: { phone: "+91 98100 12345" }, followUpAt: iso(now + 2 * DAY), nextStep: "Ask for the PO", activity: [{ id: "b", type: "whatsapp", outcome: "replied", at: iso(now - DAY), nextAt: iso(now + 2 * DAY) }] }
    const items = buildFollowUps({ enquiries: [lead], quotations: [quote], now })
    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({ kind: "quote", leadId: "e1", action: "Ask for the PO", group: "upcoming" })
    expect(items[0].touch).toContain("WhatsApp")
  })

  it("an accepted quote to bill and a draft to send keep their own rows", () => {
    const lead = { id: "e1", status: "quoted", createdAt: iso(now - 9 * DAY), customer: cust, followUpAt: iso(now + 20 * DAY) }
    const items = buildFollowUps({
      enquiries: [lead],
      quotations: [
        { id: "qa", number: "QTN-A", status: "accepted", customer: cust },
        { id: "qd", number: "QTN-D", status: "draft", createdAt: iso(now - DAY), customer: cust },
      ],
      now,
    })
    expect(items.map((x) => x.action).sort()).toEqual(["Convert to invoice", "Send the quotation"])
    expect(items.every((x) => x.kind === "quote")).toBe(true)
  })

  it("two sent quotations for one customer are one chase, with both amounts", () => {
    const lead = { id: "e1", status: "quoted", createdAt: iso(now - 9 * DAY), customer: cust }
    const items = buildFollowUps({
      enquiries: [lead],
      quotations: [
        { id: "q1", number: "QTN-1", status: "sent", sentAt: iso(now - 5 * DAY), createdAt: iso(now - 5 * DAY), customer: cust, totals: { grandTotal: 1000 } },
        { id: "q2", number: "QTN-2", status: "sent", sentAt: iso(now - 4 * DAY), createdAt: iso(now - 4 * DAY), customer: cust, totals: { grandTotal: 2000 } },
      ],
      now,
    })
    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({ action: "Ask for a decision", amount: 3000 })
    expect(items[0].detail).toContain("and 1 more")
  })

  it("once the quotation is closed, the lead is back on its own", () => {
    const lead = { id: "e1", status: "contacted", createdAt: iso(now - 9 * DAY), customer: cust }
    const items = buildFollowUps({ enquiries: [lead], quotations: [{ id: "q1", status: "rejected", customer: cust }], now })
    expect(items.map((x) => x.kind)).toEqual(["lead"])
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

describe("buildFollowUps: fixes", () => {
  const DAYMS = 86400000
  const lead = { id: "L9", status: "quoted", customer: cust, createdAt: iso(now - 40 * DAYMS), updatedAt: iso(now - 20 * DAYMS), owner: "Sone Lal" }
  it("a lead whose quotation lapsed asks for a fresh price", () => {
    const q = { id: "Q9", number: "QTN-9", status: "sent", customer: cust, sentAt: iso(now - 30 * DAYMS), validUntil: iso(now - 10 * DAYMS), createdAt: iso(now - 30 * DAYMS) }
    const row = buildFollowUps({ enquiries: [lead], quotations: [q], now }).find((x) => x.kind === "lead")
    expect(row.action).toBe("Quotation lapsed, extend or revise it")
  })
  it("a merged row's WhatsApp carries the named quotation's own amount, and a quote with no lead is owned by its seller", () => {
    const q1 = { id: "Q1", number: "QTN-1", status: "sent", customer: cust, sentAt: iso(now - 5 * DAYMS), createdAt: iso(now - 5 * DAYMS), totals: { grandTotal: 1000 } }
    const q2 = { id: "Q2", number: "QTN-2", status: "sent", customer: cust, sentAt: iso(now - 4 * DAYMS), createdAt: iso(now - 4 * DAYMS), totals: { grandTotal: 2000 } }
    const row = buildFollowUps({ enquiries: [lead], quotations: [q1, q2], now }).find((x) => x.kind === "quote")
    expect(row.amount).toBe(3000)
    expect(row.message).toContain(`${row.record.number} of ₹${row.record.totals.grandTotal.toLocaleString("en-IN")}`)
    const solo = buildFollowUps({ quotations: [{ ...q1, sellerName: "Meena" }], now }).find((x) => x.kind === "quote")
    expect(solo.owner).toBe("Meena")
  })
  it("the calendar range looks past this week", () => {
    const later = { ...lead, status: "contacted", followUpAt: iso(now + 20 * DAYMS) }
    expect(buildFollowUps({ enquiries: [later], now }).length).toBe(0)
    expect(buildFollowUps({ enquiries: [later], now, horizonDays: Infinity }).length).toBe(1)
  })
  it("an accepted quotation is due from its acceptance and can be snoozed", () => {
    const acc = { id: "QA", number: "QTN-A", status: "accepted", customer: cust, createdAt: iso(now - 9 * DAYMS), statusAt: { accepted: iso(now - 3 * DAYMS) } }
    expect(buildFollowUps({ quotations: [acc], now })[0].group).toBe("overdue")
    expect(buildFollowUps({ quotations: [{ ...acc, followUpAt: iso(now + 2 * DAYMS) }], now })[0].group).toBe("upcoming")
  })
})

describe("money owed", () => {
  it("stays in the queue however late it is, while an old lead goes cold", () => {
    const now = new Date(2026, 11, 31, 12).getTime()
    const old = new Date(now - 60 * 86400000).toISOString()
    const items = buildFollowUps({ now, invoices: [{ id: "i", number: "INV-1", status: "sent", dueDate: old, customer: { name: "A" }, totals: { grandTotal: 500 } }], enquiries: [{ id: "e", status: "new", createdAt: old, customer: { name: "B" } }] })
    expect(items.map((x) => [x.kind, x.group])).toEqual([["invoice", "overdue"], ["lead", "stale"]])
  })
})
