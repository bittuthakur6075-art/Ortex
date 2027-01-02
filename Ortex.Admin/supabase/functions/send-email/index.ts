// Sends the console's document emails from the server, in the shared design
// (_shared/emails.ts): a new invoice's copy to the Control centre recipient,
// a quotation to its customer, and a test email to the caller.
//
// POST { kind: "invoice" | "quotation", id }  or  { kind: "test" }
//
// Signed-in staff only (JWT verification stays on). The record is read with
// the CALLER's session, so RLS decides: their modules and their companies
// (has_company_access, migration 0075). A record they cannot read is "not
// found". The company's own details (name, GSTIN, contact, saved terms) come
// from settings + companies.doc, as settingsFor() lays them in the console.
// The console (src/services/notify.js) calls this first and falls back to
// EmailJS or the person's mail app when it fails.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2"
import { cors, json } from "../_shared/http.ts"
import { QUOTA_MESSAGE, withinUserQuota } from "../_shared/guard.ts"
import { requireStaff, isAdminRole } from "../_shared/auth.ts"
import { isMailerConfigured, sendMail, consoleUrl } from "../_shared/mailer.ts"
import { invoiceNoticeEmail, quotationEmail, ORTEX, type Sender } from "../_shared/emails.ts"

// deno-lint-ignore no-explicit-any
type Doc = Record<string, any>

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const inr = (n: unknown) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(n) || 0)
const day = (iso: unknown) => {
  if (!iso) return ""
  const d = new Date(String(iso).length === 10 ? `${iso}T12:00:00+05:30` : String(iso))
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })
}
const round2 = (n: number) => Math.round(n * 100) / 100

// The tax rows a document prints: taxRows() in src/lib/pricing.js, kept in step by hand.
function taxRows(t: Doc): [string, string][] {
  // One rate names itself (0% lines beside it must not dilute it).
  const pct = (part: number) => ((t.taxable || 0) > 0 ? String(Math.round(((part || 0) / t.taxable) * 10000) / 100) : "0")
  const rates = Object.keys(t.taxByRate || {}).map(Number).filter((r) => r > 0 && t.taxByRate[r] > 0).sort((a, b) => b - a)
  if (rates.length <= 1) {
    const full = rates.length ? String(rates[0]) : pct(t.igst)
    const half = (part: number) => (rates.length ? String(rates[0] / 2) : pct(part))
    if (t.interState) return (t.igst || 0) > 0 ? [[`IGST (${full}%)`, inr(t.igst)]] : []
    const out: [string, string][] = []
    if ((t.cgst || 0) > 0) out.push([`CGST (${half(t.cgst)}%)`, inr(t.cgst)])
    if ((t.sgst || 0) > 0) out.push([`SGST (${half(t.sgst)}%)`, inr(t.sgst)])
    return out
  }
  return rates.flatMap((r): [string, string][] => {
    const amount = t.taxByRate[r]
    if (t.interState) return [[`IGST (${r}%)`, inr(amount)]]
    const half = round2(amount / 2)
    return [[`CGST (${r / 2}%)`, inr(half)], [`SGST (${r / 2}%)`, inr(round2(amount - half))]]
  })
}

// Each line's amount is its TAXABLE value (after the line discount, before GST),
// as the printed proforma and tax invoice show it; the GST rows come below.
const docLines = (d: Doc) =>
  (Array.isArray(d.lines) ? d.lines : []).map((l: Doc) => {
    const gross = round2((Number(l.quantity) || 0) * (Number(l.rate) || 0))
    const taxable = round2(gross - (gross * (Number(l.discountPercent) || 0)) / 100)
    return { description: String(l.description || l.name || "Item"), quantity: l.quantity ?? 1, rate: inr(l.rate), total: inr(taxable) }
  })

const docTotals = (t: Doc = {}) => {
  const tax = taxRows(t)
  if (t.roundOff) tax.push(["Round off", inr(t.roundOff)])
  return { taxable: inr(t.taxable), tax, grandTotal: inr(t.grandTotal) }
}

/**
 * settingsFor(): the company's blocks laid over the global settings, block by block.
 * The company block itself never falls back, as in the console: the global one is
 * Ortex's, and its GSTIN or phone must not go out under another company's name.
 */
function settingsFor(global: Doc, company: Doc | null): Doc {
  const out: Doc = company ? { ...global, company: {} } : { ...global }
  for (const [k, v] of Object.entries(company || {})) {
    if (v && typeof v === "object" && !Array.isArray(v)) out[k] = { ...(global[k] || {}), ...v }
  }
  return out
}

function senderOf(s: Doc, companyId: string | null): Sender {
  const c = s.company || {}
  const ortex = !companyId || /ortex/i.test(String(c.name || ""))
  return {
    name: String(c.name || ORTEX.name).replace(/\s+private limited$/i, "").trim() || ORTEX.name,
    legalName: String(c.name || ORTEX.legalName),
    city: ortex ? ORTEX.city : undefined,
    address: typeof c.address === "string" && c.address.trim() ? c.address.trim() : undefined,
    gstin: c.gstin || undefined,
    phone: c.phone || undefined,
    email: c.email || undefined,
    ortex,
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors })
  if (req.method !== "POST") return json({ error: "POST only" }, 405)

  const staff = await requireStaff(req)
  if (staff instanceof Response) return staff
  if (!isMailerConfigured()) return json({ error: "Email is not set up on the server" }, 503)
  // The mailbox also carries password-reset codes: nobody may use up its day.
  if (!(await withinUserQuota("send-email", staff.userId, 40, 200))) return json({ error: QUOTA_MESSAGE }, 429)

  const body = (await req.json().catch(() => ({}))) as { kind?: string; id?: string }
  const url = Deno.env.get("SUPABASE_URL")!
  const service = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } })
  const asCaller = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    auth: { persistSession: false },
  })
  const { data: settingsRow } = await service.from("settings").select("doc").eq("id", true).maybeSingle()
  const global = (settingsRow?.doc || {}) as Doc

  try {
    if (body.kind === "test") {
      if (!isAdminRole(staff.role)) return json({ error: "Admins only" }, 403)
      if (!staff.email) return json({ error: "Your account has no email address" }, 400)
      await sendMail({
        to: staff.email,
        subject: "Ortex test email",
        html: invoiceNoticeEmail({
          to: staff.email,
          number: "TEST-0001",
          issueDate: day(new Date().toISOString()),
          customer: "Test customer",
          lines: [{ description: "This is a test. Nothing was invoiced.", quantity: 1, rate: inr(0), total: inr(0) }],
          totals: { taxable: inr(0), tax: [], grandTotal: inr(0) },
          url: `${consoleUrl()}/control?section=notifications`,
        }),
      })
      return json({ ok: true, recipient: staff.email })
    }

    if (body.kind !== "invoice" && body.kind !== "quotation") return json({ error: "kind must be invoice, quotation or test" }, 400)
    if (!body.id) return json({ error: "id is required" }, 400)
    const table = body.kind === "invoice" ? "invoices" : "quotations"
    const { data: row } = await asCaller.from(table).select("id, doc, company_id").eq("id", body.id).maybeSingle()
    if (!row) return json({ error: "Not found" }, 404)
    const d = (row.doc || {}) as Doc
    const { data: company, error: companyError } = row.company_id
      ? await service.from("companies").select("doc").eq("id", row.company_id).maybeSingle()
      : { data: null, error: null }
    if (companyError || (row.company_id && !company)) return json({ error: "The company's details could not be read. Try again." }, 503)
    const s = settingsFor(global, (company?.doc as Doc) || null)
    const sender = senderOf(s, row.company_id)
    const cust = (d.customer || {}) as Doc
    const customerName = String(cust.company || cust.name || "the customer")

    if (body.kind === "invoice") {
      const to = String(s.notifications?.recipient || "").trim()
      if (!EMAIL_RE.test(to)) return json({ error: "No recipient set in Control centre -> Notifications" }, 400)
      await sendMail({
        to,
        subject: `Invoice ${d.number} for ${customerName}: ${inr(d.totals?.grandTotal)}`,
        replyTo: sender.email,
        html: invoiceNoticeEmail({
          to,
          number: String(d.number || ""),
          issueDate: day(d.issueDate),
          dueDate: day(d.dueDate) || undefined,
          customer: customerName,
          contact: cust.company && cust.name ? String(cust.name) : undefined,
          gstin: cust.gstin || undefined,
          lines: docLines(d),
          totals: docTotals(d.totals),
          url: `${consoleUrl()}/billing/invoices/${row.id}`,
          sender,
        }),
      })
      return json({ ok: true, recipient: to })
    }

    // Quotation: to its customer, else to the Control centre recipient.
    const to = String(cust.email || "").trim() || String(s.notifications?.recipient || "").trim()
    if (!EMAIL_RE.test(to)) return json({ error: "No email address on the customer or in notification settings" }, 400)
    await sendMail({
      to,
      subject: `Quotation ${d.number} from ${sender.name}`,
      fromName: sender.name,
      replyTo: sender.email,
      html: quotationEmail({
        to,
        number: String(d.number || ""),
        issueDate: day(d.issueDate),
        validUntil: day(d.validUntil) || undefined,
        paymentTerms: d.paymentTerms || undefined,
        customerName: cust.name || undefined,
        lines: docLines(d),
        totals: docTotals(d.totals),
        terms: String(d.terms || s.quotation?.terms || "") || undefined,
        notes: d.notes || undefined,
        sender,
      }),
    })
    return json({ ok: true, recipient: to })
  } catch (err) {
    console.error("send-email failed", body.kind, body.id, err)
    return json({ error: "The email could not be sent" }, 502)
  }
})
