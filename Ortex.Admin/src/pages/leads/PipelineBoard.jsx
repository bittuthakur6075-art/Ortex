import { useEffect, useMemo, useState } from "react"
import { useNavigate, useSearchParams } from "react-router-dom"
import { Inbox, MoreHorizontal, PhoneOutgoing, MessageCircle, Calendar, AlertTriangle, FileText, Trophy } from "../../components/ui/Icons"
import { useCollection } from "../../hooks/useCollection"
import { useProfile } from "../../hooks/useProfile"
import { ENQUIRY_STATUS } from "../../data/domain/schema"
import { formatCurrency } from "../../lib/format"
import { cn } from "../../lib/cn"
import { dueLabel, DAY } from "../../lib/salesWork"
import { Button, CountBadge, EmptyNote, EmptyState, PageLoader, RoundButton, RowButton } from "../../components/ui/Ui"
import { Initials, ListSearch } from "../../components/sales/ListParts"
import { StatStrip } from "../../components/sales/CrmParts"
import { callContact } from "../../components/sales/ContactCard"
import { whatsappLink, hasPhone } from "../../lib/quotationShare"
import { touchSummary } from "../../lib/followUpLog"
import { buildLead } from "./model"
import { linkQuotes } from "../../lib/followUpThread"
import { useLeadActions, useStaffNames, firstName } from "./actions"
import { LoadFailed } from "../../components/ui/LoadErrorBanner"

// The Pipeline board (/crm?tab=pipeline): the same enquiries as the Leads list,
// one column per status. A card drags to another column (or "Move to" in its
// menu on a phone or keyboard); every move is `setStatus` from useLeadActions,
// so it dates the step, offers Undo, and asks why when a lead is lost.
// Won and lost columns show the last 30 days only, newest first.
const COLUMNS = ENQUIRY_STATUS.map((s) => s.id)
const CLOSED_DAYS = 30
const COLUMN_TINT = { new: "bg-info", contacted: "bg-warning", qualified: "bg-primary", quoted: "bg-secondary-foreground", won: "bg-success", lost: "bg-destructive" }
// The column header is colour-coded by stage: tinted bar, matching title and count.
const COLUMN_HEAD = {
  new: "bg-info/10 text-info-text",
  contacted: "bg-warning/15 text-warning-text",
  qualified: "bg-primary/10 text-primary-text",
  quoted: "bg-secondary-foreground/10 text-secondary-foreground",
  won: "bg-success/12 text-success-text",
  lost: "bg-destructive/10 text-destructive-text",
}

export default function PipelineBoard({ onList }) {
  const { items, loading, error, reload } = useCollection("enquiries")
  const { items: products } = useCollection("products")
  const { items: quotations } = useCollection("quotations")
  const profile = useProfile()
  const staff = useStaffNames(profile)
  const actions = useLeadActions({ products, staff, me: profile?.name || "" })
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [dragId, setDragId] = useState(null)
  const [overCol, setOverCol] = useState(null)
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60000)
    return () => clearInterval(t)
  }, [])

  const query = (params.get("q") || "").trim().toLowerCase()
  const setParam = (k, v) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p)
        if (v) n.set(k, v)
        else n.delete(k)
        return n
      },
      { replace: true },
    )

  // Hundreds of cards in one column make the board slow: show a page and ask for more.
  const PAGE = 30
  const [shown, setShown] = useState({})

  // Each lead's quotations (lib/followUpThread.js), for one next follow-up per customer.
  const links = useMemo(() => linkQuotes(items, quotations), [items, quotations])
  const leads = useMemo(() => items.map((e) => buildLead(e, { products, quotations, now, links })), [items, products, quotations, now, links])

  const columns = useMemo(() => {
    const match = (l) => {
      if (!query) return true
      return [l.name, l.org, l.asked, l.e.customer?.phone, l.e.reference].some((v) => String(v || "").toLowerCase().includes(query))
    }
    const cutoff = now - CLOSED_DAYS * DAY
    const at = (l) => new Date(l.e.statusAt?.[l.e.status] || l.e.updatedAt || l.e.createdAt || 0).getTime()
    const by = Object.fromEntries(COLUMNS.map((c) => [c, []]))
    for (const l of leads) {
      const st = COLUMNS.includes(l.e.status) ? l.e.status : "new"
      if (!match(l)) continue
      if ((st === "won" || st === "lost") && at(l) < cutoff) continue
      by[st].push(l)
    }
    for (const c of COLUMNS) {
      // Open stages: what can still be worked first (due soonest), leads that went cold more than 30 days ago last.
      const cold = (l) => (l.step?.overdue && now - l.step.due > 30 * DAY ? 1 : 0)
      by[c].sort((a, b) => (c === "won" || c === "lost" ? at(b) - at(a) : cold(a) - cold(b) || (a.step?.due ?? Infinity) - (b.step?.due ?? Infinity)))
    }
    return by
  }, [leads, query, now])

  if (error && !items.length) return <LoadFailed error={error} onRetry={reload} noun="The pipeline" />
  if (loading) return <PageLoader variant="board" />

  // What to act on, not a head count: nearly every imported lead is long overdue,
  // so "overdue" alone says nothing. Split it into what is still worth a call.
  const open = COLUMNS.filter((c) => c !== "won" && c !== "lost").flatMap((c) => columns[c])
  const dueToday = open.filter((l) => l.step?.today).length
  const recent = open.filter((l) => l.step?.overdue && now - l.step.due <= 14 * DAY).length
  const stale = open.filter((l) => l.step?.overdue && now - l.step.due > 30 * DAY).length
  const quotedValue = columns.quoted.reduce((n, l) => n + l.value, 0)
  const wonValue = columns.won.reduce((n, l) => n + l.value, 0)

  const drop = (col) => {
    const l = leads.find((x) => x.id === dragId)
    setDragId(null)
    setOverCol(null)
    if (!l || (l.e.status || "new") === col) return
    actions.setStatus(l.e, col)
  }

  return (
    <div data-white-page data-fill-page className="flex h-[calc(100dvh-110px)] min-h-[420px] flex-col gap-4 max-sm:h-[calc(100dvh-88px-var(--tabbar,0px))] max-sm:min-h-0">
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 max-sm:gap-y-0">
        <div className="min-w-0">
          <h1 className="max-sm:sr-only text-2xl font-semibold leading-[29px] tracking-[-0.01em] text-foreground">Pipeline</h1>
          <p className="mt-1 text-[14px] leading-4 text-muted-foreground max-sm:hidden">Every lead by stage. Drag a card to the next stage, or use its menu.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 max-sm:w-full">
          <div className="w-full sm:w-60">
            <ListSearch className="md:w-full" value={params.get("q") || ""} onChange={(e) => setParam("q", e.target.value)} placeholder="Search the board" aria-label="Search the board" />
          </div>
          <Button variant="outline" className="max-sm:hidden" onClick={onList}>
            Back to leads
          </Button>
        </div>
      </header>

      <StatStrip
        className="max-sm:hidden"
        stats={[
          { icon: Calendar, tone: "warning", label: "Due today", value: dueToday, sub: dueToday ? "call these first" : "all clear" },
          { icon: AlertTriangle, tone: "destructive", label: "Overdue, last 14 days", value: recent, alert: recent > 0, sub: stale ? `${stale.toLocaleString("en-IN")} older than 30 days` : "none older" },
          { icon: FileText, tone: "info", label: "Quotes awaiting reply", value: columns.quoted.length, sub: quotedValue > 0 ? `${formatCurrency(quotedValue, { compact: true })} quoted` : "nothing open" },
          { icon: Trophy, tone: "success", label: "Won, last 30 days", value: columns.won.length, sub: wonValue > 0 ? `${formatCurrency(wonValue, { compact: true })} won` : "none yet" },
        ]}
      />

      {!leads.length ? (
        <EmptyState icon={Inbox} title="No leads yet" description="Website enquiries, Alisha's calls and imported sheets appear here." />
      ) : (
        <div className="flex min-h-0 flex-1 gap-3 overflow-x-auto pb-1 max-sm:-mx-4 max-sm:snap-x max-sm:snap-mandatory max-sm:scroll-px-4 max-sm:px-4 max-sm:[&>*]:snap-start">
          {COLUMNS.map((col) => {
            const meta = ENQUIRY_STATUS.find((s) => s.id === col)
            const rows = columns[col]
            const total = rows.reduce((n, l) => n + l.value, 0)
            return (
              <section
                key={col}
                aria-label={meta.label}
                onDragOver={(ev) => {
                  if (!dragId) return
                  ev.preventDefault()
                  setOverCol(col)
                }}
                onDragLeave={() => setOverCol((c) => (c === col ? null : c))}
                onDrop={(ev) => {
                  ev.preventDefault()
                  drop(col)
                }}
                className={cn("squircle flex h-full w-[292px] flex-none flex-col rounded-card bg-line/60 p-2 transition-colors", overCol === col && "bg-primary/10 ring-2 ring-primary/40")}
              >
                <header className={cn("squircle mb-2 flex items-center gap-2 rounded-xl px-3 py-2.5", COLUMN_HEAD[col])}>
                  <span className={cn("h-2 w-2 flex-none rounded-full", COLUMN_TINT[col])} />
                  <h2 className="text-[14px] font-semibold uppercase leading-none tracking-[0.06em]">{meta.label}</h2>
                  <CountBadge tone="card" size="lg">{rows.length}</CountBadge>
                  {total > 0 && <span className="ml-auto text-[12px] font-semibold tabular">{formatCurrency(total, { compact: true })}</span>}
                </header>
                <div className="-mr-2 flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
                  {rows.slice(0, shown[col] || PAGE).map((l) => (
                    <Card
                      key={l.id}
                      l={l}
                      dragging={dragId === l.id}
                      now={now}
                      onDragStart={() => setDragId(l.id)}
                      onDragEnd={() => (setDragId(null), setOverCol(null))}
                      onOpen={() => navigate(`/enquiries/${l.id}`)}
                      onMenu={(anchor) => actions.pickStatus(l.e, anchor)}
                      onLog={() => actions.logFollowUp(l.e)}
                    />
                  ))}
                  {!rows.length && <EmptyNote boxed className="grid h-20 place-items-center py-0 text-[12px]">{overCol === col ? "Drop here" : "Empty"}</EmptyNote>}
                  {rows.length > (shown[col] || PAGE) && (
                    <Button variant="outline" size="sm" className="mx-auto my-1 flex-none" onClick={() => setShown((m) => ({ ...m, [col]: (m[col] || PAGE) + PAGE }))}>
                      Show {Math.min(PAGE, rows.length - (shown[col] || PAGE))} more of {(rows.length - (shown[col] || PAGE)).toLocaleString("en-IN")}
                    </Button>
                  )}
                </div>
              </section>
            )
          })}
        </div>
      )}
      {actions.element}
    </div>
  )
}

function Card({ l, dragging, now, onDragStart, onDragEnd, onOpen, onMenu, onLog }) {
  const { e, step } = l
  const tone = step ? (step.overdue ? "bg-destructive/10 text-destructive-text" : step.today ? "bg-warning/15 text-warning-text" : "bg-background text-muted-foreground") : ""
  // Only what helps the next call: who, what they want, when we last spoke, what is due.
  const product = l.asked && l.asked !== "Not given" ? l.asked : ""
  const qty = l.askedSub && !/not given/i.test(l.askedSub) ? l.askedSub : ""
  const touch = touchSummary(e, now) || ((e.status || "new") === "new" ? "Not contacted yet" : "")
  const phone = hasPhone(e.customer?.phone)
  const who = { name: l.name, company: e.customer?.company, phone: e.customer?.phone, email: e.customer?.email }
  return (
    <article
      draggable
      onDragStart={(ev) => {
        ev.dataTransfer.effectAllowed = "move"
        ev.dataTransfer.setData("text/plain", l.id)
        onDragStart()
      }}
      onDragEnd={onDragEnd}
      onClick={onOpen}
      onKeyDown={(ev) => ev.key === "Enter" && onOpen()}
      tabIndex={0}
      className={cn("group squircle cursor-grab rounded-xl bg-card p-3.5 transition active:cursor-grabbing", dragging && "opacity-40")}
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14px] font-semibold text-foreground">{l.name || e.customer?.phone || "Unnamed lead"}</p>
          {l.org && <p className="truncate text-[12px] text-muted-foreground">{l.org}</p>}
        </div>
        <RoundButton tone="quiet" size="mini" aria-label="Move to another stage" onClick={(ev) => (ev.stopPropagation(), onMenu(ev.currentTarget))} className={cn("scale-90 opacity-0 transition-[opacity,transform,background-color,color] duration-300 ease-out focus-visible:scale-100 focus-visible:opacity-100 group-hover:scale-100 group-hover:opacity-100 pointer-coarse:scale-100 pointer-coarse:opacity-100")}>
          <MoreHorizontal className="h-4 w-4 rotate-90" />
        </RoundButton>
      </div>
      {(product || qty) && (
        <p className="mt-2 truncate text-[14px] text-foreground">
          {product}
          {qty && <span className="text-muted-foreground">{product ? " · " : ""}{qty}</span>}
        </p>
      )}
      {step && (
        <RowButton look="strip" title="Follow up on this lead" onClick={(ev) => (ev.stopPropagation(), onLog())} className={cn("mt-2.5 flex items-center justify-between gap-2 px-2.5 py-1.5 text-[12px]", tone)}>
          <span className="truncate font-semibold">{step.label}</span>
          <span className="flex-none">{dueLabel(step.due, now)}</span>
        </RowButton>
      )}
      {touch && <p className="mt-1.5 truncate text-[12px] text-subtle-foreground">{touch}</p>}
      <div className="mt-2 flex items-center gap-2 border-t border-line pt-2">
        <RoundButton size="sm" tone="primary" disabled={!phone} title={phone ? "Call" : "No phone number"} aria-label={`Call ${l.name || "lead"}`} onClick={(ev) => (ev.stopPropagation(), callContact(ev, who))}>
          <PhoneOutgoing variant="Bold" className="h-4 w-4" />
        </RoundButton>
        <RoundButton size="mini" tone="whatsapp" disabled={!phone} title={phone ? "WhatsApp" : "No phone number"} aria-label={`WhatsApp ${l.name || "lead"}`} onClick={(ev) => (ev.stopPropagation(), window.open(whatsappLink(e.customer?.phone, ""), "_blank", "noopener"))}>
          <MessageCircle variant="Bold" className="h-4 w-4" />
        </RoundButton>
        {l.value > 0 && <span className="ml-2 text-[12px] font-semibold tabular text-foreground">{formatCurrency(l.value, { compact: true })}</span>}
        {e.owner && <Initials name={e.owner} size={28} className="ml-auto flex-none" title={firstName(e.owner)} />}
      </div>
    </article>
  )
}
