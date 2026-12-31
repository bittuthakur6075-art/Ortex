import { useState, useMemo } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { toast } from "sonner"
import {
  Users,
  Mail,
  PhoneOutgoing,
  MessageCircle,
  FileText,
  ReceiptIndianRupee,
  ReceiptText,
  Wallet,
  TrendingUp,
  CalendarClock,
  IndianRupee,
  Package,
  Inbox,
  Trash2,
  AlertTriangle,
  Pencil,
} from "../components/ui/Icons"
import { repo } from "../data/store/repository"
import { useCollection } from "../hooks/useCollection"
import { sameCustomer, resolveInvoiceStatus, outstandingBalance, paymentsOrStored, isSettled } from "../data/domain/domain"
import { useProfile } from "../hooks/useProfile"
import { canAccess } from "../data/domain/modules"
import { newCustomer, INVOICE_STATUS, QUOTATION_STATUS, ENQUIRY_STATUS, sourceLabel } from "../data/domain/schema"
import { customerStats, purchasedItems, whatsappNumber, CUSTOMER_STATUS, DORMANT_AFTER_DAYS } from "../lib/customerStats"
import { formatCurrency, formatDate, formatNumber, relativeTime } from "../lib/format"
import { stateLabel } from "../lib/gstStates"
import { findDuplicate, normaliseCustomer, validateCustomer, cleanPhoneInput } from "../lib/validateCustomer"
import { StatStrip } from "../components/sales/CrmParts"
import { Initials } from "../components/sales/ListParts"
import { EditorHeader, Section, EditorFooter } from "../components/editors/DocumentEditorShell"
import { askConfirm, Banner, Button, EmptyNote, EmptyState, Field, Input, Modal, Money, PageLoader, RoundButton, Select, StatusBadge, Textarea } from "../components/ui/Ui"
import { GST_STATES, selectableStates } from "../lib/gstStates"
import { RecordActivity } from "../components/ui/RecordActivity"
import { friendlyError } from "../lib/friendlyError"
import { sameCompany } from "../lib/sameCompany"
import useLeaveGuard from "../hooks/useLeaveGuard"

const byNewest = (a, b) => new Date(b.issueDate || b.createdAt || 0) - new Date(a.issueDate || a.createdAt || 0)

// One customer, end to end: who they are, what they owe, what they buy and
// every document that ties back to them.
export default function CustomerDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { items: customers, loading } = useCollection("customers")
  const { items: invoices } = useCollection("invoices")
  const { items: quotations } = useCollection("quotations")
  const { items: readPayments } = useCollection("payments")
  const { items: enquiries } = useCollection("enquiries")
  const profile = useProfile()
  const canPay = canAccess(profile, "payments")
  // Without the payments module, each invoice's stored amountPaid stands in.
  const payments = useMemo(() => paymentsOrStored(invoices, readPayments, canPay), [invoices, readPayments, canPay])

  const record = customers.find((c) => c.id === id) || null
  // The edit buffer only wins once it belongs to the customer on screen, so a
  // background store refresh never clobbers what is being typed and switching
  // customers never shows the previous one's values.
  const [draft, setDraft] = useState(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)

  // Typed details not saved yet: leaving asks first.
  const unsaved = !!draft && draft.id === record?.id && JSON.stringify(draft) !== JSON.stringify({ ...newCustomer(), ...record })
  useLeaveGuard(unsaved && !saving, "Leave without saving? Your changes to this customer will be lost.")
  const leave = async () => {
    if (unsaved && !(await askConfirm({ message: "Discard the changes to this customer?", confirmLabel: "Discard", tone: "danger" }))) return
    navigate("/customers")
  }

  const linked = useMemo(() => {
    if (!record) return { invoices: [], quotations: [], payments: [], enquiries: [] }
    const mine = (doc) => sameCompany(record, doc) && sameCustomer(record, doc.customer)
    const invs = invoices.filter(mine).sort(byNewest)
    const invoiceIds = new Set(invs.map((i) => i.id))
    return {
      invoices: invs,
      quotations: quotations.filter(mine).sort(byNewest),
      payments: payments
        .filter((p) => p.type === "inflow" && !p.stored && (invoiceIds.has(p.invoiceId) || mine(p)))
        .sort((a, b) => new Date(b.date || b.createdAt || 0) - new Date(a.date || a.createdAt || 0)),
      enquiries: enquiries
        .filter(mine)
        .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)),
    }
  }, [record, invoices, quotations, payments, enquiries])

  const stats = useMemo(() => customerStats(linked.invoices, payments), [linked.invoices, payments])
  const buys = useMemo(() => purchasedItems([...linked.invoices, ...linked.quotations]), [linked.invoices, linked.quotations])

  if (loading) return <PageLoader variant="detail" tabs={false} />

  if (!record) {
    return (
      <EmptyState
        icon={Users}
        title="Customer not found"
        description="This customer may have been deleted, or the link is out of date."
        action={<Button onClick={() => navigate("/customers")}>Back to customers</Button>}
      />
    )
  }

  const form = draft && draft.id === record.id ? draft : { ...newCustomer(), ...record }
  const title = form.company || form.name || "Customer"
  const wa = whatsappNumber(form.phone)
  // Checked as it is typed with lib/validateCustomer.js
  // (the phone's rules). Only a problem this edit INTRODUCED blocks the save: a
  // legacy row that already had one (no phone, a stale duplicate) must still be
  // editable, and its standing problems are shown without trapping the address.
  // Duplicates are judged within the customer's own company (0076).
  const peers = customers.filter((c) => sameCompany(record, c))
  const errors = validateCustomer(form, peers, record.id)
  const standing = validateCustomer({ ...newCustomer(), ...record }, peers, record.id)
  const blocking = Object.keys(errors).filter((k) => errors[k] && errors[k] !== standing[k])
  const saveDetails = async () => {
    if (blocking.length) {
      toast.error(`Not saved. ${errors[blocking[0]]}`)
      return
    }
    setSaving(true)
    try {
      // Only what this edit changed, so a colleague's correction to another field stays.
      const all = normaliseCustomer(form)
      const next = Object.fromEntries(Object.keys(all).filter((k) => JSON.stringify(all[k] ?? "") !== JSON.stringify(record[k] ?? "")).map((k) => [k, all[k]]))
      await repo.update("customers", record.id, next)
      setDraft(null)
      setEditing(false)
      toast.success("Customer details saved")
    } catch (err) {
      toast.error(friendlyError(err, "Could not save the customer"))
    } finally {
      setSaving(false)
    }
  }
  const cancelEdit = () => {
    setDraft(null)
    setEditing(false)
  }
  const set = (k, v) => setDraft({ ...form, [k]: v })
  const clash = errors.form ? findDuplicate(form, peers, record.id) : null

  // Hand Quotations a clean master snapshot, none of the derived figures.
  const startQuotation = () => {
    const snapshot = { ...newCustomer() }
    for (const k of Object.keys(snapshot)) if (form[k] !== undefined) snapshot[k] = form[k]
    navigate("/quotations", { state: { fromCustomer: snapshot, companyId: record.companyId } })
  }

  const remove = async () => {
    setDeleting(true)
    try {
      await repo.remove("customers", record.id)
      toast.success("Customer deleted")
      navigate("/customers")
    } catch (err) {
      toast.error(friendlyError(err, "Could not delete the customer"))
      setDeleting(false)
    }
  }

  const metaBits = [
    record.number,
    form.company ? form.name : "",
    form.email,
    form.phone,
    stateLabel(form.stateCode),
  ].filter(Boolean)

  return (
    <div>
      <EditorHeader
        onBack={leave}
        backLabel="Back to customers"
        trail={["Customers", title]}
        title={title}
        badge={<StatusBadge list={CUSTOMER_STATUS} status={stats.status} />}
        meta={metaBits.join(" · ") || "No contact details yet"}
        avatar={<Initials name={form.company || form.name} size={64} icon={Users} />}
        actions={
          <>
          {wa && (
            <RoundButton tone="primary" aria-label="Call" onClick={() => (window.location.href = `tel:${form.phone}`)}>
              <PhoneOutgoing variant="Bold" className="h-[18px] w-[18px]" />
            </RoundButton>
          )}
          {wa && (
            <RoundButton tone="whatsapp" aria-label="WhatsApp" onClick={() => window.open(`https://wa.me/${wa}`, "_blank", "noopener")}>
              <MessageCircle variant="Bold" className="h-[18px] w-[18px]" />
            </RoundButton>
          )}
          {form.email && (
            <RoundButton tone="info" aria-label="Email" onClick={() => (window.location.href = `mailto:${form.email}`)}>
              <Mail variant="Bold" className="h-[18px] w-[18px]" />
            </RoundButton>
          )}
          <Button size="md" onClick={startQuotation}>
            <FileText className="h-4 w-4" /> New quotation
          </Button>
          </>
        }
      />

      <StatStrip
        className="mb-4"
        stats={[
          { icon: TrendingUp, tone: "success", label: "Lifetime business", value: formatCurrency(stats.business, { compact: true }), sub: `${linked.quotations.length} quotation${linked.quotations.length === 1 ? "" : "s"}` },
          { icon: Wallet, tone: !isSettled(stats.overdue) ? "destructive" : "warning", label: "Outstanding", value: formatCurrency(stats.outstanding, { compact: true }), alert: !isSettled(stats.overdue), sub: !isSettled(stats.overdue) ? `${formatCurrency(stats.overdue, { compact: true })} past due` : "Nothing past due" },
          { icon: ReceiptText, tone: "info", label: "Orders", value: formatNumber(stats.orders), sub: stats.avgOrder ? `Average ${formatCurrency(stats.avgOrder, { compact: true })}` : "Invoices raised" },
          { icon: CalendarClock, tone: stats.daysSinceOrder != null && stats.daysSinceOrder >= DORMANT_AFTER_DAYS ? "warning" : "primary", label: "Last order", value: stats.daysSinceOrder != null ? (stats.daysSinceOrder === 0 ? "Today" : `${stats.daysSinceOrder} days ago`) : "Never", sub: stats.lastOrderAt ? formatDate(stats.lastOrderAt) : "No invoice yet" },
        ]}
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_380px] 2xl:grid-cols-[minmax(0,1fr)_420px]">
        <div className="min-w-0 space-y-4">
          <Section
            title="Contact & GST"
            description={editing ? "Change what you need, then Save. These details fill new quotations and invoices." : "These details fill new quotations and invoices."}
            action={
              editing ? (
                <>
                  <Button variant="outline" size="sm" onClick={cancelEdit} disabled={saving}>Cancel</Button>
                  <Button size="sm" onClick={saveDetails} disabled={saving || blocking.length > 0} title={blocking.length ? errors[blocking[0]] : undefined}>{saving ? "Saving…" : "Save"}</Button>
                </>
              ) : (
                <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
                  <Pencil className="h-3.5 w-3.5" /> Edit
                </Button>
              )
            }
          >
            {!editing ? (
              <dl className="grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2">
                {[
                  ["Company", form.company],
                  ["Contact name", form.name],
                  ["Email", form.email],
                  ["Phone", form.phone],
                  ["GSTIN", form.gstin],
                  ["State", form.stateCode ? stateLabel(form.stateCode) || form.stateCode : ""],
                ].map(([label, value]) => (
                  <div key={label} className="min-w-0">
                    <dt className="text-[12px] font-medium uppercase tracking-[0.04em] text-muted-foreground">{label}</dt>
                    <dd className={value ? "mt-1 break-words text-[14px] font-medium text-foreground" : "mt-1 text-[14px] text-subtle-foreground"}>{value || "Not given"}</dd>
                  </div>
                ))}
                <div className="min-w-0 sm:col-span-2">
                  <dt className="text-[12px] font-medium uppercase tracking-[0.04em] text-muted-foreground">Address</dt>
                  <dd className={form.address ? "mt-1 whitespace-pre-wrap break-words text-[14px] font-medium text-foreground" : "mt-1 text-[14px] text-subtle-foreground"}>{form.address || "Not given"}</dd>
                </div>
                <div className="min-w-0 sm:col-span-2">
                  <dt className="text-[12px] font-medium uppercase tracking-[0.04em] text-muted-foreground">Notes</dt>
                  <dd className={form.notes ? "mt-1 whitespace-pre-wrap break-words text-[14px] text-foreground" : "mt-1 text-[14px] text-subtle-foreground"}>{form.notes || "None yet. For the team only, never printed on a quotation or invoice."}</dd>
                </div>
              </dl>
            ) : (
            <>
            {errors.form && (
              <Banner tone={blocking.includes("form") ? "danger" : "warning"} className="mb-4">
                <AlertTriangle className="h-4 w-4 flex-none" />
                <span className="min-w-0">
                  {errors.form}.{blocking.includes("form") ? " Not saved." : ""}
                  {clash && (
                    <>
                      {" "}
                      <Link to={`/customers/${clash.id}`} className="font-semibold underline underline-offset-2">
                        Open {clash.company || clash.name || "that customer"}
                      </Link>
                    </>
                  )}
                </span>
              </Banner>
            )}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Company" error={errors.company}>
                <Input value={form.company} maxLength={200} onChange={(e) => set("company", e.target.value)} />
              </Field>
              <Field label="Contact name" error={errors.name}>
                <Input value={form.name} maxLength={200} onChange={(e) => set("name", e.target.value)} />
              </Field>
              <Field label="Email" error={errors.email}>
                <Input type="email" value={form.email} maxLength={254} onChange={(e) => set("email", e.target.value)} />
              </Field>
              <Field label="Phone" error={errors.phone}>
                <Input type="tel" inputMode="tel" value={form.phone} maxLength={40} onChange={(e) => set("phone", cleanPhoneInput(e.target.value))} />
              </Field>
              <Field label="GSTIN" error={errors.gstin}>
                <Input value={form.gstin} maxLength={15} onChange={(e) => set("gstin", e.target.value)} placeholder="Enter GSTIN" />
              </Field>
              <Field label="State code" error={errors.stateCode} hint={stateLabel(form.stateCode) || "Sets IGST vs CGST + SGST"}>
                <Select
                  searchable
                  searchPlaceholder="Search states"
                  value={form.stateCode || ""}
                  onChange={(e) => set("stateCode", e.target.value)}
                  placeholder="Choose a state"
                >
                  <option value="">Not set</option>
                  {selectableStates(form.stateCode).map(([c, name]) => (
                    <option key={c} value={c} data-search={c}>
                      {c} · {name}
                    </option>
                  ))}
                  {form.stateCode && !GST_STATES[form.stateCode] && <option value={form.stateCode}>{form.stateCode}</option>}
                </Select>
              </Field>
              <Field label="Address" className="sm:col-span-2">
                <Input value={form.address} maxLength={500} onChange={(e) => set("address", e.target.value)} />
              </Field>
              <Field label="Notes" className="sm:col-span-2" hint="For the team only. Never printed on a quotation or invoice.">
                <Textarea rows={3} value={form.notes || ""} onChange={(e) => set("notes", e.target.value)} placeholder="Preferences, past issues, who to ask for" />
              </Field>
            </div>
            </>
            )}
          </Section>

          <Section
            title="What they buy"
            description="Line items rolled up across every quotation and invoice, biggest spend first."
            bodyClassName={buys.length ? "p-0" : "p-5"}
          >
            {buys.length === 0 ? (
              <EmptyNote>No line items yet. Raise a quotation to start the history.</EmptyNote>
            ) : (
              <div className="relative overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="mt-head">
                    <tr>
                      <th>Item</th>
                      <th className="text-right">Quantity</th>
                      <th className="text-right">Documents</th>
                      <th className="text-right">Value</th>
                    </tr>
                  </thead>
                  <tbody className="mt-body">
                    {buys.map((row) => (
                      <tr key={row.key}>
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2">
                            <Package className="h-4 w-4 flex-none text-muted-foreground" />
                            <span className="truncate font-medium text-foreground">{row.label}</span>
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-right tabular text-muted-foreground">
                          {formatNumber(row.quantity)} {row.unit}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular text-muted-foreground">{row.times}</td>
                        <td className="px-4 py-2.5 text-right font-medium text-foreground">
                          <Money value={row.value} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Section>

          <Section title="Invoices" description="Every invoice raised for this customer" bodyClassName="p-0">
            <DocList
              rows={linked.invoices}
              empty="No invoices yet."
              render={(inv) => ({
                to: "/billing?tab=invoices",
                state: { openId: inv.id },
                icon: ReceiptIndianRupee,
                title: inv.number || "Invoice",
                sub: `${formatDate(inv.issueDate)}${inv.dueDate ? ` · due ${formatDate(inv.dueDate)}` : ""}`,
                badge: <StatusBadge list={INVOICE_STATUS} status={resolveInvoiceStatus(inv, payments)} />,
                amount: inv.totals?.grandTotal,
                note: (() => {
                  if (inv.status === "draft") return "Draft"
                  const balance = outstandingBalance(inv, payments)
                  return balance > 0 ? `${formatCurrency(balance)} due` : "Settled"
                })(),
              })}
            />
          </Section>

          <Section title="Quotations" description="Quotes sent, won and lost" bodyClassName="p-0">
            <DocList
              rows={linked.quotations}
              empty="No quotations yet."
              render={(q) => ({
                to: "/quotations",
                state: { openId: q.id },
                icon: FileText,
                title: q.number || "Quotation",
                sub: formatDate(q.issueDate || q.createdAt),
                badge: <StatusBadge list={QUOTATION_STATUS} status={q.status} />,
                amount: q.totals?.grandTotal,
              })}
            />
          </Section>
        </div>

        <div className="min-w-0 space-y-4">
          <Section title="Payments received" description="Money in against this customer's invoices" bodyClassName="p-0">
            {linked.payments.length === 0 ? (
              <EmptyNote className="p-5">No payments recorded yet.</EmptyNote>
            ) : (
              <ul className="divide-y divide-border">
                {linked.payments.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 px-5 py-3">
                    <span className="grid h-9 w-9 flex-none place-items-center rounded-full bg-success/12 text-success-text">
                      <IndianRupee className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[14px] font-medium text-foreground">
                        {p.number || "Payment"}
                        {p.invoiceNumber ? ` · ${p.invoiceNumber}` : ""}
                      </div>
                      <div className="truncate text-xs text-muted-foreground">
                        {formatDate(p.date || p.createdAt)} · {p.method || "Payment"}
                      </div>
                    </div>
                    <span className="flex-none text-[14px] font-medium text-foreground">
                      <Money value={p.amount} />
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="Enquiries" description="Requests received from this customer" bodyClassName="p-0">
            {linked.enquiries.length === 0 ? (
              <p className="p-5 text-[14px] text-muted-foreground">No enquiries from this customer.</p>
            ) : (
              <ul className="divide-y divide-border">
                {linked.enquiries.map((e) => (
                  <li key={e.id} className="flex items-start gap-3 px-5 py-3">
                    <span className="grid h-9 w-9 flex-none place-items-center rounded-full bg-primary/10 text-primary">
                      <Inbox className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-[14px] font-medium text-foreground">{e.productInterest || e.reference || "Enquiry"}</span>
                        <StatusBadge list={ENQUIRY_STATUS} status={e.status} />
                      </div>
                      <div className="truncate text-xs text-muted-foreground">
                        {sourceLabel(e.source) || "Website"} · {relativeTime(e.createdAt)}
                      </div>
                      {e.message && <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{e.message}</p>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          {/* A customer record is edited by whoever last quoted them, so a
              changed GSTIN or address needs a name against it. */}
          <Section title="Activity" description="Who created and edited this customer.">
            <RecordActivity collection="customers" record={record} bare title="" />
          </Section>
        </div>
      </div>

      <EditorFooter
        left={
          <Button variant="dangerGhost" size="sm" onClick={() => setConfirmDelete(true)}>
            <Trash2 className="h-4 w-4" /> Delete customer
          </Button>
        }
        right={
          <>
            {unsaved && <span className="mr-2 hidden text-[14px] text-muted-foreground sm:inline">Unsaved changes. Press Save in Contact & GST.</span>}
            <Button variant="outline" size="sm" onClick={leave}>
              Back to customers
            </Button>
          </>
        }
      />

      <Modal
        open={confirmDelete}
        onClose={deleting ? () => {} : () => setConfirmDelete(false)}
        title="Delete this customer?"
        width="max-w-md"
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirmDelete(false)} disabled={deleting}>Cancel</Button>
            <Button variant="danger" onClick={remove} disabled={deleting}>{deleting ? "Deleting…" : "Delete customer"}</Button>
          </>
        }
      >
        <div className="space-y-3 text-sm">
          <p className="font-semibold text-foreground">{title}</p>
          <p className="text-muted-foreground">Their quotations, invoices and payments are kept; they just stop being grouped under this customer.</p>
          <p className="text-destructive-text">This cannot be undone.</p>
        </div>
      </Modal>
    </div>
  )
}

// Header quick action styled to match a 40px outline button.
// Shared row list for the quotation and invoice histories.
function DocList({ rows, empty, render }) {
  if (!rows.length) return <p className="p-5 text-[14px] text-muted-foreground">{empty}</p>
  return (
    <ul className="divide-y divide-border">
      {rows.map((row) => {
        const r = render(row)
        const Icon = r.icon
        return (
          <li key={row.id}>
            <Link to={r.to} state={r.state} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-subtle" title={`Open ${r.title}`}>
              <Icon className="h-4 w-4 flex-none text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate text-[14px] font-medium text-foreground">{r.title}</span>
                  {r.badge}
                </div>
                <div className="truncate text-xs text-muted-foreground">{r.sub}</div>
              </div>
              <div className="flex-none text-right">
                <div className="text-[14px] font-medium text-foreground">
                  <Money value={r.amount} />
                </div>
                {r.note && <div className="text-xs text-muted-foreground">{r.note}</div>}
              </div>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
