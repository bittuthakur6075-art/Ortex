// The edge cases found in the console audit of 2026-12-31, one test each.
import { describe, expect, it, vi } from "vitest"
import { taxRows } from "./pricing"
import { bankFileRows, bankPayable } from "./payroll"
import { documentNumber } from "./id"
import { keepsTallyTotals } from "../data/domain/domain"
import { extendedValidityDays } from "../pages/quotations/actions"
import { mergeAgentSettings } from "./agentSettings"
import { recordingsOf } from "./callRecordings"
import { undoWrite } from "./undoWrite"
import { parseDate } from "./enquiryImport"
import { buildFollowUps, messages } from "./followUps"
import { parseTallyFiles, planTallyImport } from "./tallyImport"
import { forgetLists, cachedList, syncList } from "../data/store/listCache"

const DAY = 86400000

describe("money", () => {
  it("one GST rate beside 0% lines prints its own rate, not a diluted one", () => {
    const t = { taxable: 2000, cgst: 90, sgst: 90, igst: 0, taxByRate: { 0: 0, 18: 180 } }
    expect(taxRows(t).map((r) => r.label)).toEqual(["CGST (9%)", "SGST (9%)"])
    expect(taxRows({ taxable: 2000, igst: 180, interState: true, taxByRate: { 18: 180 } })[0].label).toBe("IGST (18%)")
  })

  it("a document's number carries the financial year of its own date", () => {
    expect(documentNumber("INV", 7, "2026-03-31T06:30:00.000Z")).toBe("INV-2526-0007")
    expect(documentNumber("INV", 8, "2026-04-01T06:30:00.000Z")).toBe("INV-2627-0008")
  })

  it("a Tally invoice keeps Tally's total until its money is changed", () => {
    const inv = { tally: { source: "tally" }, totals: { grandTotal: 12390 }, customer: { stateCode: "07" }, lines: [{ description: "Badge", quantity: 100, rate: 100, gstRate: 18 }] }
    expect(keepsTallyTotals(inv, { ...inv, notes: "x", lines: [{ ...inv.lines[0], hsn: "3926" }] })).toBe(true)
    expect(keepsTallyTotals(inv, { ...inv, lines: [{ ...inv.lines[0], rate: 101 }] })).toBe(false)
    expect(keepsTallyTotals(inv, { ...inv, customer: { stateCode: "27" } })).toBe(false)
    expect(keepsTallyTotals({ ...inv, tally: null }, inv)).toBe(false)
  })

  it("extending a lapsed quotation makes it valid again", () => {
    const now = Date.parse("2026-12-31T06:00:00Z")
    const q = { issueDate: new Date(now - 60 * DAY).toISOString(), validityDays: 15 }
    expect(Date.parse(q.issueDate) + extendedValidityDays(q, 15, now) * DAY).toBeGreaterThanOrEqual(now + 15 * DAY)
    expect(extendedValidityDays({ issueDate: new Date(now - DAY).toISOString(), validityDays: 15 }, 15, now)).toBe(30)
  })

  it("the bank file leaves out cash, cheque and people with no account", () => {
    const slip = (user_id) => ({ user_id, status: "included", netPay: 1000 })
    const people = [
      { user_id: "a", name: "A", account_number: "123456", ifsc: "HDFC0001234" },
      { user_id: "b", name: "B", pay_mode: "cash", account_number: "1", ifsc: "HDFC0001234" },
      { user_id: "c", name: "C", pay_mode: "bank" },
    ]
    expect(people.map(bankPayable)).toEqual([true, false, false])
    expect(bankFileRows([slip("a"), slip("b"), slip("c")], people, {})).toHaveLength(2)
  })
})

describe("Tally import", () => {
  const env = (x) => `<ENVELOPE><BODY><IMPORTDATA><REQUESTDATA>${x}</REQUESTDATA></IMPORTDATA></BODY></ENVELOPE>`
  const entry = (n, a, x = "") => `<ALLLEDGERENTRIES.LIST><LEDGERNAME>${n}</LEDGERNAME><AMOUNT>${a}</AMOUNT>${x}</ALLLEDGERENTRIES.LIST>`
  const bill = (n, a) => `<BILLALLOCATIONS.LIST><NAME>${n}</NAME><BILLTYPE>Agst Ref</BILLTYPE><AMOUNT>${a}</AMOUNT></BILLALLOCATIONS.LIST>`
  const vch = (type, guid, party, body, extra = "") =>
    `<TALLYMESSAGE><VOUCHER VCHTYPE="${type}"><DATE>20260410</DATE><GUID>${guid}</GUID><ALTERID>5</ALTERID><VOUCHERTYPENAME>${type}</VOUCHERTYPENAME><VOUCHERNUMBER>1</VOUCHERNUMBER><PARTYLEDGERNAME>${party}</PARTYLEDGERNAME>${extra}${body}</VOUCHER></TALLYMESSAGE>`
  const plan = (x, existing) => planTallyImport(parseTallyFiles([{ name: "f.xml", text: env(x) }]), { customers: [], products: [], invoices: [], payments: [], ...existing }, { syncedAt: "2026-12-31T00:00:00Z" })

  it("a receipt never links to another party's invoice with the same number", () => {
    const invoices = [{ id: "i1", number: "287", issueDate: "2026-04-01", customer: { company: "Mehta" }, totals: { grandTotal: 5000 } }]
    const [r] = plan(vch("Receipt", "r1", "Shah", entry("Shah", "5000.00", bill("287", "5000.00")) + entry("HDFC Bank", "-5000.00")), { invoices }).receipts
    expect(r.link ?? null).toBeNull()
    expect(r.doc.invoiceId).toBeNull()
    expect(r.reason).toMatch(/Bill 287 is not in the console/)
  })

  it("flags an invoice and a receipt since cancelled in Tally, and changes nothing", () => {
    const existing = {
      invoices: [{ id: "i1", number: "1", status: "sent", customer: { company: "Shah" }, totals: { grandTotal: 100 }, tally: { source: "tally", guid: "s1", alterId: 1 } }],
      payments: [{ id: "p1", number: "1", type: "inflow", amount: 100, tally: { source: "tally", guid: "r1", alterId: 1 } }],
    }
    const c = "<ISCANCELLED>Yes</ISCANCELLED>"
    const p = plan(vch("Sales", "s1", "Shah", "", c) + vch("Receipt", "r1", "Shah", "", c), existing)
    for (const row of [p.invoices[0], p.receipts[0]]) {
      expect(row).toMatchObject({ status: "problem", flagged: true })
      expect(row.action).toBeUndefined()
    }
  })

  it("flags the leftover part of a receipt that now settles fewer bills", () => {
    const part = (n) => ({ id: `p${n}`, number: `1-${n}`, type: "inflow", party: "Shah", amount: 100, tally: { source: "tally", guid: n === 1 ? "r1" : `r1/${n}`, alterId: 1 } })
    const p = plan(vch("Receipt", "r1", "Shah", entry("Shah", "200.00", bill("1", "200.00")) + entry("HDFC Bank", "-200.00")), { payments: [part(1), part(2)] })
    expect(p.receipts.filter((r) => r.key === "stale:p2")).toHaveLength(1)
    expect(p.receipts.some((r) => r.key === "stale:p1")).toBe(false)
  })
})

describe("two people at once", () => {
  it("undo takes out only its own entry, and leaves a field someone changed since", () => {
    const before = { status: "new", followUpAt: null, activity: [] }
    const mine = { status: "contacted", followUpAt: "2027-01-02", activity: [{ id: "a" }] }
    const now = { status: "quoted", followUpAt: "2027-01-02", activity: [{ id: "a" }, { id: "b" }] }
    expect(undoWrite(mine, before, "a")(now)).toEqual({ followUpAt: null, activity: [{ id: "b" }] })
  })

  it("saving the agent keeps a number the agent added meanwhile", () => {
    const base = { agentName: "Sneha", dailyCap: 40, doNotCall: ["9810000001", "9810000002"] }
    const latest = { ...base, pulse: { text: "new" }, doNotCall: [...base.doNotCall, "9810000003"] }
    const form = { ...base, dailyCap: 60, doNotCall: ["9810000001", "+91 98100 00004"] }
    expect(mergeAgentSettings(latest, base, form)).toEqual({ agentName: "Sneha", dailyCap: 60, pulse: { text: "new" }, doNotCall: ["9810000001", "9810000003", "9810000004"] })
  })
})

describe("list cache", () => {
  const row = { id: "a", createdAt: "2026-12-01T10:00:00Z", updatedAt: "2026-12-01T10:00:00Z" }

  it("a load finishing after sign-out is not kept for the next person", async () => {
    forgetLists()
    let finish
    const load = syncList({ list: () => new Promise((r) => (finish = r)) }, "enquiries")
    forgetLists()
    finish([row])
    await load
    expect(cachedList("enquiries")).toBeNull()
  })

  it("a dropped connection does not end quick refreshes for the session", async () => {
    forgetLists()
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    const s = { list: vi.fn(async () => [row]), listSince: vi.fn(async () => []) }
    await syncList(s, "enquiries")
    s.listSince.mockRejectedValueOnce(new TypeError("Failed to fetch"))
    await syncList(s, "enquiries")
    await syncList(s, "enquiries")
    expect(s.listSince).toHaveBeenCalledTimes(2)
    expect(s.list).toHaveBeenCalledTimes(2)
    warn.mockRestore()
  })
})

describe("leads and customers", () => {
  it("an ISO date in a sheet is read, and dd/mm is never swapped", () => {
    const today = new Date("2026-12-31")
    expect(parseDate("05/09/2026", null, today)).toBe("2026-09-05")
    expect(parseDate("2026-09-05", null, today)).toBe("2026-09-05")
  })

  it("every part of a resumed call is listed", () => {
    expect(recordingsOf({ rows: [{ createdAt: "x", call: { recording: "c", recordings: ["a", "b"] } }] }).map((r) => r.path)).toEqual(["c", "b", "a"])
  })

  it("another company's order does not make its customer ours to chase", () => {
    const now = Date.parse("2026-12-31T06:00:00Z")
    const customer = { name: "Ravi", phone: "9810012345" }
    const invoices = [{ id: "i", status: "paid", companyId: "ortex", issueDate: "2026-01-01", customer, totals: { grandTotal: 5 } }]
    expect(buildFollowUps({ customers: [{ id: "c", companyId: "aman", ...customer }], invoices, now })).toEqual([])
    expect(buildFollowUps({ customers: [{ id: "c", companyId: "ortex", ...customer }], invoices, now })).toHaveLength(1)
  })

  it("a reminder names the record's own company", () => {
    expect(messages.invoice("Ravi", "A-1", 100, 0, "Aman Enterprise")).toContain("from Aman Enterprise")
    expect(messages.invoice("Ravi", "A-1", 100, 0)).toContain("from Ortex Industries")
  })
})
