// Anu in Team chat: the phone and the console must understand a sentence the
// same way and answer it in the same words. Both are rule-based (no model), so
// this test runs each sample through BOTH ports and asserts they agree.
//   Ortex.Admin/src/lib/anuIntent.js, anuReply.js, chat.js  (source of truth)
//   Ortex.Mobile/src/domain/anuIntent.ts, anuReply.ts, chat.ts  (the ports)

import assert from "node:assert/strict"
import { dirname, resolve } from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"

import { loadModule, loadTs } from "./loadTs.mjs"

const here = dirname(fileURLToPath(import.meta.url))
const adminIntent = await loadModule(resolve(here, "../../Ortex.Admin/src/lib/anuIntent.js"))
const adminReply = await loadModule(resolve(here, "../../Ortex.Admin/src/lib/anuReply.js"))
const adminChat = await loadModule(resolve(here, "../../Ortex.Admin/src/lib/chat.js"))
const intent = await loadTs("domain/anuIntent.ts")
const reply = await loadTs("domain/anuReply.ts")
const chat = await loadTs("domain/chat.ts")

const SAMPLES = [
  "Send to sales team: meeting at 5",
  "tell accounts that INV-7 is paid",
  "announce to everyone office closed tomorrow",
  "sales team ko bolo meeting at 5",
  "sabko meeting 4 baje bolo",
  "tell me about new leads",
  "Who is not in today?",
  "sales ki attendance",
  "kaun aaya aaj",
  "daily update",
  "accounts report",
  "show QT-2026-014",
  "sent quotations for sharma",
  "new leads this week",
  "price of satin lanyard",
  "+91 98765 43210",
  "customer mehta",
  "What needs my attention today?",
  "sales this month",
  "How do I record a payment?",
  "what's new",
  "hello",
  "Bright Corp",
  "how many leads today",
  "how are we doing this month",
  "product XYZ not in stock?",
  "check in with Ravi about QT-12",
  "summary of all quotations",
  "report on all leads",
  "send all quotations expiring this week",
  "who all came late today",
  "alisha calls this week",
  "anu calls this week",
  "",
]

test("the phone parses every sample exactly as the console does", () => {
  for (const s of SAMPLES) assert.deepEqual(intent.parseIntent(s), adminIntent.parseIntent(s), s)
})

test("a few intents, stated plainly", () => {
  assert.deepEqual(intent.parseIntent("tell accounts that INV-7 is paid"), {
    intent: "send_team",
    team: "accounts",
    body: "INV-7 is paid",
  })
  assert.deepEqual(intent.parseIntent("Who is not in today?"), { intent: "attendance", team: null })
  assert.equal(intent.parseIntent("tell me about new leads").intent, "enquiries")
  // Bare "all" is not Everyone, "how many" is not help, "not in" / "check in" alone are not attendance.
  const cases = [
    ["how many leads today", "enquiries"],
    ["how are we doing this month", "sales_summary"],
    ["product XYZ not in stock?", "products"],
    ["check in with Ravi about QT-12", "quotation"],
    ["summary of all quotations", "quotation"],
    ["report on all leads", "enquiries"],
    ["send all quotations expiring this week", "quotation"],
    ["who all came late today", "attendance"],
  ]
  for (const [text, want] of cases) assert.equal(intent.parseIntent(text).intent, want, text)
  assert.equal(intent.parseIntent("who all came late today").team, null)
})

test("replies are written in the same words on both", () => {
  const b = {
    new_enquiries: { count: 2, waiting_over_2_days: 1 },
    anu_calls_to_return: { count: 1, support_complaints: 0 },
    quotations: {
      expiring_within_3_days: [{ number: "QT-1", customer: "Bright", value: "₹1,000" }],
      already_expired_but_still_sent: [],
      waiting_a_week_or_more: [{ number: "QT-2" }],
      open_pipeline_value: "₹5,000",
    },
  }
  assert.equal(reply.briefingReply(b), adminReply.briefingReply(b))
  const q = {
    total: 2,
    total_value: "₹9",
    results: [{ number: "QT-1", customer: "A", value: "₹4", status: "Sent", valid_until: "1 Oct 2026" }],
  }
  assert.equal(reply.quotationsReply(q, { query: "a" }), adminReply.quotationsReply(q, { query: "a" }))
  assert.equal(reply.greetReply("Priya"), adminReply.greetReply("Priya"))
  assert.equal(reply.unknownReply("zzz"), adminReply.unknownReply("zzz"))
  assert.doesNotMatch(reply.greetReply("Priya"), /[—–]/)
})

test("chat rules agree: titles, previews, ticks, order, unread", () => {
  const me = { id: "me", name: "Louis", last_read_at: "2026-09-23T10:05:00Z" }
  const priya = { id: "p", name: "Priya Thakur", last_read_at: "2026-09-23T10:01:00Z" }
  const convs = [
    {
      id: "d",
      kind: "direct",
      members: [me, priya],
      unread: 2,
      muted: false,
      activity_at: "2026-09-23T10:00:00Z",
      last_message: { sender_id: "p", kind: "text", body: "hi  there" },
    },
    {
      id: "t",
      kind: "team",
      team: "sales",
      title: "Sales team",
      members: [me, priya],
      unread: 1,
      muted: true,
      activity_at: "2026-09-23T11:00:00Z",
      last_message: { sender_id: null, kind: "bot", body: "Attendance" },
    },
    {
      id: "a",
      kind: "assistant",
      members: [me],
      unread: 0,
      muted: false,
      activity_at: "2026-01-01T00:00:00Z",
      last_message: null,
    },
  ]
  for (const c of convs) {
    assert.equal(chat.conversationTitle(c, "me"), adminChat.conversationTitle(c, "me"))
    assert.equal(chat.previewText(c, "me"), adminChat.previewText(c, "me"))
  }
  assert.deepEqual(
    chat.sortInbox(convs).map((c) => c.id),
    adminChat.sortInbox(convs).map((c) => c.id),
  )
  assert.equal(chat.totalUnread(convs), adminChat.totalUnread(convs))
  const msg = { created_at: "2026-09-23T10:00:00Z" }
  assert.equal(chat.tickState(msg, convs[0], "me"), adminChat.tickState(msg, convs[0], "me"))
  assert.equal(chat.tickState(msg, convs[0], "me"), "read")
  assert.equal(
    chat.attachmentPath("c", "My PO (final).pdf", "u"),
    adminChat.attachmentPath("c", "My PO (final).pdf", "u"),
  )
})

test("daily team update parses the same on both sides", () => {
  const accounts = [
    "Good morning, Accounts team. Your update for Saturday, 5 December.",
    "Ortex Industries Private Limited:",
    "Overdue invoices: 3 (₹1,18,567). Due in the next 3 days: 1 (₹2,000).",
    "Biggest overdue:",
    "- INV-2627-0013, Prajapatti, Pvt, Ltd, ₹1,10,000, 48 days late",
    "- INV-2627-0025, Shree someswar novelty, ₹71, 1 day late",
    "Payments received yesterday: 1 (₹1,000).",
    "MEDINETIX HEALTHCARE PRIVATE LIMITED:",
    "Overdue invoices: 0 (₹0).",
    "Payments received yesterday: 0 (₹0).",
    "Waiting for approval: 1 leave request, 2 attendance corrections.",
    "Attendance yesterday (whole company): 6 present, 1 absent, 2 late.",
    "Coming up: Christmas holiday on Friday, 25 December.",
  ].join("\n")
  const sales = [
    "Good morning, Sales team. Your update for Monday, 7 December.",
    "Leads yesterday: 1 website enquiry, 3 Anu calls.",
    "Still new, not contacted: 4 (2 waiting over 2 days).",
    "Quotations yesterday: 2 sent (₹40,000), 1 won (₹12,500).",
    "Expiring in 3 days, follow up:",
    "- QTN-2627-0042, Acme, ₹9,999, valid till 9 Dec",
    "Open pipeline: 5 sent quotations worth ₹3,02,000.",
    "Something new the database added.",
  ].join("\n")
  for (const body of [accounts, sales, "Attendance now: 3 in.", ""]) {
    assert.deepEqual(chat.parseTeamUpdate(body), adminChat.parseTeamUpdate(body))
  }
  const r = chat.parseTeamUpdate(accounts)
  assert.equal(r.companies[0].biggest[0].party, "Prajapatti, Pvt, Ltd")
  assert.equal(r.companies[0].biggest[0].amount, 110000)
  assert.equal(r.companies[0].biggest[1].daysLate, 1)
  assert.deepEqual(r.companies[0].overdue.dueSoon, { count: 1, amount: 2000 })
  assert.equal(chat.isQuietBlock(r.companies[1]), true)
  assert.equal(chat.isQuietBlock(r.companies[0]), false)
  assert.deepEqual(r.approvals, { leave: 1, corrections: 2 })
  assert.equal(r.holiday.name, "Christmas")
  const s = chat.parseTeamUpdate(sales)
  assert.equal(s.companies[0].name, null)
  assert.equal(s.companies[0].expiring[0].until, "9 Dec")
  assert.deepEqual(s.companies[0].extra, ["Something new the database added."])
  assert.equal(chat.parseTeamUpdate("Attendance now: 3 in."), null)
  assert.equal(
    chat.tidyCompanyName("MEDINETIX HEALTHCARE PRIVATE LIMITED"),
    adminChat.tidyCompanyName("MEDINETIX HEALTHCARE PRIVATE LIMITED"),
  )
  assert.equal(chat.shortMoney(118567), "₹1.19L")
  assert.equal(chat.shortMoney(118567), adminChat.shortMoney(118567))
  const posts = [
    { day: "2026-12-04", report: r },
    { day: "2026-12-05", report: r },
    { day: "2026-12-09", report: r },
  ]
  const pick = (b) => b.overdue?.amount ?? null
  assert.deepEqual(
    chat.updateTrend(posts, "2026-12-05", "Ortex Industries Private Limited", pick),
    adminChat.updateTrend(posts, "2026-12-05", "Ortex Industries Private Limited", pick),
  )
  assert.equal(chat.updateTrend(posts, "2026-12-05", "Ortex Industries Private Limited", pick).length, 2)
})
