import { useMemo, useState } from "react"
import { EmptyNote, RoundButton } from "../../components/ui/Ui"
import { useNavigate } from "react-router-dom"
import { Inbox, FileText, Wallet, Users, MessageCircle, PhoneOutgoing, Star } from "../../components/ui/Icons"
import { summarize } from "../../lib/followUps"
import { dueLabel, DAY } from "../../lib/salesWork"
import { whatsappLink, hasPhone } from "../../lib/quotationShare"
import { formatCurrency } from "../../lib/format"
import { cn } from "../../lib/cn"
import { callContact } from "../../components/sales/ContactCard"
import { Pills, MovePill } from "../../components/sales/CrmParts"
import Tooltip from "../../components/ui/Tooltip"
import { Panel, PanelLink } from "../../components/ui/Display"

const KIND_ICON = { lead: Inbox, quote: FileText, invoice: Wallet, customer: Users }
const KIND_DISC = { lead: "bg-primary/10 text-primary-text", quote: "bg-info/10 text-info-text", invoice: "bg-destructive/10 text-destructive-text", customer: "bg-success/12 text-success-text" }

// "12d overdue", "Today, 4:30 pm", "Tomorrow": one short phrase per row.
const when = (x, now) => {
  if (x.group === "overdue" || x.group === "stale") {
    const d = Math.floor((now - x.due) / DAY)
    return d >= 1 ? `${d}d overdue` : `${Math.max(1, Math.floor((now - x.due) / 3600000))}h overdue`
  }
  return dueLabel(x.due, now)
}

// The dashboard's main card: who the team owes a call, a quote decision or a
// payment chase right now. It is the Follow-ups queue (lib/followUps.js), cut to
// the ten that matter, with the same quick actions.
// `billing`: someone who holds invoices but no leads or quotations (Accounts). Their
// queue is payments only, and the Leads hub it would link to is closed to them.
export default function FollowUpsCard({ items, now, limit = 8, billing = false }) {
  const navigate = useNavigate()
  const [view, setView] = useState("all")
  const counts = useMemo(() => summarize(items), [items])
  // Gone-cold items (over a month late) are the queue's job; the dashboard is for what can still be saved.
  const live = items.filter((x) => x.group !== "stale")
  const shown = live.filter((x) => (view === "all" ? true : view === "overdue" ? x.group === "overdue" : view === "today" ? x.group === "today" : x.kind === view)).slice(0, limit)

  return (
    <Panel
      title={billing ? "Payments to chase" : "Follow-ups"}
      description={billing ? "Who owes money now, most urgent first" : "Who you owe a call, a decision or a payment, most urgent first"}
      action={<PanelLink to={billing ? "/billing?tab=invoices" : "/crm?tab=followups"}>All {live.length}</PanelLink>}
    >
      <Pills
        value={view}
        onChange={setView}
        items={[
          { key: "all", label: "All", count: live.length },
          { key: "overdue", label: "Overdue", count: counts.overdue, dot: "bg-destructive" },
          { key: "today", label: "Today", count: counts.today, dot: "bg-warning" },
          !billing && live.some((x) => x.kind === "invoice") && { key: "invoice", label: "Payments", count: live.filter((x) => x.kind === "invoice").length },
        ].filter(Boolean)}
      />
      {shown.length === 0 ? (
        <EmptyNote className="rounded-xl bg-background px-4 py-8 text-center">Nothing is due here. Nice.</EmptyNote>
      ) : (
        <ul className="-mx-2 divide-y divide-border">
          {shown.map((x) => {
            const Icon = KIND_ICON[x.kind] || Inbox
            const phone = hasPhone(x.phone)
            const tone = x.group === "overdue" ? "destructive" : x.group === "today" ? "warning" : "primary"
            return (
              <li key={`${x.collection}:${x.id}`}>
                <div role="link" tabIndex={0} onClick={() => navigate(x.href, x.state ? { state: x.state } : undefined)} onKeyDown={(e) => e.key === "Enter" && navigate(x.href, x.state ? { state: x.state } : undefined)} className="flex cursor-pointer items-center gap-3 rounded-xl px-2 py-3 transition-colors hover:bg-muted">
                  <span className={cn("grid h-10 w-10 flex-none place-items-center rounded-full", KIND_DISC[x.kind])}>
                    <Icon variant="Bold" className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-[14px] font-semibold text-foreground">{x.company || x.name}</span>
                      {x.starred && <Star variant="Linear" className="h-3.5 w-3.5 flex-none text-warning [&_path]:fill-current" />}
                    </div>
                    <div className="truncate text-[12px] text-muted-foreground">{x.action} · {x.detail}</div>
                  </div>
                  <div className="hidden flex-none text-right sm:block">
                    <MovePill tone={tone}>{when(x, now)}</MovePill>
                    {x.amount > 0 && <div className="mt-0.5 text-[12px] font-semibold tabular text-foreground">{formatCurrency(x.amount, { compact: true })}</div>}
                  </div>
                  <div className="flex flex-none items-center gap-2" onClick={(e) => e.stopPropagation()}>
                    <Tooltip content={phone ? "Call" : "No phone number"}>
                      <RoundButton tone="primary" disabled={!phone} aria-label={`Call ${x.name}`} onClick={(ev) => callContact(ev, { name: x.name, company: x.company, phone: x.phone, email: x.email })}>
                        <PhoneOutgoing variant="Bold" className="h-[18px] w-[18px]" />
                      </RoundButton>
                    </Tooltip>
                    <Tooltip content={phone ? "WhatsApp" : "No phone number"}>
                      <RoundButton tone="whatsapp" disabled={!phone} aria-label={`WhatsApp ${x.name}`} onClick={() => window.open(whatsappLink(x.phone, x.message || ""), "_blank", "noopener")}>
                        <MessageCircle variant="Bold" className="h-[18px] w-[18px]" />
                      </RoundButton>
                    </Tooltip>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </Panel>
  )
}
