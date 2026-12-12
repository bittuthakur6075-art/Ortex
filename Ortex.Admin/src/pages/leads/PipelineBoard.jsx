import { useEffect, useMemo, useState } from "react"
import { useNavigate, useSearchParams } from "react-router-dom"
import { Inbox, MoreHorizontal } from "../../components/ui/Icons"
import { useCollection } from "../../hooks/useCollection"
import { useProfile } from "../../hooks/useProfile"
import { ENQUIRY_STATUS } from "../../data/domain/schema"
import { formatCurrency } from "../../lib/format"
import { cn } from "../../lib/cn"
import { dueLabel, DAY } from "../../lib/salesWork"
import { Button, EmptyState, PageLoader } from "../../components/ui/Ui"
import { Initials, ListSearch } from "../../components/sales/ListParts"
import { buildLead, channelMeta } from "./model"
import { useLeadActions, useStaffNames, firstName } from "./actions"

// The Pipeline board (/crm?tab=pipeline): the same enquiries as the Leads list,
// one column per status. A card drags to another column (or "Move to" in its
// menu on a phone or keyboard); every move is `setStatus` from useLeadActions,
// so it dates the step, offers Undo, and asks why when a lead is lost.
// Won and lost columns show the last 30 days only, newest first.
const COLUMNS = ENQUIRY_STATUS.map((s) => s.id)
const CLOSED_DAYS = 30
const COLUMN_TINT = { new: "bg-info", contacted: "bg-warning", qualified: "bg-primary", quoted: "bg-info", won: "bg-success", lost: "bg-destructive" }

export default function PipelineBoard({ onList }) {
  const { items, loading } = useCollection("enquiries")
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
  const mine = params.get("owner") === "me"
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

  const leads = useMemo(() => items.map((e) => buildLead(e, { products, quotations, now })), [items, products, quotations, now])

  const columns = useMemo(() => {
    const me = profile?.name || ""
    const match = (l) => {
      if (mine && l.e.owner !== me) return false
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
      by[c].sort((a, b) => (c === "won" || c === "lost" ? at(b) - at(a) : (a.step?.due ?? Infinity) - (b.step?.due ?? Infinity)))
    }
    return by
  }, [leads, query, mine, profile?.name, now])

  if (loading) return <PageLoader />

  const open = COLUMNS.filter((c) => c !== "won" && c !== "lost").flatMap((c) => columns[c])
  const openValue = open.reduce((n, l) => n + l.value, 0)

  const drop = (col) => {
    const l = leads.find((x) => x.id === dragId)
    setDragId(null)
    setOverCol(null)
    if (!l || (l.e.status || "new") === col) return
    actions.setStatus(l.e, col)
  }

  return (
    <div className="space-y-4 pb-8">
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <h1 className="text-xl font-semibold">Pipeline</h1>
          <p className="text-[13px] text-muted-foreground">
            {open.length} open {open.length === 1 ? "lead" : "leads"} · {formatCurrency(openValue, { compact: true })} in play. Drag a card to move it.
          </p>
        </div>
        <div className="w-60">
          <ListSearch value={params.get("q") || ""} onChange={(e) => setParam("q", e.target.value)} placeholder="Search the board" aria-label="Search the board" />
        </div>
        <Button variant={mine ? "primary" : "outline"} onClick={() => setParam("owner", mine ? "" : "me")}>
          Mine
        </Button>
        <Button variant="outline" onClick={onList}>
          Back to list
        </Button>
      </div>

      {!leads.length ? (
        <EmptyState icon={Inbox} title="No leads yet" description="Website enquiries, Alisha's calls and imported sheets appear here." />
      ) : (
        <div className="flex gap-3 overflow-x-auto pb-2">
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
                className={cn("flex w-72 flex-none flex-col rounded-card bg-muted/40 p-2 transition-colors", overCol === col && "bg-primary/10 ring-2 ring-primary/40")}
              >
                <header className="flex items-center gap-2 px-2 pb-2 pt-1">
                  <span className={cn("h-2 w-2 rounded-full", COLUMN_TINT[col])} />
                  <h2 className="text-[13px] font-semibold">{meta.label}</h2>
                  <span className="text-[12px] text-muted-foreground">{rows.length}</span>
                  {total > 0 && <span className="ml-auto text-[12px] font-medium text-muted-foreground">{formatCurrency(total, { compact: true })}</span>}
                </header>
                <div className="flex max-h-[68vh] min-h-24 flex-col gap-2 overflow-y-auto">
                  {rows.map((l) => (
                    <Card
                      key={l.id}
                      l={l}
                      dragging={dragId === l.id}
                      now={now}
                      onDragStart={() => setDragId(l.id)}
                      onDragEnd={() => (setDragId(null), setOverCol(null))}
                      onOpen={() => navigate(`/enquiries/${l.id}`)}
                      onMenu={(anchor) => actions.pickStatus(l.e, anchor)}
                    />
                  ))}
                  {!rows.length && <p className="px-2 py-6 text-center text-[12px] text-muted-foreground">{overCol === col ? "Drop here" : "Nothing here"}</p>}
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

function Card({ l, dragging, now, onDragStart, onDragEnd, onOpen, onMenu }) {
  const { e, step } = l
  const ch = channelMeta(l.channel)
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
      className={cn("squircle cursor-grab rounded-xl bg-card p-3 outline-none transition focus-visible:ring-2 focus-visible:ring-primary active:cursor-grabbing", dragging && "opacity-40")}
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13.5px] font-semibold">{l.name || e.customer?.phone || "Unnamed lead"}</p>
          {l.org && <p className="truncate text-[12px] text-muted-foreground">{l.org}</p>}
        </div>
        <button
          type="button"
          aria-label="Move to another status"
          onClick={(ev) => (ev.stopPropagation(), onMenu(ev.currentTarget))}
          className="grid h-6 w-6 flex-none place-items-center rounded-md text-muted-foreground hover:bg-muted"
        >
          <MoreHorizontal className="h-4 w-4" />
        </button>
      </div>
      <p className="mt-2 truncate text-[12.5px]">{l.asked}</p>
      <p className="truncate text-[11.5px] text-muted-foreground">{l.askedSub}</p>
      <div className="mt-2 flex items-center gap-2">
        {l.value > 0 && <span className="text-[12.5px] font-semibold">{formatCurrency(l.value, { compact: true })}</span>}
        <span className="truncate text-[11.5px] text-muted-foreground">{ch.label}</span>
        {e.owner && <Initials name={e.owner} size={22} className="ml-auto" title={firstName(e.owner)} />}
      </div>
      {step && <p className={cn("mt-2 truncate text-[11.5px] font-medium", step.overdue ? "text-destructive-text" : step.today ? "text-warning-text" : "text-muted-foreground")}>{step.label} · {dueLabel(step.due, now)}</p>}
    </article>
  )
}
