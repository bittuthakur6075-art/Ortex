import { useEffect, useState, useMemo } from "react"
import { useLocation, useNavigate } from "react-router-dom"
import { toast } from "sonner"
import {
  MoneyIn, MoneyOut, WalletMoney, AlertTriangle, Bank, Cash, CreditCard, CardPos, Cheque, Smartphone, Wallet, ReceiptText, Trash2, Search, Pencil,
} from "../components/ui/Icons"
import { useCollection, useSettingsFor, useSorting } from "../hooks/useCollection"
import { CompanyChip } from "../components/ui/CompanyChip"
import { removePayment, receiptAllocation } from "../data/domain/domain"
import { useProfile } from "../hooks/useProfile"
import { isSuperAdmin } from "../lib/roles"
import ReceiptView from "../components/documents/ReceiptView"
import { formatDate, formatCurrency, round2 } from "../lib/format"
import { downloadListWorkbook } from "../lib/excelExport"
import { byNumberDesc, dateValue, sortRows } from "../lib/listSort"
import RecordPaymentModal from "./invoices/RecordPaymentModal"
import { askConfirm, Button, Card, CardHeader, EmptyState, ExportButton, LinkButton, PageLoader, RoundButton, SearchInput, SortTh, Badge } from "../components/ui/Ui"
import { Pills, StatStrip } from "../components/sales/CrmParts"
import { SortMenu, PhoneCard } from "../components/sales/ListParts"
import { cn } from "../lib/cn"
import { friendlyError } from "../lib/friendlyError"
import { recordPath } from "../lib/recordLinks"
import useRecordRoute from "../hooks/useRecordRoute"
import RecordMissing from "../components/ui/RecordMissing"
import { LoadFailed } from "../components/ui/LoadErrorBanner"
import RecordLink from "../components/ui/RecordLink"

// How the money moved, as an icon beside the method (PAYMENT_METHODS in schema.js).
const METHOD_ICON = {
  UPI: Smartphone,
  "Bank transfer / NEFT": Bank,
  RTGS: Bank,
  Cheque,
  Cash,
  Card: CreditCard,
  Razorpay: CardPos,
}

function paymentSortValue(p, key) {
  if (key === "party") return p.party || p.customer?.name || "" // the name the row shows
  if (key === "amount") return Number(p.amount) || 0
  if (key === "date") return dateValue(p.date) ?? dateValue(p.createdAt)
  return p[key]
}

// Money received that no invoice has claimed yet (an advance is deliberate, so it is left out).
const PAYMENT_SORTS = [
  { value: "newest", label: "Newest", sort: { key: "date", desc: true } },
  { value: "oldest", label: "Oldest", sort: { key: "date", desc: false } },
  { value: "largest", label: "Largest amount", sort: { key: "amount", desc: true } },
  { value: "party", label: "Party A to Z", sort: { key: "party", desc: false } },
]

const unlinked = (p) => p.type === "inflow" && !p.invoiceId && !p.advance
const inThisMonth = (p) => {
  const d = new Date(p.date || p.createdAt)
  const n = new Date()
  return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth()
}

export default function Payments() {
  const { items, loading, error, reload } = useCollection("payments")
  const { items: invoices } = useCollection("invoices")
  const settingsOf = useSettingsFor()
  const profile = useProfile()
  const superAdmin = isSuperAdmin(profile)
  const [query, setQuery] = useState("")
  const [typeFilter, setTypeFilter] = useState("all")
  const [newPayment, setNewPayment] = useState(null) // "inflow" | "payout" | null
  const location = useLocation()
  const navigate = useNavigate()
  // The header's "+ New" menu: record a payment received.
  useEffect(() => {
    if (!location.state?.create) return
    setNewPayment("inflow")
    navigate(location.pathname + location.search, { replace: true })
  }, [location.state, navigate, location.pathname, location.search])
  const [receiptPicked, setReceiptFor] = useState(null)
  const route = useRecordRoute("payment")
  const opened = route.id ? items.find((p) => p.id === route.id) || null : null
  const [sort, onSort, setSort] = useSorting("date", true, "payments")

  // Migration 0066 refuses a change to a payment already in Tally for anyone
  // but the Super Admin: say so instead of opening a form that cannot save.
  const LOCKED = "Already in Tally. Only the Super Admin can change it, and it must be changed in Tally too."
  const locked = (p) => p.tally?.status === "synced" && !superAdmin
  const edit = (p) => (locked(p) ? toast.info(LOCKED) : route.open(p.id))
  // The address of a locked payment (a link from a colleague) shows its receipt, to read;
  // a payout has none, so it says why and goes back to the list.
  const editing = opened && !locked(opened) ? opened : null
  const lockedOne = opened && !editing ? opened : null
  const lockedPayout = lockedOne && lockedOne.type !== "inflow" ? lockedOne.id : null
  const { close } = route
  useEffect(() => {
    if (!lockedPayout) return
    toast.info(LOCKED)
    close()
  }, [lockedPayout, close])

  const filtered = useMemo(() => {
    let rows = items
    if (typeFilter === "unlinked") rows = rows.filter(unlinked)
    else if (typeFilter === "month") rows = rows.filter(inThisMonth)
    else if (typeFilter !== "all") rows = rows.filter((p) => p.type === typeFilter)
    const s = query.trim().toLowerCase()
    if (s) {
      rows = rows.filter((p) =>
        [p.number, p.party, p.customer?.name, p.invoiceNumber, p.method, p.reference, p.note].some((v) => v != null && String(v).toLowerCase().includes(s)),
      )
    }
    // Same day: the newest payment number first.
    return sortRows(rows, sort, paymentSortValue, byNumberDesc((p) => p.number))
  }, [items, query, typeFilter, sort])

  const totals = useMemo(() => {
    const ins = items.filter((p) => p.type === "inflow")
    const outs = items.filter((p) => p.type === "payout")
    const inflow = round2(ins.reduce((s, p) => s + (Number(p.amount) || 0), 0))
    const payout = round2(outs.reduce((s, p) => s + (Number(p.amount) || 0), 0))
    const mIn = round2(ins.filter(inThisMonth).reduce((n, p) => n + (Number(p.amount) || 0), 0))
    const mOut = round2(outs.filter(inThisMonth).reduce((n, p) => n + (Number(p.amount) || 0), 0))
    const loose = items.filter(unlinked)
    return { inflow, payout, net: round2(inflow - payout), mIn, mOut, loose: loose.length, looseSum: round2(loose.reduce((n, p) => n + (Number(p.amount) || 0), 0)), count: { all: items.length, inflow: ins.length, payout: outs.length, month: items.filter(inThisMonth).length } }
  }, [items])

  const plural = (n, one) => `${n} ${one}${n === 1 ? "" : "s"}`

  const handleExport = () => {
    const inflow = filtered.filter((p) => p.type === "inflow").reduce((s, p) => s + (Number(p.amount) || 0), 0)
    const payout = filtered.filter((p) => p.type !== "inflow").reduce((s, p) => s + (Number(p.amount) || 0), 0)
    return downloadListWorkbook({
      filename: `ortex-payments-${new Date().toISOString().slice(0, 10)}.xlsx`,
      title: "Payments",
      summaryLine: `Received ${formatCurrency(inflow)}  ·  Paid out ${formatCurrency(payout)}  ·  Net ${formatCurrency(inflow - payout)}`,
      columns: [
        { header: "Payment no.", value: (p) => p.number, width: 16 },
        { header: "Date", value: (p) => p.date, type: "date" },
        { header: "Type", value: (p) => (p.type === "inflow" ? "Received" : "Paid out"), tone: (v) => (v === "Received" ? "green" : "slate"), width: 12 },
        { header: "Party", value: (p) => p.party },
        { header: "Invoice", value: (p) => p.invoiceNumber, width: 16 },
        { header: "Method", value: (p) => p.method, width: 14 },
        { header: "Reference / UTR", value: (p) => p.reference, width: 24 },
        { header: "Amount", value: (p) => (p.type === "inflow" ? p.amount : -Math.abs(Number(p.amount) || 0)), type: "money", total: true },
      ],
      rows: filtered,
    })
  }

  const remove = async (p) => {
    const inTally = p.tally?.status === "synced"
    const what = `${p.number}, ${formatCurrency(p.amount)}${p.invoiceNumber ? ` against ${p.invoiceNumber}` : ""}`
    const ask = inTally
      ? `Delete payment ${what}? It is already in Tally: delete it in Tally too, or the books will not match. This cannot be undone.`
      : `Delete payment ${what}? This cannot be undone.`
    if (!(await askConfirm(ask))) return
    try {
      await removePayment(p)
      toast.success("Payment deleted")
    } catch (e) {
      toast.error(friendlyError(e, "Could not delete the payment"))
    }
  }

  const receiptFor = receiptPicked || (lockedOne?.type === "inflow" ? lockedOne : null)
  const receiptInvoice = receiptFor?.invoiceId ? invoices.find((i) => i.id === receiptFor.invoiceId) : null

  if (route.id && !opened && !loading) return <RecordMissing kind="payment" noun="payment" table="payments" id={route.id} error={error} onRetry={reload} />
  if (error && !items.length) return <LoadFailed error={error} onRetry={reload} noun="Payments" />

  return (
    <div>
      <StatStrip
        className="mb-4"
        stats={[
          { icon: MoneyIn, tone: "success", label: "Received this month", value: formatCurrency(totals.mIn, { compact: true }), sub: plural(items.filter((p) => p.type === "inflow" && inThisMonth(p)).length, "payment") },
          { icon: MoneyOut, tone: "destructive", label: "Paid out this month", value: formatCurrency(totals.mOut, { compact: true }) },
          { icon: WalletMoney, tone: "primary", label: "Net this month", value: formatCurrency(totals.mIn - totals.mOut, { compact: true }), sub: "Received minus paid out" },
          { icon: AlertTriangle, tone: "warning", label: "Not matched to an invoice", value: totals.loose, alert: totals.loose > 0, sub: totals.loose ? formatCurrency(totals.looseSum, { compact: true }) : "All matched" },
        ]}
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Pills
          value={typeFilter}
          onChange={setTypeFilter}
          items={[
            { key: "all", label: "All", count: totals.count.all },
            { key: "month", label: "This month", count: totals.count.month },
            { key: "inflow", label: "Received", count: totals.count.inflow, dot: "bg-success" },
            { key: "payout", label: "Paid out", count: totals.count.payout, dot: "bg-destructive" },
            { key: "unlinked", label: "Not matched", count: totals.loose, dot: "bg-warning" },
          ]}
        />
        <div className="flex items-center gap-2.5">
          <SearchInput className="w-full sm:w-[320px]" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, reference, invoice" />
          <SortMenu presets={PAYMENT_SORTS} sort={sort} setSort={setSort} />
          <ExportButton label="Export to Excel" onClick={handleExport} disabled={!filtered.length} />
        </div>
      </div>

      <Card className="overflow-hidden">
        <CardHeader
          title="Payments"
          action={
            <div data-wide className="flex flex-wrap items-center gap-2.5 max-sm:grid max-sm:w-full max-sm:grid-cols-2 max-sm:gap-2 max-sm:[&>button]:px-2">
              <Button variant="dangerTonal" onClick={() => setNewPayment("payout")}>
                <MoneyOut className="h-4 w-4" /> Record payout
              </Button>
              <Button variant="success" onClick={() => setNewPayment("inflow")}>
                <MoneyIn className="h-4 w-4" /> Record payment
              </Button>
            </div>
          }
        />
        {loading ? (
          <PageLoader />
        ) : items.length === 0 ? (
          <EmptyState
            icon={MoneyIn}
            title="No payments yet"
            description="Record one, or drop in a UPI or bank screenshot."
          />
        ) : filtered.length === 0 ? (
          <EmptyState icon={Search} title="No matches" description="Try another search or filter." />
        ) : (
          <>
<div className="sm:hidden">
{filtered.map((p) => {
  const inflow = p.type === "inflow"
  return (
    <PhoneCard
      key={p.id}
      onOpen={() => edit(p)}
      avatar={
        <span className={cn("grid h-9 w-9 flex-none place-items-center rounded-full", inflow ? "bg-success/12 text-success-text" : "bg-destructive/10 text-destructive-text")}>
          {inflow ? <MoneyIn variant="Bold" className="h-[18px] w-[18px]" /> : <MoneyOut variant="Bold" className="h-[18px] w-[18px]" />}
        </span>
      }
      title={p.party || p.customer?.name || "-"}
      sub={[formatDate(p.date), p.method, p.invoiceNumber].filter(Boolean).join(" · ")}
      amount={`${inflow ? "+" : "−"}${formatCurrency(p.amount)}`}
      amountSub={inflow ? "Received" : "Paid out"}
      status={p.invoiceId ? <span className="text-[14px] font-semibold tabular text-primary">{p.invoiceNumber}</span> : unlinked(p) ? <Badge tone="warning">Not matched</Badge> : <span className="text-[12px] text-muted-foreground">{p.advance ? "Advance" : p.number}</span>}
      actions={
        <>
          {inflow && (
            <RoundButton tone="info" onClick={() => setReceiptFor(p)} aria-label={"Receipt " + p.number}>
              <ReceiptText variant="Bold" className="h-[18px] w-[18px]" />
            </RoundButton>
          )}
          <RoundButton tone="primary" onClick={() => edit(p)} disabled={locked(p)} aria-label={locked(p) ? LOCKED : "Edit " + p.number}>
            <Pencil variant="Bold" className="h-[18px] w-[18px]" />
          </RoundButton>
        </>
      }
    />
  )
})}
</div>
<div className="relative hidden overflow-x-auto sm:block">
            <table className="stick-actions w-full table-fixed text-left">
              <colgroup>
                <col className="w-[120px]" />
                <col className="w-[230px]" />
                <col className="w-[190px] max-[1240px]:hidden" />
                <col className="w-[130px] max-[1240px]:hidden" />
                <col className="w-[140px]" />
                <col className="w-[150px]" />
              </colgroup>
              <thead className="v2-head">
                <tr>
                  <SortTh sortKey="date" sort={sort} onSort={onSort}>Payment</SortTh>
                  <SortTh sortKey="party" sort={sort} onSort={onSort}>Party</SortTh>
                  <SortTh sortKey="method" sort={sort} onSort={onSort} className="max-[1240px]:hidden">Method</SortTh>
                  <SortTh sortKey="invoiceNumber" sort={sort} onSort={onSort} className="max-[1240px]:hidden">Invoice</SortTh>
                  <SortTh sortKey="amount" sort={sort} onSort={onSort} align="right">Amount</SortTh>
                  <th className="text-right">Quick actions</th>
                </tr>
              </thead>
              <tbody className="v2-body">
                {filtered.map((p) => {
                  const inflow = p.type === "inflow"
                  const MethodIcon = METHOD_ICON[p.method] || Wallet
                  return (
                    <tr key={p.id} className="v2-row cursor-pointer" tabIndex={0} onClick={() => edit(p)} onKeyDown={(e) => e.key === "Enter" && e.target === e.currentTarget && edit(p)}>
                      <td>
                        <div className="text-[14px] font-semibold text-foreground">{formatDate(p.date)}</div>
                        <div className="flex items-center gap-1.5 text-[12px] tabular text-muted-foreground">
                          <RecordLink kind="payment" id={p.id}>{p.number}</RecordLink> <CompanyChip companyId={p.companyId} />
                        </div>
                      </td>
                      <td>
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className={cn("grid h-9 w-9 flex-none place-items-center rounded-full", inflow ? "bg-success/12 text-success-text" : "bg-destructive/10 text-destructive-text")}>
                            {inflow ? <MoneyIn variant="Bold" className="h-[18px] w-[18px]" /> : <MoneyOut variant="Bold" className="h-[18px] w-[18px]" />}
                          </span>
                          <div className="min-w-0">
                            <div className="truncate text-[14px] font-semibold text-foreground">{p.party || p.customer?.name || "-"}</div>
                            <div className="truncate text-[12px] text-muted-foreground">{p.note || (inflow ? "Received" : "Paid out")}</div>
                          </div>
                        </div>
                      </td>
                      <td className="max-[1240px]:hidden">
                        <div className="flex items-center gap-2">
                          <MethodIcon className="h-4 w-4 flex-none text-muted-foreground" />
                          <div className="min-w-0">
                            <div className="truncate text-[14px] text-foreground">{p.method}</div>
                            {p.reference && <div className="truncate text-[12px] tabular text-muted-foreground">{p.reference}</div>}
                          </div>
                        </div>
                      </td>
                      <td className="max-[1240px]:hidden">
                        {p.invoiceId ? (
                          <LinkButton size="md" strong onClick={(e) => { e.stopPropagation(); navigate(recordPath("invoice", p.invoiceId)) }} className="tabular">
                            {p.invoiceNumber}
                          </LinkButton>
                        ) : unlinked(p) ? (
                          <Badge tone="warning">Not matched</Badge>
                        ) : (
                          <span className="text-[12px] text-muted-foreground">{p.advance ? "Advance" : "-"}</span>
                        )}
                        {p.tally?.status === "synced" && <div className="text-[12px] text-muted-foreground">In Tally</div>}
                      </td>
                      <td className="text-right">
                        <span className={cn("text-[14px] font-semibold tabular", inflow ? "text-success-text" : "text-destructive-text")}>
                          {inflow ? "+" : "−"}{formatCurrency(p.amount)}
                        </span>
                      </td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-2">
                          {inflow && (
                            <RoundButton tone="info" onClick={() => setReceiptFor(p)} title="Receipt" aria-label={"Receipt " + p.number}>
                              <ReceiptText variant="Bold" className="h-[18px] w-[18px]" />
                            </RoundButton>
                          )}
                          <RoundButton tone="primary" onClick={() => edit(p)} disabled={locked(p)} title={locked(p) ? LOCKED : "Edit"} aria-label={locked(p) ? LOCKED : "Edit " + p.number}>
                            <Pencil variant="Bold" className="h-[18px] w-[18px]" />
                          </RoundButton>
                          {/* Migration 0066 refuses it for anyone else: a payment in Tally is changed there. */}
                          {(p.tally?.status !== "synced" || superAdmin) && (
                            <RoundButton tone="destructive" onClick={() => remove(p)} title="Delete" aria-label={"Delete " + p.number}>
                              <Trash2 variant="Bold" className="h-[18px] w-[18px]" />
                            </RoundButton>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
</>
        )}
      </Card>

      {newPayment && (
        <RecordPaymentModal
          type={newPayment}
          invoices={invoices}
          payments={items}
          onClose={() => setNewPayment(null)}
          onDone={() => setNewPayment(null)}
        />
      )}

      {editing && (
        <RecordPaymentModal
          payment={editing}
          invoices={invoices}
          payments={items}
          onClose={route.close}
          onDone={route.close}
        />
      )}

      {settingsOf && receiptFor && (
        <ReceiptView
          open
          onClose={() => (receiptPicked ? setReceiptFor(null) : route.close())}
          payment={receiptFor}
          settings={settingsOf(receiptFor.companyId)}
          invoice={receiptInvoice}
          allocation={receiptAllocation(receiptFor, receiptInvoice, items)}
        />
      )}
    </div>
  )
}
