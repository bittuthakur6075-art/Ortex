import { companyName } from "../../data/store/company"
import { Eye, MessageCircle, PhoneOutgoing } from "../../components/ui/Icons"
import { formatDate, formatCurrency, daysUntil } from "../../lib/format"
import { isSettled, SETTLE_TOLERANCE } from "../../lib/invoiceMoney"
import { messages } from "../../lib/followUps"
import { whatsappLink, hasPhone } from "../../lib/quotationShare"
import { Card, CardHeader, Money, SortTh, RoundButton, Badge } from "../../components/ui/Ui"
import { DealDots } from "../../components/sales/CrmParts"
import { PhoneCard } from "../../components/sales/ListParts"
import { callContact } from "../../components/sales/ContactCard"
import TallyBadge from "./TallyBadge"
import { CompanyChip } from "../../components/ui/CompanyChip"
import { cn } from "../../lib/cn"
import RecordLink from "../../components/ui/RecordLink"

// When it is due, as a short pill: "12d overdue", "Due in 2 days", "Due 14 Dec", "Paid".
function dueRead(i) {
  if (i._status === "draft") return { tone: "muted", text: "Draft" }
  if (i._status === "cancelled") return { tone: "muted", text: "Cancelled" }
  if (i._status === "paid") return { tone: "ok", text: "Paid" }
  const d = i.dueDate ? daysUntil(i.dueDate) : null
  if (d == null) return { tone: "muted", text: "No due date" }
  if (d < 0) return { tone: "destructive", text: `${-d}d overdue` }
  if (d === 0) return { tone: "warning", text: "Due today" }
  if (d <= 3) return { tone: "warning", text: `Due in ${d} day${d === 1 ? "" : "s"}` }
  return { tone: "primary", text: `Due ${formatDate(i.dueDate)}` }
}

// The one thing to do about an invoice, most urgent first.
function moveOf(i) {
  const owes = i._status !== "draft" && i._status !== "cancelled" && !isSettled(i._balance) && i._balance > 0
  if (i._status === "draft") return { tone: "muted", text: "Finish and send" }
  if (i._status === "cancelled") return { tone: "muted", text: "Cancelled" }
  if (!owes) return { tone: "ok", text: "Settled" }
  if (i._status === "overdue") return { tone: "destructive", text: `Collect ${formatCurrency(i._balance, { compact: true })}` }
  if (i._status === "partial") return { tone: "warning", text: `Collect balance ${formatCurrency(i._balance, { compact: true })}` }
  return { tone: "info", text: "Awaiting payment" }
}

export default function InvoiceTable({ rows, sort, onSort, onEdit, onPreview, quoteOf, title, action }) {
  return (
    <Card className="overflow-hidden">
      {(title || action) && <CardHeader title={title} action={action} />}
      <>
<div className="sm:hidden">
{rows.map((iv) => {
  const due = dueRead(iv)
  const c = iv.customer || {}
  const phone = hasPhone(c.phone)
  const total = Number(iv.totals?.grandTotal) || 0
  const owes = iv._status !== "draft" && iv._status !== "cancelled" && iv._balance > SETTLE_TOLERANCE
  return (
    <PhoneCard
      key={iv.id}
      onOpen={() => onEdit({ ...iv })}
      title={c.company || c.name || "No customer"}
      sub={[iv.number, formatDate(iv.issueDate)].filter(Boolean).join(" · ")}
      amount={formatCurrency(total)}
      amountSub={owes ? `${formatCurrency(iv._balance, { compact: true })} due` : iv._status === "paid" ? "Settled" : null}
      status={<Badge tone={due.tone}>{due.text}</Badge>}
      actions={
        owes && (
          <>
            <RoundButton tone="primary" disabled={!phone} aria-label={`Call ${c.company || c.name}`} onClick={(ev) => callContact(ev, { name: c.name, company: c.company, phone: c.phone, email: c.email })}>
              <PhoneOutgoing variant="Bold" className="h-[18px] w-[18px]" />
            </RoundButton>
            <RoundButton tone="whatsapp" disabled={!phone} aria-label={`Remind ${c.company || c.name} on WhatsApp`} onClick={() => window.open(whatsappLink(c.phone, messages.invoice(c.name, iv.number, iv._balance, iv._status === "overdue" ? Math.max(0, -daysUntil(iv.dueDate)) : 0, companyName(iv.companyId))), "_blank", "noopener")}>
              <MessageCircle variant="Bold" className="h-[18px] w-[18px]" />
            </RoundButton>
          </>
        )
      }
    />
  )
})}
</div>
<div className="relative hidden overflow-x-auto sm:block">
        <table className="stick-actions w-full table-fixed text-left">
          <colgroup>
            <col className="w-[136px]" />
            <col className="w-[156px]" />
            <col className="w-[132px]" />
            <col className="w-[116px] max-[1240px]:hidden" />
            <col className="w-[116px]" />
            <col className="w-[100px] max-[1400px]:hidden" />
            <col className="w-[192px] max-[1240px]:hidden" />
            <col className="w-[150px]" />
          </colgroup>
          <thead className="v2-head">
            <tr>
              <SortTh sortKey="number" sort={sort} onSort={onSort}>Invoice</SortTh>
              <SortTh sortKey="customer" sort={sort} onSort={onSort}>Customer</SortTh>
              <SortTh sortKey="dueDate" sort={sort} onSort={onSort}>Due</SortTh>
              <SortTh sortKey="grandTotal" sort={sort} onSort={onSort} align="right" className="max-[1240px]:hidden">Total</SortTh>
              <SortTh sortKey="_balance" sort={sort} onSort={onSort} align="right">Balance</SortTh>
              <th className="max-[1400px]:hidden">Deal</th>
              <th className="max-[1240px]:hidden">Next move</th>
              <th className="text-right">Quick actions</th>
            </tr>
          </thead>
          <tbody className="v2-body">
            {rows.map((i) => {
              const open = () => onEdit({ ...i })
              const due = dueRead(i)
              const move = moveOf(i)
              const q = quoteOf?.(i)
              const c = i.customer || {}
              const phone = hasPhone(c.phone)
              const total = Number(i.totals?.grandTotal) || 0
              const pct = total > 0 ? Math.max(0, Math.min(100, ((i._paid || 0) / total) * 100)) : 0
              const owes = i._status !== "draft" && i._status !== "cancelled" && i._balance > SETTLE_TOLERANCE
              return (
                <tr key={i.id} className="v2-row cursor-pointer" tabIndex={0} onClick={open} onKeyDown={(e) => e.key === "Enter" && e.target === e.currentTarget && open()}>
                  <td>
                    <RecordLink kind="invoice" id={i.id} className="text-[14px] font-semibold tabular text-foreground">{i.number}</RecordLink>
                    <div className="flex flex-wrap items-center gap-x-1.5 text-[12px] leading-4 text-muted-foreground">
                      <CompanyChip companyId={i.companyId} />
                      <span>{formatDate(i.issueDate)}</span>
                      {q?.number && <span>{q.number}</span>}
                      {i.tally?.status === "synced" && <TallyBadge tally={i.tally} />}
                    </div>
                  </td>
                  <td>
                    <div className="truncate text-[14px] font-semibold text-foreground" title={c.company || c.name}>{c.company || c.name || "No customer"}</div>
                    <div className="truncate text-[12px] text-muted-foreground">{c.company ? c.name : c.phone}</div>
                  </td>
                  <td>
                    <Badge tone={due.tone}>{due.text}</Badge>
                  </td>
                  <td className="text-right max-[1240px]:hidden">
                    <div className="text-[14px] font-semibold tabular text-foreground"><Money value={total} /></div>
                    <span aria-hidden="true" className="mt-1.5 ml-auto block h-1 w-20 overflow-hidden rounded-full bg-border">
                      <span className={cn("block h-full rounded-full", i._status === "paid" ? "bg-success" : "bg-primary")} style={{ width: `${pct}%` }} />
                    </span>
                  </td>
                  <td className="text-right tabular">
                    {owes ? (
                      <span className={cn("text-[14px] font-semibold", i._status === "overdue" ? "text-destructive-text" : "text-warning-text")}>{formatCurrency(i._balance)}</span>
                    ) : i._status === "paid" ? (
                      <span className="text-[14px] font-medium text-success-text">Settled</span>
                    ) : (
                      <span className="text-subtle-foreground">-</span>
                    )}
                    {i._paid > 0 && owes && <div className="text-[12px] text-muted-foreground">{formatCurrency(i._paid, { compact: true })} paid</div>}
                  </td>
                  <td className="max-[1400px]:hidden">
                    <DealDots done={[Boolean(q?.enquiryId), Boolean(i.quotationId), true, i._status === "paid"]} notes={["", q?.number || "", i.number || "", i._status === "paid" ? "Paid" : formatCurrency(i._balance, { compact: true }) + " due"]} />
                  </td>
                  <td className="max-[1240px]:hidden">
                    <Badge tone={move.tone}>{move.text}</Badge>
                  </td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center justify-end gap-2">
                      {owes && (
                        <RoundButton tone="primary" disabled={!phone} aria-label={`Call ${c.company || c.name}`} title="Call" onClick={(ev) => callContact(ev, { name: c.name, company: c.company, phone: c.phone, email: c.email })}>
                          <PhoneOutgoing variant="Bold" className="h-[18px] w-[18px]" />
                        </RoundButton>
                      )}
                      {owes && (
                        <RoundButton tone="whatsapp" disabled={!phone} aria-label={`Remind ${c.company || c.name} on WhatsApp`} title={phone ? "WhatsApp reminder" : "No phone number"} onClick={() => window.open(whatsappLink(c.phone, messages.invoice(c.name, i.number, i._balance, i._status === "overdue" ? Math.max(0, -daysUntil(i.dueDate)) : 0, companyName(i.companyId))), "_blank", "noopener")}>
                          <MessageCircle variant="Bold" className="h-[18px] w-[18px]" />
                        </RoundButton>
                      )}
                      <RoundButton tone="info" aria-label={`Preview ${i.number}`} title="Preview" onClick={() => onPreview({ ...i, status: i._status, amountPaid: i._paid })}>
                        <Eye variant="Bold" className="h-[18px] w-[18px]" />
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
  )
}
