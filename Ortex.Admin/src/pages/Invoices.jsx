import { useState, useEffect, useMemo } from "react"
import { useLocation, useNavigate } from "react-router-dom"
import { ReceiptIndianRupee, Plus, Search, Wallet, AlertTriangle, Calendar, CheckCircle2 } from "../components/ui/Icons"
import { StatStrip } from "../components/sales/CrmParts"
import { formatCurrency, daysUntil } from "../lib/format"
import { isSettled } from "../lib/invoiceMoney"
import { withCategoryHsn } from "../lib/catalogHsn"
import { useCollection, useSettingsFor, useSorting } from "../hooks/useCollection"
import { useCompany } from "../hooks/useCompany"
import DocumentView from "../components/documents/DocumentView"
import { Button, ExportButton, EmptyState, PageLoader } from "../components/ui/Ui"
import { emptyDraft, exportInvoicesXlsx } from "./invoices/helpers"
import useInvoiceList from "./invoices/useInvoiceList"
import { useProfile } from "../hooks/useProfile"
import useRecordRoute from "../hooks/useRecordRoute"
import RecordMissing from "../components/ui/RecordMissing"
import { canAccess } from "../data/domain/modules"
import { recordPath } from "../lib/recordLinks"
import { paymentsOrStored } from "../data/domain/domain"
import InvoiceFilters from "./invoices/InvoiceFilters"
import InvoiceTable from "./invoices/InvoiceTable"
import InvoiceEditor from "./invoices/InvoiceEditor"
import { LoadFailed } from "../components/ui/LoadErrorBanner"

export default function Invoices({ onFocusChange }) {
  const { items, loading, error, reload } = useCollection("invoices")
  const { items: catalogue } = useCollection("products")
  const { items: categories } = useCollection("categories")
  // A product with no HSN takes its category's (lib/catalogHsn.js).
  const products = useMemo(() => withCategoryHsn(catalogue, categories), [catalogue, categories])
  const { items: customers } = useCollection("customers")
  const { items: readPayments } = useCollection("payments")
  const { items: quotations } = useCollection("quotations")
  const settingsOf = useSettingsFor()
  const { defaultCompany } = useCompany()
  const settings = settingsOf?.(defaultCompany) ?? null
  const profile = useProfile()
  // Without the payments module RLS returns none: use each invoice's stored amountPaid.
  const canPay = canAccess(profile, "payments")
  const payments = useMemo(() => paymentsOrStored(items, readPayments, canPay), [items, readPayments, canPay])

  const [blank, setBlank] = useState(null)
  const [query, setQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState("all")
  const route = useRecordRoute("invoice")
  const [preview, setPreview] = useState(null)
  // Tell the Billing hub an invoice is open, so it drops its own header and tabs.
  const isEditing = Boolean(route.id)
  useEffect(() => {
    onFocusChange?.(isEditing)
    return () => onFocusChange?.(false)
  }, [isEditing, onFocusChange])
  const [sort, onSort, setSort] = useSorting("issueDate", true, "invoices")
  const location = useLocation()
  const navigate = useNavigate()

  // The header's "+ New" menu: a blank invoice once the settings (numbering,
  // tax defaults) are in.
  useEffect(() => {
    if (!location.state?.create || !settings) return
    navigate(recordPath("invoice", "new"), { replace: true })
  }, [location.state, settings, navigate])

  const { rows, filtered } = useInvoiceList({ items, payments, query, statusFilter, sort })
  const quoteById = useMemo(() => new Map(quotations.map((q) => [q.id, q])), [quotations])
  const quoteOf = (i) => (i.quotationId ? quoteById.get(i.quotationId) : null)
  const counts = useMemo(() => {
    const by = { all: rows.length, overdue: 0, partial: 0, sent: 0, paid: 0, draft: 0, cancelled: 0 }
    for (const i of rows) by[i._status] = (by[i._status] || 0) + 1
    return by
  }, [rows])
  const stats = useMemo(() => {
    const live = rows.filter((i) => !["draft", "cancelled"].includes(i._status) && !isSettled(i._balance) && i._balance > 0)
    const sum = (l) => l.reduce((n, i) => n + i._balance, 0)
    const overdue = live.filter((i) => i._status === "overdue")
    const soon = live.filter((i) => i._status !== "overdue" && i.dueDate && daysUntil(i.dueDate) <= 7)
    const month = Date.now() - 30 * 86400000
    const collected = readPayments.filter((p) => p.type === "inflow" && new Date(p.date || p.createdAt).getTime() >= month).reduce((n, p) => n + (Number(p.amount) || 0), 0)
    return { toCollect: sum(live), nLive: live.length, overdue: sum(overdue), nOverdue: overdue.length, soon: sum(soon), nSoon: soon.length, collected }
  }, [rows, readPayments])

  const handleExport = () => {
    exportInvoicesXlsx(filtered, { filterLine: [statusFilter !== "all" && `Status: ${statusFilter}`, query.trim() && `Search: "${query.trim()}"`].filter(Boolean).join("  ·  ") })
  }

  if (!settings) return <PageLoader />

  // One blank draft per new invoice, or its number and date would change under the form.
  if (route.id !== "new" && blank) setBlank(null)
  if (route.id === "new" && !blank) setBlank(emptyDraft(settings, defaultCompany))
  const editingRow = route.id === "new" ? blank : route.id ? rows.find((r) => r.id === route.id) : null

  if (route.id && !editingRow) {
    if (loading || route.id === "new") return <PageLoader variant="detail" />
    return <RecordMissing kind="invoice" noun="invoice" table="invoices" id={route.id} error={error} onRetry={reload} />
  }

  if (editingRow) {
    return (
      <div>
        <InvoiceEditor
          key={route.id}
          draft={editingRow}
          products={products}
          customers={customers}
          payments={payments}
          canPay={canPay}
          settingsOf={settingsOf}
          onClose={route.close}
          onPreview={(inv) => setPreview(inv)}
        />
        <DocumentView open={!!preview} onClose={() => setPreview(null)} doc={preview} settings={settingsOf(preview?.companyId)} type="invoice" />
      </div>
    )
  }

  if (error && !items.length) return <LoadFailed error={error} onRetry={reload} noun="Invoices" />

  return (
    <div>
      <StatStrip
        className="mb-4"
        stats={[
          { icon: Wallet, tone: "primary", label: "To collect", value: formatCurrency(stats.toCollect, { compact: true }), sub: `${stats.nLive} invoice${stats.nLive === 1 ? "" : "s"}` },
          { icon: AlertTriangle, tone: "destructive", label: "Overdue", value: formatCurrency(stats.overdue, { compact: true }), alert: stats.nOverdue > 0, sub: stats.nOverdue ? `${stats.nOverdue} invoice${stats.nOverdue === 1 ? "" : "s"}` : "" },
          { icon: Calendar, tone: "warning", label: "Due this week", value: formatCurrency(stats.soon, { compact: true }), sub: stats.nSoon ? `${stats.nSoon} invoice${stats.nSoon === 1 ? "" : "s"}` : "" },
          { icon: CheckCircle2, tone: "success", label: "Collected, 30 days", value: formatCurrency(stats.collected, { compact: true }) },
        ]}
      />

      <InvoiceFilters
        counts={counts}
        sort={sort}
        setSort={setSort}
        query={query}
        setQuery={setQuery}
        statusFilter={statusFilter}
        setStatusFilter={setStatusFilter}
        actions={<ExportButton label="Export to Excel" onClick={handleExport} disabled={!filtered.length} />}
      />

      {loading ? (
        <PageLoader />
      ) : items.length === 0 ? (
        <EmptyState
          icon={ReceiptIndianRupee}
          title="No invoices yet"
          description="Generate an invoice from an accepted quotation, or create one directly."
          action={
            <Button onClick={() => route.open("new")}>
              <Plus className="h-4 w-4" /> New invoice
            </Button>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState icon={Search} title="No matches" description="Try adjusting your search or filters." />
      ) : (
        <InvoiceTable
          rows={filtered}
          sort={sort}
          onSort={onSort}
          onEdit={(i) => route.open(i.id)}
          onPreview={setPreview}
          quoteOf={quoteOf}
          title="Invoices"
          action={<Button onClick={() => route.open("new")}>New invoice</Button>}
        />
      )}

      <DocumentView open={!!preview} onClose={() => setPreview(null)} doc={preview} settings={settingsOf(preview?.companyId)} type="invoice" />
    </div>
  )
}
