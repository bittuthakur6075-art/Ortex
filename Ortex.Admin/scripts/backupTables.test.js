import { describe, it, expect } from "vitest"
import { BACKUP_TABLES, readTable, unlistedTables } from "./backupTables.mjs"
import { COLLECTIONS } from "../src/data/domain/schema.js"

const table = (n) => Array.from({ length: n }, (_, i) => ({ id: i }))
const serve = (rows, cap = 1000) => async (from, to) => ({ rows: rows.slice(from, Math.min(to + 1, from + cap)), total: rows.length })

describe("readTable", () => {
  it("reads an empty table, one page, an exact page and many pages", async () => {
    for (const n of [0, 5, 1000, 2500]) expect(await readTable(serve(table(n)), ["id"])).toHaveLength(n)
  })

  it("reads everything when the server caps a page below what was asked", async () => {
    expect(await readTable(serve(table(950), 100), ["id"])).toHaveLength(950)
  })

  it("fails when rows are missing instead of returning part of a table", async () => {
    const short = async (from) => ({ rows: from ? [] : table(10), total: 25 })
    await expect(readTable(short, ["id"])).rejects.toThrow("read 10 different rows of 25")
  })

  it("fails when a row came back twice in place of another", async () => {
    const twice = async () => ({ rows: [{ id: 1 }, { id: 1 }], total: 2 })
    await expect(readTable(twice, ["id"])).rejects.toThrow("read 1 different rows of 2")
  })

  it("tries again after a one-off short read", async () => {
    let calls = 0
    const flaky = async (from) => (calls++ < 2 ? { rows: from ? [] : table(1), total: 2 } : { rows: table(2), total: 2 })
    expect(await readTable(flaky, ["id"])).toHaveLength(2)
  })

  it("passes on a refused read and refuses one with no count", async () => {
    await expect(readTable(async () => { throw new Error("permission denied") }, ["id"])).rejects.toThrow("permission denied")
    await expect(readTable(async () => ({ rows: [], total: null }), ["id"])).rejects.toThrow("no row count")
  })
})

describe("the table list", () => {
  it("holds every collection the console uses", () => {
    expect(COLLECTIONS.filter((name) => !(name in BACKUP_TABLES))).toEqual([])
  })

  it("finds a live table that is not listed, with its key, and ignores views", () => {
    const definitions = {
      payslips: {},
      staff_directory: {},
      new_table: { properties: { code: { description: "Note:\nThis is a Primary Key.<pk/>" }, name: {} } },
    }
    expect(unlistedTables({ definitions })).toEqual({ new_table: ["code"] })
    expect(() => unlistedTables({})).toThrow()
  })
})
