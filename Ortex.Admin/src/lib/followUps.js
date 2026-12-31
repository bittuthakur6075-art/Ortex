// The follow-up queue: everything a person owes a customer, in one list, soonest
// first. Pure, and every function takes `now`, so the tests are not a race.
//
// Four sources, each already knows its own "what next":
//   lead      an open enquiry            (leadNextStep: first call, send quote, chase)
//   quote     a quotation not yet closed (quoteFollowUp: send, remind, convert)
//   invoice   money still owed           (due date, or the person's own date)
//   customer  a buyer gone quiet         (no invoice for QUIET_DAYS: ask for a repeat order)
//
// A person's own `followUpAt` on the record always wins, exactly as it does on
// the Leads and Quotations lists, so Snooze here and there are the same write.

import { touchSummary } from "./followUpLog"
import { leadNextStep, quoteFollowUp, quoteStatus, OPEN_LEAD, DAY } from "./salesWork"
import { outstandingBalance } from "./invoiceMoney"
import { sameCustomer } from "../data/domain/domain"
import { companyName } from "../data/store/company"
import { sameCompany } from "./sameCompany"
import { followUpThread, isOpenQuote, linkQuotes } from "./followUpThread"

export const QUIET_DAYS = 90
// Invoices start to show this many days before they fall due.
const INVOICE_LEAD_DAYS = 3
// Customers and upcoming items beyond this are not in today's queue.
export const HORIZON_DAYS = 7

const time = (ts) => {
  const t = new Date(ts || 0).getTime()
  return Number.isNaN(t) ? 0 : t
}
const startOfDay = (t) => {
  const d = new Date(t)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}
export const firstName = (name = "") => String(name).trim().split(/\s+/)[0] || ""
const rupees = (n) => `₹${Math.round(Number(n) || 0).toLocaleString("en-IN")}`

// Older than this overdue is "gone cold": kept, but out of the way of the work
// that can still be saved today.
export const STALE_DAYS = 30

function groupOf(due, now, kind) {
  // Money owed never goes cold: the older the debt, the more it needs chasing.
  if (kind !== "invoice" && due < now - STALE_DAYS * DAY) return "stale"
  if (due < now) return "overdue"
  if (startOfDay(due) === startOfDay(now)) return "today"
  return "upcoming"
}

function make(kind, record, collection, fields, now) {
  const due = fields.due
  return { kind, collection, id: record.id, record, group: groupOf(due, now, kind), ...fields }
}

// Wording for the WhatsApp button. Plain Indian English, no dashes.
// The last argument is the record's own company (companyName(record.companyId)).
const ORTEX = "Ortex Industries"
export const messages = {
  lead: (name, what, from) => `Hello ${firstName(name) || "there"}, this is ${from || ORTEX}. Thank you for your enquiry${what ? ` about ${what}` : ""}. Could we confirm the quantity and the date you need it by?`,
  quote: (name, number, amount, from) => `Hello ${firstName(name) || "there"}, this is ${from || ORTEX}. Following up on quotation ${number}${amount ? ` of ${rupees(amount)}` : ""}. Please let us know if you would like any change, and we will be happy to start your order.`,
  invoice: (name, number, balance, overdueDays, from) =>
    `Hello ${firstName(name) || "there"}, a gentle reminder from ${from || ORTEX}: invoice ${number} has ${rupees(balance)} pending${overdueDays > 0 ? `, ${overdueDays} day${overdueDays === 1 ? "" : "s"} past the due date` : ""}. Kindly share the payment details once done. Thank you.`,
  customer: (name, from) => `Hello ${firstName(name) || "there"}, this is ${from || ORTEX}. It has been a while since your last order. Are you planning anything new, such as gifts, lanyards or branded items? We would be glad to help.`,
}

// `horizonDays`: how far ahead to look. The list shows a week; the calendar
// passes Infinity, so a date set for later in the month is on its day.
export function buildFollowUps({ enquiries = [], quotations = [], invoices = [], payments = [], customers = [], now = Date.now(), horizonDays = HORIZON_DAYS } = {}) {
  const out = []
  // A lead and its quotations are one customer's thread (lib/followUpThread.js):
  // while a quotation is open the thread is ONE quotation row, due when the
  // follow-up planned last on either says, so nobody is reminded twice.
  const { leadOf, quotesOf } = linkQuotes(enquiries, quotations)

  // ---- leads --------------------------------------------------------------
  for (const e of enquiries) {
    if (!OPEN_LEAD.includes(e.status || "new")) continue
    const quotes = quotesOf.get(e.id) || []
    if (quotes.some((q) => isOpenQuote(q, now))) continue
    const step = leadNextStep(e, now)
    if (!step) continue
    // Its quotations have all lapsed: the work is a fresh price, not a chase.
    const lapsed = !e.nextStep && quotes.some((q) => quoteStatus(q, now) === "expired")
    const c = e.customer || {}
    out.push(
      make("lead", e, "enquiries", {
        name: c.name || c.company || c.phone || "Unnamed lead",
        company: c.name ? c.company || "" : "",
        phone: c.phone || "",
        email: c.email || "",
        due: step.due,
        action: lapsed ? "Quotation lapsed, extend or revise it" : step.label,
        detail: e.productInterest || "",
        touch: touchSummary(e, now),
        owner: e.owner || "",
        starred: Boolean(e.starred),
        href: `/enquiries/${e.id}`,
        message: messages.lead(c.name, e.productInterest, companyName(e.companyId)),
        defaultSnoozeDays: 1,
      }, now),
    )
  }

  // ---- quotations ---------------------------------------------------------
  const threaded = new Set()
  const newest = (x, y) => new Date(y.createdAt || 0) - new Date(x.createdAt || 0)
  for (const q0 of quotations) {
    if (threaded.has(q0.id)) continue
    let q = q0
    let f = quoteFollowUp(q, now)
    if (!f.due || f.group === "closed") continue
    let action = f.action === "send" ? "Send the quotation" : f.action === "invoice" ? "Convert to invoice" : "Ask for a decision"
    let touch = touchSummary(q, now)
    let amount = q.totals?.grandTotal || 0
    let more = 0
    const lead = leadOf.get(q.id) || null
    if (lead && OPEN_LEAD.includes(lead.status || "new")) {
      const mine = quotesOf.get(lead.id) || []
      touch = touchSummary({ activity: followUpThread({ lead, quotes: mine }, now).touches }, now)
      // Sent quotations waiting on the customer are one chase with the lead:
      // ONE row, due when the follow-up planned last says. A draft to send or
      // an accepted quote to bill stays its own row, so that work is never hidden.
      if (quoteStatus(q0, now) === "sent") {
        const sent = mine.filter((x) => quoteStatus(x, now) === "sent")
        sent.forEach((x) => threaded.add(x.id))
        const next = followUpThread({ lead, quotes: sent }, now).next
        if (next) {
          q = next.source === "quote" ? next.record : sent.slice().sort(newest)[0]
          f = { ...quoteFollowUp(q, now), due: next.at }
          action = next.label
        }
        amount = sent.reduce((n, x) => n + (Number(x.totals?.grandTotal) || 0), 0)
        more = sent.length - 1
      }
    }
    const c = q.customer || {}
    out.push(
      make("quote", q, "quotations", {
        name: c.name || c.company || c.phone || "Customer",
        company: c.name ? c.company || "" : "",
        phone: c.phone || "",
        email: c.email || "",
        due: f.due,
        action,
        detail: `${q.number || "Quotation"}${more > 0 ? ` and ${more} more` : ""}${amount ? ` · ${rupees(amount)}` : ""}`,
        amount,
        touch,
        owner: lead?.owner || q.sellerName || "",
        starred: Boolean(lead?.starred),
        ...(lead ? { leadId: lead.id } : {}),
        href: "/quotations",
        state: { openId: q.id },
        // The message names one quotation, so it carries that one's amount.
        message: messages.quote(c.name, q.number, Number(q.totals?.grandTotal) || 0, companyName(q.companyId)),
        defaultSnoozeDays: 3,
      }, now),
    )
  }

  // ---- invoices: money owed -----------------------------------------------
  const payingNow = new Set()
  for (const inv of invoices) {
    if (inv.status === "draft" || inv.status === "cancelled") continue
    const balance = outstandingBalance(inv, payments)
    if (balance <= 0) continue
    const dueDate = time(inv.dueDate)
    if (!dueDate && !inv.followUpAt) continue
    const due = inv.followUpAt ? time(inv.followUpAt) : dueDate
    // Not yet near its due date and nobody asked for a reminder: leave it.
    if (!inv.followUpAt && dueDate > now + Math.max(INVOICE_LEAD_DAYS, horizonDays === HORIZON_DAYS ? 0 : horizonDays) * DAY) continue
    const overdueDays = dueDate && dueDate < now ? Math.floor((startOfDay(now) - startOfDay(dueDate)) / DAY) : 0
    const c = inv.customer || {}
    if (dueDate && dueDate < now) payingNow.add(inv.id)
    out.push(
      make("invoice", inv, "invoices", {
        name: c.name || c.company || c.phone || "Customer",
        company: c.name ? c.company || "" : "",
        phone: c.phone || "",
        email: c.email || "",
        due,
        action: overdueDays >= 30 ? "Final reminder for payment" : overdueDays > 0 ? "Chase the payment" : "Payment due soon",
        detail: `${inv.number || "Invoice"} · ${rupees(balance)} pending`,
        amount: balance,
        overdueDays,
        href: "/billing?tab=invoices",
        state: { openId: inv.id },
        message: messages.invoice(c.name, inv.number, balance, overdueDays, companyName(inv.companyId)),
        defaultSnoozeDays: 3,
      }, now),
    )
  }

  // ---- customers gone quiet -----------------------------------------------
  // Skip a customer who already has an open lead or quote in the queue, or who
  // owes money past due (collect first, then ask for the next order).
  const covered = out.filter((x) => x.kind === "lead" || x.kind === "quote" || (x.kind === "invoice" && x.overdueDays > 0)).map((x) => ({ companyId: x.record.companyId, customer: x.record.customer || {} }))
  for (const cust of customers) {
    if (cust.status === "inactive" || cust.status === "archived") continue
    const mine = invoices.filter((i) => i.status !== "cancelled" && i.status !== "draft" && sameCompany(cust, i) && sameCustomer(cust, i.customer))
    if (!mine.length) continue
    const last = Math.max(...mine.map((i) => time(i.issueDate) || time(i.createdAt)))
    if (!last) continue
    // A date set before their latest order has been answered by that order.
    const due = time(cust.followUpAt) > last ? time(cust.followUpAt) : last + QUIET_DAYS * DAY
    if (due > now + horizonDays * DAY) continue
    if (covered.some((x) => sameCompany(cust, x) && sameCustomer(cust, x.customer))) continue
    const total = mine.reduce((s, i) => s + (Number(i.totals?.grandTotal) || 0), 0)
    const quietFor = Math.floor((now - last) / DAY)
    out.push(
      make("customer", cust, "customers", {
        name: cust.name || cust.company || cust.phone || "Customer",
        company: cust.name ? cust.company || "" : "",
        phone: cust.phone || "",
        email: cust.email || "",
        due,
        action: "Ask for a repeat order",
        detail: `${mine.length} order${mine.length === 1 ? "" : "s"} · ${rupees(total)} so far · last ${quietFor} days ago`,
        amount: total,
        href: `/customers/${cust.id}`,
        message: messages.customer(cust.name, companyName(cust.companyId)),
        defaultSnoozeDays: 30,
      }, now),
    )
  }

  // Overdue first, then today, then upcoming, then what has gone cold. Inside a
  // group the work worth most comes first: a starred lead, then money owed, then
  // a quotation, a lead, a repeat order, and the oldest due within each.
  const rank = { overdue: 0, today: 1, upcoming: 2, stale: 3 }
  const worth = { invoice: 0, quote: 1, lead: 2, customer: 3 }
  return out
    .filter((x) => x.group !== "upcoming" || x.due <= now + horizonDays * DAY)
    .sort((a, b) => rank[a.group] - rank[b.group] || Number(b.starred || 0) - Number(a.starred || 0) || worth[a.kind] - worth[b.kind] || a.due - b.due)
}

export const KIND_LABEL = { lead: "Lead", quote: "Quotation", invoice: "Payment", customer: "Repeat order" }
export const GROUPS = [
  { key: "overdue", label: "Overdue", tone: "rose" },
  { key: "today", label: "Due today", tone: "amber" },
  { key: "upcoming", label: "Coming up this week", tone: "slate" },
  { key: "stale", label: "Gone cold, overdue by over a month", tone: "slate" },
]

// Counts for the filter chips and the page summary.
export function summarize(items) {
  const by = { all: items.length, lead: 0, quote: 0, invoice: 0, customer: 0, overdue: 0, today: 0, stale: 0 }
  for (const x of items) {
    by[x.kind] += 1
    if (x.group === "overdue") by.overdue += 1
    if (x.group === "today") by.today += 1
    if (x.group === "stale") by.stale += 1
  }
  return by
}

// The date a follow-up moves to: `days` on, at 10 am, never in the past.
export function nextDate(days, now = Date.now()) {
  const d = new Date(startOfDay(now) + days * DAY)
  d.setHours(10, 0, 0, 0)
  if (d.getTime() <= now) d.setTime(d.getTime() + DAY)
  return d.toISOString()
}

export { quoteStatus }
