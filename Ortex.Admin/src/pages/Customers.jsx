import { useEffect, useRef, useState, useMemo } from "react"
import { Link, useLocation, useNavigate } from "react-router-dom"
import { Users, Plus, AlertTriangle, PhoneOutgoing, MessageCircle, Wallet, FileText, Trophy } from "../components/ui/Icons"
import { toast } from "sonner"
import { repo } from "../data/store/repository"
import { useCollection, useSorting } from "../hooks/useCollection"
import { byNameAsc, dateValue, sortRows } from "../lib/listSort"
import { SortMenu, ListHeader, PhoneCard } from "../components/sales/ListParts"
import { Pills, StatStrip } from "../components/sales/CrmParts"
import { callContact } from "../components/sales/ContactCard"
import { whatsappLink, hasPhone } from "../lib/quotationShare"
import { sameCustomer, paymentsOrStored } from "../data/domain/domain"
import { isSettled } from "../lib/invoiceMoney"
import { useProfile } from "../hooks/useProfile"
import { canAccess } from "../data/domain/modules"
import { newCustomer } from "../data/domain/schema"
import { customerStats, CUSTOMER_STATUS } from "../lib/customerStats"
import { formatCurrency, formatDate } from "../lib/format"
import { stateName } from "../lib/gstStates"
import { downloadListWorkbook } from "../lib/excelExport"
import { findDuplicate, normaliseCustomer, validateCustomer, cleanPhoneInput } from "../lib/validateCustomer"
import { CompanyChip, CompanyField } from "../components/ui/CompanyChip"
import { useCompany } from "../hooks/useCompany"
import { Banner, Button, Card, Input, SearchInput, ExportButton, Field, EmptyState, Avatar, Money, Modal, PageLoader, SortTh, StatusBadge, RoundButton, Badge } from "../components/ui/Ui"
import { friendlyError } from "../lib/friendlyError"
import { sameCompany } from "../lib/sameCompany"
import { LoadFailed } from "../components/ui/LoadErrorBanner"

// Match a stored document customer snapshot to a master customer (email → phone).
const matches = (customer, doc) => sameCompany(customer, doc) && sameCustomer(customer, doc.customer)

// The contact details alone, none of the list's own figures: what a new quotation takes.
const contactSnapshot = (c) => Object.fromEntries(Object.keys(newCustomer()).map((k) => [k, c[k] ?? newCustomer()[k]]))

// Columns that sort as numbers; everything else sorts as text (lib/listSort).
const NUMERIC_KEYS = new Set(["_orders", "_business", "_outstanding"])

const displayName = (row) => row.company || row.name || ""

function sortValue(row, key) {
  if (key === "name") return displayName(row)
  if (key === "createdAt" || key === "_lastOrderAt") return dateValue(row[key])
  if (NUMERIC_KEYS.has(key)) return Number(row[key]) || 0
  return row[key] ?? ""
}

// The Sort menu's presets; clicking a column header still sorts by that column.
const SORT_PRESETS = [
  { value: "name-asc", label: "Name A to Z", sort: { key: "name", desc: false } },
  { value: "name-desc", label: "Name Z to A", sort: { key: "name", desc: true } },
  { value: "recent", label: "Recently added", sort: { key: "createdAt", desc: true } },
  { value: "outstanding", label: "Most outstanding", sort: { key: "_outstanding", desc: true } },
  { value: "business", label: "Most business", sort: { key: "_business", desc: true } },
  { value: "orders", label: "Most orders", sort: { key: "_orders", desc: true } },
  { value: "quiet", label: "Longest quiet", sort: { key: "_lastOrderAt", desc: false } },
]

export default function Customers() {
  const { items, loading, error, reload } = useCollection("customers")
  const { items: invoices } = useCollection("invoices")
  const { items: quotations } = useCollection("quotations")
  const { items: readPayments } = useCollection("payments")
  const profile = useProfile()
  const canPay = canAccess(profile, "payments")
  const payments = useMemo(() => paymentsOrStored(invoices, readPayments, canPay), [invoices, readPayments, canPay])
  const [query, setQuery] = useState("")
  const [statusPick, setStatusPick] = useState(null)
  const [creating, setCreating] = useState(false)
  const location = useLocation()
  const navTo = useNavigate()
  // The header's "+ New" menu: a new customer.
  useEffect(() => {
    if (!location.state?.create) return
    setCreating(true)
    navTo(location.pathname + location.search, { replace: true })
  }, [location.state, navTo, location.pathname, location.search])
  const [sort, onSort, setSort] = useSorting("_business", true, "customers")
  const navigate = useNavigate()

  const enriched = useMemo(() => {
    return items.map((c) => {
      const invs = invoices.filter((i) => matches(c, i))
      const quotes = quotations.filter((q) => matches(c, q))
      const stats = customerStats(invs, payments)
      const open = quotes.filter((x) => ["draft", "sent", "accepted"].includes(x.status))
      const openValue = open.reduce((n, x) => n + (Number(x.totals?.grandTotal) || 0), 0)
      // The one thing to do about this customer, most urgent first.
      const move = !isSettled(stats.outstanding) && stats.status === "overdue"
        ? { text: `Collect ${formatCurrency(stats.outstanding, { compact: true })}`, tone: "destructive" }
        : stats.status === "dormant"
          ? { text: "Ask for a repeat order", tone: "warning" }
          : open.length
            ? { text: `${open.length} open quote${open.length === 1 ? "" : "s"}, ${formatCurrency(openValue, { compact: true })}`, tone: "info" }
            : !stats.orders
              ? { text: "Send a quotation", tone: "muted" }
              : { text: "On track", tone: "ok" }
      return {
        ...c,
        _move: move,
        _quotes: quotes.length,
        _orders: stats.orders,
        _business: stats.business,
        _outstanding: stats.outstanding,
        _lastOrderAt: stats.lastOrderAt,
        _daysSinceOrder: stats.daysSinceOrder,
        _status: stats.status,
      }
    })
  }, [items, invoices, quotations, payments])

  const buyerCount = useMemo(() => enriched.filter((c) => c._orders > 0).length, [enriched])
  // The list opens on people who have bought; "No orders yet" are mostly leads.
  const status = statusPick ?? (buyerCount ? "buyers" : "all")
  const setStatus = setStatusPick
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    let rows = status === "all" ? enriched : status === "buyers" ? enriched.filter((c) => c._orders > 0) : enriched.filter((c) => c._status === status)
    if (q) {
      rows = rows.filter((c) =>
        [c.number, c.name, c.company, c.email, c.phone, c.gstin, stateName(c.stateCode)]
          .filter(Boolean)
          .some((v) => v.toLowerCase().includes(q)),
      )
    }
    return sortRows(rows, sort, sortValue, byNameAsc(displayName))
  }, [enriched, query, sort, status])

  const counts = useMemo(() => {
    const by = { all: enriched.length, active: 0, overdue: 0, dormant: 0, new: 0 }
    for (const c of enriched) by[c._status] = (by[c._status] || 0) + 1
    return by
  }, [enriched])
  const owed = useMemo(() => enriched.reduce((n, c) => n + (isSettled(c._outstanding) ? 0 : c._outstanding), 0), [enriched])
  const business = useMemo(() => enriched.reduce((n, c) => n + (c._business || 0), 0), [enriched])
  const topBusiness = useMemo(() => Math.max(1, ...enriched.map((c) => c._business || 0)), [enriched])
  const topShare = useMemo(() => {
    const top = enriched.map((c) => c._business || 0).sort((a, b) => b - a).slice(0, 10).reduce((n, v) => n + v, 0)
    return business > 0 ? Math.round((top / business) * 100) : 0
  }, [enriched, business])
  const repeat = useMemo(() => enriched.filter((c) => c._orders >= 2).length, [enriched])

  const handleExport = () => {
    const sum = (f) => filtered.reduce((s, c) => s + (Number(f(c)) || 0), 0)
    return downloadListWorkbook({
      filename: `ortex-customers-${new Date().toISOString().slice(0, 10)}.xlsx`,
      title: "Customers",
      summaryLine: `Lifetime business ${formatCurrency(sum((c) => c._business))}  ·  Outstanding ${formatCurrency(sum((c) => c._outstanding))}`,
      filterLine: query.trim() ? `Search: "${query.trim()}"` : "",
      columns: [
        { header: "Customer ID", value: (c) => c.number, width: 16 },
        { header: "Customer", value: (c) => c.company || c.name },
        { header: "Contact person", value: (c) => c.name },
        { header: "Phone", value: (c) => c.phone, width: 16 },
        { header: "Email", value: (c) => c.email, width: 28 },
        { header: "GSTIN", value: (c) => c.gstin, width: 18 },
        { header: "State", value: (c) => stateName(c.stateCode) || c.stateCode, width: 18 },
        { header: "Orders", value: (c) => c._orders, type: "int", total: true },
        { header: "Quotations", value: (c) => c._quotes, type: "int", total: true },
        { header: "Last order", value: (c) => c._lastOrderAt, type: "date" },
        { header: "Lifetime business", value: (c) => c._business, type: "money", total: true },
        { header: "Outstanding", value: (c) => c._outstanding, type: "money", total: true },
        { header: "Status", value: (c) => c._status, tone: true, width: 12 },
      ],
      rows: filtered,
    })
  }

  const pills = [
    { key: "buyers", label: "Buyers", count: buyerCount },
    { key: "all", label: "All", count: counts.all },
    { key: "active", label: "Active", count: counts.active, dot: "bg-success" },
    { key: "overdue", label: "Overdue", count: counts.overdue, dot: "bg-destructive" },
    { key: "dormant", label: "Dormant", count: counts.dormant, dot: "bg-warning" },
    { key: "new", label: "No orders yet", count: counts.new, dot: "bg-info" },
  ]

  if (error && !items.length) return <LoadFailed error={error} onRetry={reload} noun="Customers" />

  return (
    <div className="space-y-5 pb-8">
      <ListHeader title="Customers" summary="Who buys from you, what they owe, and who has gone quiet.">
        <ExportButton label="Export to Excel" onClick={handleExport} disabled={!filtered.length} />
        <Button onClick={() => setCreating(true)}>
          <Plus className="h-4 w-4" /> New customer
        </Button>
      </ListHeader>

      <StatStrip
        stats={[
          { icon: Users, tone: "primary", label: "Buyers", value: buyerCount, sub: `${repeat} repeat` },
          { icon: Wallet, tone: "success", label: "Lifetime business", value: formatCurrency(business, { compact: true }) },
          { icon: Trophy, tone: "info", label: "Top 10 customers", value: `${topShare}%`, sub: "of all business" },
          { icon: AlertTriangle, tone: "warning", label: "Outstanding", value: formatCurrency(owed, { compact: true }), sub: counts.overdue ? `${counts.overdue} overdue` : "" },
        ]}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Pills items={pills} value={status} onChange={setStatus} />
        <div className="flex flex-wrap items-center gap-2.5">
          <SearchInput className="w-full md:w-[340px]" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, phone, GSTIN or state" />
          <SortMenu presets={SORT_PRESETS} sort={sort} setSort={setSort} />
        </div>
      </div>

      {loading ? (
        <PageLoader />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No customers yet"
          description="Customers are added automatically when you create a quotation or invoice. You can also add one by hand."
          action={
            <Button onClick={() => setCreating(true)}>
              <Plus className="h-4 w-4" /> New customer
            </Button>
          }
        />
      ) : !filtered.length ? (
        <EmptyState icon={Users} title="No customers match" description="Try another status or a different search." />
      ) : (
        <Card className="overflow-hidden">
          <>
<div className="sm:hidden">
{filtered.map((c) => {
  const phone = hasPhone(c.phone)
  return (
    <PhoneCard
      key={c.id}
      onOpen={() => navigate(`/customers/${c.id}`)}
      avatar={<Avatar name={c.company || c.name} />}
      title={c.company || c.name || "Unnamed"}
      sub={[c.company ? c.name : "", c.phone, stateName(c.stateCode)].filter(Boolean).join(" · ") || "No contact details"}
      amount={formatCurrency(c._business)}
      amountSub={`${c._orders} order${c._orders === 1 ? "" : "s"}`}
      status={<StatusBadge list={CUSTOMER_STATUS} status={c._status} />}
      next={!isSettled(c._outstanding) ? `${formatCurrency(c._outstanding)} due` : null}
      actions={
        <>
          <RoundButton tone="primary" disabled={!phone} aria-label={`Call ${c.company || c.name}`} onClick={(ev) => callContact(ev, { name: c.name, company: c.company, phone: c.phone, email: c.email })}>
            <PhoneOutgoing variant="Bold" className="h-[18px] w-[18px]" />
          </RoundButton>
          <RoundButton tone="whatsapp" disabled={!phone} aria-label={`WhatsApp ${c.company || c.name}`} onClick={() => window.open(whatsappLink(c.phone, ""), "_blank", "noopener")}>
            <MessageCircle variant="Bold" className="h-[18px] w-[18px]" />
          </RoundButton>
        </>
      }
    />
  )
})}
</div>
<div className="relative hidden overflow-x-auto sm:block">
            <table className="stick-actions w-full text-left text-sm">
              <thead className="mt-head">
                <tr>
                  <SortTh sortKey="name" sort={sort} onSort={onSort}>Customer</SortTh>
                  <SortTh sortKey="_status" sort={sort} onSort={onSort}>Status</SortTh>
                  <th className="max-[1240px]:hidden">Next move</th>
                  <SortTh sortKey="_lastOrderAt" sort={sort} onSort={onSort} className="max-[1400px]:hidden">Last order</SortTh>
                  <SortTh sortKey="_business" sort={sort} onSort={onSort} align="right" className="max-[1240px]:hidden">Business</SortTh>
                  <SortTh sortKey="_outstanding" sort={sort} onSort={onSort} align="right">Outstanding</SortTh>
                  <th className="w-40 px-4" aria-label="Quick actions" />
                </tr>
              </thead>
              <tbody className="mt-body">
                {filtered.map((c) => {
                  const phone = hasPhone(c.phone)
                  return (
                    <tr key={c.id} className="cursor-pointer" onClick={() => navigate(`/customers/${c.id}`)} title={`Open ${c.company || c.name || "customer"}`}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <Avatar name={c.company || c.name} />
                          <div className="min-w-0 max-w-[300px] max-[1400px]:max-w-[215px]">
                            <Link to={`/customers/${c.id}`} onClick={(e) => e.stopPropagation()} className="block truncate font-semibold text-foreground hover:text-primary">
                              {c.company || c.name || "Unnamed"}
                            </Link>
                            <CompanyChip companyId={c.companyId} />
                            <div className="truncate text-[12px] text-muted-foreground">
                              {[c.company ? c.name : "", c.phone, stateName(c.stateCode)].filter(Boolean).join(" · ") || "No contact details"}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge list={CUSTOMER_STATUS} status={c._status} />
                      </td>
                      <td className="px-4 py-3 max-[1240px]:hidden">
                        <Badge tone={c._move.tone}>{c._move.text}</Badge>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground max-[1400px]:hidden">
                        {c._lastOrderAt ? (
                          <>
                            <span className="tabular">{formatDate(c._lastOrderAt)}</span>
                            {c._daysSinceOrder != null && <span className="block text-xs text-subtle-foreground">{c._daysSinceOrder} days ago</span>}
                          </>
                        ) : (
                          "-"
                        )}
                      </td>
                      <td className="px-4 py-3 text-right max-[1240px]:hidden">
                        <span className="block text-[14px] font-semibold text-foreground"><Money value={c._business} /></span>
                        <span className="block text-[12px] text-muted-foreground">{c._orders} order{c._orders === 1 ? "" : "s"}{c._quotes > 0 ? ` · ${c._quotes} quote${c._quotes === 1 ? "" : "s"}` : ""}</span>
                        {c._business > 0 && <span aria-hidden="true" className="mt-1 ml-auto block h-1 w-24 overflow-hidden rounded-full bg-border"><span className="block h-full rounded-full bg-primary" style={{ width: `${Math.max(4, Math.round((c._business / topBusiness) * 100))}%` }} /></span>}
                      </td>
                      <td className="px-4 py-3 text-right tabular">
                        {!isSettled(c._outstanding) ? <span className="font-semibold text-warning-text">{formatCurrency(c._outstanding)}</span> : <span className="text-subtle-foreground">-</span>}
                      </td>
                      <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-2">
                          <RoundButton tone="primary" disabled={!phone} aria-label={`Call ${c.company || c.name}`} title={phone ? "Call" : "No phone number"} onClick={(ev) => callContact(ev, { name: c.name, company: c.company, phone: c.phone, email: c.email })}>
                            <PhoneOutgoing variant="Bold" className="h-[18px] w-[18px]" />
                          </RoundButton>
                          <RoundButton tone="whatsapp" disabled={!phone} aria-label={`WhatsApp ${c.company || c.name}`} title={phone ? "WhatsApp" : "No phone number"} onClick={() => window.open(whatsappLink(c.phone, ""), "_blank", "noopener")}>
                            <MessageCircle variant="Bold" className="h-[18px] w-[18px]" />
                          </RoundButton>
                          <RoundButton tone="info" aria-label={`New quotation for ${c.company || c.name}`} title="New quotation" onClick={() => navigate("/quotations", { state: { fromCustomer: contactSnapshot(c), companyId: c.companyId } })}>
                            <FileText variant="Bold" className="h-[18px] w-[18px]" />
                          </RoundButton>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
</>
        </Card>
      )}

      <NewCustomerModal open={creating} onClose={() => setCreating(false)} customers={items} />
    </div>
  )
}

// Adding a customer by hand is a four-field job; everything else is edited on
// the customer's own page. The rules are lib/validateCustomer.js, the same ones
// the phone's contact editor enforces, so a duplicate is refused before the
// insert rather than discovered as two rows answering one quotation.
function NewCustomerModal({ open, onClose, customers: allCustomers }) {
  const [form, setForm] = useState(newCustomer())
  // The company (0075): the one in view; chosen here in All mode. A duplicate
  // is judged within it, since one person may be a customer of two companies.
  const { defaultCompany } = useCompany()
  const [companyId, setCompanyId] = useState(defaultCompany)
  const customers = useMemo(() => (companyId ? allCustomers.filter((c) => !c.companyId || c.companyId === companyId) : allCustomers), [allCustomers, companyId])
  useEffect(() => {
    if (open) setCompanyId(defaultCompany)
  }, [open, defaultCompany])
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)
  // A field is judged as soon as it is left, not only when Add is pressed.
  const [touched, setTouched] = useState({})
  const live = validateCustomer(form, customers)
  const blur = (k) => setTouched((t) => ({ ...t, [k]: true }))
  const problem = (k) => errors[k] || (touched[k] ? live[k] : undefined)
  const navigate = useNavigate()
  const set = (k, v) => {
    setForm((f) => ({ ...f, [k]: v }))
    // A corrected field stops shouting; the form-wide line is re-judged on save.
    setErrors((e) => (e[k] || e.form ? { ...e, [k]: undefined, form: undefined } : e))
  }
  const duplicate = errors.form ? findDuplicate(form, customers) : null
  // Escape or the scrim asks before throwing typed details away.
  const dirty = ["company", "name", "email", "phone"].some((k) => String(form[k] || "").trim())

  const close = () => {
    setErrors({})
    onClose()
  }

  const save = async () => {
    if (savingRef.current) return
    const found = validateCustomer(form, customers)
    setErrors(found)
    setTouched({ company: true, name: true, email: true, phone: true })
    if (Object.keys(found).length) return
    savingRef.current = true
    setSaving(true)
    try {
      const created = await repo.create("customers", { ...normaliseCustomer(form), ...(companyId ? { companyId } : {}) })
      toast.success("Customer added")
      setForm(newCustomer())
      close()
      if (created?.id) navigate(`/customers/${created.id}`)
    } catch (e) {
      toast.error(friendlyError(e, "Could not add the customer"))
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  if (!open) return null

  return (
    <Modal
      open={open}
      onClose={close}
      title="New customer"
      dirty={dirty}
      footer={
        <>
          <Button variant="outline" size="sm" onClick={close}>
            Cancel
          </Button>
          <Button size="sm" onClick={save} disabled={saving}>
            Add customer
          </Button>
        </>
      }
    >
      {errors.form && (
        <Banner tone="danger" className="mb-4">
          <AlertTriangle className="h-4 w-4 flex-none" />
          <span className="min-w-0">
            {errors.form}
            {duplicate && (
              <>
                {". "}
                <Link to={`/customers/${duplicate.id}`} onClick={close} className="font-semibold underline underline-offset-2">
                  Open {duplicate.company || duplicate.name || "that customer"}
                </Link>
              </>
            )}
          </span>
        </Banner>
      )}
      <CompanyField value={companyId} onChange={setCompanyId} className="mb-4" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Company" error={problem("company")}>
          <Input value={form.company} maxLength={200} onChange={(e) => set("company", e.target.value)} onBlur={() => blur("company")} placeholder="Enter company name" />
        </Field>
        <Field label="Contact name" error={problem("name")}>
          <Input value={form.name} maxLength={100} onChange={(e) => set("name", e.target.value)} onBlur={() => blur("name")} />
        </Field>
        <Field label="Email" error={problem("email")}>
          <Input type="email" value={form.email} maxLength={254} onChange={(e) => set("email", e.target.value)} onBlur={() => blur("email")} />
        </Field>
        <Field label="Phone" error={problem("phone")} hint="Stored without +91">
          <Input type="tel" inputMode="tel" value={form.phone} maxLength={40} onChange={(e) => set("phone", cleanPhoneInput(e.target.value))} onBlur={() => blur("phone")} />
        </Field>
      </div>
    </Modal>
  )
}
