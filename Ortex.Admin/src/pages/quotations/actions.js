import { toast } from "sonner"
import { repo } from "../../data/store/repository"
import { convertQuotationToInvoice, updateQuotation } from "../../data/domain/domain"
import { notifyMessage, notifyQuotationSent } from "../../services/notify"
import { beginWhatsAppShare, renderDocumentPdf, shareQuotationOnWhatsApp } from "../../components/documents/documentPdf"
import { hasPhone, quotationFileName, quotationShareMessage, whatsappLink } from "../../lib/quotationShare"
import { friendlyError } from "../../lib/friendlyError"
import { planQuoteLog } from "../../lib/followUpLog"
import { undoWrite } from "../../lib/undoWrite"
import { isOpenQuote } from "../../lib/followUpThread"

// Every outward action a quotation takes, shared by the list, the editor and
// the preview-and-send screen. A send stamps `sentAt` and appends to
// `sendLog`, so the list can say when it went and the send screen can show
// the history; a status change stamps `statusAt[status]`.

const stamp = () => new Date().toISOString()

function sentPatch(q, channel, extra = {}) {
  const at = stamp()
  return {
    status: ["draft", "expired", "sent"].includes(q.status) ? "sent" : q.status,
    sentAt: at,
    sendLog: [...(q.sendLog || []), { at, channel, ...extra }],
    // A date set while it was a draft, or one already past, belonged to the
    // stage before: clear it, so the chase starts three days after this send.
    ...(q.followUpAt && (q.status === "draft" || new Date(q.followUpAt).getTime() <= Date.now()) ? { followUpAt: null } : {}),
  }
}

// Email the quotation (EmailJS or mailto per settings). Returns true when the
// send went through.
export async function sendQuotation(q, settings) {
  if (!q?.id) {
    toast.error("Save the quotation first")
    return false
  }
  const res = await notifyQuotationSent(q, settings)
  const m = notifyMessage(res)
  if (res?.error) {
    toast.error(m?.text || res.error)
    return false
  }
  if (m) toast[m.tone === "success" ? "success" : "message"](m.text)
  await repo.update("quotations", q.id, sentPatch(q, "email", { to: q.customer?.email || "" }))
  return true
}

// Share the PDF on WhatsApp. `ctx` comes from beginWhatsAppShare, which the
// click handler must call before its first await (popup and clipboard rules);
// documentPdf.jsx explains why the PDF cannot be put into the chat itself.
export async function shareOnWhatsApp(q, settings, ctx) {
  let res
  try {
    res = await shareQuotationOnWhatsApp(ctx, { doc: q, settings, waUrl: whatsappLink(q.customer?.phone, ctx.message) })
  } catch (err) {
    console.error(err)
    toast.error("Could not generate the PDF.")
    return false
  }
  if (res.outcome === "cancelled") return false
  const copied = res.copied ? "The message is copied too, paste it as the caption." : undefined
  if (res.outcome === "shared") {
    toast.success("Quotation shared", { description: copied })
  } else if (!res.url) {
    toast.message(`${res.fileName} downloaded`, { description: "No phone number on this quotation, so no chat was opened." })
    return false
  } else if (res.opened) {
    toast.success("PDF downloaded, attach it in the chat", { description: res.copied ? "The message is typed in and also copied." : undefined })
  } else {
    toast.message("PDF downloaded, attach it in the chat", {
      description: "The browser blocked the new tab.",
      action: { label: "Open WhatsApp", onClick: () => window.open(res.url, "_blank") },
    })
  }
  if (q.id) await repo.update("quotations", q.id, sentPatch(q, "whatsapp", { to: q.customer?.phone || "" }))
  return true
}

// From a click: start the share synchronously, then build the PDF.
export function startWhatsAppShare(q, settings, message) {
  const ctx = beginWhatsAppShare(message || quotationShareMessage(q, settings), { openChat: hasPhone(q.customer?.phone) })
  return shareOnWhatsApp(q, settings, ctx)
}

export async function downloadPdf(q, settings) {
  try {
    const name = quotationFileName(q)
    const pdf = await renderDocumentPdf(q, settings, "quotation", name.replace(/\.pdf$/, ""))
    pdf.save(name)
    toast.success(`Downloaded ${name}`)
  } catch (err) {
    console.error(err)
    toast.error("Could not generate the PDF.")
  }
}

// True when it was saved. A failure is said here, so no caller can show a status
// that was never written.
export async function setQuoteStatus(q, status, extra = {}) {
  try {
    await repo.update("quotations", q.id, (now) => ({ status, statusAt: { ...now.statusAt, [status]: stamp() }, ...extra }))
    return true
  } catch (err) {
    toast.error(friendlyError(err, "Could not change the status"))
    return false
  }
}

// Validity runs from the issue date, so extending it adds days to validityDays;
// updateQuotation re-derives validUntil the same way the editor does.
// One that has already lapsed gets the days from today: added to the old end date
// they could still leave it lapsed.
export function extendedValidityDays(q, days = 15, now = Date.now()) {
  const current = Number(q.validityDays) || 0
  const issued = new Date(q.issueDate).getTime()
  const age = Number.isNaN(issued) ? 0 : Math.max(0, Math.ceil((now - issued) / 86400000))
  return Math.max(current, age) + days
}

export async function extendValidity(q, days = 15) {
  try {
    await updateQuotation(q.id, { validityDays: extendedValidityDays(q, days), ...(q.status === "expired" ? { status: "sent" } : {}) })
    toast.success(`Validity extended by ${days} days`)
  } catch (err) {
    toast.error(friendlyError(err, "Could not extend the validity"))
  }
}

// One conversion per quotation at a time: a second click (or the I key) while
// the first is still minting a number does nothing. Callers confirm first
// (ConvertDialog.jsx).
const converting = new Set()
export async function convertToInvoice(q) {
  if (!q?.id || converting.has(q.id)) return null
  converting.add(q.id)
  try {
    const inv = await convertQuotationToInvoice(q.id)
    if (!inv) {
      toast.error("Could not convert this quotation to an invoice.")
      return null
    }
    toast.success(`Invoice ${inv.number} generated`)
    const m = notifyMessage(inv._notify)
    if (m) toast[m.tone === "error" ? "error" : "message"](m.text)
    return inv
  } catch (err) {
    toast.error(friendlyError(err, "Could not convert this quotation to an invoice."))
    return null
  } finally {
    converting.delete(q.id)
  }
}

// A copy as a fresh draft: same customer, lines and terms, today's date, no
// number (the editor mints one on create), no send history.
export function duplicateDraft(q) {
  const copy = { ...q }
  for (const k of ["number", "sentAt", "sendLog", "statusAt", "invoiceId", "createdAt", "updatedAt", "createdBy", "updatedBy", "totals", "validUntil", "lostReason"]) delete copy[k]
  return { ...copy, id: null, status: "draft", issueDate: stamp() }
}

// One logged follow-up on a quotation (lib/followUpLog.js planQuoteLog): the
// activity entry, the next follow-up and, for "order confirmed" or "not
// interested", the status, with Undo putting the old fields back.
// `lead`: the customer's lead (lib/followUpThread.js leadForQuote). When the
// quotation closes, an open lead closes with it (accepted = won, rejected =
// lost with the same reason), so the customer is not chased from the lead
// either. A rejection closes the lead only when `siblings` (the lead's other
// quotations) has none still open: a revised quote may be on its way. That
// second write is best effort: someone without the Leads module still saves
// the quotation.
export async function saveQuoteFollowUp(q, input, by = "", lead = null, siblings = []) {
  // Planned on the quotation as it is now, so an entry a colleague just logged stays.
  let plan, before
  try {
    await repo.update("quotations", q.id, (now) => {
      before = now
      plan = planQuoteLog(now, { ...input, by })
      return plan.patch
    })
  } catch (err) {
    toast.error(friendlyError(err, "Could not save the follow-up"))
    throw err
  }
  const { patch } = plan
  let leadBefore = null
  let leadPatch = null
  const othersOpen = siblings.some((x) => x.id !== q.id && isOpenQuote(x))
  const leadStage = patch.status === "accepted" ? "won" : patch.status === "rejected" && !othersOpen ? "lost" : null
  if (leadStage && lead?.id && ["new", "contacted", "qualified", "quoted"].includes(lead.status || "new")) {
    const at = patch.statusAt?.[patch.status] || new Date().toISOString()
    try {
      let was = null
      await repo.update("enquiries", lead.id, (now) => {
        was = now
        leadPatch = { status: leadStage, statusAt: { ...(now.statusAt || {}), [leadStage]: at }, followUpAt: null, nextStep: "", ...(leadStage === "lost" ? { lostReason: patch.lostReason || "Not interested" } : {}) }
        return leadPatch
      })
      leadBefore = was
    } catch (err) {
      console.warn("Lead not closed with its quotation", err)
    }
  }
  const undo = async () => {
    try {
      await repo.update("quotations", q.id, undoWrite(patch, before, plan.entry.id))
      if (leadBefore) await repo.update("enquiries", lead.id, undoWrite(leadPatch, leadBefore))
      toast.success("Put back")
    } catch (err) {
      toast.error(friendlyError(err, "Could not undo"))
    }
  }
  const leadWord = leadBefore ? (leadStage === "won" ? " and lead won" : " and lead lost") : ""
  toast.success(patch.status === "rejected" ? `Logged. Quotation rejected${leadWord}` : patch.status === "accepted" ? `Logged. Quotation accepted${leadWord}` : patch.followUpAt ? "Logged. Next follow-up set" : "Follow-up logged", {
    action: { label: "Undo", onClick: undo },
  })
  return patch
}
