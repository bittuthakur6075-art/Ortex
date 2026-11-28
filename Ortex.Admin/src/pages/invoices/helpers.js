// Pure helpers for the Invoices page (blank draft + CSV export).
import { newCustomer, newLine } from "../../data/domain/schema"
import { formatCurrency } from "../../lib/format"
import { downloadListWorkbook } from "../../lib/excelExport"

export const emptyDraft = (settings, companyId = "") => ({
  id: null,
  // The company it is raised for (0075); "" in All mode until chosen.
  companyId,
  customer: newCustomer(),
  shipTo: null,
  lines: [newLine()],
  extraDiscountPercent: 0,
  paymentTerms: "",
  issueDate: new Date().toISOString(),
  dueDate: new Date(Date.now() + 15 * 86400000).toISOString(),
  notes: "",
  terms: settings?.documents?.invoiceTerms ?? "",
  status: "draft",
})

// Rows are the enriched list rows (carry _status / _paid / _balance).
export const exportInvoicesXlsx = (rows, { filterLine = "" } = {}) => {
  const sum = (f) => rows.reduce((s, i) => s + (Number(f(i)) || 0), 0)
  return downloadListWorkbook({
    filename: `ortex-invoices-${new Date().toISOString().slice(0, 10)}.xlsx`,
    title: "Invoices",
    filterLine,
    summaryLine: `Billed ${formatCurrency(sum((i) => i.totals?.grandTotal))}  ·  Collected ${formatCurrency(sum((i) => i._paid))}  ·  Outstanding ${formatCurrency(sum((i) => i._balance))}`,
    columns: [
      { header: "Invoice no.", value: (i) => i.number, width: 16 },
      { header: "Date", value: (i) => i.issueDate, type: "date" },
      { header: "Customer", value: (i) => i.customer?.company || i.customer?.name },
      { header: "Contact", value: (i) => i.customer?.name },
      { header: "GSTIN", value: (i) => i.customer?.gstin, width: 18 },
      { header: "Status", value: (i) => i._status, tone: true, width: 12 },
      { header: "Taxable value", value: (i) => i.totals?.taxable, type: "money", total: true },
      { header: "GST", value: (i) => i.totals?.gstTotal, type: "money", total: true },
      { header: "Grand total", value: (i) => i.totals?.grandTotal, type: "money", total: true },
      { header: "Paid", value: (i) => i._paid, type: "money", total: true },
      { header: "Balance", value: (i) => i._balance, type: "money", total: true },
      { header: "Due date", value: (i) => i.dueDate, type: "date" },
    ],
    rows,
  })
}
