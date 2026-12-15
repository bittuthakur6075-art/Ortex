/**
 * Team chat on the phone: pure rules for how a conversation is named, what its
 * preview says, when a message counts as read and how a thread is grouped.
 *
 * MIRROR of Ortex.Admin/src/lib/chat.js (edit both); test/chat.test.mjs runs
 * both over the same conversations. The phone keeps its own hand-rolled
 * clock/date wording because Hermes' Intl varies by build (see format.ts).
 */

export type ChatKind = "direct" | "group" | "assistant" | "team"
export type MessageKind = "text" | "system" | "assistant" | "bot"

export type ChatMember = {
  id: string
  name: string | null
  avatar_url: string | null
  role: string
  active: boolean
  member_role: "owner" | "member"
  last_read_at: string | null
}

export type ChatAttachment = {
  path?: string
  name?: string
  size?: number
  type?: string
  width?: number
  height?: number
  localUri?: string
  uploading?: boolean
}

export type ChatMessage = {
  id: string
  conversation_id: string
  sender_id: string | null
  kind: MessageKind
  body: string | null
  attachment: ChatAttachment | null
  reply_to: string | null
  meta: Record<string, unknown> | null
  created_at: string
  edited_at?: string | null
  deleted_at?: string | null
  /** Local only: an optimistic send. */
  local?: "pending" | "failed"
  error?: string
}

export type Conversation = {
  id: string
  kind: ChatKind
  title: string | null
  team: string | null
  muted: boolean
  my_role: "owner" | "member"
  last_read_at: string | null
  activity_at: string
  unread: number
  members: ChatMember[]
  last_message: {
    id: string
    sender_id: string | null
    kind: MessageKind
    body: string | null
    attachment: ChatAttachment | null
    deleted: boolean
    created_at: string
    sender_name?: string | null
  } | null
}

const MIN = 60 * 1000
const DAY = 24 * 60 * MIN

export const RUN_GAP_MS = 5 * MIN

export const isMultiPerson = (conv: Pick<Conversation, "kind"> | null | undefined) =>
  conv?.kind === "group" || conv?.kind === "team"

export const firstName = (name: string | null | undefined) =>
  String(name || "")
    .trim()
    .split(/\s+/)[0] || "Someone"

export function peerOf(conv: Conversation | null | undefined, meId: string | null): ChatMember | null {
  if (conv?.kind !== "direct") return null
  return (conv.members || []).find((m) => m.id !== meId) || null
}

export function conversationTitle(conv: Conversation | null | undefined, meId: string | null): string {
  if (!conv) return ""
  if (conv.kind === "assistant") return "Orty"
  if (conv.kind === "group" || conv.kind === "team") return conv.title || "Group"
  return peerOf(conv, meId)?.name || "Former colleague"
}

export function memberLine(conv: Conversation | null | undefined, meId: string | null): string {
  const members = conv?.members || []
  const others = members.filter((m) => m.id !== meId).map((m) => firstName(m.name))
  return (members.some((m) => m.id === meId) ? ["You", ...others] : others).join(", ")
}

export function isImage(att: ChatAttachment | null | undefined): boolean {
  return Boolean(att && String(att.type || "").startsWith("image/"))
}

export const oneLine = (text: string | null | undefined) =>
  String(text || "")
    .replace(/\s+/g, " ")
    .trim()

export function previewText(conv: Conversation, meId: string | null): string {
  const last = conv?.last_message
  if (!last)
    return conv?.kind === "assistant"
      ? "Ask about leads, quotations or how to use the console"
      : "No messages yet"
  if (last.deleted) return last.sender_id === meId ? "You deleted this message" : "This message was deleted"
  const content = last.body
    ? oneLine(last.body)
    : last.attachment
    ? isImage(last.attachment)
      ? "Photo"
      : `File: ${last.attachment.name || "attachment"}`
    : ""
  if (last.kind === "system") return content
  if (last.kind === "assistant" || last.kind === "bot") return `Orty: ${content}`
  if (last.sender_id === meId) return `You: ${content}`
  if (isMultiPerson(conv)) {
    const who = (conv.members || []).find((m) => m.id === last.sender_id)
    return `${firstName(who?.name || last.sender_name)}: ${content}`
  }
  return content
}

export type Tick = "pending" | "failed" | "sent" | "read"

export function tickState(
  message: Pick<ChatMessage, "local" | "created_at">,
  conv: Conversation | null | undefined,
  meId: string | null,
): Tick {
  if (message.local) return message.local
  const others = (conv?.members || []).filter((m) => m.id !== meId)
  if (!others.length) return "sent"
  const at = Date.parse(message.created_at)
  const allRead = others.every((m) => m.last_read_at && Date.parse(m.last_read_at) >= at)
  return allRead ? "read" : "sent"
}

const pad = (n: number) => String(n).padStart(2, "0")
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
]

export const clock = (ts: string | number | Date) => {
  const d = new Date(ts)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function dayDiff(a: Date, b: Date) {
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  return Math.round((start(b) - start(a)) / DAY)
}

export function inboxTime(ts: string | null | undefined, now = Date.now()): string {
  if (!ts) return ""
  const d = new Date(ts)
  const days = dayDiff(d, new Date(now))
  if (days === 0) return clock(d)
  if (days === 1) return "Yesterday"
  if (days < 7) return WEEKDAYS[d.getDay()]
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${String(d.getFullYear()).slice(-2)}`
}

export function dayLabel(ts: string, now = Date.now()): string {
  const d = new Date(ts)
  const days = dayDiff(d, new Date(now))
  if (days === 0) return "Today"
  if (days === 1) return "Yesterday"
  if (days < 7) return WEEKDAYS[d.getDay()]
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`
}

export type ThreadItem = { message: ChatMessage; runStart: boolean; runEnd: boolean }
export type ThreadSection = { label: string; key: string; items: ThreadItem[] }

export function threadSections(messages: ChatMessage[], now = Date.now()): ThreadSection[] {
  const sections: ThreadSection[] = []
  let current: ThreadSection | null = null
  const sameRun = (a?: ChatMessage, b?: ChatMessage) =>
    Boolean(
      a &&
        b &&
        a.kind !== "system" &&
        b.kind !== "system" &&
        a.kind === b.kind &&
        a.sender_id === b.sender_id &&
        Math.abs(Date.parse(b.created_at) - Date.parse(a.created_at)) < RUN_GAP_MS &&
        dayLabel(a.created_at, now) === dayLabel(b.created_at, now),
    )
  messages.forEach((m, i) => {
    const label = dayLabel(m.created_at, now)
    if (!current || current.label !== label) {
      current = { label, key: `day:${m.created_at}`, items: [] }
      sections.push(current)
    }
    current.items.push({
      message: m,
      runStart: !sameRun(messages[i - 1], m),
      runEnd: !sameRun(m, messages[i + 1]),
    })
  })
  return sections
}

export function searchConversations(
  list: Conversation[],
  query: string,
  meId: string | null,
): Conversation[] {
  const q = oneLine(query).toLowerCase()
  if (!q) return list
  return list.filter((c) =>
    [conversationTitle(c, meId), memberLine(c, meId), c.last_message?.body].some((s) =>
      String(s || "")
        .toLowerCase()
        .includes(q),
    ),
  )
}

export function sortInbox(list: Conversation[]): Conversation[] {
  return [...list].sort((a, b) => {
    if (a.kind === "assistant" && b.kind !== "assistant") return -1
    if (b.kind === "assistant" && a.kind !== "assistant") return 1
    return Date.parse(b.activity_at || "0") - Date.parse(a.activity_at || "0")
  })
}

export function totalUnread(list: Conversation[] | null | undefined): number {
  return (list || []).reduce((n, c) => n + (c.muted ? 0 : Number(c.unread) || 0), 0)
}

export function attachmentPath(conversationId: string, fileName: string, uuid: string): string {
  const clean =
    String(fileName || "file")
      .normalize("NFKD")
      .replace(/[^\w.-]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(-80) || "file"
  return `${conversationId}/${uuid}-${clean}`
}

// ---- Orty's daily team update, read back into numbers ------------------------
//
// Mirror of the same block in Ortex.Admin/src/lib/chat.js (the source of
// truth): the scheduled post (`anu_daily_update`, migration 0076) is plain
// text, and the thread draws it as a report card by parsing that text. Lines
// not recognised are kept; a post that is not a daily update returns null.

const MONEY = "(-?₹[\\d,]+)"

export type OverdueItem = { number: string; party: string; amount: number; daysLate: number }
export type ExpiringItem = { number: string; party: string; amount: number; until: string }
export type UpdateBlock = {
  name: string | null
  extra: string[]
  leads?: { web: number; anu: number }
  stillNew?: { count: number; waiting: number }
  quotes?: { sent: number; sentAmount: number; won: number; wonAmount: number }
  expiring?: ExpiringItem[]
  pipeline?: { count: number; amount: number }
  overdue?: { count: number; amount: number; dueSoon: { count: number; amount: number } | null }
  biggest?: OverdueItem[]
  received?: { count: number; amount: number }
}
export type TeamUpdate = {
  team: string
  day: string
  companies: UpdateBlock[]
  extra: string[]
  approvals?: { leave: number; corrections: number }
  attendance?: { wholeCompany: boolean; present: number; absent: number; late: number }
  holiday?: { name: string; on: string }
}

/** "₹1,10,000" -> 110000, "-₹5" -> -5. */
export function moneyValue(text: string): number {
  const s = String(text || "")
  const n = Number(s.replace(/[^\d]/g, "")) || 0
  return s.trim().startsWith("-") ? -n : n
}

const intOf = (s: string | undefined) => Number(s) || 0

/** "MEDINETIX HEALTHCARE PRIVATE LIMITED" -> "Medinetix Healthcare Private Limited". */
export function tidyCompanyName(name: string | null | undefined): string {
  const s = String(name || "").trim()
  if (!/[A-Z]/.test(s) || s !== s.toUpperCase()) return s
  return s.toLowerCase().replace(/(^|[\s(&/-])([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase())
}

function emptyBlock(name: string | null): UpdateBlock {
  return { name, extra: [] }
}

/** Parse one daily update; null when the text is not one. */
export function parseTeamUpdate(body: string | null | undefined): TeamUpdate | null {
  const lines = String(body || "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
  const head = /^Good morning, (.+?)\. Your update for (.+?)\.$/.exec(lines[0] || "")
  if (!head) return null
  const report: TeamUpdate = { team: head[1], day: head[2], companies: [], extra: [] }
  let block: UpdateBlock | null = null
  let list: { kind: "overdue"; items: OverdueItem[] } | { kind: "expiring"; items: ExpiringItem[] } | null =
    null
  const ensure = (): UpdateBlock => {
    if (!block) {
      block = emptyBlock(null)
      report.companies.push(block)
    }
    return block
  }
  for (const line of lines.slice(1)) {
    let m: RegExpExecArray | null
    if (line.startsWith("- ") && list) {
      const item = line.slice(2)
      if (
        list.kind === "overdue" &&
        (m = new RegExp(`^(\\S+), (.+), ${MONEY}, (\\d+) days? late$`).exec(item))
      ) {
        list.items.push({ number: m[1], party: m[2], amount: moneyValue(m[3]), daysLate: intOf(m[4]) })
        continue
      }
      if (
        list.kind === "expiring" &&
        (m = new RegExp(`^(\\S+), (.+), ${MONEY}, valid till (.+)$`).exec(item))
      ) {
        list.items.push({ number: m[1], party: m[2], amount: moneyValue(m[3]), until: m[4] })
        continue
      }
      ensure().extra.push(line)
      continue
    }
    list = null
    if ((m = /^Waiting for approval: (\d+) leave requests?, (\d+) attendance corrections?\.$/.exec(line))) {
      report.approvals = { leave: intOf(m[1]), corrections: intOf(m[2]) }
      block = null
    } else if (
      (m = /^Attendance yesterday( \(whole company\))?: (\d+) present, (\d+) absent, (\d+) late\.$/.exec(
        line,
      ))
    ) {
      report.attendance = {
        wholeCompany: !!m[1],
        present: intOf(m[2]),
        absent: intOf(m[3]),
        late: intOf(m[4]),
      }
      block = null
    } else if ((m = /^Coming up: (.+) holiday on (.+)\.$/.exec(line))) {
      report.holiday = { name: m[1], on: m[2] }
      block = null
    } else if ((m = /^Leads yesterday: (\d+) website enquir(?:y|ies), (\d+) (?:Anu|Alisha) calls?\.$/.exec(line))) {
      ensure().leads = { web: intOf(m[1]), anu: intOf(m[2]) }
    } else if ((m = /^Still new, not contacted: (\d+)(?: \((\d+) waiting over 2 days\))?\.$/.exec(line))) {
      ensure().stillNew = { count: intOf(m[1]), waiting: intOf(m[2]) }
    } else if (
      (m = new RegExp(
        `^Quotations yesterday: (\\d+) sent \\(${MONEY}\\), (\\d+) won \\(${MONEY}\\)\\.$`,
      ).exec(line))
    ) {
      ensure().quotes = {
        sent: intOf(m[1]),
        sentAmount: moneyValue(m[2]),
        won: intOf(m[3]),
        wonAmount: moneyValue(m[4]),
      }
    } else if (line === "Expiring in 3 days, follow up:") {
      const items: ExpiringItem[] = []
      list = { kind: "expiring", items }
      ensure().expiring = items
    } else if ((m = new RegExp(`^Open pipeline: (\\d+) sent quotations? worth ${MONEY}\\.$`).exec(line))) {
      ensure().pipeline = { count: intOf(m[1]), amount: moneyValue(m[2]) }
    } else if (
      (m = new RegExp(
        `^Overdue invoices: (\\d+) \\(${MONEY}\\)\\.(?: Due in the next 3 days: (\\d+) \\(${MONEY}\\)\\.)?$`,
      ).exec(line))
    ) {
      ensure().overdue = {
        count: intOf(m[1]),
        amount: moneyValue(m[2]),
        dueSoon: m[3] ? { count: intOf(m[3]), amount: moneyValue(m[4]) } : null,
      }
    } else if (line === "Biggest overdue:") {
      const items: OverdueItem[] = []
      list = { kind: "overdue", items }
      ensure().biggest = items
    } else if ((m = new RegExp(`^Payments received yesterday: (\\d+) \\(${MONEY}\\)\\.$`).exec(line))) {
      ensure().received = { count: intOf(m[1]), amount: moneyValue(m[2]) }
    } else if ((m = /^(.+):$/.exec(line))) {
      block = emptyBlock(m[1])
      report.companies.push(block)
    } else if (block) {
      ;(block as UpdateBlock).extra.push(line)
    } else {
      report.extra.push(line)
    }
  }
  return report
}

/** A company block with nothing that needs anyone: no money owed, none in, no leads, no quotes. */
export function isQuietBlock(b: UpdateBlock | null | undefined): boolean {
  if (!b || b.extra.length) return false
  const zero = (x: Record<string, unknown> | null | undefined, ...keys: string[]) =>
    !x || keys.every((k) => !x[k])
  return (
    zero(b.overdue, "count") &&
    !b.overdue?.dueSoon?.count &&
    !b.biggest?.length &&
    zero(b.received, "count") &&
    zero(b.leads, "web", "anu") &&
    zero(b.stillNew, "count") &&
    zero(b.quotes, "sent", "won") &&
    !b.expiring?.length &&
    zero(b.pipeline, "count")
  )
}

export type TrendPoint = { day: string; value: number }

/**
 * One number per earlier daily update in the thread, oldest first, ending with
 * this post: the bars under a company. `posts` are `{ day, report }` (day as
 * YYYY-MM-DD); `pick(block)` returns the number or null. At most `size` points.
 */
export function updateTrend(
  posts: { day: string; report: TeamUpdate | null }[] | null | undefined,
  day: string,
  company: string | null,
  pick: (b: UpdateBlock) => number | null,
  size = 7,
): TrendPoint[] {
  const out: TrendPoint[] = []
  for (const p of posts || []) {
    if (!p?.report || !p.day || p.day > day) continue
    const b = p.report.companies.find((c) => (c.name || "") === (company || ""))
    const v = b ? pick(b) : null
    if (v == null) continue
    const at = out.findIndex((o) => o.day === p.day)
    if (at >= 0) out[at] = { day: p.day, value: v }
    else out.push({ day: p.day, value: v })
  }
  return out.sort((a, b) => (a.day < b.day ? -1 : 1)).slice(-size)
}

/** "₹1,18,567" -> "₹1.19L", for a tile that must stay short. */
export function shortMoney(n: number): string {
  const v = Math.abs(Number(n) || 0)
  const sign = Number(n) < 0 ? "-" : ""
  if (v >= 1e7) return `${sign}₹${(v / 1e7).toFixed(2).replace(/\.?0+$/, "")}Cr`
  if (v >= 1e5) return `${sign}₹${(v / 1e5).toFixed(2).replace(/\.?0+$/, "")}L`
  if (v >= 1e3) return `${sign}₹${(v / 1e3).toFixed(1).replace(/\.0$/, "")}K`
  return `${sign}₹${Math.round(v)}`
}
