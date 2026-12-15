import { useState, useEffect, useMemo } from "react"
import { useLocation, useNavigate } from "react-router-dom"
import { toast } from "sonner"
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
import { canAccess } from "../data/domain/modules"
import { paymentsOrStored } from "../data/domain/domain"
import InvoiceFilters from "./invoices/InvoiceFilters"
import InvoiceTable from "./invoices/InvoiceTable"
import InvoiceEditor from "./invoices/InvoiceEditor"

export default function Invoices({ onFocusChange }) {
  const { items, loading } = useCollection("invoices")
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
  const blank = () => emptyDraft(settings, defaultCompany)
  const profile = useProfile()
  // Without the payments module RLS returns none: use each invoice's stored amountPaid.
  const canPay = canAccess(profile, "payments")
  const payments = useMemo(() => paymentsOrStored(items, readPayments, canPay), [items, readPayments, canPay])

  const [query, setQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState("all")
  const [editing, setEditing] = useState(null)
  const [preview, setPreview] = useState(null)
  // Tell the Billing hub an invoice is open, so it drops its own header and tabs.
  const isEditing = Boolean(editing)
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
    setEditing(emptyDraft(settings, defaultCompany))
    navigate(location.pathname + location.search, { replace: true })
  }, [location.state, settings, defaultCompany, navigate, location.pathname, location.search])

  // Arriving from a customer / product link that names an invoice to open.
  useEffect(() => {
    const id = location.state?.openId
    if (!id || loading) return
    const inv = items.find((i) => i.id === id)
    if (inv) setEditing(inv)
    else toast.error("That invoice no longer exists.")
    navigate(location.pathname + location.search, { replace: true })
  }, [location.state, loading, items, navigate, location.pathname, location.search])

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

  const editingRow = editing && editing.id ? rows.find((r) => r.id === editing.id) || editing : editing

  if (editing) {
    return (
      <div>
        <InvoiceEditor
          draft={editingRow}
          products={products}
          customers={customers}
          payments={payments}
          canPay={canPay}
          settingsOf={settingsOf}
          onClose={() => setEditing(null)}
          onPreview={(inv) => setPreview(inv)}
        />
        <DocumentView open={!!preview} onClose={() => setPreview(null)} doc={preview} settings={settingsOf(preview?.companyId)} type="invoice" />
      </div>
    )
  }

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
            <Button onClick={() => setEditing(blank())}>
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
          onEdit={setEditing}
          onPreview={setPreview}
          quoteOf={quoteOf}
          title="Invoices"
          action={<Button onClick={() => setEditing(blank())}>New invoice</Button>}
        />
      )}

      <DocumentView open={!!preview} onClose={() => setPreview(null)} doc={preview} settings={settingsOf(preview?.companyId)} type="invoice" />
    </div>
  )
}
