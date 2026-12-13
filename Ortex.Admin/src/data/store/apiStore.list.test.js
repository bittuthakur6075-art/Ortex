import { describe, expect, it, vi, beforeEach } from "vitest"

// A fake table of N rows behind the PostgREST builder apiStore.list() uses.
let TABLE = []
let calls = []
vi.mock("./supabaseClient", () => ({
  supabase: {
    from: () => {
      let range = [0, 0]
      let wantCount = false
      const q = {
        select: (_c, opts) => ((wantCount = !!opts?.count), q),
        order: () => q,
        range: (a, b) => {
          range = [a, b]
          calls.push([a, b])
          return q
        },
        then: (res) => res({ data: TABLE.slice(range[0], range[1] + 1), count: wantCount ? TABLE.length : null, error: null }),
      }
      return q
    },
  },
  hasSupabase: true,
}))

const { apiStore } = await import("./apiStore")
const rows = (n) => Array.from({ length: n }, (_, i) => ({ id: `r${i}`, doc: { n: i }, created_at: "2026-01-01" }))

describe("apiStore.list paging", () => {
  beforeEach(() => {
    calls = []
  })

  it("one request for a small table", async () => {
    TABLE = rows(40)
    expect(await apiStore.list("x")).toHaveLength(40)
    expect(calls).toEqual([[0, 999]])
  })

  it("an exactly full first page needs no second request", async () => {
    TABLE = rows(1000)
    expect(await apiStore.list("x")).toHaveLength(1000)
    expect(calls).toHaveLength(1)
  })

  it("reads every other page at once and keeps the order", async () => {
    TABLE = rows(2503)
    const out = await apiStore.list("x")
    expect(out).toHaveLength(2503)
    expect(out.map((r) => r.id)).toEqual(TABLE.map((r) => r.id))
    expect(calls).toEqual([[0, 999], [1000, 1999], [2000, 2502]])
  })

  it("stops at the limit", async () => {
    TABLE = rows(2503)
    const out = await apiStore.list("x", { limit: 1500 })
    expect(out).toHaveLength(1500)
    expect(calls).toEqual([[0, 999], [1000, 1499]])
  })
})
