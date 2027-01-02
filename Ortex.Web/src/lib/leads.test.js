// An enquiry must never be lost for a reason that can pass, and never repeat
// one that can't. The database is faked: these never write a live lead.

import { beforeEach, describe, expect, it, vi } from "vitest"

const box = () => {
  const map = new Map()
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v), removeItem: (k) => void map.delete(k) }
}
let answer
const sent = []
vi.mock("./supabaseClient", () => ({
  hasSupabase: true,
  supabase: { from: () => ({ insert: ({ doc }) => ({ abortSignal: async () => (sent.push(doc), { error: answer }) }) }) },
}))
vi.mock("./tracker", () => ({ trackActivity: async () => {}, getTrackingIds: () => ({}) }))

const { flushOutbox, newReference, submitEnquiry } = await import("./leads")
const lead = { source: "Website contact form", customer: { name: "Asha Rao", phone: "9811223344" }, message: "50 trophies" }
const waiting = () => JSON.parse(localStorage.getItem("ortex_pending_enquiries") || "[]")

beforeEach(() => {
  globalThis.localStorage = box()
  globalThis.sessionStorage = box()
  sent.length = 0
  answer = null
})

describe("submitEnquiry", () => {
  it("a saved enquiry has a reference and leaves nothing waiting", async () => {
    const r = await submitEnquiry(lead)
    expect(r).toMatchObject({ ok: true })
    expect(r.reference).toMatch(/^ORT-[0-9A-Z]{11}$/)
    expect(waiting()).toEqual([])
  })

  it("a failure that can pass waits here and is sent later, once", async () => {
    answer = { code: "P0429", message: "Too many" }
    const r = await submitEnquiry(lead)
    expect(r).toMatchObject({ queued: true })
    expect(waiting().map((d) => d.reference)).toEqual([r.reference])
    answer = null
    sent.length = 0
    await Promise.all([flushOutbox(), flushOutbox()])
    expect(sent.map((d) => d.reference)).toEqual([r.reference])
    expect(waiting()).toEqual([])
  })

  it("a refusal for good is reported, not queued for ever", async () => {
    answer = { code: "23514", message: "too long" }
    expect(await submitEnquiry(lead)).toMatchObject({ failed: true })
    expect(waiting()).toEqual([])
  })

  it("an insert that had landed already counts as saved", async () => {
    answer = { code: "23505", message: "duplicate" }
    expect(await submitEnquiry(lead)).toMatchObject({ ok: true })
  })
})

describe("newReference", () => {
  it("never uses a letter that is misheard", () => {
    for (let i = 0; i < 200; i++) expect(newReference().slice(4)).not.toMatch(/[ILOU]/)
  })
})
