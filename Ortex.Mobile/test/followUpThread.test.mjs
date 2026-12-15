// The phone's follow-up thread (src/domain/followUpThread.ts) against the
// console's (Ortex.Admin/src/lib/followUpThread.js): same links, same history,
// same next follow-up. The one deliberate difference: a lead with no date and
// no open quotation has a derived step on the console and none on the phone,
// and a lead date with no step written reads "Follow up" on the phone.
import assert from "node:assert/strict"
import test from "node:test"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { loadModule, loadTs } from "./loadTs.mjs"

const M = await loadTs("domain/followUpThread.ts")
const A = await loadModule(resolve(dirname(fileURLToPath(import.meta.url)), "../../Ortex.Admin/src/lib/followUpThread.js"))

const NOW = new Date("2026-12-15T09:00:00+05:30").getTime()
const iso = (h) => new Date(NOW + h * 3600000).toISOString()
const lead = (over = {}) => ({ id: "L1", status: "contacted", companyId: "ortex", customer: { name: "Asha", phone: "+91 98100 00001", email: "asha@x.in" }, createdAt: iso(-200), updatedAt: iso(-100), activity: [], ...over })
const quote = (over = {}) => ({ id: "Q1", number: "QTN-0042", status: "sent", companyId: "ortex", customer: { name: "Asha", phone: "9810000001" }, sentAt: iso(-48), createdAt: iso(-50), updatedAt: iso(-48), activity: [], ...over })
const touch = (h, extra = {}) => ({ id: `t${h}`, type: "call", outcome: "spoke", text: "Spoke", at: iso(h), ...extra })

const strip = (t) => ({ next: t.next && { at: t.next.at, label: t.next.label, source: t.next.source, id: t.next.record.id }, touches: t.touches.map((x) => `${x.id}:${x.source}:${x.sourceLabel}`) })
const both = (input) => {
  const a = strip(A.followUpThread(input, NOW))
  const m = strip(M.followUpThread(input, NOW))
  assert.deepEqual(m, a)
  return m
}

test("links a quotation to its lead the same way", () => {
  const leads = [lead(), lead({ id: "L2", status: "won", createdAt: iso(-10) }), lead({ id: "L3", customer: { phone: "9999900000" } })]
  const quotes = [quote(), quote({ id: "Q2", enquiryId: "L3" }), quote({ id: "Q3", customer: { email: "nobody@x.in" } })]
  const a = A.linkQuotes(leads, quotes)
  const m = M.linkQuotes(leads, quotes)
  for (const q of quotes) assert.equal(m.leadOf.get(q.id)?.id, a.leadOf.get(q.id)?.id, q.id)
  assert.equal(m.leadOf.get("Q1").id, "L1")
  assert.equal(m.leadOf.get("Q2").id, "L3")
  assert.equal(m.leadOf.has("Q3"), false)
})

test("one history, tagged, oldest first", () => {
  const t = both({ lead: lead({ activity: [touch(-30)] }), quotes: [quote({ activity: [touch(-20), touch(-40)] })] })
  assert.deepEqual(t.touches, ["t-40:quote:QTN-0042", "t-30:lead:Lead", "t-20:quote:QTN-0042"])
})

test("the next follow-up is the one decided last", () => {
  // A lead date set before the quote went out loses to the quote's chase.
  let t = both({ lead: lead({ followUpAt: iso(-48), followUpSetAt: iso(-72) }), quotes: [quote({ sentAt: iso(-24) })] })
  assert.equal(t.next.source, "quote")
  assert.equal(t.next.label, "Ask for a decision")
  // A date set after the send wins.
  t = both({ lead: lead({ followUpAt: iso(30), followUpSetAt: iso(-2), nextStep: "Call about artwork" }), quotes: [quote()] })
  assert.deepEqual([t.next.source, t.next.label], ["lead", "Call about artwork"])
  // A logged follow-up on the quotation sets its date at the time it was logged.
  t = both({ lead: lead({ followUpAt: iso(10), followUpSetAt: iso(-30) }), quotes: [quote({ followUpAt: iso(50), activity: [touch(-5, { nextAt: iso(50) })] })] })
  assert.deepEqual([t.next.source, t.next.at], ["quote", new Date(iso(50)).getTime()])
})

test("drafts, accepted and closed quotations", () => {
  assert.equal(both({ lead: lead(), quotes: [quote({ status: "draft", sentAt: undefined })] }).next.label, "Send the quotation")
  assert.equal(both({ lead: lead(), quotes: [quote({ status: "accepted", statusAt: { accepted: iso(-30) } })] }).next.label, "Convert to invoice")
  const closed = both({ lead: lead({ followUpAt: iso(5), followUpSetAt: iso(-1), nextStep: "Call back" }), quotes: [quote({ status: "rejected" })] })
  assert.equal(closed.next.source, "lead")
  // Lapsed: a sent quotation past its validity is closed.
  assert.equal(M.isOpenQuote(quote({ validUntil: iso(-48) }), NOW), A.isOpenQuote(quote({ validUntil: iso(-48) }), NOW))
})

test("the deliberate difference: no derived step for a lead without a date", () => {
  assert.equal(M.followUpThread({ lead: lead() }, NOW).next, null)
  assert.ok(A.followUpThread({ lead: lead() }, NOW).next)
})

test("logging on a quotation closes its lead as the console does", () => {
  const q = quote()
  assert.equal(M.leadCloseFor({ status: "accepted", statusAt: { accepted: iso(0) } }, lead(), [q], "Q1", NOW).status, "won")
  assert.equal(M.leadCloseFor({ status: "rejected" }, lead(), [q], "Q1", NOW).status, "lost")
  // Another quotation still open: the lead stays.
  assert.equal(M.leadCloseFor({ status: "rejected" }, lead(), [q, quote({ id: "Q2" })], "Q1", NOW), null)
  // A lead already won stays won; a plain follow-up changes nothing.
  assert.equal(M.leadCloseFor({ status: "accepted" }, lead({ status: "won" }), [q], "Q1", NOW), null)
  assert.equal(M.leadCloseFor({}, lead(), [q], "Q1", NOW), null)
})
