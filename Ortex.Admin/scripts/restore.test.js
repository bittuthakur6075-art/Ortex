import { mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { newestBackup, restore } from "./restore.mjs"

// A database that answers the questions restore() asks before it writes anything.
const fake = ({ tables = ["invoices", "customers"], rows = 0 } = {}) => {
  const sql = []
  return { sql, query: async (s) => (sql.push(s), s.includes("pg_tables") ? { rows: tables.map((tablename) => ({ tablename })) } : { rows: [{ n: rows }] }) }
}
const wrote = (db) => db.sql.some((s) => /^(begin|insert|delete)/i.test(s))

describe("restore refuses, and writes nothing", () => {
  it("into a database that already has records", async () => {
    const db = fake({ rows: 3 })
    await expect(restore(db.query, { tables: { invoices: [] } })).rejects.toThrow(/already has invoices/)
    expect(wrote(db)).toBe(false)
  })
  it("from an incomplete or empty backup", async () => {
    const db = fake()
    await expect(restore(db.query, { failed: ["payments"], tables: { invoices: [] } })).rejects.toThrow(/incomplete/)
    await expect(restore(db.query, {})).rejects.toThrow(/no tables/)
    expect(wrote(db)).toBe(false)
  })
  it("when saved rows have no table to go to", async () => {
    const db = fake()
    await expect(restore(db.query, { tables: { payslips: [{ id: 1 }] } })).rejects.toThrow(/no table for: payslips/)
    expect(wrote(db)).toBe(false)
  })
})

it("picks the newest complete backup, never an incomplete one", () => {
  const dir = mkdtempSync(join(tmpdir(), "bk-"))
  for (const f of ["ortex-2026-12-01-10-00-00.json", "ortex-2026-12-31-15-26-57.json", "incomplete-latest.json", "products-2027.json"]) writeFileSync(join(dir, f), "{}")
  expect(newestBackup(dir)).toMatch(/ortex-2026-12-31-15-26-57\.json$/)
})
