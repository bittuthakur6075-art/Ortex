import { describe, it, expect, beforeEach, vi } from "vitest"
import { syncList, mergeRows, dropFromList, cachedList, forgetLists } from "./listCache"

const row = (id, createdAt, updatedAt = createdAt, extra = {}) => ({ id, createdAt, updatedAt, ...extra })

function fakeStore(rows) {
  const db = new Map(rows.map((r) => [r.id, r]))
  return {
    db,
    list: vi.fn(async () => [...db.values()].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))),
    listSince: vi.fn(async (_n, since) => [...db.values()].filter((r) => r.updatedAt >= since)),
    count: vi.fn(async () => db.size),
  }
}

beforeEach(() => forgetLists())

describe("syncList", () => {
  it("loads in full the first time, then only what changed", async () => {
    const s = fakeStore([row("a", "2026-12-01T10:00:00Z"), row("b", "2026-12-02T10:00:00Z")])
    expect((await syncList(s, "enquiries")).map((r) => r.id)).toEqual(["b", "a"])
    expect(s.list).toHaveBeenCalledTimes(1)

    s.db.set("a", row("a", "2026-12-01T10:00:00Z", "2026-12-15T09:00:00Z", { status: "won" }))
    s.db.set("c", row("c", "2026-12-15T09:00:00Z"))
    const rows = await syncList(s, "enquiries")
    expect(s.list).toHaveBeenCalledTimes(1)
    expect(s.listSince).toHaveBeenCalledTimes(1)
    expect(rows.map((r) => r.id)).toEqual(["c", "b", "a"])
    expect(rows.find((r) => r.id === "a").status).toBe("won")
  })

  it("asks from two minutes before the newest change held", async () => {
    const s = fakeStore([row("a", "2026-12-15T10:00:00.000Z")])
    await syncList(s, "enquiries")
    await syncList(s, "enquiries")
    expect(s.listSince.mock.calls[0][1]).toBe("2026-12-15T09:58:00.000Z")
  })

  it("loads in full when the row count disagrees (a delete it never heard of)", async () => {
    const s = fakeStore([row("a", "2026-12-01T10:00:00Z"), row("b", "2026-12-02T10:00:00Z")])
    await syncList(s, "enquiries")
    s.db.delete("a")
    expect((await syncList(s, "enquiries")).map((r) => r.id)).toEqual(["b"])
    expect(s.list).toHaveBeenCalledTimes(2)
    // and goes back to deltas afterwards
    await syncList(s, "enquiries")
    expect(s.list).toHaveBeenCalledTimes(2)
  })

  it("loads in full after ten minutes", async () => {
    const s = fakeStore([row("a", "2026-12-01T10:00:00Z")])
    await syncList(s, "enquiries")
    await syncList(s, "enquiries", Date.now() + 11 * 60 * 1000)
    expect(s.list).toHaveBeenCalledTimes(2)
  })

  it("falls back to full loads for good when a delta read fails", async () => {
    const s = fakeStore([row("a", "2026-12-01T10:00:00Z")])
    s.listSince.mockRejectedValue(new Error("column updated_at does not exist"))
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    await syncList(s, "enquiries")
    await syncList(s, "enquiries")
    await syncList(s, "enquiries")
    expect(s.listSince).toHaveBeenCalledTimes(1)
    expect(s.list).toHaveBeenCalledTimes(3)
    warn.mockRestore()
  })

  it("always loads in full a table not checked for its updated_at stamp", async () => {
    const s = fakeStore([row("a", "2026-12-01T10:00:00Z")])
    await syncList(s, "ai_usage")
    await syncList(s, "ai_usage")
    expect(s.list).toHaveBeenCalledTimes(2)
    expect(s.listSince).not.toHaveBeenCalled()
  })

  it("always loads in full from a store without listSince (the demo store)", async () => {
    const s = fakeStore([row("a", "2026-12-01T10:00:00Z")])
    delete s.listSince
    await syncList(s, "enquiries")
    await syncList(s, "enquiries")
    expect(s.list).toHaveBeenCalledTimes(2)
  })
})

describe("mergeRows and dropFromList", () => {
  it("keeps the full load's order: newest created first, then id", () => {
    const rows = [row("b", "2026-12-02"), row("a", "2026-12-01")]
    expect(mergeRows(rows, [row("c", "2026-12-02"), row("a", "2026-12-01", "x", { n: 1 })]).map((r) => r.id)).toEqual(["b", "c", "a"])
    expect(mergeRows(rows, [])).toBe(rows)
  })

  it("drops a deleted row from the kept list", async () => {
    const s = fakeStore([row("a", "2026-12-01T10:00:00Z"), row("b", "2026-12-02T10:00:00Z")])
    await syncList(s, "enquiries")
    dropFromList("enquiries", "a")
    expect(cachedList("enquiries").rows.map((r) => r.id)).toEqual(["b"])
    dropFromList("nothing", "a")
  })
})
