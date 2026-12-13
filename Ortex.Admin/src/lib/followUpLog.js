// What a follow-up is: HOW the team reached out (type), WHAT happened (outcome),
// a note, and WHAT NEXT (a date and a type). One logged follow-up becomes one
// `activity` entry on the lead plus the lead's next follow-up, and may move its
// stage. Pure rules, no store access; `components/sales/LogFollowUp.jsx` draws
// them and `pages/leads/actions.jsx` writes them.
const DAY = 86400000
// `days` on, at 10 am, never in the past (the same rule as followUps.js nextDate).
function nextDate(days, now = Date.now()) {
  const d = new Date(now)
  d.setHours(0, 0, 0, 0)
  d.setTime(d.getTime() + days * DAY)
  d.setHours(10, 0, 0, 0)
  if (d.getTime() <= now) d.setTime(d.getTime() + DAY)
  return d.toISOString()
}

export const TYPES = [
  { key: "call", label: "Call", verb: "Call back" },
  { key: "whatsapp", label: "WhatsApp", verb: "WhatsApp" },
  { key: "email", label: "Email", verb: "Send an email" },
  { key: "meeting", label: "Meeting", verb: "Meet" },
  { key: "visit", label: "Site visit", verb: "Visit" },
  { key: "sample", label: "Sample", verb: "Follow up on the sample" },
]
export const TYPE_LABEL = Object.fromEntries(TYPES.map((t) => [t.key, t.label]))

// stage: where the lead goes if it is earlier than this ("contacted" moves a new
// lead, never a quoted one back). close: "lost" or "won" ends the follow-ups.
export const OUTCOMES = {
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

export const TYPE_OUTCOMES = {
  call: ["spoke", "interested", "callback", "no_answer", "busy", "not_interested", "wrong_number", "won"],
  whatsapp: ["sent", "replied", "interested", "no_answer", "not_interested", "wrong_number", "won"],
  email: ["sent", "replied", "interested", "no_answer", "not_interested", "won"],
  meeting: ["spoke", "interested", "needs_time", "not_interested", "won"],
  visit: ["spoke", "interested", "needs_time", "not_interested", "won"],
  sample: ["sent", "interested", "needs_time", "not_interested", "won"],
}

// One-tap notes: what people write most.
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

const FOLLOW_TYPES = new Set(TYPES.map((t) => t.key))
const MISSED = new Set(["no_answer", "busy"])
const RANK = { new: 0, contacted: 1, qualified: 2, quoted: 3 }

const time = (t) => {
  const n = new Date(t || 0).getTime()
  return Number.isNaN(n) ? 0 : n
}

/** Logged follow-ups on a lead, oldest first (notes and system rows left out). */
export const touchesOf = (e) => (e?.activity || []).filter((a) => FOLLOW_TYPES.has(a.type)).sort((a, b) => time(a.at) - time(b.at))

/** The latest outreach, or null. */
export const lastTouch = (e) => touchesOf(e).at(-1) || null

/** Tries in a row that got nobody: no answer or busy since the last real contact. */
export function attemptsOf(e) {
  let n = 0
  for (const t of touchesOf(e).reverse()) {
    if (!MISSED.has(t.outcome)) break
    n += 1
  }
  return n
}

/**
 * What to propose after this outcome: `at` (ISO, 10 am), the next type and a
 * suggested next step. Three misses in a row move a call to WhatsApp, because
 * a message is read when a call is not.
 */
export function suggestNext(outcome, attempts = 0, now = Date.now()) {
  const o = OUTCOMES[outcome]
  if (!o || o.close) return { at: null, type: "call", note: "" }
  let days = o.days
  let type = o.next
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
export function suggestStage(current = "new", outcome) {
  const o = OUTCOMES[outcome]
  if (!o) return current
  if (o.close) return o.close
  if (!o.stage) return current
  return (RANK[o.stage] ?? 0) > (RANK[current] ?? 0) ? o.stage : current
}

/**
 * The write for one logged follow-up. `input`: { type, outcome, note, nextAt,
 * nextType, nextNote, stage, by, now }. Returns { patch, entry }. A lead that
 * closes (lost or won) has no next follow-up; a missed try and any other open
 * step needs one, which the dialog insists on.
 */
export function planLog(e, input) {
  const now = input.now || Date.now()
  const at = new Date(now).toISOString()
  const o = OUTCOMES[input.outcome]
  const stage = input.stage || suggestStage(e.status || "new", input.outcome)
  const closed = stage === "lost" || stage === "won"
  const note = String(input.note || "").trim()
  const entry = {
    id: crypto.randomUUID(),
    type: input.type,
    outcome: input.outcome,
    text: note || o?.label || "",
    at,
    by: input.by || "",
    ...(input.duration ? { duration: String(input.duration) } : {}),
    ...(String(input.spokeWith || "").trim() ? { spokeWith: String(input.spokeWith).trim() } : {}),
    ...(input.nextAt && !closed ? { nextAt: input.nextAt, nextType: input.nextType || "call" } : {}),
  }
  const patch = { activity: [...(e.activity || []), entry] }
  if (stage !== (e.status || "new")) {
    patch.status = stage
    patch.statusAt = { ...(e.statusAt || {}), [stage]: at }
    if (stage === "lost") patch.lostReason = o?.reason || e.lostReason || "Not interested"
  }
  if (closed || !input.nextAt) {
    patch.followUpAt = null
    patch.nextStep = ""
  } else {
    patch.followUpAt = input.nextAt
    patch.nextStep = String(input.nextNote || "").trim() || TYPES.find((t) => t.key === input.nextType)?.verb || ""
  }
  return { patch, entry }
}

/**
 * The same write for a QUOTATION (`input` as planLog, without a stage). The
 * entry goes on `activity`, the next date on `followUpAt` / `nextStep`. "Order
 * confirmed" marks it accepted and a not-interested or wrong-number outcome
 * rejects it with the reason; both end its follow-ups. Other outcomes leave the
 * status alone (a draft stays a draft, a sent quote stays sent).
 */
export function planQuoteLog(q, input) {
  const now = input.now || Date.now()
  const at = new Date(now).toISOString()
  const o = OUTCOMES[input.outcome]
  const status = o?.close === "won" ? "accepted" : o?.close === "lost" ? "rejected" : q.status || "draft"
  const closed = status !== (q.status || "draft") && (status === "accepted" || status === "rejected")
  const note = String(input.note || "").trim()
  const entry = {
    id: crypto.randomUUID(),
    type: input.type,
    outcome: input.outcome,
    text: note || o?.label || "",
    at,
    by: input.by || "",
    ...(input.duration ? { duration: String(input.duration) } : {}),
    ...(String(input.spokeWith || "").trim() ? { spokeWith: String(input.spokeWith).trim() } : {}),
    ...(input.nextAt && !closed ? { nextAt: input.nextAt, nextType: input.nextType || "call" } : {}),
  }
  const patch = { activity: [...(q.activity || []), entry] }
  if (closed) {
    patch.status = status
    patch.statusAt = { ...(q.statusAt || {}), [status]: at }
    if (status === "rejected") patch.lostReason = o?.reason || q.lostReason || "Not interested"
  }
  if (closed || !input.nextAt) {
    patch.followUpAt = null
    patch.nextStep = ""
  } else {
    patch.followUpAt = input.nextAt
    patch.nextStep = String(input.nextNote || "").trim() || TYPES.find((t) => t.key === input.nextType)?.verb || ""
  }
  return { patch, entry }
}

/** "Called 2 times, no answer" style summary for the queue; "" when untouched. */
export function touchSummary(e, now = Date.now()) {
  const last = lastTouch(e)
  if (!last) return ""
  const tries = attemptsOf(e)
  const day = Math.floor((now - time(last.at)) / DAY)
  const when = day <= 0 ? "today" : day === 1 ? "yesterday" : `${day} days ago`
  if (tries >= 2) return `${tries} tries, no contact · last ${when}`
  return `${TYPE_LABEL[last.type] || "Follow-up"}${OUTCOMES[last.outcome] ? `, ${OUTCOMES[last.outcome].label.toLowerCase()}` : ""} · ${when}`
}
