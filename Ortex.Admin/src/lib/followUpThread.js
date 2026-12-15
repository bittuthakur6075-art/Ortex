// One customer, one follow-up thread. A lead (an `enquiries` row) and the
// quotations made for it each keep their own `activity` and `followUpAt`, so
// this joins them on READ: the lead page, the quotation page, both lists and
// the Follow-ups queue show the same history and the same "up next". Nothing
// is copied between records. Pure, so tested (followUpThread.test.js).
//
// Which lead a quotation belongs to:
//   1. the lead it was made from (`quotation.enquiryId`), when that lead exists;
//   2. otherwise the lead of the same customer (sameCustomer: email, then phone)
//      in the same company, preferring an open lead, then the newest.
// So every quotation belongs to at most one lead.

import { nationalDigits } from "./validateCustomer"
import { touchesOf } from "./followUpLog"
import { OPEN_LEAD, leadNextStep, quoteFollowUp, quoteStatus } from "./salesWork"

const time = (t) => {
  const n = new Date(t || 0).getTime()
  return Number.isNaN(n) ? 0 : n
}
// What to do next on a quotation, in words (quoteFollowUp's own label is a due time).
const QUOTE_ACTION = { send: "Send the quotation", remind: "Ask for a decision", invoice: "Convert to invoice" }
const quoteAction = (q, f) => q.nextStep || QUOTE_ACTION[f.action] || "Follow up"

// data/domain/domain.js `sameCustomer` (email, then national phone digits),
// kept here so this module stays pure (domain.js loads the database client)
// and the phone's copy can be parity-tested against it.
function sameCustomer(a, b) {
  const email = (a?.email || "").trim().toLowerCase()
  const phone = nationalDigits(a?.phone)
  if (email && (b?.email || "").trim().toLowerCase() === email) return true
  if (phone && nationalDigits(b?.phone) === phone) return true
  return false
}

const sameCompany = (a, b) => !a?.companyId || !b?.companyId || a.companyId === b.companyId
const isOpenLead = (e) => OPEN_LEAD.includes(e?.status || "new")
// A quotation still being worked: a draft, sent and waiting, or accepted and not yet billed.
export const isOpenQuote = (q, now = Date.now()) => ["draft", "sent", "accepted"].includes(quoteStatus(q, now))

/** The lead a quotation belongs to, or null. */
export function leadForQuote(q, enquiries = []) {
  if (!q) return null
  if (q.enquiryId) {
    const own = enquiries.find((e) => e.id === q.enquiryId)
    if (own) return own
  }
  const mine = enquiries.filter((e) => sameCompany(e, q) && sameCustomer(q.customer, e.customer))
  if (!mine.length) return null
  return mine.slice().sort((a, b) => Number(isOpenLead(b)) - Number(isOpenLead(a)) || time(b.createdAt || b.submittedAt) - time(a.createdAt || a.submittedAt))[0]
}

/**
 * Every link at once, for lists: { leadOf: Map(quoteId -> lead), quotesOf: Map(leadId -> [quote]) }.
 * Enquiries are indexed by email and phone so a long list stays fast.
 */
export function linkQuotes(enquiries = [], quotations = []) {
  const byKey = new Map()
  const add = (k, e) => {
    if (!k) return
    if (!byKey.has(k)) byKey.set(k, [])
    byKey.get(k).push(e)
  }
  for (const e of enquiries) {
    add(emailKey(e.customer), e)
    add(phoneKey(e.customer), e)
  }
  const leadOf = new Map()
  const quotesOf = new Map()
  for (const q of quotations) {
    const pool = [...new Set([...(byKey.get(emailKey(q.customer)) || []), ...(byKey.get(phoneKey(q.customer)) || [])])]
    const own = q.enquiryId ? enquiries.find((e) => e.id === q.enquiryId) : null
    const lead = own || leadForQuote({ ...q, enquiryId: null }, pool)
    if (!lead) continue
    leadOf.set(q.id, lead)
    if (!quotesOf.has(lead.id)) quotesOf.set(lead.id, [])
    quotesOf.get(lead.id).push(q)
  }
  return { leadOf, quotesOf }
}
const emailKey = (c) => {
  const v = String(c?.email || "").trim().toLowerCase()
  return v ? `e:${v}` : ""
}
const phoneKey = (c) => {
  const v = String(c?.phone || "").replace(/\D/g, "").slice(-10)
  return v.length === 10 ? `p:${v}` : ""
}

// When a record's `followUpAt` was planned: the logged follow-up that set it
// (its `nextAt` is the same moment), else `followUpSetAt` (stamped by Snooze
// and "Set follow-up", which write no log entry), else, for dates set before
// that stamp existed or on the phone, the record's last save.
export function plannedAt(r) {
  const at = time(r.followUpAt)
  const entry = touchesOf(r).filter((t) => time(t.nextAt) === at).at(-1)
  return entry ? time(entry.at) : time(r.followUpSetAt) || time(r.updatedAt) || time(r.createdAt)
}

// When a quotation last moved on its own (made, sent, accepted): a date planned
// before that belongs to the earlier stage, so the quotation's own step wins.
function quoteEventAt(q, now) {
  const st = quoteStatus(q, now)
  if (st === "accepted") return time(q.statusAt?.accepted) || time(q.updatedAt)
  if (st === "sent") return time(q.sentAt) || time(q.statusAt?.sent) || time(q.issueDate) || time(q.createdAt)
  return time(q.createdAt) || time(q.issueDate)
}

/**
 * The thread for a lead and its quotations (either may be missing).
 * Returns:
 *   touches  every logged follow-up, oldest first, each with `source`
 *            ("lead" | "quote"), `sourceId` and `sourceLabel` (the quotation number)
 *   next     { at, label, source, record } the one next follow-up, or null
 *   records  the open records in the thread
 *
 * The next follow-up: the one planned LAST wins, wherever it was set, so a call
 * logged on the quotation replaces a date set earlier on the lead. With no
 * date set anywhere, the soonest step the rules derive (quotation first: once a
 * quote exists, chasing it is the work).
 */
export function followUpThread({ lead = null, quotes = [] } = {}, now = Date.now()) {
  const tag = (r, source) => touchesOf(r).map((t) => ({ ...t, source, sourceId: r.id, sourceLabel: source === "quote" ? r.number || "Quotation" : "Lead" }))
  const touches = [...(lead ? tag(lead, "lead") : []), ...quotes.flatMap((q) => tag(q, "quote"))].sort((a, b) => time(a.at) - time(b.at))

  const openQuotes = quotes.filter((q) => isOpenQuote(q, now))
  const records = [...(lead && isOpenLead(lead) ? [{ source: "lead", record: lead }] : []), ...openQuotes.map((q) => ({ source: "quote", record: q }))]

  // Every open record offers its next step with the moment it was decided: a
  // date a person set (plannedAt), or for a quotation without one, the moment
  // it was made, sent or accepted. The latest decision wins; a tie goes to the
  // sooner date. A lead's derived step counts only while no quotation is open.
  const offers = []
  for (const { source, record: r } of records) {
    if (source === "lead") {
      const step = leadNextStep(r, now)
      if (r.followUpAt) offers.push({ at: time(r.followUpAt), label: r.nextStep || step?.label || "Follow up", source, record: r, decided: plannedAt(r) })
      else if (step && !openQuotes.length) offers.push({ at: step.due, label: step.label, source, record: r, decided: 0 })
    } else {
      const f = quoteFollowUp(r, now)
      if (!f.due) continue
      const decided = r.followUpAt ? Math.max(plannedAt(r), quoteEventAt(r, now)) : quoteEventAt(r, now)
      offers.push({ at: f.due, label: quoteAction(r, f), source, record: r, decided })
    }
  }
  const best = offers.sort((a, b) => b.decided - a.decided || a.at - b.at)[0]
  const next = best ? { at: best.at, label: best.label, source: best.source, record: best.record } : null
  return { touches, next, records }
}

/**
 * A lead's own next step (salesWork leadNextStep) with the thread's next
 * follow-up laid over it, so the lead shows the date and action set on its
 * quotation too. Returns the step unchanged when there is nothing to lay over.
 */
export function withThreadStep(step, next, now = Date.now()) {
  if (!step || !next) return step
  const sameDay = new Date(next.at).toDateString() === new Date(now).toDateString()
  return { ...step, due: next.at, label: next.label, overdue: next.at < now, today: next.at >= now && sameDay }
}
