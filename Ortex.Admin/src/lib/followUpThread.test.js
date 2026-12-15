import { describe, expect, it } from "vitest"
import { followUpThread, leadForQuote, linkQuotes, withThreadStep } from "./followUpThread"

const NOW = new Date("2026-12-15T09:00:00+05:30").getTime()
const iso = (h) => new Date(NOW + h * 3600000).toISOString()

const lead = (over = {}) => ({ id: "L1", status: "contacted", companyId: "ortex", customer: { name: "Asha", phone: "+91 98100 00001", email: "asha@x.in" }, createdAt: iso(-200), updatedAt: iso(-100), activity: [], ...over })
const quote = (over = {}) => ({ id: "Q1", number: "QTN-0042", status: "sent", companyId: "ortex", customer: { name: "Asha", phone: "9810000001" }, sentAt: iso(-48), createdAt: iso(-50), updatedAt: iso(-48), activity: [], ...over })
const touch = (h, extra = {}) => ({ id: `t${h}`, type: "call", outcome: "spoke", text: "Spoke", at: iso(h), ...extra })

describe("leadForQuote", () => {
  it("uses the lead the quotation was made from", () => {
    const other = lead({ id: "L2" })
    expect(leadForQuote(quote({ enquiryId: "L2" }), [lead(), other]).id).toBe("L2")
  })
  it("matches the same customer by phone when no lead is recorded", () => {
    expect(leadForQuote(quote(), [lead()]).id).toBe("L1")
  })
  it("never links across companies", () => {
    expect(leadForQuote(quote({ companyId: "aman" }), [lead()])).toBeNull()
  })
  it("prefers an open lead, then the newest", () => {
    const won = lead({ id: "old", status: "won", createdAt: iso(-10) })
    const open = lead({ id: "open", createdAt: iso(-500) })
    const newer = lead({ id: "newer", createdAt: iso(-20) })
    expect(leadForQuote(quote(), [won, open]).id).toBe("open")
    expect(leadForQuote(quote(), [won, open, newer]).id).toBe("newer")
  })
  it("falls back to the customer when the recorded lead was deleted", () => {
    expect(leadForQuote(quote({ enquiryId: "gone" }), [lead()]).id).toBe("L1")
  })
})

describe("linkQuotes", () => {
  it("gives each quotation one lead and each lead its quotations", () => {
    const l1 = lead()
    const l2 = lead({ id: "L2", customer: { phone: "9810000002" } })
    const q1 = quote()
    const q2 = quote({ id: "Q2", customer: { email: "ASHA@x.in " } })
    const q3 = quote({ id: "Q3", customer: { phone: "9810000002" } })
    const q4 = quote({ id: "Q4", customer: { phone: "9999999999" } })
    const { leadOf, quotesOf } = linkQuotes([l1, l2], [q1, q2, q3, q4])
    expect(leadOf.get("Q1").id).toBe("L1")
    expect(leadOf.get("Q2").id).toBe("L1")
    expect(leadOf.get("Q3").id).toBe("L2")
    expect(leadOf.has("Q4")).toBe(false)
    expect(quotesOf.get("L1").map((q) => q.id)).toEqual(["Q1", "Q2"])
  })
})

describe("followUpThread", () => {
  it("merges the history of the lead and its quotations, oldest first, tagged", () => {
    const t = followUpThread({ lead: lead({ activity: [touch(-30), { id: "n", type: "note", text: "x", at: iso(-29) }] }), quotes: [quote({ activity: [touch(-5)] })] }, NOW)
    expect(t.touches.map((x) => [x.source, x.sourceLabel])).toEqual([["lead", "Lead"], ["quote", "QTN-0042"]])
  })

  it("the follow-up planned last wins, wherever it was logged", () => {
    const l = lead({ followUpAt: iso(-2), activity: [touch(-30, { nextAt: iso(-2) })] })
    const q = quote({ followUpAt: iso(48), activity: [touch(-1, { nextAt: iso(48) })], nextStep: "Ask for a decision" })
    const t = followUpThread({ lead: l, quotes: [q] }, NOW)
    expect(t.next).toMatchObject({ source: "quote", label: "Ask for a decision", at: new Date(iso(48)).getTime() })
  })

  it("a Snooze (no log entry) counts from when it was saved", () => {
    const l = lead({ followUpAt: iso(24), updatedAt: iso(0), nextStep: "" })
    const q = quote({ followUpAt: iso(2), activity: [touch(-10, { nextAt: iso(2) })] })
    expect(followUpThread({ lead: l, quotes: [q] }, NOW).next.source).toBe("lead")
  })

  it("with no date set, chasing the open quotation is the next step", () => {
    const t = followUpThread({ lead: lead(), quotes: [quote()] }, NOW)
    expect(t.next.source).toBe("quote")
    expect(t.next.label).toBe("Ask for a decision")
    expect(t.next.at).toBe(new Date(iso(-48)).getTime() + 3 * 86400000)
  })

  it("a closed quotation leaves the lead its own step", () => {
    const t = followUpThread({ lead: lead(), quotes: [quote({ status: "rejected", followUpAt: iso(5) })] }, NOW)
    expect(t.next.source).toBe("lead")
    expect(t.records.map((r) => r.source)).toEqual(["lead"])
  })

  it("nothing open, nothing next", () => {
    expect(followUpThread({ lead: lead({ status: "won" }), quotes: [quote({ status: "invoiced" })] }, NOW).next).toBeNull()
  })
})

describe("withThreadStep", () => {
  it("lays the thread's next follow-up over the lead's own step", () => {
    const step = { label: "Send quotation", due: NOW + 3600000, overdue: false, today: true }
    expect(withThreadStep(step, { at: NOW - 3600000, label: "Ask for a decision" }, NOW)).toMatchObject({ label: "Ask for a decision", overdue: true, today: false })
    expect(withThreadStep(step, null, NOW)).toBe(step)
    expect(withThreadStep(null, { at: NOW, label: "x" }, NOW)).toBeNull()
  })
})

describe("followUpThread: the latest decision wins", () => {
  it("a quotation sent after the lead's date replaces that date", () => {
    // Lead set "call on the 13th" three days ago; the quote went out yesterday.
    const l = lead({ followUpAt: iso(-48), followUpSetAt: iso(-72), nextStep: "Send quotation" })
    const q = quote({ sentAt: iso(-24), createdAt: iso(-26), updatedAt: iso(-24) })
    const t = followUpThread({ lead: l, quotes: [q] }, NOW)
    expect(t.next.source).toBe("quote")
    expect(t.next.label).toBe("Ask for a decision")
    expect(t.next.at).toBe(new Date(iso(-24)).getTime() + 3 * 86400000)
  })
  it("a date set after the send still wins", () => {
    const l = lead({ followUpAt: iso(30), followUpSetAt: iso(-2) })
    const q = quote({ sentAt: iso(-24) })
    expect(followUpThread({ lead: l, quotes: [q] }, NOW).next.source).toBe("lead")
  })
  it("reads followUpSetAt before updatedAt", () => {
    // Saved since (an HSN fix), but the date itself was chosen long before the send.
    const l = lead({ followUpAt: iso(-10), followUpSetAt: iso(-90), updatedAt: iso(-1) })
    const q = quote({ sentAt: iso(-24) })
    expect(followUpThread({ lead: l, quotes: [q] }, NOW).next.source).toBe("quote")
  })
})
