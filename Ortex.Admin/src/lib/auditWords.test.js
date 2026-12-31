import { describe, expect, it } from "vitest"
import { accountChanges, collectionLabel } from "./auditWords"

const update = (changes) => ({ action: "update", changes })

describe("accountChanges", () => {
  it("names the modules added and removed", () => {
    expect(accountChanges(update({ modules: { from: ["products", "invoices"], to: ["products", "payments"] } }))).toEqual([
      { field: "Modules", text: "added Billing · Payments; removed Billing · Invoices" },
    ])
  })

  it("says role and sign-in in words", () => {
    expect(accountChanges(update({ role: { from: "sales", to: "admin" }, active: { from: true, to: false } }))).toEqual([
      { field: "Role", text: "Sales Executive to Admin" },
      { field: "Sign-in", text: "allowed to blocked" },
    ])
  })

  it("names companies, and a new default when only the order changed", () => {
    const name = (id) => ({ ortex: "Ortex", aman: "Aman" })[id]
    expect(accountChanges(update({ companies: { from: ["ortex"], to: ["ortex", "aman"] } }), name)).toEqual([{ field: "Companies", text: "added Aman" }])
    expect(accountChanges(update({ companies: { from: ["ortex", "aman"], to: ["aman", "ortex"] } }), name)).toEqual([{ field: "Companies", text: "default is now Aman" }])
  })

  it("lists nothing when modules only changed order, or for a new account", () => {
    expect(accountChanges(update({ modules: { from: ["a", "b"], to: ["b", "a"] } }))).toEqual([])
    expect(accountChanges({ action: "insert", changes: { role: "sales" } })).toEqual([])
  })

  it("calls the table a user", () => {
    expect(collectionLabel("profiles")).toBe("User")
  })
})
