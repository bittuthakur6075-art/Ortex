import { describe, it, expect, vi, beforeEach } from "vitest"

// The node test environment has no localStorage: a Map stands in.
const store = new Map()
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear(),
}

// A lazy query builder like postgrest-js: nothing is sent until it is awaited.
const sent = []
let table = []
function builder() {
  const q = { count: false, from: 0, to: 0 }
  const b = {
    select: (_c, o) => ((q.count = !!o?.count), b),
    order: () => b,
    range: (from, to) => ((q.from = from), (q.to = to), b),
    then: (ok, bad) => {
      sent.push({ from: q.from, firstDone: firstDone })
      const data = table.slice(q.from, q.to + 1)
      const res = { data, error: null, count: q.count ? table.length : null }
      const p = new Promise((r) => setTimeout(() => r(res), q.from === 0 ? 20 : 5))
      if (q.from === 0) p.then(() => (firstDone = true))
      return p.then(ok, bad)
    },
  }
  return b
}
let firstDone = false
vi.mock("./supabaseClient", () => ({ supabase: { from: () => builder(), channel: () => ({ on: () => ({ subscribe: () => ({}) }) }) }, hasSupabase: true }))

const { apiStore } = await import("./apiStore")
const rows = (n) => Array.from({ length: n }, (_, i) => ({ id: `r${String(i).padStart(5, "0")}`, doc: {}, created_at: "2026-12-01", updated_at: "2026-12-01" }))

beforeEach(() => {
  sent.length = 0
  firstDone = false
  localStorage.clear()
})

describe("apiStore.list", () => {
  it("asks for every page at once when it remembers the table's size", async () => {
    table = rows(2077)
    expect((await apiStore.list("enquiries")).length).toBe(2077) // first visit: count learnt
    sent.length = 0
    firstDone = false
    expect((await apiStore.list("enquiries")).length).toBe(2077)
    const later = sent.filter((s) => s.from > 0)
    expect(later.map((s) => s.from).sort()).toEqual([1000, 2000])
    expect(later.every((s) => !s.firstDone)).toBe(true) // sent before page one came back
  })

  it("still fetches pages the remembered size missed", async () => {
    table = rows(1500)
    await apiStore.list("customers")
    table = rows(3100)
    expect((await apiStore.list("customers")).length).toBe(3100)
  })

  it("never remembers a size for a bounded read", async () => {
    table = rows(1500)
    await apiStore.list("audit", { limit: 500 })
    expect(localStorage.getItem("ortex.rows.audit")).toBeNull()
  })
})
