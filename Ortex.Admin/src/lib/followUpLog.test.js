import { describe, it, expect } from "vitest"
import { planLog, planQuoteLog, attemptsOf, suggestNext, suggestStage, touchSummary, lastTouch } from "./followUpLog"

const NOW = new Date("2026-12-12T09:00:00+05:30").getTime()
const lead = (o = {}) => ({ id: "e1", status: "new", activity: [], ...o })
const miss = (at) => ({ id: at, type: "call", outcome: "no_answer", at })

describe("attemptsOf", () => {
  it("counts misses since the last real contact", () => {
    expect(attemptsOf(lead())).toBe(0)
    expect(attemptsOf(lead({ activity: [miss("2026-12-09T10:00:00Z"), miss("2026-12-10T10:00:00Z")] }))).toBe(2)
    expect(attemptsOf(lead({ activity: [miss("2026-12-09T10:00:00Z"), { id: "s", type: "call", outcome: "spoke", at: "2026-12-10T10:00:00Z" }, miss("2026-12-11T10:00:00Z")] }))).toBe(1)
  })
  it("ignores plain notes", () => {
    expect(attemptsOf(lead({ activity: [miss("2026-12-09T10:00:00Z"), { id: "n", type: "note", at: "2026-12-10T10:00:00Z" }] }))).toBe(1)
  })
})

describe("suggestNext", () => {
  it("tries again tomorrow, then in two days, then moves to WhatsApp", () => {
    const first = suggestNext("no_answer", 0, NOW)
    expect(first.type).toBe("call")
    const second = suggestNext("no_answer", 1, NOW)
    const third = suggestNext("no_answer", 2, NOW)
    expect(third.type).toBe("whatsapp")
    expect(new Date(second.at) > new Date(first.at)).toBe(true)
  })
  it("proposes the quote for an interested lead and nothing for a closed one", () => {
    expect(suggestNext("interested", 0, NOW).note).toBe("Send quotation")
    expect(suggestNext("not_interested", 0, NOW).at).toBeNull()
    expect(suggestNext("won", 0, NOW).at).toBeNull()
  })
})

describe("suggestStage", () => {
  it("moves forward only", () => {
    expect(suggestStage("new", "spoke")).toBe("contacted")
    expect(suggestStage("quoted", "spoke")).toBe("quoted")
    expect(suggestStage("contacted", "interested")).toBe("qualified")
    expect(suggestStage("new", "no_answer")).toBe("new")
    expect(suggestStage("quoted", "won")).toBe("won")
    expect(suggestStage("contacted", "wrong_number")).toBe("lost")
  })
})

describe("planLog", () => {
  it("logs the call, moves the stage and sets the next follow-up", () => {
    const next = "2026-12-13T04:30:00.000Z"
    const { patch, entry } = planLog(lead(), { type: "call", outcome: "spoke", note: "Wants 500 trophies", nextAt: next, nextType: "call", by: "Asha", now: NOW })
    expect(entry).toMatchObject({ type: "call", outcome: "spoke", text: "Wants 500 trophies", by: "Asha", nextAt: next })
    expect(patch.status).toBe("contacted")
    expect(patch.statusAt.contacted).toBeTruthy()
    expect(patch.followUpAt).toBe(next)
    expect(patch.nextStep).toBe("Call back")
    expect(patch.activity).toHaveLength(1)
  })
  it("keeps earlier activity and uses the outcome as text when no note", () => {
    const { patch, entry } = planLog(lead({ activity: [{ id: "a", type: "note", text: "hi", at: "x" }] }), { type: "whatsapp", outcome: "sent", nextAt: "2026-12-14T04:30:00.000Z", nextType: "call", now: NOW })
    expect(patch.activity).toHaveLength(2)
    expect(entry.text).toBe("Sent details")
  })
  it("keeps how long it took and who was spoken to, only when given", () => {
    const e = { status: "new", activity: [] }
    const plain = planLog(e, { type: "call", outcome: "spoke", nextAt: "2026-12-20T10:00:00.000Z" }).entry
    expect(plain.duration).toBeUndefined()
    expect(plain.spokeWith).toBeUndefined()
    const full = planLog(e, { type: "call", outcome: "spoke", duration: "5-15 min", spokeWith: "  Ramesh, owner ", nextAt: "2026-12-20T10:00:00.000Z" }).entry
    expect(full.duration).toBe("5-15 min")
    expect(full.spokeWith).toBe("Ramesh, owner")
  })

  it("a custom next step wins over the type's wording", () => {
    const { patch } = planLog(lead(), { type: "call", outcome: "interested", nextAt: "2026-12-13T04:30:00.000Z", nextType: "call", nextNote: "Send quotation", now: NOW })
    expect(patch.nextStep).toBe("Send quotation")
  })
  it("closing as lost clears the follow-up and keeps the reason", () => {
    const { patch, entry } = planLog(lead({ followUpAt: "2026-12-20T00:00:00Z", nextStep: "Call back" }), { type: "call", outcome: "wrong_number", nextAt: "2026-12-13T04:30:00.000Z", now: NOW })
    expect(patch.status).toBe("lost")
    expect(patch.lostReason).toBe("Wrong number")
    expect(patch.followUpAt).toBeNull()
    expect(patch.nextStep).toBe("")
    expect(entry.nextAt).toBeUndefined()
  })
  it("an explicit stage overrides the suggestion", () => {
    const { patch } = planLog(lead({ status: "contacted" }), { type: "call", outcome: "spoke", stage: "quoted", nextAt: "2026-12-15T04:30:00.000Z", now: NOW })
    expect(patch.status).toBe("quoted")
  })
  it("does not touch the stage when it does not change", () => {
    const { patch } = planLog(lead({ status: "quoted" }), { type: "call", outcome: "no_answer", nextAt: "2026-12-13T04:30:00.000Z", now: NOW })
    expect(patch.status).toBeUndefined()
  })
})

describe("touchSummary", () => {
  it("is empty for an untouched lead, plain for one touch, counts repeats", () => {
    expect(touchSummary(lead(), NOW)).toBe("")
    expect(touchSummary(lead({ activity: [{ id: "1", type: "call", outcome: "spoke", at: new Date(NOW - 86400000).toISOString() }] }), NOW)).toBe("Call, spoke, discussed · yesterday")
    const e = lead({ activity: [miss(new Date(NOW - 3 * 86400000).toISOString()), miss(new Date(NOW - 86400000).toISOString())] })
    expect(touchSummary(e, NOW)).toBe("2 tries, no contact · last yesterday")
    expect(lastTouch(e).at).toBe(new Date(NOW - 86400000).toISOString())
  })
})

describe("planQuoteLog", () => {
  const quote = (o = {}) => ({ id: "q1", status: "sent", activity: [], ...o })
  const base = { type: "call", by: "Asha", now: NOW }

  it("logs the touch and sets the next follow-up without changing the status", () => {
    const next = "2026-12-15T04:30:00.000Z"
    const { patch, entry } = planQuoteLog(quote(), { ...base, outcome: "needs_time", note: "Waiting on the boss", nextAt: next, nextType: "call" })
    expect(patch.status).toBeUndefined()
    expect(patch.followUpAt).toBe(next)
    expect(patch.nextStep).toBe("Call back")
    expect(patch.activity).toEqual([entry])
    expect(entry).toMatchObject({ type: "call", outcome: "needs_time", text: "Waiting on the boss", by: "Asha", nextAt: next })
  })

  it("order confirmed accepts the quotation and clears the follow-up", () => {
    const { patch, entry } = planQuoteLog(quote({ followUpAt: "2026-12-14T04:30:00.000Z" }), { ...base, outcome: "won", nextAt: "2026-12-20T04:30:00.000Z" })
    expect(patch.status).toBe("accepted")
    expect(patch.statusAt.accepted).toBeTruthy()
    expect(patch.followUpAt).toBeNull()
    expect(entry.nextAt).toBeUndefined()
  })

  it("not interested rejects it with the reason", () => {
    const { patch } = planQuoteLog(quote(), { ...base, outcome: "not_interested" })
    expect(patch.status).toBe("rejected")
    expect(patch.lostReason).toBe("Not interested")
    expect(patch.followUpAt).toBeNull()
  })

  it("keeps earlier activity", () => {
    const old = { id: "x", type: "call", outcome: "spoke", at: "2026-12-10T10:00:00Z" }
    const { patch } = planQuoteLog(quote({ activity: [old] }), { ...base, outcome: "sent", nextAt: "2026-12-15T04:30:00.000Z" })
    expect(patch.activity).toHaveLength(2)
    expect(patch.activity[0]).toBe(old)
  })
})
