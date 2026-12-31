import { beforeEach, describe, expect, it, vi } from "vitest"

// One row behind the builder apiStore.update() uses. `meanwhile` runs between its
// read and its write, as a colleague's save would.
let row, meanwhile, refuse
vi.mock("./supabaseClient", () => ({
  hasSupabase: true,
  supabase: {
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: row && structuredClone(row), error: null }) }) }),
      update: ({ doc }) => {
        const where = {}
        const q = {
          eq: (k, v) => ((where[k] = v), q),
          select: async () => {
            meanwhile?.()
            meanwhile = null
            if (refuse || !row || where.updated_at !== row.updated_at) return { data: [], error: null }
            row = { ...row, doc, updated_at: `${row.updated_at}+` }
            return { data: [row], error: null }
          },
        }
        return q
      },
    }),
  },
}))
const { apiStore } = await import("./apiStore")
const colleague = (change) => () => (row = { ...row, doc: { ...row.doc, ...change }, updated_at: "t2" })

beforeEach(() => {
  row = { id: "1", doc: { a: 1, b: 1, activity: ["x"] }, updated_at: "t1" }
  meanwhile = null
  refuse = false
})

describe("apiStore.update", () => {
  it("keeps a colleague's change to another field", async () => {
    meanwhile = colleague({ b: 2 })
    expect(await apiStore.update("x", "1", { a: 5 })).toMatchObject({ a: 5, b: 2 })
  })

  it("a patch function builds on the record as it is now", async () => {
    meanwhile = colleague({ activity: ["x", "theirs"] })
    expect((await apiStore.update("x", "1", (now) => ({ activity: [...now.activity, "mine"] }))).activity).toEqual(["x", "theirs", "mine"])
  })

  it("says so when a crowd keeps getting in first, instead of calling it refused", async () => {
    let n = 0
    const again = () => {
      row = { ...row, updated_at: `c${++n}` }
      queueMicrotask(() => (meanwhile = again))
    }
    meanwhile = again
    await expect(apiStore.update("x", "1", { a: 5 })).rejects.toThrow(/press Save again/)
    expect(row.doc.a).toBe(1)
  })

  it("a refused write and a deleted record both fail, never a quiet success", async () => {
    refuse = true
    await expect(apiStore.update("x", "1", { a: 5 })).rejects.toMatchObject({ code: "PGRST116" })
    row = null
    await expect(apiStore.update("x", "1", { a: 5 })).rejects.toMatchObject({ code: "PGRST116" })
  })
})
