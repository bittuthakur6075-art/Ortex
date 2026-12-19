// Edge Function: push-notify
//
// Sends the phone app's alerts through Firebase Cloud Messaging, so they arrive
// even when the app is closed: new leads (0031), leave and correction requests
// and decisions (0038), Team chat (0047), payslips released, claims decided and
// suspicious punches to review (0074).
//
// Called by those migrations' triggers through pg_net with `{ table, id }` and
// an `x-push-secret` header; never by a browser. Deployed with --no-verify-jwt because pg_net sends no user JWT; the
// shared secret is the guard instead.
//
// WHO: active staff whose profile grants the lead's module (the console's own
// rule, has_module_access): `enquiries` for a website lead,
// `voice-leads` for one of Anu's calls; admins get both; and since 0075 only
// people whose profiles.companies holds the enquiry's company_id (the Super
// Admin reaches every company). Leave, pay, chat and punch alerts are shared
// across companies and go out as before. WHAT: the same words
// and the same notification id the app builds itself (Ortex.Mobile
// src/domain/notifications.ts: `enq-new-<id>`, `voice-new-<id>`), sent as the
// Android tag, so when the app is alive and posts its own richer copy (with
// Call / WhatsApp buttons), the two replace each other instead of stacking.
//
// Every send goes through deliver(): active people only, every phone each of
// them has registered, minus phones that muted the category in their
// Notification settings (push_devices.muted, 0074); tokens FCM reports as gone
// are deleted.
//
// Anu saves a call several times as it goes (each capture is a row), so a voice
// row rings only when it is the FIRST capture from that number in 15 minutes.
//
// Deploy:
//   supabase functions deploy push-notify --no-verify-jwt
//   supabase secrets set PUSH_NOTIFY_SECRET=<same value as the Vault secret>
//   supabase secrets set FIREBASE_SERVICE_ACCOUNT="$(cat service-account.json)"

import { createClient } from "https://esm.sh/@supabase/supabase-js@2"
import { json } from "../_shared/http.ts"
import { type PushMessage, sendToTokens, serviceAccount } from "../_shared/fcm.ts"
import { secretsMatch } from "../_shared/guard.ts"
import { claimPush, mutes, payslipPush } from "../_shared/pushText.ts"
import { isMailerConfigured, sendMail, consoleUrl } from "../_shared/mailer.ts"
import { newLeadEmail } from "../_shared/emails.ts"

// Must equal VOICE_SOURCE in Ortex.Mobile/src/domain/voice.ts.
const VOICE_SOURCE = "Voice assistant (Anu)"
const CAPTURE_WINDOW_MS = 15 * 60 * 1000
// Must equal CHANNEL_LEADS in Ortex.Mobile/src/lib/push.ts.
const CHANNEL_LEADS = "leads_v3"

const digits = (s: unknown) => String(s || "").replace(/\D/g, "").slice(-10)
const pretty = (d: string) => (d.length === 10 ? `${d.slice(0, 5)} ${d.slice(5)}` : d)
const clean = (s: unknown) => String(s || "").trim()

type Doc = Record<string, any>
type SA = NonNullable<ReturnType<typeof serviceAccount>>

const TABLES = ["enquiries", "leave_requests", "regularisations", "chat_messages", "payslips", "reimbursement_claims", "attendance_punches"]

/**
 * Send one message to every phone of these people that wants this category.
 * Inactive people are skipped; tokens FCM says are gone are deleted.
 */
// deno-lint-ignore no-explicit-any
async function deliver(db: any, sa: SA, recipients: string[], category: string, msg: PushMessage) {
  const ids = [...new Set(recipients.filter(Boolean))]
  if (!ids.length) return { skipped: "nobody to tell" }
  // "not false" rather than "true": a profile with no value counts as active.
  const { data: people } = await db.from("profiles").select("id").in("id", ids).not("active", "is", false)
  const active = (people || []).map((p: { id: string }) => p.id)
  if (!active.length) return { skipped: "nobody active" }
  let { data: devices, error } = await db.from("push_devices").select("token, muted").in("user_id", active)
  // Before 0074 there is no muted column: send to every phone, as before.
  if (error) ({ data: devices } = await db.from("push_devices").select("token").in("user_id", active))
  const tokens = [
    ...new Set(
      ((devices || []) as { token: string; muted?: unknown }[]).filter((d) => !mutes(d.muted, category)).map((d) => d.token),
    ),
  ]
  if (!tokens.length) return { skipped: "no registered phones" }
  try {
    const results = await sendToTokens(sa, tokens, msg)
    const gone = results.filter((r) => r.unregistered).map((r) => r.token)
    if (gone.length) await db.from("push_devices").delete().in("token", gone)
    return {
      sent: results.filter((r) => r.ok).length,
      failed: results.filter((r) => !r.ok && !r.unregistered).map((r) => r.error),
      removed: gone.length,
    }
  } catch (e) {
    console.error("push-notify: send failed", e)
    return { error: String((e as Error)?.message || e) }
  }
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "POST only" }, 405)

  const expected = Deno.env.get("PUSH_NOTIFY_SECRET") || ""
  if (!expected || !secretsMatch(req.headers.get("x-push-secret") || "", expected)) {
    return json({ error: "unauthorised" }, 401)
  }
  const { table, id } = (await req.json().catch(() => ({}))) as { table?: string; id?: string }
  if (!id || !TABLES.includes(table || "")) {
    return json({ error: `expected { table: ${TABLES.join(" | ")}, id }` }, 400)
  }
  // Without Firebase there is no push, but a new lead is still emailed (below).
  const sa = serviceAccount()
  if (!sa && table !== "enquiries") return json({ skipped: "FIREBASE_SERVICE_ACCOUNT is not set" })

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  })

  if (table === "chat_messages") return json(await chatMessage(db, sa!, id))
  if (table === "payslips" || table === "reimbursement_claims") return json(await payAlert(db, sa!, table, id))
  if (table === "attendance_punches") return json(await flaggedPunch(db, sa!, id))

  if (table === "leave_requests" || table === "regularisations") {
    return json(await attendanceApproval(db, sa!, table, id))
  }

  const { data: row } = await db.from("enquiries").select("id, doc, created_at, company_id").eq("id", id).maybeSingle()
  if (!row) return json({ skipped: "not found" })
  const doc = (row.doc || {}) as Doc
  if ((doc.status || "new") !== "new") return json({ skipped: "not new" })

  const voice = doc.source === VOICE_SOURCE
  const phone = digits(doc.customer?.phone)

  if (voice && phone) {
    // An earlier capture of the same call already rang.
    const since = new Date(new Date(row.created_at).getTime() - CAPTURE_WINDOW_MS).toISOString()
    const { data: earlier } = await db
      .from("enquiries")
      .select("id, doc")
      .eq("company_id", row.company_id)
      .gte("created_at", since)
      .lt("created_at", row.created_at)
      .limit(50)
    const sameCall = (earlier || []).some(
      (r: { doc: Doc }) => r.doc?.source === VOICE_SOURCE && digits(r.doc?.customer?.phone) === phone,
    )
    if (sameCall) return json({ skipped: "later capture of a call already announced" })
  }

  const mailed = await leadEmail(db, row, doc, voice)
  if (!sa) return json({ skipped: "FIREBASE_SERVICE_ACCOUNT is not set", mailed })

  // Who may see it.
  const module = voice ? "voice-leads" : "enquiries"
  // has_module_access(), in TS: the Super Admin reaches everything; while the
  // module is switched on (migration 0053, module_controls), Admins reach it
  // unless it was taken off the Admin role, and everyone gets their role's
  // grants (migration 0032, role_permissions) plus their own extras.
  const { data: people } = await db.from("profiles").select("id, role, modules, modules_hidden, active, companies")
  const { data: grants } = await db.from("role_permissions").select("role, modules")
  // Missing table (0053 not pushed) or no row: on, Admins included.
  const { data: control } = await db
    .from("module_controls")
    .select("enabled, admin_access")
    .eq("key", module)
    .maybeSingle()
  const enabled = control?.enabled !== false
  const adminAccess = control?.admin_access !== false
  const byRole = new Map<string, string[]>(
    (grants || []).map((g: Doc) => [g.role as string, Array.isArray(g.modules) ? g.modules : []]),
  )
  const allowed = (people || [])
    .filter((p: Doc) => p.active !== false)
    // has_company_access() (migration 0075): the Super Admin, or the enquiry's company is in their list.
    .filter((p: Doc) => p.role === "super_admin" || (Array.isArray(p.companies) && p.companies.includes(row.company_id)))
    .filter(
      (p: Doc) =>
        p.role === "super_admin" ||
        (enabled &&
          // Hidden from this one person by the Super Admin (migration 0055).
          !(Array.isArray(p.modules_hidden) && p.modules_hidden.includes(module)) &&
          ((p.role === "admin" && adminAccess) ||
            (Array.isArray(p.modules) && p.modules.includes(module)) ||
            (byRole.get(p.role) || []).includes(module))),
    )
    .map((p: Doc) => p.id as string)
  if (!allowed.length) return json({ skipped: "nobody has access" })

  // The words, as the app writes them.
  const name = clean(doc.customer?.name) || clean(doc.customer?.company) || "Unknown contact"
  const company = clean(doc.customer?.company)
  const wanted = clean(doc.productInterest) || "Nothing captured yet"
  const city = clean(doc.customer?.address).split(",")[0].trim()
  const detail = [wanted, phone ? pretty(phone) : "No number", voice ? "" : city, voice ? "" : clean(doc.source)]
    .filter(Boolean)
    .join(" · ")
  const title = voice
    ? `${name} spoke to Alisha`
    : company && company !== name
      ? `New enquiry · ${name} (${company})`
      : `New enquiry · ${name}`
  const tag = voice ? `voice-new-${row.id}` : `enq-new-${row.id}`

  return json({
    mailed,
    ...(await deliver(db, sa, allowed, voice ? "voice" : "enquiries", {
      title,
      body: detail,
      tag,
      channelId: CHANNEL_LEADS,
      visibility: "PUBLIC",
      priority: "PRIORITY_MAX",
      // Read by Ortex.Mobile's response listener (domain/pushTarget.ts pushRoute).
      data: {
        id: tag,
        targetScreen: voice ? "VoiceCallDetail" : "EnquiryDetail",
        targetId: String(row.id),
        phone,
        title,
        remote: "1",
        kind: "lead",
      },
    })),
  })
})

// ---- new-lead email (owner's decision 2026-12-19) -------------------------------------------------
//
// One email per new lead (an enquiry, or the first capture of an Alisha call)
// to the Control centre recipient (settings.notifications.recipient), unless
// notifications.leadEmailEnabled is false. Never fails the push: any error is
// logged and reported as `mailed: "failed"`.

async function leadEmail(db: any, row: Doc, doc: Doc, voice: boolean): Promise<string> {
  try {
    if (!isMailerConfigured()) return "mailer not set up"
    const { data: settings } = await db.from("settings").select("doc").eq("id", true).maybeSingle()
    const n = (settings?.doc?.notifications || {}) as Doc
    if (n.leadEmailEnabled === false) return "off"
    const to = clean(n.recipient)
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return "no recipient"
    const { data: company } = row.company_id
      ? await db.from("companies").select("doc").eq("id", row.company_id).maybeSingle()
      : { data: null }
    const companyName = clean(company?.doc?.company?.name)
    const c = (doc.customer || {}) as Doc
    const name = clean(c.name) || clean(c.company)
    const product = clean(doc.productInterest)
    const created = new Date(row.created_at)
    const when = `${clockIST(row.created_at)}, ${created.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })}`
    const source = voice ? "Call with Alisha" : clean(doc.source) || "Website"
    const forCompany = companyName && !/ortex/i.test(companyName) ? ` · ${companyName}` : ""
    await sendMail({
      to,
      subject: `New lead: ${name || "a new customer"}${product ? ` wants ${product}` : ""}`,
      html: newLeadEmail({
        to,
        name: clean(c.name) || undefined,
        company: clean(c.company) || undefined,
        phone: clean(c.phone) || undefined,
        email: clean(c.email) || undefined,
        city: clean(c.address).split(",")[0].trim() || undefined,
        product: product || undefined,
        quantity: clean(doc.quantity) || undefined,
        source: source + forCompany,
        message: clean(doc.message) || undefined,
        receivedAt: when,
        leadUrl: voice ? `${consoleUrl()}/crm?tab=voice` : `${consoleUrl()}/enquiries/${row.id}`,
      }),
    })
    return "sent"
  } catch (err) {
    console.error("lead email failed", row?.id, err)
    return "failed"
  }
}

// ---- attendance approvals (migration 0038) ------------------------------------------------------
//
// A new leave request or correction goes to the admins (never to the person
// who asked); a decision goes to the person who asked. The tag is the same id
// the phone uses when it posts these itself from realtime, so the two copies
// replace each other.

const REMINDERS_CHANNEL = "reminders_v3" // Ortex.Mobile/src/lib/push.ts CHANNEL_REMINDERS
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
const dayWords = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`)
  return `${DOW[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`
}
const clockIST = (ts: string) => {
  const d = new Date(new Date(ts).getTime() + 330 * 60000)
  const h = d.getUTCHours()
  return `${h % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`
}

// The admins who can decide a request or a flagged punch: an admin role
// (leave_decide / regularise_decide / attendance_review check is_admin) who can
// also open the Team section, attendance-team, under the Super Admin's switches
// and hide list (module_access_for, migration 0065). Never the person it is about.
// deno-lint-ignore no-explicit-any
async function decidersFor(db: any, people: any[], about: string): Promise<string[]> {
  const admins = people.filter((p) => p.active !== false && (p.role === "admin" || p.role === "super_admin") && p.id !== about)
  const checks = await Promise.all(admins.map((p) => db.rpc("module_access_for", { p_user: p.id, p_module: "attendance-team" })))
  // Before 0065 is pushed the RPC is missing (PostgREST PGRST202, Postgres
  // 42883): fall back to every admin, as before. Any other error drops that
  // admin, so a failing check never widens who is told.
  return admins
    .filter((p, i) => {
      const err = checks[i].error
      if (!err) return checks[i].data === true
      if (err.code === "PGRST202" || err.code === "42883") return true
      console.error("push-notify: module_access_for failed for", p.id, err.code, err.message)
      return false
    })
    .map((p) => p.id as string)
}

// A punch the server flagged as suspicious (migration 0074 sends only own_code
// and other_site; a field rep's routine no_code punch would ring every admin
// twice a day per rep). Same screen and same switch as leave and corrections.
const FLAG_WORDS: Record<string, string> = {
  own_code: "scanned a code they opened themselves",
  other_site: "scanned at a station not assigned to them",
  no_code: "marked without scanning a code",
}

// deno-lint-ignore no-explicit-any
async function flaggedPunch(db: any, sa: SA, id: string) {
  const { data: row } = await db.from("attendance_punches").select("id, user_id, kind, at, flags, review").eq("id", id).maybeSingle()
  if (!row || row.review !== "flagged") return { skipped: "not flagged" }
  const { data: people } = await db.from("profiles").select("id, name, email, role, active")
  // deno-lint-ignore no-explicit-any
  const person = (people || []).find((p: any) => p.id === row.user_id)
  const who = clean(person?.name) || clean(person?.email).split("@")[0] || "Someone"
  const title = `Punch to review · ${who}`
  const flags = ((row.flags || []) as string[]).map((f) => FLAG_WORDS[f] || f).join(", ")
  const body = `${row.kind === "out" ? "Check-out" : "Check-in"} at ${clockIST(row.at)}${flags ? `: ${flags}` : ""}`
  const tag = `punch-flagged-${row.id}`
  return deliver(db, sa, await decidersFor(db, people || [], row.user_id), "requests", {
    title,
    body,
    tag,
    channelId: REMINDERS_CHANNEL,
    data: { id: tag, targetScreen: "AttendanceApprovals", targetId: String(row.id), phone: "", title, remote: "1", kind: "punch" },
  })
}

// deno-lint-ignore no-explicit-any
async function attendanceApproval(db: any, sa: SA, table: string, id: string) {
  const { data: row } = await db.from(table).select("*").eq("id", id).maybeSingle()
  if (!row) return { skipped: "not found" }

  const { data: people } = await db.from("profiles").select("id, name, email, role, active")
  // deno-lint-ignore no-explicit-any
  const person = (people || []).find((p: any) => p.id === row.user_id)
  const who = clean(person?.name) || clean(person?.email).split("@")[0] || "Someone"

  const isLeave = table === "leave_requests"
  let recipients: string[]
  let title: string
  let body: string
  let targetScreen: string
  const targetId = String(row.id)

  const deciders = () => decidersFor(db, people || [], row.user_id)

  if (row.status === "pending") {
    recipients = await deciders()
    targetScreen = "AttendanceApprovals"
    if (isLeave) {
      const range = row.from_day === row.to_day ? dayWords(row.from_day) : `${dayWords(row.from_day)} to ${dayWords(row.to_day)}`
      title = `Leave request · ${who}`
      body = `${row.type_code} · ${Number(row.days)} ${Number(row.days) === 1 ? "day" : "days"} · ${range}. ${clean(row.reason)}`
    } else {
      const times = [row.in_at ? `in ${clockIST(row.in_at)}` : "", row.out_at ? `out ${clockIST(row.out_at)}` : ""].filter(Boolean).join(", ")
      title = `Correction request · ${who}`
      body = `${dayWords(row.day)}: ${times}. ${clean(row.reason)}`
    }
  } else if (isLeave && row.status === "cancelled" && row.cancelled_by && row.cancelled_by === row.user_id && row.decided_by !== row.user_id) {
    // Someone withdrew leave an admin had already approved (leave_cancel stamps
    // cancelled_by since 0065; a pending request withdrawn has decided_by = the
    // person): the admins need to know, the person does not.
    recipients = await deciders()
    const range = row.from_day === row.to_day ? dayWords(row.from_day) : `${dayWords(row.from_day)} to ${dayWords(row.to_day)}`
    title = `Leave cancelled · ${who}`
    // Their own reason is cancel_note (0065); decision_note stays the approver's.
    body = `${row.type_code} · ${range}${row.cancel_note ? `. ${clean(row.cancel_note)}` : ""}`
    targetScreen = "AttendanceApprovals"
  } else if (["approved", "rejected", "cancelled"].includes(row.status) && row.decided_by && row.decided_by !== row.user_id) {
    // To the person who asked, when someone else decided.
    recipients = [row.user_id]
    const verdict = row.status === "approved" ? "approved" : row.status === "rejected" ? "not approved" : "cancelled"
    if (isLeave) {
      const range = row.from_day === row.to_day ? dayWords(row.from_day) : `${dayWords(row.from_day)} to ${dayWords(row.to_day)}`
      title = `Your leave was ${verdict}`
      const note = row.status === "cancelled" ? row.cancel_note || row.decision_note : row.decision_note
      body = `${row.type_code} · ${range}${note ? `. ${clean(note)}` : ""}`
      targetScreen = "LeaveRequest"
    } else {
      title = `Your correction was ${verdict}`
      body = `${dayWords(row.day)}${row.decision_note ? `. ${clean(row.decision_note)}` : ""}`
      targetScreen = "AttendanceDay"
    }
  } else {
    return { skipped: "nothing to announce" }
  }

  const tag = `${isLeave ? "leave" : "corr"}-${row.status}-${row.id}`
  return deliver(db, sa, recipients, "requests", {
    title,
    body,
    tag,
    channelId: REMINDERS_CHANNEL,
    data: {
      id: tag,
      targetScreen,
      // AttendanceDay is keyed by day, the others by id.
      targetId: targetScreen === "AttendanceDay" ? String(row.day) : targetId,
      phone: "",
      title,
      remote: "1",
      kind: "requests",
    },
  })
}

// ---- Team chat (migration 0047) ----------------------------------------------------
//
// To every other member of the conversation who has not muted it and is active,
// on the phone's "Team chat" channel, tagged `chat-<conversation>` so each chat
// is one notification (the newest message replacing the last), and the phone's
// own realtime copy (features/chat/ChatNotifier.tsx) replaces it rather than
// stacking. A tap opens the thread (targetScreen ChatThread).

const CHAT_CHANNEL = "chat_v1" // Ortex.Mobile/src/lib/push.ts CHANNEL_CHAT

// deno-lint-ignore no-explicit-any
async function chatMessage(db: any, sa: SA, id: string) {
  const { data: m } = await db.from("chat_messages").select("*").eq("id", id).maybeSingle()
  if (!m || m.deleted_at || !["text", "bot"].includes(m.kind)) return { skipped: "nothing to announce" }
  const { data: conv } = await db.from("chat_conversations").select("id, kind, title").eq("id", m.conversation_id).maybeSingle()
  if (!conv || conv.kind === "assistant") return { skipped: "private thread" }

  const { data: members } = await db.from("chat_members").select("user_id, muted").eq("conversation_id", conv.id)
  // deno-lint-ignore no-explicit-any
  const rows = (members || []) as any[]
  const ids = rows.map((r) => r.user_id as string)
  const { data: people } = await db.from("profiles").select("id, name, active").in("id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"])
  // deno-lint-ignore no-explicit-any
  const byId = new Map((people || []).map((p: any) => [p.id, p]))
  const recipients = rows
    // deno-lint-ignore no-explicit-any
    .filter((r) => r.user_id !== m.sender_id && !r.muted && (byId.get(r.user_id) as any)?.active !== false)
    .map((r) => r.user_id as string)
  if (!recipients.length) return { skipped: "nobody to tell" }

  // deno-lint-ignore no-explicit-any
  const senderName = m.kind === "bot" ? "Orty" : clean((byId.get(m.sender_id) as any)?.name) || clean(m.meta?.sender_name) || "Someone"
  const first = senderName.split(/\s+/)[0]
  const title = conv.kind === "direct" ? senderName : `${first} in ${clean(conv.title) || "a group"}`
  const text = clean(m.body).replace(/\s+/g, " ")
  const body = text
    ? text.slice(0, 240)
    : m.attachment
      ? String(m.attachment?.type || "").startsWith("image/") ? "Photo" : "Sent a file"
      : "New message"

  const tag = `chat-${conv.id}`
  return deliver(db, sa, recipients, "chat", {
    title,
    body,
    tag,
    channelId: CHAT_CHANNEL,
    data: { id: `chat-msg-${m.id}`, targetScreen: "ChatThread", targetId: String(conv.id), phone: "", title, remote: "1", chat: "1", kind: "chat" },
  })
}

// ---- My pay (migration 0074) --------------------------------------------------------
//
// To the employee when their payslip is released (the run is paid, or a
// withheld slip is released), and to the claimant when someone else approves
// or rejects their reimbursement claim. Words in _shared/pushText.ts: never an
// amount, since the shade shows on a locked phone.

// deno-lint-ignore no-explicit-any
async function payAlert(db: any, sa: SA, table: string, id: string) {
  if (table === "payslips") {
    const { data: slip } = await db.from("payslips").select("id, user_id, run_id, status, released_at").eq("id", id).maybeSingle()
    if (!slip || !slip.released_at || slip.status !== "included") return { skipped: "not released" }
    const { data: run } = await db.from("pay_runs").select("month").eq("id", slip.run_id).maybeSingle()
    return deliver(db, sa, [slip.user_id], "pay", { ...payslipPush(slip, run?.month), channelId: REMINDERS_CHANNEL })
  }
  const { data: claim } = await db.from("reimbursement_claims").select("*").eq("id", id).maybeSingle()
  if (!claim || !claim.decided_by || claim.decided_by === claim.user_id) return { skipped: "nothing to announce" }
  const out = claimPush(claim)
  if (!out) return { skipped: "not decided" }
  return deliver(db, sa, [claim.user_id], "pay", { ...out, channelId: REMINDERS_CHANNEL })
}
