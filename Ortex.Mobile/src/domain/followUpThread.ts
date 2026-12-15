import { touchesOf } from "@/domain/followUpLog"

/**
 * One customer, one follow-up thread: MIRROR of Admin `lib/followUpThread.js`
 * (parity-tested in test/followUpThread.test.mjs). A lead (an `enquiries` row)
 * and the quotations made for it each keep their own `activity` and
 * `followUpAt`; this joins them on READ, so the lead page and the quotation
 * page show the same history and the same next follow-up. Nothing is copied.
 *
 * Which lead a quotation belongs to: the lead it was made from (`enquiryId`),
 * else the same customer's lead (sameCustomer: email, then phone) in the same
 * company, an open lead first, then the newest.
 *
 * The next follow-up is the one DECIDED last: a date a person set counts from
 * when it was set (`plannedAt`), an open quotation without a date from when it
 * was made, sent or accepted. Differences from the console, because the phone
 * has no `leadNextStep`: a lead with no date offers no derived step, and a lead
 * date with no step written reads "Follow up".
 */

type Doc = {
  id: string
  status?: string
  companyId?: string | null
  customer?: { name?: string; email?: string; phone?: string } | null
  followUpAt?: string | null
  followUpSetAt?: string | null
  nextStep?: string
  createdAt?: string
  updatedAt?: string
  submittedAt?: string
  activity?: unknown[]
  [k: string]: unknown
}
export type QuoteDoc = Doc & {
  number?: string
  enquiryId?: string | null
  sentAt?: string
  issueDate?: string
  validUntil?: string
  statusAt?: Record<string, string>
}

type Touch = { id?: string; type?: string; outcome?: string; text?: string; at?: string; by?: string; nextAt?: string; nextType?: string; [k: string]: unknown }
export type ThreadTouch = Touch & { source: "lead" | "quote"; sourceId: string; sourceLabel: string }
export type ThreadNext = { at: number; label: string; source: "lead" | "quote"; record: Doc }

const DAY = 86400000
const time = (t: unknown) => {
  const n = new Date((t as string) || 0).getTime()
  return Number.isNaN(n) ? 0 : n
}
const startOfDay = (t: number) => {
  const d = new Date(t)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

/** MIRROR of OPEN_LEAD in Admin lib/salesWork.js. */
const OPEN_LEAD = ["new", "contacted", "qualified", "quoted"]
const isOpenLead = (e?: Doc | null) => OPEN_LEAD.includes(e?.status || "new")

/** Admin salesWork `quoteStatus`: a sent quotation past its validity reads "expired". */
export function quoteStatus(q: QuoteDoc, now = Date.now()): string {
  if (q.status !== "sent" || !q.validUntil) return q.status || "draft"
  return time(q.validUntil) < startOfDay(now) ? "expired" : q.status
}

/** A quotation still being worked: a draft, sent and waiting, or accepted and not yet billed. */
export const isOpenQuote = (q: QuoteDoc, now = Date.now()) => ["draft", "sent", "accepted"].includes(quoteStatus(q, now))

const QUOTE_ACTION: Record<string, string> = { send: "Send the quotation", remind: "Ask for a decision", invoice: "Convert to invoice" }

/** Admin salesWork `quoteFollowUp`, the due date and action only. */
export function quoteNext(q: QuoteDoc, now = Date.now()): { due: number | null; action: string | null } {
  const st = quoteStatus(q, now)
  if (st === "draft") return { due: q.followUpAt ? time(q.followUpAt) : time(q.createdAt || q.issueDate) || now, action: "send" }
  if (st === "accepted") return { due: q.followUpAt ? time(q.followUpAt) : time(q.statusAt?.accepted) || now, action: "invoice" }
  if (st === "sent") return { due: q.followUpAt ? time(q.followUpAt) : (time(q.sentAt || q.issueDate) || now) + 3 * DAY, action: "remind" }
  return { due: null, action: null }
}
const quoteAction = (q: QuoteDoc, action: string | null) => q.nextStep || (action && QUOTE_ACTION[action]) || "Follow up"

// domain/quotations.ts `sameCustomer` (email, then national phone digits), kept
// here because that module loads the network client and this one stays pure.
const digits = (v?: string) => {
  const d = String(v || "").replace(/\D/g, "")
  if (d.length === 12 && d.startsWith("91")) return d.slice(2)
  if (d.length === 11 && d.startsWith("0")) return d.slice(1)
  return d
}
function sameCustomer(a?: Doc["customer"], b?: Doc["customer"]): boolean {
  const email = (a?.email || "").trim().toLowerCase()
  const phone = digits(a?.phone)
  if (email && (b?.email || "").trim().toLowerCase() === email) return true
  if (phone && digits(b?.phone) === phone) return true
  return false
}

const sameCompany = (a?: Doc | null, b?: Doc | null) => !a?.companyId || !b?.companyId || a.companyId === b.companyId

/** The lead a quotation belongs to, or null. */
export function leadForQuote<L extends Doc>(q: QuoteDoc | null | undefined, enquiries: L[] = []): L | null {
  if (!q) return null
  if (q.enquiryId) {
    const own = enquiries.find((e) => e.id === q.enquiryId)
    if (own) return own
  }
  const mine = enquiries.filter((e) => sameCompany(e, q) && sameCustomer(q.customer, e.customer))
  if (!mine.length) return null
  return mine
    .slice()
    .sort((a, b) => Number(isOpenLead(b)) - Number(isOpenLead(a)) || time(b.createdAt || b.submittedAt) - time(a.createdAt || a.submittedAt))[0]
}

const emailKey = (c?: Doc["customer"]) => {
  const v = String(c?.email || "").trim().toLowerCase()
  return v ? `e:${v}` : ""
}
const phoneKey = (c?: Doc["customer"]) => {
  const v = String(c?.phone || "").replace(/\D/g, "").slice(-10)
  return v.length === 10 ? `p:${v}` : ""
}

/** Every link at once, for lists: { leadOf: quoteId -> lead, quotesOf: leadId -> quotes }. */
export function linkQuotes<L extends Doc, Q extends QuoteDoc>(enquiries: L[] = [], quotations: Q[] = []) {
  const byKey = new Map<string, L[]>()
  const add = (k: string, e: L) => {
    if (!k) return
    if (!byKey.has(k)) byKey.set(k, [])
    byKey.get(k)!.push(e)
  }
  for (const e of enquiries) {
    add(emailKey(e.customer), e)
    add(phoneKey(e.customer), e)
  }
  const leadOf = new Map<string, L>()
  const quotesOf = new Map<string, Q[]>()
  for (const q of quotations) {
    const pool = [...new Set([...(byKey.get(emailKey(q.customer)) || []), ...(byKey.get(phoneKey(q.customer)) || [])])]
    const own = q.enquiryId ? enquiries.find((e) => e.id === q.enquiryId) || null : null
    const lead = own || leadForQuote({ ...q, enquiryId: null }, pool)
    if (!lead) continue
    leadOf.set(q.id, lead)
    if (!quotesOf.has(lead.id)) quotesOf.set(lead.id, [])
    quotesOf.get(lead.id)!.push(q)
  }
  return { leadOf, quotesOf }
}

/** When a record's `followUpAt` was decided: the logged entry that set it, else `followUpSetAt`, else its last save. */
export function plannedAt(r: Doc): number {
  const at = time(r.followUpAt)
  const entry = touchesOf(r as never).filter((t) => time(t.nextAt) === at).at(-1)
  return entry ? time(entry.at) : time(r.followUpSetAt) || time(r.updatedAt) || time(r.createdAt)
}

function quoteEventAt(q: QuoteDoc, now: number): number {
  const st = quoteStatus(q, now)
  if (st === "accepted") return time(q.statusAt?.accepted) || time(q.updatedAt)
  if (st === "sent") return time(q.sentAt) || time(q.statusAt?.sent) || time(q.issueDate) || time(q.createdAt)
  return time(q.createdAt) || time(q.issueDate)
}

/**
 * The thread for a lead and its quotations (either may be missing):
 *   touches  every logged follow-up, OLDEST first, tagged with where it was logged
 *   next     the one next follow-up, or null
 */
export function followUpThread(
  { lead = null, quotes = [] }: { lead?: Doc | null; quotes?: QuoteDoc[] } = {},
  now = Date.now(),
): { touches: ThreadTouch[]; next: ThreadNext | null } {
  const tag = (r: Doc, source: "lead" | "quote"): ThreadTouch[] =>
    touchesOf(r as never).map((t) => ({
      ...t,
      source,
      sourceId: r.id,
      sourceLabel: source === "quote" ? (r as QuoteDoc).number || "Quotation" : "Lead",
    }))
  const touches = [...(lead ? tag(lead, "lead") : []), ...quotes.flatMap((q) => tag(q, "quote"))].sort((a, b) => time(a.at) - time(b.at))

  const offers: (ThreadNext & { decided: number })[] = []
  if (lead && isOpenLead(lead) && lead.followUpAt) {
    offers.push({ at: time(lead.followUpAt), label: lead.nextStep || "Follow up", source: "lead", record: lead, decided: plannedAt(lead) })
  }
  for (const q of quotes) {
    if (!isOpenQuote(q, now)) continue
    const f = quoteNext(q, now)
    if (!f.due) continue
    const decided = q.followUpAt ? Math.max(plannedAt(q), quoteEventAt(q, now)) : quoteEventAt(q, now)
    offers.push({ at: f.due, label: quoteAction(q, f.action), source: "quote", record: q, decided })
  }
  const best = offers.sort((a, b) => b.decided - a.decided || a.at - b.at)[0]
  return { touches, next: best ? { at: best.at, label: best.label, source: best.source, record: best.record } : null }
}

/**
 * What logging on a quotation does to its lead, as the console's
 * `saveQuoteFollowUp`: Order confirmed (the quotation accepted) marks an open
 * lead won; Not interested or Wrong number (rejected) marks it lost only when
 * no other quotation of the lead is still open. Null when the lead stays as it is.
 */
export function leadCloseFor(
  patch: { status?: string; statusAt?: Record<string, string>; lostReason?: string },
  lead: Doc | null | undefined,
  siblings: QuoteDoc[],
  quoteId: string,
  now = Date.now(),
): { status: string; statusAt: Record<string, string>; followUpAt: null; nextStep: string; lostReason?: string } | null {
  if (!lead?.id || !isOpenLead(lead)) return null
  const othersOpen = siblings.some((x) => x.id !== quoteId && isOpenQuote(x, now))
  const stage = patch.status === "accepted" ? "won" : patch.status === "rejected" && !othersOpen ? "lost" : null
  if (!stage) return null
  const at = patch.statusAt?.[patch.status as string] || new Date(now).toISOString()
  return {
    status: stage,
    statusAt: { ...((lead.statusAt as Record<string, string>) || {}), [stage]: at },
    followUpAt: null,
    nextStep: "",
    ...(stage === "lost" ? { lostReason: patch.lostReason || "Not interested" } : {}),
  }
}
