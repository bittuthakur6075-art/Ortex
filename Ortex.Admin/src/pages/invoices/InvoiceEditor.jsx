import { useEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"
import { Eye, Trash2, IndianRupee, Mail, Wallet, CheckCircle2, PhoneOutgoing, MessageCircle, Send, ReceiptText, Clock } from "../../components/ui/Icons"
import { Initials } from "../../components/sales/ListParts"
import { messages } from "../../lib/followUps"
import { whatsappLink, hasPhone } from "../../lib/quotationShare"
import { callContact } from "../../components/sales/ContactCard"
import { repo } from "../../data/store/repository"
import { linesWithProductHsn } from "../../lib/catalogHsn"
import {
  createInvoice,
  keepsTallyTotals,
  updateInvoice,
  paidForInvoice,
  invoiceBalance,
  resolveInvoiceStatus,
  isSettled,
  receiptAllocation,
  emailInvoice,
  isInterState,
} from "../../data/domain/domain"
import { SETTLE_TOLERANCE } from "../../lib/invoiceMoney"
import { notifyMessage } from "../../services/notify"
import { INVOICE_STATUS, statusMeta } from "../../data/domain/schema"
import { computeDocument } from "../../lib/pricing"
import { toDateInput, formatCurrency, formatDate, daysUntil } from "../../lib/format"
import CustomerPicker from "../../components/editors/CustomerPicker"
import ShipToFields from "../../components/editors/ShipToFields"
import LineItemsEditor from "../../components/editors/LineItemsEditor"
import LivePreview from "../../components/editors/LivePreview"
import { RecordActivity } from "../../components/ui/RecordActivity"
import { EditorHeader, Section, EditorFooter } from "../../components/editors/DocumentEditorShell"
import ReceiptView from "../../components/documents/ReceiptView"
import { askConfirm, Button, Chip, EmptyNote, Field, Input, RoundButton, RowButton, showNotice, StatusBadge, Textarea } from "../../components/ui/Ui"
import { CompanyField } from "../../components/ui/CompanyChip"
import { useCompany } from "../../hooks/useCompany"
import { cn } from "../../lib/cn"
import { errorsUnder, tidyDocument } from "../../lib/validateDocument"
import useDocumentValidation from "../../hooks/useDocumentValidation"
import FixSummary from "../../components/editors/FixSummary"
import PaymentHistory from "./PaymentHistory"
import DealChain from "../../components/sales/DealChain"
import RecordPaymentModal from "./RecordPaymentModal"
import { friendlyError } from "../../lib/friendlyError"
import useLeaveGuard from "../../hooks/useLeaveGuard"
import { MovePill } from "../../components/sales/CrmParts"
import { companyName } from "../../data/store/company"

// Full-page invoice editor: form on the left in the order people fill it in
// (customer → dates → line items → terms → extras), the live A4 document on
// the right, money tiles above when editing, and a sticky action footer.
// `canPay`: may this person open payments? Without it `payments` holds stand-ins
// built from each invoice's stored amountPaid (paymentsOrStored) and Record
// payment is hidden.
export default function InvoiceEditor({ draft, products, customers: allCustomers, payments, canPay = true, settingsOf, onClose, onPreview }) {
  const isEdit = !!draft.id
  // A draft invoice line picked before its product had an HSN gets it now; an
  // issued invoice is left exactly as it was issued.
  const fillHsn = !draft.id || draft.status === "draft"
  const [form, setForm] = useState(() => (fillHsn ? linesWithProductHsn(draft, products) : draft))
  // The catalogue may land after the editor opens: fill again then (same object when nothing changes).
  useEffect(() => {
    if (fillHsn) setForm((f) => linesWithProductHsn(f, products))
  }, [fillHsn, products])
  const [payOpen, setPayOpen] = useState(false)
  const [receiptFor, setReceiptFor] = useState(null)
  const [tab, setTab] = useState("overview")
  const [moreOpen, setMoreOpen] = useState(Boolean(draft.shipTo || draft.notes))
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)

  // The invoice as last saved. `draft` itself follows the live row (payments
  // change its _ fields), so the comparison is against this snapshot.
  const [saved, setSaved] = useState(draft)
  const dirty = JSON.stringify(form) !== JSON.stringify(saved)
  // A sidebar link or a closing tab asks first too, as the quotation editor does.
  useLeaveGuard(dirty && !saving, "Leave without saving? Your changes to this invoice will be lost.")
  const leave = async () => {
    if (dirty && !(await askConfirm({ message: "Discard the changes to this invoice?", confirmLabel: "Discard", tone: "danger" }))) return
    onClose()
  }

  // Everything company-specific (GST state, terms, the printed header) follows
  // the company the invoice is for; its customers are that company's.
  const settings = settingsOf(form.companyId)
  const { on: companiesOn } = useCompany()
  const customers = useMemo(() => (form.companyId ? allCustomers.filter((m) => !m.companyId || m.companyId === form.companyId) : allCustomers), [allCustomers, form.companyId])
  const pickCompany = (companyId) => {
    const next = settingsOf(companyId)
    setForm((f) => ({ ...f, companyId, ...(f.terms === settings.documents.invoiceTerms ? { terms: next.documents.invoiceTerms } : {}) }))
  }
  const interState = isInterState(settings.company.stateCode, form.shipTo?.stateCode || form.customer.stateCode)
  const hasState = Boolean(form.shipTo?.stateCode || form.customer.stateCode)

  const linkedPayments = isEdit ? payments.filter((p) => p.invoiceId === form.id && p.type === "inflow" && !p.stored) : []
  const paid = isEdit ? paidForInvoice(form.id, payments) : 0
  const derivedStatus = isEdit ? resolveInvoiceStatus(form, payments) : form.status
  const dueIn = form.dueDate ? daysUntil(form.dueDate) : null
  const tally = form.tally?.status

  // Live document from the form as it stands. Imported invoices may carry
  // aggregate totals without lines; keep those rather than recomputing to zero.
  const liveDoc = useMemo(() => {
    const totals = keepsTallyTotals(saved, form) ? saved.totals : form.lines?.length ? computeDocument(form.lines, { interState, extraDiscountPercent: form.extraDiscountPercent }) : form.totals
    return { ...form, totals, amountPaid: paid, status: derivedStatus, _paid: paid, _status: derivedStatus }
  }, [form, saved, interState, paid, derivedStatus])
  const grand = liveDoc.totals?.grandTotal || 0
  const balance = isEdit ? invoiceBalance({ ...form, totals: liveDoc.totals }, payments) : grand
  const settled = isEdit && isSettled(balance)
  const hasPayments = paid > 0
  // Field rules (lib/validateDocument.js): errors block Save, warnings are said.
  const v = useDocumentValidation(liveDoc, { kind: "invoice", products, companyRequired: !isEdit && companiesOn, companyGstin: settings.company?.gstin ?? "" })
  const shipShown = Object.keys(v.shown).some((k) => k.startsWith("shipTo."))

  const save = async () => {
    if (v.count) {
      if (Object.keys(v.errors).some((k) => k.startsWith("shipTo."))) setMoreOpen(true)
      return v.reveal()
    }
    // Money already received is a fact about this invoice: its total cannot be cut
    // below it (the balance would turn negative and the status would lie), and a
    // change of customer, state or GSTIN can flip the tax type of an invoice that
    // has been paid against, so that one asks first. Record a refund, or cancel
    // and reissue, instead.
    if (isEdit && hasPayments) {
      // Only a CUT below what was received is refused; an invoice already over-paid
      // can still have its notes or terms edited.
      if (grand + SETTLE_TOLERANCE < paid && grand < Number(saved.totals?.grandTotal ?? Infinity)) {
        return toast.error(`The total (${formatCurrency(grand)}) cannot be less than the ${formatCurrency(paid)} already received. Adjust the payment first, or cancel this invoice and issue a new one.`)
      }
      const was = saved.shipTo?.stateCode || saved.customer?.stateCode || ""
      const now = form.shipTo?.stateCode || form.customer?.stateCode || ""
      const partyChanged = String(saved.customer?.gstin || "").trim() !== String(form.customer?.gstin || "").trim() || String(saved.customer?.name || "").trim() !== String(form.customer?.name || "").trim()
      if ((was !== now || partyChanged) && !(await askConfirm("Payments are already recorded against this invoice. Changing the customer, GSTIN or place of supply can change its tax. Save anyway?"))) return
    }
    // The editor's line items are the source of truth. Drop any aggregate
    // `totals` carried in from a Tally import so createInvoice recomputes them.
    // updateInvoice never writes status, amountPaid, paidAt, tally or `_` view fields.
    const { totals: _staleTotals, ...payload } = tidyDocument(form)
    // A double click must not mint two invoice numbers.
    if (savingRef.current) return
    savingRef.current = true
    setSaving(true)
    try {
      if (isEdit) {
        await updateInvoice(form.id, payload)
        toast.success("Invoice updated")
      } else {
        const created = await createInvoice(payload)
        toast.success(`Invoice ${created.number} created`)
        const m = notifyMessage(created._notify)
        if (m) toast[m.tone === "error" ? "error" : "message"](m.text)
      }
      onClose()
    } catch (e) {
      toast.error(friendlyError(e, "Could not save the invoice"))
      savingRef.current = false
      setSaving(false)
    }
  }

  const emailCopy = async () => {
    const m = notifyMessage(await emailInvoice(form.id))
    if (m) toast[m.tone === "error" ? "error" : "message"](m.text)
  }

  const setStatus = async (status) => {
    if (status === form.status) return
    if (hasPayments && (status === "cancelled" || status === "draft")) {
      const ask = `${formatCurrency(paid)} has been received against this invoice. Mark it ${status === "cancelled" ? "cancelled" : "as a draft"} anyway? The payments stay recorded; refund or move them separately.`
      if (!(await askConfirm(ask))) return
    } else if (status === "cancelled" && !(await askConfirm(`Mark invoice ${form.number} as cancelled? It stops counting as money owed.`))) {
      return
    }
    try {
      if (isEdit) await repo.update("invoices", form.id, { status })
      set({ status })
      setSaved((s) => ({ ...s, status }))
    } catch (e) {
      toast.error(friendlyError(e, "Could not change the status"))
    }
  }

  const remove = async () => {
    // The database refuses it too (migration 0066).
    if (hasPayments) {
      await showNotice({ title: "This invoice cannot be deleted", message: "It has payments. Mark it cancelled instead, or delete its payments first." })
      return
    }
    if (!(await askConfirm({ message: `Delete invoice ${form.number}? This cannot be undone.`, confirmLabel: "Delete", tone: "danger" }))) return
    try {
      await repo.remove("invoices", form.id)
      toast.success("Invoice deleted")
      onClose()
    } catch (e) {
      toast.error(friendlyError(e, "Could not delete the invoice"))
    }
  }

  const partyLabel = form.customer?.company || form.customer?.name
  const lineCount = form.lines?.length || 0
  const summary = `${lineCount} line${lineCount === 1 ? "" : "s"} · ${formatCurrency(grand)}`

  return (
    <div ref={v.rootRef} onBlurCapture={v.onBlurCapture}>
      <EditorHeader
        avatar={<Initials name={partyLabel || "Invoice"} size={64} icon={ReceiptText} />}
        chain={isEdit && <DealChain anchor={{ invoice: draft }} current="invoice" className="mb-4" />}
        onBack={leave}
        backLabel="Back to invoices"
        title={isEdit ? `Invoice ${draft.number}` : "New invoice"}
        trail={["Invoices", isEdit ? draft.number : "New invoice"]}
        badge={<StatusBadge list={INVOICE_STATUS} status={derivedStatus} />}
        meta={isEdit ? `${partyLabel || "No customer"} · issued ${formatDate(form.issueDate)}` : `Draft · ${summary}`}
        facts={
          isEdit
            ? [
                { icon: Wallet, tone: "primary", label: "Total", value: formatCurrency(grand), sub: "incl. GST" },
                { icon: CheckCircle2, tone: "success", label: "Received", value: formatCurrency(paid), sub: linkedPayments.length ? `${linkedPayments.length} payment${linkedPayments.length === 1 ? "" : "s"}` : "No payments yet" },
                { icon: IndianRupee, tone: settled ? "success" : derivedStatus === "overdue" ? "destructive" : "warning", label: "Balance", value: ["draft", "cancelled"].includes(derivedStatus) ? "-" : formatCurrency(balance), alert: derivedStatus === "overdue" },
                form.dueDate && { icon: Clock, tone: !settled && dueIn != null && dueIn < 0 ? "destructive" : "info", label: "Due", value: formatDate(form.dueDate), sub: settled || ["draft", "cancelled"].includes(derivedStatus) || dueIn == null ? "" : dueIn < 0 ? `${-dueIn} days overdue` : dueIn === 0 ? "Today" : `in ${dueIn} day${dueIn === 1 ? "" : "s"}`, alert: !settled && dueIn != null && dueIn < 0 },
              ].filter(Boolean)
            : undefined
        }
        tabs={isEdit ? { value: tab, onChange: setTab, items: [{ key: "overview", label: "Overview" }, { key: "payments", label: "Payments", count: linkedPayments.length }, { key: "activity", label: "Activity" }] } : undefined}
        actions={
          <>
            {isEdit && form.customer?.phone && (
              <RoundButton tone="primary" aria-label="Call" title="Call" onClick={(ev) => callContact(ev, { name: form.customer.name, company: form.customer.company, phone: form.customer.phone, email: form.customer.email })}>
                <PhoneOutgoing variant="Bold" className="h-5 w-5" />
              </RoundButton>
            )}
            {isEdit && hasPhone(form.customer?.phone) && (
              <RoundButton tone="whatsapp" aria-label="WhatsApp" title="WhatsApp" onClick={() => window.open(whatsappLink(form.customer.phone, ""), "_blank", "noopener")}>
                <MessageCircle variant="Bold" className="h-5 w-5" />
              </RoundButton>
            )}
            {isEdit && (
              <RoundButton tone="info" aria-label="Email a copy" title="Email a copy" onClick={emailCopy}>
                <Mail variant="Bold" className="h-5 w-5" />
              </RoundButton>
            )}
            {isEdit && <span aria-hidden="true" className="mx-1 hidden h-6 w-px bg-line lg:block" />}
            <Button variant="outline" size="md" onClick={() => onPreview(liveDoc)}>
              <Eye className="h-4 w-4" /> Preview
            </Button>
          </>
        }
      />

      {isEdit && tab === "overview" && (() => {
        const draftOrCancelled = ["draft", "cancelled"].includes(derivedStatus)
        const overdue = !settled && !draftOrCancelled && dueIn != null && dueIn < 0
        const tone = settled ? "ok" : draftOrCancelled ? "muted" : overdue ? "destructive" : dueIn != null && dueIn <= 3 ? "warning" : "primary"
        const disc = { ok: "bg-success/12 text-success-text", muted: "bg-muted text-muted-foreground", destructive: "bg-destructive/10 text-destructive-text", warning: "bg-warning/15 text-warning-text", primary: "bg-primary/10 text-primary-text" }[tone]
        const pct = grand > 0 ? Math.max(0, Math.min(100, (paid / grand) * 100)) : 0
        const c = form.customer || {}
        const dueText = settled ? "Settled" : derivedStatus === "cancelled" ? "Cancelled" : derivedStatus === "draft" ? "Draft" : dueIn == null ? "No due date" : dueIn < 0 ? `${-dueIn}d overdue` : dueIn === 0 ? "Due today" : `Due in ${dueIn} day${dueIn === 1 ? "" : "s"}`
        const title = settled ? "Paid in full" : derivedStatus === "cancelled" ? "This invoice is cancelled" : derivedStatus === "draft" ? "Send this invoice" : `Collect ${formatCurrency(balance)}`
        return (
          <section className="squircle mb-4 flex flex-wrap items-start gap-x-5 gap-y-4 rounded-card bg-card p-5">
            <span className={cn("grid h-12 w-12 flex-none place-items-center rounded-full", disc)}>
              {settled ? <CheckCircle2 variant="Bold" className="h-6 w-6" /> : <Wallet variant="Bold" className="h-6 w-6" />}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[12px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">Next action</span>
                <MovePill tone={tone}>{dueText}</MovePill>
                {tally && <MovePill tone="muted">Tally: {tally === "synced" ? "synced" : tally}</MovePill>}
              </div>
              <p className="mt-1 text-[18px] font-semibold leading-6 text-foreground">{title}</p>
              <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[14px] text-muted-foreground">
                <span>Total <b className="font-semibold text-foreground">{formatCurrency(grand)}</b></span>
                <span>Paid <b className="font-semibold text-foreground">{formatCurrency(paid)}</b></span>
                <span>Issued {formatDate(form.issueDate)}</span>
                {form.dueDate && <span>Due {formatDate(form.dueDate)}</span>}
              </div>
              <span aria-hidden="true" className="mt-3 block h-1.5 w-full max-w-md overflow-hidden rounded-full bg-border">
                <span className={cn("block h-full rounded-full", settled ? "bg-success" : "bg-primary")} style={{ width: `${pct}%` }} />
              </span>
            </div>
            <div className="flex flex-none flex-wrap items-center gap-2">
              {!settled && !draftOrCancelled && c.phone && (
                <Button variant="primaryTonal" onClick={(ev) => callContact(ev, { name: c.name, company: c.company, phone: c.phone, email: c.email })}>
                  <PhoneOutgoing className="h-4 w-4" /> Call {c.name?.split(" ")[0] || ""}
                </Button>
              )}
              {!settled && !draftOrCancelled && hasPhone(c.phone) && (
                <Button variant="primaryTonal" onClick={() => window.open(whatsappLink(c.phone, messages.invoice(c.name, form.number, balance, overdue ? -dueIn : 0, companyName(form.companyId))), "_blank", "noopener")}>
                  <MessageCircle className="h-4 w-4" /> Remind
                </Button>
              )}
              {derivedStatus === "draft" && (
                <Button variant="primaryTonal" onClick={() => setStatus("sent")}>
                  <Send className="h-4 w-4" /> Mark as sent
                </Button>
              )}
              {canPay && !settled && !draftOrCancelled && (
                <Button disabled={dirty} title={dirty ? "Save first: the payment is checked against the saved invoice" : undefined} onClick={() => setPayOpen(true)}>
                  <IndianRupee className="h-4 w-4" /> Record payment
                </Button>
              )}
            </div>
          </section>
        )
      })()}

      {isEdit && tab === "payments" && (
        <Section title="Payments" description="Money received against this invoice" bodyClassName={linkedPayments.length ? "p-0" : undefined}>
          {linkedPayments.length ? <PaymentHistory payments={linkedPayments} onReceipt={setReceiptFor} /> : <EmptyNote>No payments recorded yet.</EmptyNote>}
        </Section>
      )}
      {isEdit && tab === "activity" && (
        <Section title="Change history" description="Who changed this invoice, and when.">
          <RecordActivity collection="invoices" record={draft} bare title="" />
        </Section>
      )}

      {(!isEdit || tab === "overview") && (
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_380px] 2xl:grid-cols-[minmax(0,1fr)_460px]">
        <div className="min-w-0 space-y-4">
          {!isEdit && <CompanyField value={form.companyId} onChange={pickCompany} className="rounded-card bg-card p-5" />}
          <Section title="Customer" description="Who this invoice bills">
            <CustomerPicker value={form.customer} onChange={(customer) => set({ customer })} customers={customers} errors={errorsUnder(v.shown, "customer")} warnings={errorsUnder(v.shownWarnings, "customer")} />
            {hasState ? (
              <p className={cn("mt-3 text-xs font-medium", interState ? "text-primary" : "text-success-text")}>
                {interState ? "Inter-state supply: IGST will be applied." : "Intra-state supply: CGST + SGST will be applied."}
              </p>
            ) : (
              <p className="mt-3 text-xs font-medium text-warning-text">
                No place of supply set, so tax is worked out as intra-state (CGST + SGST). Set the customer's state to be sure.
              </p>
            )}
          </Section>

          <Section title="Details">
            <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
              <Field label="Issue date" data-path="issueDate" error={v.shown.issueDate}>
                <Input type="date" value={toDateInput(form.issueDate)} onChange={(e) => set({ issueDate: e.target.value ? new Date(e.target.value).toISOString() : "" })} />
              </Field>
              <Field label="Due date" data-path="dueDate" error={v.shown.dueDate}>
                <Input type="date" value={toDateInput(form.dueDate)} onChange={(e) => set({ dueDate: e.target.value ? new Date(e.target.value).toISOString() : null })} />
              </Field>
              <Field label="Payment terms" className="col-span-2" data-path="paymentTerms" error={v.shown.paymentTerms}>
                <Input value={form.paymentTerms || ""} onChange={(e) => set({ paymentTerms: e.target.value })} placeholder="Enter payment terms" />
              </Field>
            </div>
            {isEdit && (
              <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-border pt-4">
                <span className="mr-1 text-[12px] font-semibold uppercase tracking-[0.05em] text-subtle-foreground">Mark as</span>
                {["draft", "sent", "cancelled"].map((s) => (
                  <Chip key={s} active={form.status === s} onClick={() => setStatus(s)}>
                    {statusMeta(INVOICE_STATUS, s).label}
                  </Chip>
                ))}
                <span className="text-xs text-subtle-foreground">· paid and overdue are automatic</span>
                {canPay && form.status === "draft" && <span className="w-full text-xs text-warning-text">Mark as sent to record payments.</span>}
              </div>
            )}
          </Section>

          <Section title="Line items" description="Pick a product to auto-fill HSN, rate and GST, or enter a custom item.">
            <LineItemsEditor
              lines={form.lines}
              onChange={(lines) => set({ lines })}
              products={products}
              extraDiscountPercent={form.extraDiscountPercent}
              onExtraDiscountChange={(x) => set({ extraDiscountPercent: x })}
              interState={interState}
              errors={v.shown}
              warnings={v.shownWarnings}
            />
          </Section>

          <Section title="Terms & conditions" description="Printed at the foot of the invoice">
            <Textarea
              ai={{
                purpose: "Terms and conditions printed at the foot of a GST tax invoice from Ortex Industries: payment, delivery, returns and jurisdiction, one term per line",
                context: () => ({ paymentTerms: form.paymentTerms, dueDate: form.dueDate, items: (form.lines || []).map((l) => l.description).filter(Boolean).slice(0, 10) }),
                format: "lines",
                maxChars: 900,
              }}
              aria-label="Terms and conditions"
              value={form.terms || ""}
              onChange={(e) => set({ terms: e.target.value })}
              className="min-h-[110px]"
            />
            {v.warnings.terms && <p className="mt-1 text-xs text-warning-text">{v.warnings.terms}</p>}
          </Section>

          <div className="rounded-card bg-card shadow-card">
            <RowButton onClick={() => setMoreOpen((o) => !o)} aria-expanded={moreOpen} className="flex items-center justify-between gap-3 px-5 py-3.5">
              <div>
                <h3 className="text-[16px] font-semibold leading-5 text-foreground">Ship to & notes</h3>
                <p className="mt-0.5 text-[14px] text-muted-foreground">
                  {form.shipTo ? `Ships to ${form.shipTo.company || form.shipTo.name || "a different address"}` : "Ships to the customer address"}
                  {form.notes ? " · note added" : ""}
                </p>
              </div>
              <span className="text-[14px] font-medium text-primary">{moreOpen ? "Hide" : "Edit"}</span>
            </RowButton>
            {(moreOpen || shipShown) && (
              <div className="space-y-5 border-t border-border px-5 py-5">
                <ShipToFields value={form.shipTo} onChange={(shipTo) => set({ shipTo })} customers={customers} errors={errorsUnder(v.shown, "shipTo")} warnings={errorsUnder(v.shownWarnings, "shipTo")} />
                <Field label="Notes" hint="Printed under the totals" warning={v.warnings.notes}>
                  <Textarea
                    ai={{
                      purpose: "Short note printed under the totals of a customer invoice, for example a thank you, bank transfer reminder or delivery remark",
                      context: () => ({ paymentTerms: form.paymentTerms, dueDate: form.dueDate, items: (form.lines || []).map((l) => l.description).filter(Boolean).slice(0, 10) }),
                      maxChars: 300,
                    }}
                    value={form.notes}
                    onChange={(e) => set({ notes: e.target.value })}
                    className="min-h-[80px]"
                  />
                </Field>
              </div>
            )}
          </div>

        </div>

        <div className="min-w-0 space-y-4 xl:sticky xl:top-[72px] xl:self-start">
          <LivePreview doc={liveDoc} settings={settings} type="invoice" onOpen={() => onPreview(liveDoc)} />
        </div>
      </div>
      )}

      <EditorFooter
        left={
          <>
            {isEdit && (
              <Button variant="dangerGhost" size="sm" onClick={remove}>
                <Trash2 className="h-4 w-4" /> Delete
              </Button>
            )}
          </>
        }
        right={
          <>
            {v.count && dirty ? <FixSummary v={v} /> : <span className="mr-2 hidden text-[14px] text-muted-foreground sm:inline">{summary}</span>}
            <Button variant="outline" size="sm" onClick={leave}>
              Cancel
            </Button>
            <Button size="sm" onClick={save} disabled={saving || v.count > 0} title={v.count ? v.first : undefined}>
              {saving ? "Saving…" : isEdit ? "Save changes" : "Create invoice"}
            </Button>
          </>
        }
      />

      {payOpen && <RecordPaymentModal invoice={form} balance={balance} payments={payments} onClose={() => setPayOpen(false)} onDone={() => setPayOpen(false)} />}

      {receiptFor && (
        <ReceiptView open onClose={() => setReceiptFor(null)} payment={receiptFor} settings={settings} invoice={form} allocation={receiptAllocation(receiptFor, { ...form, totals: liveDoc.totals }, payments)} />
      )}
    </div>
  )
}
