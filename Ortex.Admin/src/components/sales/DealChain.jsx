import { Fragment, useMemo } from "react"
import { useNavigate } from "react-router-dom"
import { NavLeads, FileText, ReceiptText, MoneyReceived, ArrowRight } from "../ui/Icons"
import { useCollection } from "../../hooks/useCollection"
import { dealChain } from "../../lib/dealChain"
import { formatCurrency } from "../../lib/format"
import { QUOTATION_STATUS, INVOICE_STATUS, ENQUIRY_STATUS, statusMeta } from "../../data/domain/schema"
import { cn } from "../../lib/cn"

const TONE = {
  slate: "bg-muted text-muted-foreground",
  blue: "bg-primary/10 text-primary",
  emerald: "bg-success/12 text-success-text",
  amber: "bg-warning/15 text-warning-text",
  rose: "bg-destructive/10 text-destructive-text",
  violet: "bg-info/10 text-info-text",
}

// Lead -> Quotation -> Invoice -> Payment, on every page of the deal. Each card
// opens that record; the one you are on is outlined; a step not reached yet says
// so (and, where a page can start it, offers to). Links come from dealChain.
export default function DealChain({ anchor, current, onCreateQuote, className }) {
  const navigate = useNavigate()
  const { items: quotations } = useCollection("quotations")
  const { items: invoices } = useCollection("invoices")
  const { items: payments } = useCollection("payments")
  const { items: enquiries } = useCollection("enquiries")
  const c = useMemo(() => dealChain(anchor, { quotations, invoices, payments, enquiries }), [anchor, quotations, invoices, payments, enquiries])

  const q = c.quote
  const inv = c.invoice
  const steps = [
    {
      key: "lead",
      label: "Lead",
      icon: NavLeads,
      done: !!c.lead,
      title: c.lead?.reference || c.lead?.customer?.name || "",
      sub: c.lead ? statusMeta(ENQUIRY_STATUS, c.lead.status).label : "No lead behind it",
      tone: statusMeta(ENQUIRY_STATUS, c.lead?.status).tone,
      open: c.lead && (() => navigate(`/enquiries/${c.lead.id}`)),
    },
    {
      key: "quote",
      label: "Quotation",
      icon: FileText,
      done: !!q,
      title: q?.number,
      sub: q ? `${statusMeta(QUOTATION_STATUS, q.status).label}${q.totals?.grandTotal ? ` · ${formatCurrency(q.totals.grandTotal)}` : ""}` : "Not quoted yet",
      tone: statusMeta(QUOTATION_STATUS, q?.status).tone,
      open: q && (() => navigate("/quotations", { state: { openId: q.id } })),
      create: !q && onCreateQuote ? { label: "Create quotation", run: onCreateQuote } : null,
    },
    {
      key: "invoice",
      label: "Invoice",
      icon: ReceiptText,
      done: !!inv,
      title: inv?.number,
      sub: inv ? `${statusMeta(INVOICE_STATUS, c.invStatus).label}${inv.totals?.grandTotal ? ` · ${formatCurrency(inv.totals.grandTotal)}` : ""}` : q ? "Not invoiced yet" : "After a quotation",
      tone: statusMeta(INVOICE_STATUS, c.invStatus).tone,
      open: inv && (() => navigate("/billing?tab=invoices", { state: { openId: inv.id } })),
    },
    {
      key: "payment",
      label: "Payment",
      icon: MoneyReceived,
      done: !!inv && c.paid > 0,
      title: inv ? (c.paid > 0 ? `${formatCurrency(c.paid)} received` : "Nothing received") : "",
      sub: inv ? (c.balance > 0.5 && c.invStatus !== "draft" && c.invStatus !== "cancelled" ? `${formatCurrency(c.balance)} to collect` : c.paid > 0 ? "Settled" : "") : "After an invoice",
      tone: c.invStatus === "paid" ? "emerald" : c.paid > 0 ? "amber" : "slate",
      open: inv && (() => navigate("/billing?tab=payments")),
    },
  ]

  return (
    <nav aria-label="This deal, from lead to payment" className={cn("squircle flex items-center gap-1 overflow-x-auto rounded-card bg-card px-2 py-1.5 sm:overflow-hidden", className)}>
      {steps.map((s, i) => {
        const Icon = s.icon
        const here = current === s.key
        const text = s.title || s.sub
        const body = (
          <>
            <Icon variant="Bold" className={cn("h-5 w-5 flex-none text-primary", !s.done && "opacity-50")} />
            <span className="flex-none text-[12px] font-medium uppercase tracking-[0.04em] text-muted-foreground">{s.label}</span>
            <span title={text} className={cn("min-w-0 truncate text-[14px]", s.done ? "font-semibold text-foreground" : "text-subtle-foreground")}>{text}</span>
            {s.title && s.sub && <span className={cn("flex-none rounded-full px-2 py-0.5 text-[12px] font-medium", s.done ? TONE[s.tone] || TONE.slate : "")}>{s.sub}</span>}
          </>
        )
        const box = cn("flex h-10 min-w-0 items-center gap-2 rounded-full px-3 text-left", here ? "flex-none" : "flex-none sm:flex-1 sm:basis-0", here ? "bg-primary/10" : "")
        return (
          <Fragment key={s.key}>
            {i > 0 && <ArrowRight variant="Bold" aria-hidden="true" className="h-4 w-4 flex-none text-primary" />}
            {s.open && !here ? (
              <button type="button" onClick={s.open} className={cn(box, "transition-colors hover:bg-border")}>{body}</button>
            ) : s.create ? (
              <button type="button" onClick={s.create.run} className={cn(box, "text-[14px] font-semibold text-primary transition-colors hover:bg-primary/10")}>
                <Icon variant="Bold" className="h-5 w-5 flex-none text-primary" /> {s.create.label}
              </button>
            ) : (
              <div className={box}>{body}</div>
            )}
          </Fragment>
        )
      })}
    </nav>
  )
}
