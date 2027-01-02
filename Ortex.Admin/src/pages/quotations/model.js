import { quoteFollowUp, quoteStatus, validityLeft } from "../../lib/salesWork"
import { followUpThread } from "../../lib/followUpThread"
import { stateName } from "../../lib/gstStates"
import { computeDocument } from "../../lib/pricing"
import { sameCustomer } from "../../data/domain/domain"
import { newCustomer, newLine } from "../../data/domain/schema"

// One quotation as the V2 list reads it, from whichever writer made it: this
// console, the phone app (same shape, no sendLog), or a lead conversion (the
// lead's customer, which may carry `city`). Pure, tested in model.test.js.

// Where the customer is: their city, else the last part of the address, else
// the GST state. Quotation customers usually have an address and a state code
// but no `city` field.
export function placeOf(c = {}) {
  const fromAddress = String(c.address || "")
    .split(/[,\n]/)
    .map((p) => p.trim())
    .filter((p) => p && !/^\d{6}$/.test(p)) // a bare PIN code is not a place
    .pop()
  return c.city || fromAddress || (c.stateCode && stateName(c.stateCode)) || ""
}

// A date planned on the lead, or on another of its quotations, is this
// quotation's next follow-up too. Only once it is SENT: a draft keeps its own.
export function sharedFollowUpAt(next, q, status) {
  return next?.record?.followUpAt && next.record.id !== q.id && status === "sent" ? new Date(next.at).toISOString() : null
}

// `links` (lib/followUpThread.js linkQuotes) joins the quotation to its lead:
// the follow-up column then shows the customer's one next follow-up, planned
// on the lead or on any of its quotations.
export function buildQuoteRow(q, { enquiries = [], invoices = [], links = null, now = Date.now() } = {}) {
  const st = quoteStatus(q, now)
  const linked = links?.leadOf.get(q.id) || null
  const next = linked ? followUpThread({ lead: linked, quotes: links.quotesOf.get(linked.id) || [q] }, now).next : null
  const sharedAt = sharedFollowUpAt(next, q, st)
  const lines = (q.lines || []).filter((l) => l.description || Number(l.quantity))
  const units = lines.reduce((s, l) => s + (Number(l.quantity) || 0), 0)
  const oneUnit = new Set(lines.map((l) => l.unit || "pcs")).size <= 1
  return {
    q,
    id: q.id,
    st,
    fu: quoteFollowUp(sharedAt ? { ...q, followUpAt: sharedAt, nextStep: next.label } : q, now),
    lead: linked || (q.enquiryId ? enquiries.find((e) => e.id === q.enquiryId) || null : null),
    inv: q.invoiceId ? invoices.find((i) => i.id === q.invoiceId) || null : null,
    total: Number(q.totals?.grandTotal) || 0,
    left: validityLeft(q, now),
    open: ["draft", "sent", "accepted"].includes(st),
    customer: q.customer?.company || q.customer?.name || "",
    contact: q.customer?.company ? q.customer?.name || "" : "",
    place: placeOf(q.customer),
    firstItem: lines[0]?.description || "",
    itemsSub: lines.length
      ? `${lines.length > 1 ? `+${lines.length - 1} more · ` : ""}${units.toLocaleString("en-IN")} ${oneUnit ? lines[0]?.unit || "pcs" : "units"}`
      : "No lines yet",
  }
}

// ---- The editor (V3 builder) ----------------------------------------------

export const emptyDraft = (settings, companyId = "") => ({
  id: null,
  // The company it is raised for (0075); "" in All mode until chosen. Fixed once created.
  companyId,
  customer: newCustomer(),
  shipTo: null,
  lines: [newLine()],
  extraDiscountPercent: 0,
  paymentTerms: "",
  issueDate: new Date().toISOString(),
  validityDays: settings?.quotation?.validityDays ?? 15,
  notes: "",
  terms: settings?.quotation?.terms ?? "",
  status: "draft",
  lostReason: "",
  enquiryId: null,
  leadId: null,
  // Stamped from the signed-in profile in the editor, not here: this factory
  // does not know who is at the keyboard. See `sellerName` on the quotation
  // doc, mirrored in Ortex.Mobile/src/domain/schema.ts.
  sellerName: "",
  showSeller: true,
})

// "Convert to quotation" on an enquiry or a pipeline lead, laid over a new draft.
export function draftFromSource(base, { fromEnquiry, fromLead }) {
  const src = fromEnquiry || fromLead
  return {
    ...base,
    customer: { ...newCustomer(), ...src.customer },
    // A voice lead arrives with the product and quantity Anu captured, so it
    // can seed the first line and leave only the rate to fill in. Sources
    // without line detail keep the empty draft's blank row.
    lines: src.lines?.length ? src.lines : base.lines,
    enquiryId: fromEnquiry?.id || null,
    leadId: fromLead?.id || null,
    notes: [src.message ? `Ref: ${src.message}` : "", base.notes].filter(Boolean).join("\n"),
  }
}

// A new quotation moved to another company takes that company's terms and
// validity, unless they were already changed by hand.
export function moveToCompany(form, companyId, from, to) {
  return {
    ...form,
    companyId,
    ...(form.terms === from.quotation.terms ? { terms: to.quotation.terms } : {}),
    ...(form.validityDays === from.quotation.validityDays ? { validityDays: to.quotation.validityDays } : {}),
  }
}

// What the customer will receive, computed from the form as it is right now
// (valid-until follows issue date + validity, like createQuotation).
export function liveDocument(form, interState) {
  const validUntil = form.issueDate && form.validityDays ? new Date(new Date(form.issueDate).getTime() + form.validityDays * 86400000).toISOString() : form.validUntil
  return { ...form, validUntil, totals: computeDocument(form.lines, { interState, extraDiscountPercent: form.extraDiscountPercent }) }
}

const OPEN_LEAD = ["new", "contacted", "qualified", "quoted"]

// The newest open lead of the same customer and company: the one an unlinked
// quotation most likely answers.
export function suggestLead({ customer, enquiryId, companyId }, enquiries = []) {
  if (enquiryId || !customer) return null
  const matches = enquiries.filter(
    (e) => OPEN_LEAD.includes(e.status || "new") && (!companyId || !e.companyId || e.companyId === companyId) && sameCustomer(customer, e.customer),
  )
  return matches.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))[0] || null
}

// What this customer has done with us before.
export function partyHistory(customer, { quotations = [], invoices = [], customers = [] }) {
  const c = customer || {}
  const qs = quotations.filter((q) => sameCustomer(c, q.customer))
  return {
    count: qs.length,
    won: qs.filter((q) => ["accepted", "invoiced"].includes(q.status)).length,
    billed: invoices.filter((i) => i.status !== "cancelled" && sameCustomer(c, i.customer)).reduce((s, i) => s + (Number(i.totals?.grandTotal) || 0), 0),
    master: customers.find((m) => sameCustomer(c, m)),
  }
}

// The progress track: its steps, how far it got, and how it ended.
export function progressOf(form, status) {
  const sentVia = [...new Set((form.sendLog || []).map((l) => (l.channel === "whatsapp" ? "WhatsApp" : "email")))].join(" + ")
  const track = [
    { id: "draft", label: "Draft", when: form.createdAt || form.issueDate },
    { id: "sent", label: sentVia ? `Sent · ${sentVia}` : "Sent", when: form.sentAt || form.statusAt?.sent },
    { id: "accepted", label: "Accepted", when: form.statusAt?.accepted },
    { id: "invoiced", label: "Invoiced", when: form.statusAt?.invoiced },
  ]
  // A rejected quotation shows how far it got: accepted if dated, else sent if it went out.
  const reached = status === "rejected" ? (form.statusAt?.accepted ? 2 : form.sentAt || form.sendLog?.length ? 1 : 0) : ({ draft: 0, sent: 1, expired: 1, accepted: 2, invoiced: 3 }[status] ?? 0)
  const trackEnd =
    status === "rejected"
      ? { label: `Lost${form.lostReason ? `: ${form.lostReason}` : ""}`, tone: "rose", when: form.statusAt?.rejected }
      : status === "expired"
        ? { label: "Lapsed", tone: "amber", when: form.validUntil }
        : null
  return { track, reached, trackEnd }
}

// Taxable value behind each GST rate once every discount is in, for the
// "IGST 18% on ₹1,13,896" rows. computeDocument spreads the extra discount
// over the lines by one factor; the same factor is applied here.
export function taxBases(totals) {
  const lines = totals?.lines || []
  const before = lines.reduce((s, l) => s + l.taxable, 0)
  const factor = before > 0 ? totals.taxable / before : 1
  const out = {}
  for (const l of lines) if (l.gstRate > 0) out[l.gstRate] = (out[l.gstRate] || 0) + l.taxable * factor
  return Object.fromEntries(Object.entries(out).map(([r, v]) => [r, Math.round(v * 100) / 100]))
}

// Every discount (line and extra) as a share of the subtotal, one decimal.
export function averageDiscount(totals) {
  const sub = Number(totals?.subTotal) || 0
  return sub > 0 ? Math.round(((Number(totals.totalDiscount) || 0) / sub) * 1000) / 10 : 0
}

const lineNo = (path) => {
  const m = /^lines\.(\d+)\./.exec(path)
  return m ? `Line ${Number(m[1]) + 1}: ` : ""
}

// Which field a failed pre-send check (salesWork.quoteChecks) is about.
function checkPath(key, lines, guide) {
  if (key === "customer") return "customer.name"
  if (key === "gst") return "customer.stateCode"
  if (key === "validity") return "validityDays"
  const i =
    key === "hsn" ? lines.findIndex((l) => !l.hsn || l.gstRate === "" || l.gstRate == null)
    : key === "discount" ? lines.findIndex((l) => Number(l.discountPercent) > guide)
    : -1
  if (i >= 0) return `lines.${i}.${key === "hsn" ? "hsn" : "discountPercent"}`
  return key === "hsn" ? "lines" : null
}

// "Ready to send", one list: the errors on show first (they block Create),
// then the pre-send checks, then validateDocument's warnings. Each problem
// names the field it is about, for its Fix / Review link. A check already
// said by an error is not said twice.
export function readyItems({ checks = [], errors = {}, warnings = {}, lines = [], guide = 5 }) {
  const items = Object.entries(errors).map(([path, text]) => ({ key: `e:${path}`, tone: "bad", text: lineNo(path) + text, path, act: "Fix" }))
  const said = new Set(Object.keys(errors))
  for (const c of checks) {
    const path = c.ok ? null : checkPath(c.key, lines, guide)
    if (path && said.has(path)) continue
    items.push({ key: c.key, tone: c.ok ? "ok" : c.warn ? "warn" : "bad", text: c.text, path, act: c.ok ? null : c.warn ? "Review" : path ? "Fix" : null })
  }
  for (const [path, text] of Object.entries(warnings)) {
    if (!said.has(path)) items.push({ key: `w:${path}`, tone: "warn", text: lineNo(path) + text, path, act: "Review" })
  }
  return items
}
