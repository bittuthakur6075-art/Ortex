// Pure helpers for Team chat (pages/Chat.jsx, migration 0045): how a
// conversation is named, what its preview line says, when a message counts as
// read, and how a thread is grouped into days and runs. No React, no Supabase,
// so every rule here is tested in chat.test.js.

const MIN = 60 * 1000
const DAY = 24 * 60 * MIN

/** A run of bubbles from one sender breaks after this gap, like WhatsApp. */
export const RUN_GAP_MS = 5 * MIN

/** Group and team chats show each sender's name; a direct chat does not need to. */
export const isMultiPerson = (conv) => conv?.kind === "group" || conv?.kind === "team"

export const firstName = (name) => String(name || "").trim().split(/\s+/)[0] || "Someone"

/** The other person in a direct chat (null for groups and the Anu thread). */
export function peerOf(conv, meId) {
  if (conv?.kind !== "direct") return null
  return (conv.members || []).find((m) => m.id !== meId) || null
}

export function conversationTitle(conv, meId) {
  if (!conv) return ""
  if (conv.kind === "assistant") return "Orty"
  if (conv.kind === "group" || conv.kind === "team") return conv.title || "Group"
  return peerOf(conv, meId)?.name || "Former colleague"
}

/** A group's member line: "You, Priya, Rahul". */
export function memberLine(conv, meId) {
  const members = conv?.members || []
  const others = members.filter((m) => m.id !== meId).map((m) => firstName(m.name))
  return (members.some((m) => m.id === meId) ? ["You", ...others] : others).join(", ")
}

export function isImage(att) {
  return Boolean(att && String(att.type || "").startsWith("image/"))
}

/** What the inbox row says under the name. */
export function previewText(conv, meId) {
  const last = conv?.last_message
  if (!last) return conv?.kind === "assistant" ? "Ask about leads, quotations or how to use the console" : "No messages yet"
  if (last.deleted) return last.sender_id === meId ? "You deleted this message" : "This message was deleted"
  const content = last.body
    ? oneLine(last.body)
    : last.attachment
      ? isImage(last.attachment) ? "Photo" : `File: ${last.attachment.name || "attachment"}`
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

export const oneLine = (text) => String(text || "").replace(/\s+/g, " ").trim()

/**
 * Tick state of MY message: "pending" and "failed" are local sends; "read" once
 * every other member has read up to it; otherwise "sent". Anyone who left the
 * group simply stops counting.
 */
export function tickState(message, conv, meId) {
  if (message.local) return message.local // "pending" | "failed"
  const others = (conv?.members || []).filter((m) => m.id !== meId)
  if (!others.length) return "sent"
  const at = Date.parse(message.created_at)
  const allRead = others.every((m) => m.last_read_at && Date.parse(m.last_read_at) >= at)
  return allRead ? "read" : "sent"
}

/** Inbox time: "14:05" today, "Yesterday", the weekday this week, else "12/09/26". */
export function inboxTime(ts, now = Date.now()) {
  if (!ts) return ""
  const d = new Date(ts)
  const days = dayDiff(d, new Date(now))
  if (days === 0) return clock(d)
  if (days === 1) return "Yesterday"
  if (days < 7) return d.toLocaleDateString("en-IN", { weekday: "long" })
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "2-digit", year: "2-digit" })
}

/** The label of a day separator in a thread. */
export function dayLabel(ts, now = Date.now()) {
  const d = new Date(ts)
  const days = dayDiff(d, new Date(now))
  if (days === 0) return "Today"
  if (days === 1) return "Yesterday"
  if (days < 7) return d.toLocaleDateString("en-IN", { weekday: "long" })
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })
}

export const clock = (d) => new Date(d).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false })

function dayDiff(a, b) {
  const start = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  return Math.round((start(b) - start(a)) / DAY)
}

/**
 * Messages (oldest first) as day sections, each message marked with whether it
 * starts a run (show the sender's name/avatar) and ends one (show the tail).
 */
export function threadSections(messages, now = Date.now()) {
  const sections = []
  let current = null
  messages.forEach((m, i) => {
    const label = dayLabel(m.created_at, now)
    if (!current || current.label !== label) {
      current = { label, key: `day:${m.created_at}`, items: [] }
      sections.push(current)
    }
    const prev = messages[i - 1]
    const next = messages[i + 1]
    const sameRun = (a, b) =>
      a && b && a.kind !== "system" && b.kind !== "system" && a.kind === b.kind && a.sender_id === b.sender_id &&
      Math.abs(Date.parse(b.created_at) - Date.parse(a.created_at)) < RUN_GAP_MS &&
      dayLabel(a.created_at, now) === dayLabel(b.created_at, now)
    current.items.push({ message: m, runStart: !sameRun(prev, m), runEnd: !sameRun(m, next) })
  })
  return sections
}

/** Inbox search over names, group titles and the last message. */
export function searchConversations(list, query, meId) {
  const q = oneLine(query).toLowerCase()
  if (!q) return list
  return list.filter((c) =>
    [conversationTitle(c, meId), memberLine(c, meId), c.last_message?.body]
      .some((s) => String(s || "").toLowerCase().includes(q)),
  )
}

/** Inbox order: the Anu thread pinned first, then newest activity (team channels included). */
export function sortInbox(list) {
  return [...list].sort((a, b) => {
    if (a.kind === "assistant" && b.kind !== "assistant") return -1
    if (b.kind === "assistant" && a.kind !== "assistant") return 1
    return Date.parse(b.activity_at || 0) - Date.parse(a.activity_at || 0)
  })
}

/** Unread across every conversation, ignoring muted ones (as the badge shows it). */
export function totalUnread(list) {
  return (list || []).reduce((n, c) => n + (c.muted ? 0 : Number(c.unread) || 0), 0)
}

/** A safe storage key for an upload: `<conversation>/<uuid>-<cleaned name>`. */
export function attachmentPath(conversationId, fileName, uuid) {
  const clean = String(fileName || "file")
    .normalize("NFKD")
    .replace(/[^\w.-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(-80) || "file"
  return `${conversationId}/${uuid}-${clean}`
}

export function fileSize(bytes) {
  const n = Number(bytes) || 0
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`
  return `${(n / (1024 * 1024)).toFixed(1)} MB`
}

/** Split text into plain and link segments, for rendering URLs as links. */
export function linkSegments(text) {
  const out = []
  const re = /\bhttps?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]]/gi
  let last = 0
  let m
  const s = String(text || "")
  while ((m = re.exec(s))) {
    if (m.index > last) out.push({ text: s.slice(last, m.index) })
    out.push({ text: m[0], href: m[0] })
    last = m.index + m[0].length
  }
  if (last < s.length) out.push({ text: s.slice(last) })
  return out
}

// ---- Orty's daily team update, read back into numbers ------------------------
//
// The scheduled post (`anu_daily_update`, latest definition in migration 0076)
// is plain text, which is what a push preview, a copy and an older app read.
// The thread draws it as a report card by parsing that text here; anything not
// recognised is kept as a plain line, and a post that is not a daily update
// returns null and is drawn as text. Mirrored line for line by
// Ortex.Mobile/src/domain/chat.ts (parity test test/anuIntent.test.mjs).

const MONEY = "(-?₹[\\d,]+)"

/** "₹1,10,000" -> 110000, "-₹5" -> -5. */
export function moneyValue(text) {
  const s = String(text || "")
  const n = Number(s.replace(/[^\d]/g, "")) || 0
  return s.trim().startsWith("-") ? -n : n
}

const intOf = (s) => Number(s) || 0

/** "MEDINETIX HEALTHCARE PRIVATE LIMITED" -> "Medinetix Healthcare Private Limited". */
export function tidyCompanyName(name) {
  const s = String(name || "").trim()
  if (!/[A-Z]/.test(s) || s !== s.toUpperCase()) return s
  return s.toLowerCase().replace(/(^|[\s(&/-])([a-z])/g, (_, a, b) => a + b.toUpperCase())
}

function emptyBlock(name) {
  return { name, extra: [] }
}

/** Parse one daily update; null when the text is not one. */
export function parseTeamUpdate(body) {
  const lines = String(body || "").split("\n").map((l) => l.trim()).filter(Boolean)
  const head = /^Good morning, (.+?)\. Your update for (.+?)\.$/.exec(lines[0] || "")
  if (!head) return null
  const report = { team: head[1], day: head[2], companies: [], extra: [] }
  let block = null
  let list = null
  const ensure = () => {
    if (!block) {
      block = emptyBlock(null)
      report.companies.push(block)
    }
    return block
  }
  for (const line of lines.slice(1)) {
    let m
    if (line.startsWith("- ") && list) {
      const item = line.slice(2)
      if (list.kind === "overdue" && (m = new RegExp(`^(\\S+), (.+), ${MONEY}, (\\d+) days? late$`).exec(item))) {
        list.items.push({ number: m[1], party: m[2], amount: moneyValue(m[3]), daysLate: intOf(m[4]) })
        continue
      }
      if (list.kind === "expiring" && (m = new RegExp(`^(\\S+), (.+), ${MONEY}, valid till (.+)$`).exec(item))) {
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
    } else if ((m = /^Attendance yesterday( \(whole company\))?: (\d+) present, (\d+) absent, (\d+) late\.$/.exec(line))) {
      report.attendance = { wholeCompany: !!m[1], present: intOf(m[2]), absent: intOf(m[3]), late: intOf(m[4]) }
      block = null
    } else if ((m = /^Coming up: (.+) holiday on (.+)\.$/.exec(line))) {
      report.holiday = { name: m[1], on: m[2] }
      block = null
    } else if ((m = /^Leads yesterday: (\d+) website enquir(?:y|ies), (\d+) (?:Anu|Alisha) calls?\.$/.exec(line))) {
      ensure().leads = { web: intOf(m[1]), anu: intOf(m[2]) }
    } else if ((m = /^Still new, not contacted: (\d+)(?: \((\d+) waiting over 2 days\))?\.$/.exec(line))) {
      ensure().stillNew = { count: intOf(m[1]), waiting: intOf(m[2]) }
    } else if ((m = new RegExp(`^Quotations yesterday: (\\d+) sent \\(${MONEY}\\), (\\d+) won \\(${MONEY}\\)\\.$`).exec(line))) {
      ensure().quotes = { sent: intOf(m[1]), sentAmount: moneyValue(m[2]), won: intOf(m[3]), wonAmount: moneyValue(m[4]) }
    } else if (line === "Expiring in 3 days, follow up:") {
      list = { kind: "expiring", items: [] }
      ensure().expiring = list.items
    } else if ((m = new RegExp(`^Open pipeline: (\\d+) sent quotations? worth ${MONEY}\\.$`).exec(line))) {
      ensure().pipeline = { count: intOf(m[1]), amount: moneyValue(m[2]) }
    } else if ((m = new RegExp(`^Overdue invoices: (\\d+) \\(${MONEY}\\)\\.(?: Due in the next 3 days: (\\d+) \\(${MONEY}\\)\\.)?$`).exec(line))) {
      ensure().overdue = { count: intOf(m[1]), amount: moneyValue(m[2]), dueSoon: m[3] ? { count: intOf(m[3]), amount: moneyValue(m[4]) } : null }
    } else if (line === "Biggest overdue:") {
      list = { kind: "overdue", items: [] }
      ensure().biggest = list.items
    } else if ((m = new RegExp(`^Payments received yesterday: (\\d+) \\(${MONEY}\\)\\.$`).exec(line))) {
      ensure().received = { count: intOf(m[1]), amount: moneyValue(m[2]) }
    } else if ((m = /^(.+):$/.exec(line))) {
      block = emptyBlock(m[1])
      report.companies.push(block)
    } else if (block) {
      block.extra.push(line)
    } else {
      report.extra.push(line)
    }
  }
  return report
}

/** A company block with nothing that needs anyone: no money owed, none in, no leads, no quotes. */
export function isQuietBlock(b) {
  if (!b || b.extra.length) return false
  const zero = (x, ...keys) => !x || keys.every((k) => !x[k])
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

/**
 * One number per earlier daily update in the thread, oldest first, ending with
 * this post: the bars under a company. `posts` are `{ day, report }` (day as
 * YYYY-MM-DD); `pick(block)` returns the number or null. At most `size` points.
 */
export function updateTrend(posts, day, company, pick, size = 7) {
  const out = []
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
export function shortMoney(n) {
  const v = Math.abs(Number(n) || 0)
  const sign = Number(n) < 0 ? "-" : ""
  if (v >= 1e7) return `${sign}₹${(v / 1e7).toFixed(2).replace(/\.?0+$/, "")}Cr`
  if (v >= 1e5) return `${sign}₹${(v / 1e5).toFixed(2).replace(/\.?0+$/, "")}L`
  if (v >= 1e3) return `${sign}₹${(v / 1e3).toFixed(1).replace(/\.0$/, "")}K`
  return `${sign}₹${Math.round(v)}`
}
