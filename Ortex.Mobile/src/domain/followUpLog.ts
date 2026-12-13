// What a follow-up is: HOW the team reached out (type), WHAT happened (outcome),
// a note, and WHAT NEXT (a date and a type). One logged follow-up becomes one
// `activity` entry on the lead (or quotation) plus its next follow-up, and may
// move its stage. Pure rules, no store access.
//
// MIRROR of Ortex.Admin/src/lib/followUpLog.js. The one difference: an entry's
// id comes from the `newId` argument, because the console's crypto.randomUUID
// is not on every phone runtime. test/followUpLog.test.mjs asserts the two agree.

const DAY = 86400000

/** `days` on, at 10 am, never in the past (the same rule as followUps.js nextDate). */
function nextDate(days: number, now = Date.now()): string {
  const d = new Date(now)
  d.setHours(0, 0, 0, 0)
  d.setTime(d.getTime() + days * DAY)
  d.setHours(10, 0, 0, 0)
  if (d.getTime() <= now) d.setTime(d.getTime() + DAY)
  return d.toISOString()
}

export type FollowType = "call" | "whatsapp" | "email" | "meeting" | "visit" | "sample"

export const TYPES: { key: FollowType; label: string; verb: string }[] = [
  { key: "call", label: "Call", verb: "Call back" },
  { key: "whatsapp", label: "WhatsApp", verb: "WhatsApp" },
  { key: "email", label: "Email", verb: "Send an email" },
  { key: "meeting", label: "Meeting", verb: "Meet" },
  { key: "visit", label: "Site visit", verb: "Visit" },
  { key: "sample", label: "Sample", verb: "Follow up on the sample" },
]
export const TYPE_LABEL: Record<string, string> = Object.fromEntries(TYPES.map((t) => [t.key, t.label]))

export type OutcomeKey =
  | "spoke"
  | "interested"
  | "callback"
  | "no_answer"
  | "busy"
  | "sent"
  | "replied"
  | "needs_time"
  | "not_interested"
  | "wrong_number"
  | "won"

export type OutcomeDef = {
  label: string
  tone: string
  /** Where the lead goes if it is earlier than this ("contacted" moves a new lead, never a quoted one back). */
  stage?: string
  days?: number
  next?: FollowType
  note?: string
  attempt?: boolean
  /** "lost" or "won" ends the follow-ups. */
  close?: "lost" | "won"
  reason?: string
}

export const OUTCOMES: Record<OutcomeKey, OutcomeDef> = {
  spoke: { label: "Spoke, discussed", tone: "success", stage: "contacted", days: 3, next: "call" },
  interested: { label: "Interested, wants a quote", tone: "success", stage: "qualified", days: 1, next: "call", note: "Send quotation" },
  callback: { label: "Asked to call later", tone: "info", stage: "contacted", days: 2, next: "call" },
  no_answer: { label: "No answer", tone: "warning", days: 1, next: "call", attempt: true },
  busy: { label: "Busy or switched off", tone: "warning", days: 1, next: "call", attempt: true },
  sent: { label: "Sent details", tone: "info", stage: "contacted", days: 2, next: "call" },
  replied: { label: "Customer replied", tone: "success", stage: "contacted", days: 2, next: "call" },
  needs_time: { label: "Needs time to decide", tone: "info", stage: "contacted", days: 4, next: "call" },
  not_interested: { label: "Not interested", tone: "danger", close: "lost", reason: "Not interested" },
  wrong_number: { label: "Wrong number", tone: "danger", close: "lost", reason: "Wrong number" },
  won: { label: "Order confirmed", tone: "success", close: "won" },
}

export const TYPE_OUTCOMES: Record<FollowType, OutcomeKey[]> = {
  call: ["spoke", "interested", "callback", "no_answer", "busy", "not_interested", "wrong_number", "won"],
  whatsapp: ["sent", "replied", "interested", "no_answer", "not_interested", "wrong_number", "won"],
  email: ["sent", "replied", "interested", "no_answer", "not_interested", "won"],
  meeting: ["spoke", "interested", "needs_time", "not_interested", "won"],
  visit: ["spoke", "interested", "needs_time", "not_interested", "won"],
  sample: ["sent", "interested", "needs_time", "not_interested", "won"],
}

/** One-tap notes: what people write most. */
export const QUICK_NOTES = [
  "Asked for price",
  "Sent catalogue",
  "Needs a sample",
  "Waiting for artwork",
  "Budget is low",
  "Will confirm this week",
  "Decision maker not available",
  "Comparing with another supplier",
]

const FOLLOW_TYPES = new Set<string>(TYPES.map((t) => t.key))
const MISSED = new Set<string>(["no_answer", "busy"])
const RANK: Record<string, number> = { new: 0, contacted: 1, qualified: 2, quoted: 3 }

type Touch = { type?: string; outcome?: string; at?: string; [k: string]: unknown }
type Doc = { status?: string; statusAt?: Record<string, string>; activity?: Touch[]; lostReason?: string; [k: string]: unknown }

const time = (t: unknown) => {
  const n = new Date((t as string) || 0).getTime()
  return Number.isNaN(n) ? 0 : n
}

/** Logged follow-ups on a lead, oldest first (notes and system rows left out). */
export const touchesOf = (e?: Doc | null): Touch[] =>
  (e?.activity || []).filter((a) => FOLLOW_TYPES.has(a.type || "")).sort((a, b) => time(a.at) - time(b.at))

/** The latest outreach, or null. */
export const lastTouch = (e?: Doc | null): Touch | null => touchesOf(e).at(-1) || null

/** Tries in a row that got nobody: no answer or busy since the last real contact. */
export function attemptsOf(e?: Doc | null): number {
  let n = 0
  for (const t of touchesOf(e).reverse()) {
    if (!MISSED.has(t.outcome || "")) break
    n += 1
  }
  return n
}

/**
 * What to propose after this outcome: `at` (ISO, 10 am), the next type and a
 * suggested next step. Three misses in a row move a call to WhatsApp, because
 * a message is read when a call is not.
 */
export function suggestNext(outcome: string, attempts = 0, now = Date.now()): { at: string | null; type: FollowType; note: string } {
  const o = OUTCOMES[outcome as OutcomeKey]
  if (!o || o.close) return { at: null, type: "call", note: "" }
  let days = o.days || 1
  let type = o.next || "call"
  if (o.attempt) {
    const tries = attempts + 1
    if (tries >= 3) {
      type = "whatsapp"
      days = 2
    } else if (tries === 2) days = 2
  }
  return { at: nextDate(days, now), type, note: o.note || "" }
}

/** The stage a lead should be in after this outcome (never backwards). */
export function suggestStage(current = "new", outcome: string): string {
  const o = OUTCOMES[outcome as OutcomeKey]
  if (!o) return current
  if (o.close) return o.close
  if (!o.stage) return current
  return (RANK[o.stage] ?? 0) > (RANK[current] ?? 0) ? o.stage : current
}

export type LogInput = {
  type: FollowType
  outcome: string
  note?: string
  nextAt?: string | null
  nextType?: FollowType
  nextNote?: string
  stage?: string
  by?: string
  duration?: string
  spokeWith?: string
  now?: number
}

function entryOf(o: OutcomeDef | undefined, input: LogInput, at: string, closed: boolean, newId: () => string) {
  const note = String(input.note || "").trim()
  return {
    id: newId(),
    type: input.type,
    outcome: input.outcome,
    text: note || o?.label || "",
    at,
    by: input.by || "",
    ...(input.duration ? { duration: String(input.duration) } : {}),
    ...(String(input.spokeWith || "").trim() ? { spokeWith: String(input.spokeWith).trim() } : {}),
    ...(input.nextAt && !closed ? { nextAt: input.nextAt, nextType: input.nextType || "call" } : {}),
  }
}

function nextFields(input: LogInput, closed: boolean) {
  if (closed || !input.nextAt) return { followUpAt: null, nextStep: "" }
  return {
    followUpAt: input.nextAt,
    nextStep: String(input.nextNote || "").trim() || TYPES.find((t) => t.key === input.nextType)?.verb || "",
  }
}

/**
 * The write for one logged follow-up on a lead. A lead that closes (lost or
 * won) has no next follow-up; a missed try and any other open step needs one,
 * which the sheet insists on.
 */
export function planLog(e: Doc, input: LogInput, newId: () => string) {
  const now = input.now || Date.now()
  const at = new Date(now).toISOString()
  const o = OUTCOMES[input.outcome as OutcomeKey]
  const stage = input.stage || suggestStage(e.status || "new", input.outcome)
  const closed = stage === "lost" || stage === "won"
  const entry = entryOf(o, input, at, closed, newId)
  const patch: Record<string, unknown> = { activity: [...(e.activity || []), entry] }
  if (stage !== (e.status || "new")) {
    patch.status = stage
    patch.statusAt = { ...(e.statusAt || {}), [stage]: at }
    if (stage === "lost") patch.lostReason = o?.reason || e.lostReason || "Not interested"
  }
  Object.assign(patch, nextFields(input, closed))
  return { patch, entry }
}

/**
 * The same write for a QUOTATION (`input` as planLog, without a stage). "Order
 * confirmed" marks it accepted and a not-interested or wrong-number outcome
 * rejects it with the reason; both end its follow-ups. Other outcomes leave the
 * status alone (a draft stays a draft, a sent quote stays sent).
 */
export function planQuoteLog(q: Doc, input: LogInput, newId: () => string) {
  const now = input.now || Date.now()
  const at = new Date(now).toISOString()
  const o = OUTCOMES[input.outcome as OutcomeKey]
  const status = o?.close === "won" ? "accepted" : o?.close === "lost" ? "rejected" : q.status || "draft"
  const closed = status !== (q.status || "draft") && (status === "accepted" || status === "rejected")
  const entry = entryOf(o, input, at, closed, newId)
  const patch: Record<string, unknown> = { activity: [...(q.activity || []), entry] }
  if (closed) {
    patch.status = status
    patch.statusAt = { ...(q.statusAt || {}), [status]: at }
    if (status === "rejected") patch.lostReason = o?.reason || q.lostReason || "Not interested"
  }
  Object.assign(patch, nextFields(input, closed))
  return { patch, entry }
}

/** "Called 2 times, no answer" style summary for the queue; "" when untouched. */
export function touchSummary(e: Doc, now = Date.now()): string {
  const last = lastTouch(e)
  if (!last) return ""
  const tries = attemptsOf(e)
  const day = Math.floor((now - time(last.at)) / DAY)
  const when = day <= 0 ? "today" : day === 1 ? "yesterday" : `${day} days ago`
  if (tries >= 2) return `${tries} tries, no contact · last ${when}`
  const o = OUTCOMES[(last.outcome || "") as OutcomeKey]
  return `${TYPE_LABEL[last.type || ""] || "Follow-up"}${o ? `, ${o.label.toLowerCase()}` : ""} · ${when}`
}
