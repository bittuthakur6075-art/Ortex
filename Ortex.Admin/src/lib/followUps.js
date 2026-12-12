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

function groupOf(due, now) {
  if (due < now - STALE_DAYS * DAY) return "stale"
  if (due < now) return "overdue"
  if (startOfDay(due) === startOfDay(now)) return "today"
  return "upcoming"
}

function make(kind, record, collection, fields, now) {
  const due = fields.due
  return { kind, collection, id: record.id, record, group: groupOf(due, now), ...fields }
}

// Wording for the WhatsApp button. Plain Indian English, no dashes.
const company = "Ortex Industries"
export const messages = {
  lead: (name, what) => `Hello ${firstName(name) || "there"}, this is ${company}. Thank you for your enquiry${what ? ` about ${what}` : ""}. Could we confirm the quantity and the date you need it by?`,
  quote: (name, number, amount) => `Hello ${firstName(name) || "there"}, this is ${company}. Following up on quotation ${number}${amount ? ` of ${rupees(amount)}` : ""}. Please let us know if you would like any change, and we will be happy to start your order.`,
  invoice: (name, number, balance, overdueDays) =>
    `Hello ${firstName(name) || "there"}, a gentle reminder from ${company}: invoice ${number} has ${rupees(balance)} pending${overdueDays > 0 ? `, ${overdueDays} day${overdueDays === 1 ? "" : "s"} past the due date` : ""}. Kindly share the payment details once done. Thank you.`,
  customer: (name) => `Hello ${firstName(name) || "there"}, this is ${company}. It has been a while since your last order. Are you planning anything new, such as gifts, lanyards or branded items? We would be glad to help.`,
}

export function buildFollowUps({ enquiries = [], quotations = [], invoices = [], payments = [], customers = [], now = Date.now() } = {}) {
  const out = []

  // ---- leads --------------------------------------------------------------
  for (const e of enquiries) {
    if (!OPEN_LEAD.includes(e.status || "new")) continue
    const step = leadNextStep(e, now)
    if (!step) continue
    const c = e.customer || {}
    out.push(
      make("lead", e, "enquiries", {
        name: c.name || c.company || c.phone || "Unnamed lead",
        company: c.name ? c.company || "" : "",
        phone: c.phone || "",
        email: c.email || "",
        due: step.due,
        action: step.label,
        detail: e.productInterest || "",
        touch: touchSummary(e, now),
        owner: e.owner || "",
        starred: Boolean(e.starred),
        href: `/enquiries/${e.id}`,
        message: messages.lead(c.name, e.productInterest),
        defaultSnoozeDays: 1,
      }, now),
    )
  }

  // ---- quotations ---------------------------------------------------------
  for (const q of quotations) {
    const f = quoteFollowUp(q, now)
    if (!f.due || f.group === "closed") continue
    const c = q.customer || {}
    const amount = q.totals?.grandTotal || 0
    const action = f.action === "send" ? "Send the quotation" : f.action === "invoice" ? "Convert to invoice" : "Ask for a decision"
    out.push(
      make("quote", q, "quotations", {
        name: c.name || c.company || c.phone || "Customer",
        company: c.name ? c.company || "" : "",
        phone: c.phone || "",
        email: c.email || "",
        due: f.due,
        action,
        detail: `${q.number || "Quotation"}${amount ? ` · ${rupees(amount)}` : ""}`,
        amount,
        href: "/quotations",
        state: { openId: q.id },
        message: messages.quote(c.name, q.number, amount),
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
    if (!inv.followUpAt && dueDate > now + INVOICE_LEAD_DAYS * DAY) continue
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
        message: messages.invoice(c.name, inv.number, balance, overdueDays),
        defaultSnoozeDays: 3,
      }, now),
    )
  }

  // ---- customers gone quiet -----------------------------------------------
  // Skip a customer who already has an open lead or quote in the queue, or who
  // owes money past due (collect first, then ask for the next order).
  const covered = out.filter((x) => x.kind === "lead" || x.kind === "quote" || (x.kind === "invoice" && x.overdueDays > 0)).map((x) => x.record.customer || {})
  for (const cust of customers) {
    if (cust.status === "inactive" || cust.status === "archived") continue
    const mine = invoices.filter((i) => i.status !== "cancelled" && i.status !== "draft" && sameCustomer(cust, i.customer))
    if (!mine.length) continue
    const last = Math.max(...mine.map((i) => time(i.issueDate) || time(i.createdAt)))
    if (!last) continue
    const due = cust.followUpAt ? time(cust.followUpAt) : last + QUIET_DAYS * DAY
    if (due > now + HORIZON_DAYS * DAY) continue
    if (covered.some((x) => sameCustomer(cust, x))) continue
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
        message: messages.customer(cust.name),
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
    .filter((x) => x.group !== "upcoming" || x.due <= now + HORIZON_DAYS * DAY)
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
