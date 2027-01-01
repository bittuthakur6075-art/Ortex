import { Fragment, useMemo } from "react"
import { useNavigate } from "react-router-dom"
import { NavLeads, FileText, ReceiptText, MoneyReceived, ArrowRight } from "../ui/Icons"
import { useCollection } from "../../hooks/useCollection"
import { useActiveInView } from "../../hooks/usePageBack"
import { dealChain } from "../../lib/dealChain"
import { formatCurrency } from "../../lib/format"
import { QUOTATION_STATUS, INVOICE_STATUS, ENQUIRY_STATUS, statusMeta } from "../../data/domain/schema"
import { cn } from "../../lib/cn"
import { RowButton, Badge } from "../ui/Ui"
import { recordPath } from "../../lib/recordLinks"


// Lead -> Quotation -> Invoice -> Payment, on every page of the deal. Each card
// opens that record; the one you are on is outlined; a step not reached yet says
// so (and, where a page can start it, offers to). Links come from dealChain.
export default function DealChain({ anchor, current, onCreateQuote, className }) {
  const navigate = useNavigate()
  const row = useActiveInView(current)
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
      open: c.lead && (() => navigate(recordPath("enquiry", c.lead.id))),
    },
    {
      key: "quote",
      label: "Quotation",
      icon: FileText,
      done: !!q,
      title: q?.number,
      sub: q ? `${statusMeta(QUOTATION_STATUS, q.status).label}${q.totals?.grandTotal ? ` · ${formatCurrency(q.totals.grandTotal, { compact: true })}` : ""}` : "Not quoted yet",
      tone: statusMeta(QUOTATION_STATUS, q?.status).tone,
      open: q && (() => navigate(recordPath("quotation", q.id))),
      create: !q && onCreateQuote ? { label: "Create quotation", run: onCreateQuote } : null,
    },
    {
      key: "invoice",
      label: "Invoice",
      icon: ReceiptText,
      done: !!inv,
      title: inv?.number,
      sub: inv ? `${statusMeta(INVOICE_STATUS, c.invStatus).label}${inv.totals?.grandTotal ? ` · ${formatCurrency(inv.totals.grandTotal, { compact: true })}` : ""}` : q ? "Not invoiced yet" : "After a quotation",
      tone: statusMeta(INVOICE_STATUS, c.invStatus).tone,
      open: inv && (() => navigate(recordPath("invoice", inv.id))),
    },
    {
      key: "payment",
      label: "Payment",
      icon: MoneyReceived,
      done: !!inv && c.paid > 0,
      title: inv ? (c.paid > 0 ? `${formatCurrency(c.paid, { compact: true })} received` : "Nothing received") : "",
      sub: inv ? (c.balance > 0.5 && c.invStatus !== "draft" && c.invStatus !== "cancelled" ? `${formatCurrency(c.balance, { compact: true })} to collect` : c.paid > 0 ? "Settled" : "") : "After an invoice",
      tone: c.invStatus === "paid" ? "emerald" : c.paid > 0 ? "amber" : "slate",
      open: inv && (() => navigate("/billing?tab=payments")),
    },
  ]

  return (
    // Every number stays readable: a strip too long for the page swipes, with the record you are on in view.
    <nav ref={row} aria-label="This deal, from lead to payment" className={cn("no-scrollbar squircle flex items-center gap-1 overflow-x-auto rounded-card bg-card px-2 py-1.5", className)}>
      {steps.map((s, i) => {
        const Icon = s.icon
        const here = current === s.key
        const text = s.title || s.sub
        const body = (
          <>
            <Icon variant="Bold" className={cn("h-5 w-5 flex-none text-primary", !s.done && "opacity-50")} />
            <span className="flex-none text-[12px] font-medium uppercase tracking-[0.04em] text-muted-foreground">{s.label}</span>
            <span title={text} className={cn("whitespace-nowrap text-[14px]", s.done ? "font-semibold text-foreground" : "text-subtle-foreground")}>{text}</span>
            {s.title && s.sub && <Badge tone={s.done ? s.tone || "slate" : "plain"} className="flex-none px-2 font-medium">{s.sub}</Badge>}
          </>
        )
        const box = cn("flex h-10 w-auto flex-none items-center gap-2 rounded-full px-3 text-left sm:gap-1.5 sm:px-2", here ? "bg-primary/10" : "sm:grow")
        return (
          <Fragment key={s.key}>
            {i > 0 && <ArrowRight variant="Bold" aria-hidden="true" className="h-4 w-4 flex-none text-primary" />}
            {s.open && !here ? (
              <RowButton look="pill" onClick={s.open} className={box}>{body}</RowButton>
            ) : s.create ? (
              <RowButton look="pill" onClick={s.create.run} className={cn(box, "text-[14px] font-semibold text-primary-text hover:bg-primary/10")}>
                <Icon variant="Bold" className="h-5 w-5 flex-none text-primary" /> {s.create.label}
              </RowButton>
            ) : (
              <div className={box} aria-current={here ? "step" : undefined}>{body}</div>
            )}
          </Fragment>
        )
      })}
    </nav>
  )
}
