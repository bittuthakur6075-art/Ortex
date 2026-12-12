import { paidForInvoice, resolveInvoiceStatus } from "./invoiceMoney"

const money = (n) => Number(n) || 0
const newest = (a, b) => new Date(b.createdAt || b.issueDate || 0) - new Date(a.createdAt || a.issueDate || 0)
const live = (i) => i && i.status !== "cancelled"

// The one chain a deal runs through: lead, quotation, invoice, payments. Start
// from whichever record is open ({ lead } | { quote } | { invoice }) and the
// rest is found through the links the database already keeps (quotation.enquiryId,
// invoice.quotationId, quotation.invoiceId, payment.invoiceId). Pure, so tested.
export function dealChain(anchor, { quotations = [], invoices = [], payments = [], enquiries = [] } = {}) {
  let { lead = null, quote = null, invoice = null } = anchor || {}

  if (invoice && !quote && invoice.quotationId) quote = quotations.find((q) => q.id === invoice.quotationId) || null
  if (!quote && lead) {
    const mine = quotations.filter((q) => q.enquiryId === lead.id).sort(newest)
    // The quotation that went furthest wins; otherwise the newest.
    quote = mine.find((q) => q.status === "invoiced") || mine.find((q) => q.status === "accepted") || mine[0] || null
  }
  if (!invoice && quote) {
    invoice = (quote.invoiceId && invoices.find((i) => i.id === quote.invoiceId)) || invoices.filter((i) => i.quotationId === quote.id && live(i)).sort(newest)[0] || null
  }
  if (!lead && quote?.enquiryId) lead = enquiries.find((e) => e.id === quote.enquiryId) || null

  const paid = invoice ? Math.max(paidForInvoice(invoice.id, payments), invoice.status === "cancelled" ? 0 : money(invoice.amountPaid)) : 0
  const grand = money(invoice?.totals?.grandTotal)
  const balance = invoice ? Math.max(0, Math.round((grand - paid) * 100) / 100) : 0
  const invStatus = invoice ? resolveInvoiceStatus(invoice, payments) : null
  const count = invoice ? payments.filter((p) => p.invoiceId === invoice.id && p.type === "inflow").length : 0

  return { lead, quote, invoice, paid, balance, invStatus, paymentCount: count, grand }
}
