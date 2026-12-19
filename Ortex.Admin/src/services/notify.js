// Invoice + quotation email notifications.
//
// "Send an email" tries, in order:
//   1. server  , the send-email Edge Function, which sends the designed email
//      (supabase/functions/_shared/emails.ts) from Ortex's mail server. Used
//      whenever the console runs on Supabase.
//   2. EmailJS , if serviceId/templateId/publicKey are set, POST to EmailJS'
//      REST endpoint and the mail is sent silently from the browser.
//   3. mailto  , otherwise open the user's mail client pre-composed with the
//      document details, ready to send.
// A server failure falls through to 2 or 3, so an email is never lost.
//
// `notifyInvoiceCreated` is called once from the domain layer whenever an
// invoice is generated; `notifyQuotationSent` backs the explicit "Send" action
// on a quotation. Every attempt is logged to a lightweight
// `notifications` collection for an audit trail (Settings shows recent sends).

import { repo } from "../data/store/repository"
import { supabase, hasSupabase } from "../data/store/supabaseClient"
import { formatCurrency, formatDate } from "../lib/format"
import { registeredLines } from "../lib/address"

const EMAILJS_ENDPOINT = "https://api.emailjs.com/api/v1.0/email/send"

// Build the subject + plain-text body for an invoice.
function composeInvoiceEmail(invoice, settings) {
  const c = settings.company
  const t = invoice.totals || {}
  const cust = invoice.customer || {}
  const subject = `Invoice ${invoice.number} - ${c.name}`

  const lines = (invoice.lines || [])
    .map((l, i) => {
      const cl = t.lines?.[i] || {}
      return `  ${i + 1}. ${l.description} - ${l.quantity} × ${formatCurrency(l.rate)} = ${formatCurrency(cl.total || 0)}`
    })
    .join("\n")

  const tax = t.interState ? `IGST: ${formatCurrency(t.igst)}` : `CGST: ${formatCurrency(t.cgst)}  SGST: ${formatCurrency(t.sgst)}`

  const body = [
    `A new invoice has been generated.`,
    ``,
    `Invoice no : ${invoice.number}`,
    `Date       : ${formatDate(invoice.issueDate)}`,
    `Due date   : ${formatDate(invoice.dueDate)}`,
    `Customer   : ${cust.company || cust.name || "Not Specified"}${cust.company && cust.name ? ` (${cust.name})` : ""}`,
    cust.gstin ? `Buyer GSTIN: ${cust.gstin}` : null,
    ``,
    `Items:`,
    lines || "  (none)",
    ``,
    `Taxable value : ${formatCurrency(t.taxable)}`,
    `${tax}`,
    `Grand total   : ${formatCurrency(t.grandTotal)}`,
    ``,
    `- ${c.name}${c.gstin ? ` · GSTIN ${c.gstin}` : ""}`,
    registeredLines(c).join(", ") || null,
    c.phone ? `${c.phone} · ${c.email}` : c.email || "",
    ``,
    `(Open the console → Invoices → ${invoice.number} → Preview to print/PDF the full tax invoice.)`,
  ]
    .filter((l) => l !== null)
    .join("\n")

  return { subject, body }
}

// Build the subject + plain-text body for a quotation being sent to a customer.
function composeQuotationEmail(quotation, settings) {
  const c = settings.company
  const t = quotation.totals || {}
  const cust = quotation.customer || {}
  const subject = `Quotation ${quotation.number} from ${c.name}`

  const lines = (quotation.lines || [])
    .map((l, i) => {
      const cl = t.lines?.[i] || {}
      return `  ${i + 1}. ${l.description} - ${l.quantity} × ${formatCurrency(l.rate)} = ${formatCurrency(cl.total || 0)}`
    })
    .join("\n")

  const tax = t.interState ? `IGST: ${formatCurrency(t.igst)}` : `CGST: ${formatCurrency(t.cgst)}  SGST: ${formatCurrency(t.sgst)}`

  const body = [
    `Dear ${cust.name || cust.company || "Customer"},`,
    ``,
    `Please find below our quotation for your requirement.`,
    ``,
    `Quotation no : ${quotation.number}`,
    `Date         : ${formatDate(quotation.issueDate)}`,
    quotation.validUntil ? `Valid until  : ${formatDate(quotation.validUntil)}` : null,
    quotation.paymentTerms ? `Payment terms: ${quotation.paymentTerms}` : null,
    ``,
    `Items:`,
    lines || "  (none)",
    ``,
    `Taxable value : ${formatCurrency(t.taxable)}`,
    `${tax}`,
    `Grand total   : ${formatCurrency(t.grandTotal)}`,
    ``,
    quotation.notes ? `Notes: ${quotation.notes}` : null,
    quotation.notes ? `` : null,
    `Regards,`,
    `${c.name}${c.gstin ? ` · GSTIN ${c.gstin}` : ""}`,
    registeredLines(c).join(", ") || null,
    c.phone ? `${c.phone} · ${c.email}` : c.email || "",
  ]
    .filter((l) => l !== null)
    .join("\n")

  return { subject, body }
}

// Human-readable summary of a notify result for a toast. Returns
// { text, tone } or null if there's nothing to say.
export function notifyMessage(result) {
  if (!result || result.skipped) return null
  if (result.error) return { text: `Email failed: ${result.error}`, tone: "error" }
  if (result.method === "server" || result.method === "emailjs") return { text: `Emailed to ${result.recipient}`, tone: "success" }
  return { text: `Opened your email app to send a copy to ${result.recipient}`, tone: "info" }
}

function openMailClient(recipient, subject, body) {
  const url = `mailto:${encodeURIComponent(recipient)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
  // Anchor click is more reliable than assigning location for mailto.
  const a = document.createElement("a")
  a.href = url
  a.style.display = "none"
  document.body.appendChild(a)
  a.click()
  a.remove()
}

// `doc` is the invoice or quotation; `extra` adds document-specific template
// params (e.g. invoice_number / quotation_number) for the EmailJS template.
async function sendViaEmailJS({ serviceId, templateId, publicKey }, recipient, from, subject, body, doc, extra = {}) {
  const res = await fetch(EMAILJS_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      service_id: serviceId,
      template_id: templateId,
      user_id: publicKey,
      template_params: {
        to_email: recipient,
        from_email: from.email,
        from_name: from.name,
        reply_to: from.email,
        subject,
        message: body,
        customer: doc.customer?.company || doc.customer?.name || "",
        amount: formatCurrency(doc.totals?.grandTotal),
        ...extra,
      },
    }),
  })
  if (!res.ok) throw new Error(`EmailJS ${res.status}: ${await res.text()}`)
}

// Shared EmailJS-or-mailto delivery with audit logging. Returns the same
// result shape for every document type: { method, recipient } | { error }.
// The send-email function: { recipient } when it sent, else { error }.
async function sendFromServer(body) {
  try {
    const { data, error } = await supabase.functions.invoke("send-email", { body })
    if (error || !data?.ok) return { error: data?.error || error?.message || "Server email failed" }
    return { recipient: data.recipient }
  } catch (err) {
    return { error: String(err?.message || err) }
  }
}

async function deliver({ settings, recipient, subject, body, doc, extra, logBase, server }) {
  if (hasSupabase && server?.id) {
    const res = await sendFromServer(server)
    const at = new Date().toISOString()
    if (!res.error) {
      await log({ ...logBase, to: res.recipient, method: "server", status: "sent", at })
      return { method: "server", recipient: res.recipient }
    }
    await log({ ...logBase, to: recipient, method: "server", status: "failed", error: res.error, at })
  }
  const n = settings?.notifications || {}
  const ej = n.emailjs || {}
  const useEmailJS = ej.serviceId && ej.templateId && ej.publicKey
  const from = { email: n.sender || settings?.company?.email || "", name: settings?.company?.name || "" }
  const base = { ...logBase, to: recipient, from: from.email, at: new Date().toISOString() }

  if (useEmailJS) {
    try {
      await sendViaEmailJS(ej, recipient, from, subject, body, doc, extra)
      await log({ ...base, method: "emailjs", status: "sent" })
      return { method: "emailjs", recipient }
    } catch (err) {
      await log({ ...base, method: "emailjs", status: "failed", error: String(err.message || err) })
      return { error: String(err.message || err), recipient }
    }
  }

  openMailClient(recipient, subject, body)
  await log({ ...base, method: "mailto", status: "opened" })
  return { method: "mailto", recipient }
}

async function log(entry) {
  try {
    await repo.create("notifications", entry)
  } catch {
    /* logging is best-effort */
  }
}

// Called from the domain layer on invoice creation. Returns a small result the
// caller can surface as a toast: { skipped } | { method, recipient } | { error }.
export async function notifyInvoiceCreated(invoice, settings) {
  const n = settings?.notifications
  if (!n?.invoiceEmailEnabled || !n.recipient) return { skipped: true }

  const { subject, body } = composeInvoiceEmail(invoice, settings)
  return deliver({
    settings,
    recipient: n.recipient,
    subject,
    body,
    doc: invoice,
    extra: { invoice_number: invoice.number },
    logBase: { type: "invoice_email", invoiceId: invoice.id, invoiceNumber: invoice.number },
    server: { kind: "invoice", id: invoice.id },
  })
}

// Explicit "Send" action on a quotation. Goes to the customer's email when one
// is on the quote, otherwise to the configured notification recipient. Unlike
// invoices this is never auto-triggered, so the global toggle is not consulted.
export async function notifyQuotationSent(quotation, settings) {
  const recipient = (quotation.customer?.email || "").trim() || settings?.notifications?.recipient || ""
  if (!recipient) return { error: "No email address on the customer or in notification settings" }

  const { subject, body } = composeQuotationEmail(quotation, settings)
  return deliver({
    settings,
    recipient,
    subject,
    body,
    doc: quotation,
    extra: { quotation_number: quotation.number },
    logBase: { type: "quotation_email", quotationId: quotation.id, quotationNumber: quotation.number },
    server: { kind: "quotation", id: quotation.id },
  })
}

// Control centre -> Notifications "Send a test email": the designed email,
// from the server, to the signed-in admin. { recipient } | { error }.
export async function sendTestEmail() {
  if (!hasSupabase) return { error: "Email needs the live database" }
  return sendFromServer({ kind: "test" })
}
