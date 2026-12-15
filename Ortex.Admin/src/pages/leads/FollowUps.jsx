import { useEffect, useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"
import { toast } from "sonner"
import { Star, ClipboardCheck, List, AlertTriangle, CheckCircle2, Clock, Calendar, Inbox, FileText, Wallet, Users, MessageCircle, PhoneOutgoing, MoreHorizontal } from "../../components/ui/Icons"
import { useCollection } from "../../hooks/useCollection"
import { useProfile } from "../../hooks/useProfile"
import { canAccess } from "../../data/domain/modules"
import { repo } from "../../data/store/repository"
import { paymentsOrStored } from "../../lib/invoiceMoney"
import { dueLabel, snoozePresets, DAY } from "../../lib/salesWork"
import { buildFollowUps, summarize, nextDate, GROUPS, KIND_LABEL, STALE_DAYS } from "../../lib/followUps"
import { whatsappLink, hasPhone } from "../../lib/quotationShare"
import { friendlyError } from "../../lib/friendlyError"
import { cn } from "../../lib/cn"
import { Button, Drawer, EmptyState, PageLoader, SearchInput } from "../../components/ui/Ui"
import { ListHeader, ActionMenu, Initials } from "../../components/sales/ListParts"
import { StatStrip, Pills } from "../../components/sales/CrmParts"
import { formatCurrency } from "../../lib/format"
import { callContact } from "../../components/sales/ContactCard"
import { useLeadActions } from "./actions"
import FollowUpCalendar from "./FollowUpCalendar"
import LogFollowUp from "../../components/sales/LogFollowUp"
import { saveQuoteFollowUp } from "../quotations/actions"
import { followUpThread, linkQuotes } from "../../lib/followUpThread"
import { dayKey } from "../../lib/followUpCalendar"

// Follow-ups (/crm?tab=followups): one queue of everyone the team owes a call,
// a quote decision, a payment or a repeat-order check-in, soonest first.
// The rules are `lib/followUps.js` (tested); this page only draws them and
// writes `followUpAt` (the same field Snooze writes on the Leads and Quotations
// lists), so a date set here shows there and the other way round.
const KIND_ICON = { lead: Inbox, quote: FileText, invoice: Wallet, customer: Users }
const KIND_CHIP = { lead: "bg-primary/10 text-primary", quote: "bg-info/10 text-info-text", invoice: "bg-destructive/10 text-destructive-text", customer: "bg-success/10 text-success-text" }
const GROUP_DOT = { overdue: "bg-destructive", today: "bg-warning", upcoming: "bg-primary", stale: "bg-subtle-foreground" }

// "357d overdue" stays on one line; today and later read as the shared labels.
const dueShort = (x, now) => {
  if (x.group !== "overdue" && x.group !== "stale") return dueLabel(x.due, now)
  const d = Math.floor((now - x.due) / DAY)
  if (d >= 1) return `${d}d overdue`
  const h = Math.max(1, Math.floor((now - x.due) / 3600000))
  return `${h}h overdue`
}

export default function FollowUps({ onList }) {
  const profile = useProfile()
  const navigate = useNavigate()
  const { items: enquiries, loading } = useCollection("enquiries")
  const { items: quotations } = useCollection("quotations")
  const { items: invoices } = useCollection("invoices")
  const { items: payments } = useCollection("payments")
  const { items: customers } = useCollection("customers")
  const actions = useLeadActions({ me: profile?.name || "" })
  const [quoteLog, setQuoteLog] = useState(null) // a quotation row being logged: { q, lead }
  const [kind, setKind] = useState("all")
  const [query, setQuery] = useState("")
  const [showCold, setShowCold] = useState(false)
  // "Mine": only rows owned by me (the lead's owner, else the quotation's seller). Remembered.
  const [mine, setMineState] = useState(() => { try { return localStorage.getItem("ortex.followups.mine") === "1" } catch { return false } })
  const setMine = (v) => { setMineState(v); try { localStorage.setItem("ortex.followups.mine", v ? "1" : "0") } catch { /* private window */ } }
  const me = (profile?.name || "").trim().toLowerCase()
  const [menu, setMenu] = useState(null) // { id, anchor }
  const [now, setNow] = useState(Date.now)
  const [view, setViewState] = useState(() => { try { return localStorage.getItem("ortex.followups.view") === "calendar" ? "calendar" : "list" } catch { return "list" } })
  const setView = (v) => { setViewState(v); try { localStorage.setItem("ortex.followups.view", v) } catch { /* private window */ } }
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1) })
  const [day, setDay] = useState(() => dayKey(new Date()))
  const [dayOpen, setDayOpen] = useState(false) // the right-hand panel for the picked day
  const [dayLimit, setDayLimit] = useState(100)
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60000)
    return () => clearInterval(t)
  }, [])

  const items = useMemo(() => {
    const canQuote = canAccess(profile, "quotations")
    const canInvoice = canAccess(profile, "invoices")
    const canCustomers = canAccess(profile, "customers")
    const live = canInvoice ? invoices : []
    return buildFollowUps({
      enquiries: canAccess(profile, "enquiries") ? enquiries : [],
      quotations: canQuote ? quotations : [],
      invoices: live,
      payments: paymentsOrStored(live, payments, canAccess(profile, "payments")),
      customers: canCustomers ? customers : [],
      now,
    })
  }, [profile, enquiries, quotations, invoices, payments, customers, now])

  // The calendar looks past this week: a date set for the 28th shows on the 28th.
  const allItems = useMemo(() => {
    if (view !== "calendar") return items
    const canInvoice = canAccess(profile, "invoices")
    const live = canInvoice ? invoices : []
    return buildFollowUps({
      enquiries: canAccess(profile, "enquiries") ? enquiries : [],
      quotations: canAccess(profile, "quotations") ? quotations : [],
      invoices: live,
      payments: paymentsOrStored(live, payments, canAccess(profile, "payments")),
      customers: canAccess(profile, "customers") ? customers : [],
      now,
      horizonDays: Infinity,
    })
  }, [view, items, profile, enquiries, quotations, invoices, payments, customers, now])
  const scoped = useMemo(() => (mine ? items.filter((x) => me && String(x.owner || "").trim().toLowerCase() === me) : items), [items, mine, me])
  const counts = useMemo(() => summarize(scoped), [scoped])
  const q = query.trim().toLowerCase()
  const matches = (x) => (!mine || (me && String(x.owner || "").trim().toLowerCase() === me)) && (kind === "all" || (kind === "today" ? x.group === "today" : x.kind === kind)) && (!q || [x.name, x.company, x.detail, x.action, x.phone, x.owner].some((v) => String(v || "").toLowerCase().includes(q)))
  const shown = items.filter(matches)
  const calendarShown = allItems.filter(matches)
  const dayItems = calendarShown.filter((x) => dayKey(x.due) === day)
  const key = (x) => `${x.collection}:${x.id}`

  if (loading) return <PageLoader />

  // Every write is `followUpAt` on the record, with Undo putting the old value back.
  const move = async (x, at, message) => {
    const before = { followUpAt: x.record.followUpAt ?? null, followUpSetAt: x.record.followUpSetAt ?? null }
    try {
      await repo.update(x.collection, x.id, { followUpAt: at, followUpSetAt: new Date().toISOString() })
    } catch (err) {
      return toast.error(friendlyError(err, "Could not save the follow-up"))
    }
    toast.success(message, {
      action: { label: "Undo", onClick: () => repo.update(x.collection, x.id, before).then(() => toast.success("Put back"), (err) => toast.error(friendlyError(err, "Could not undo"))) },
    })
  }

  // "Done": the follow-up happened. The next one is scheduled by the kind's own
  // rhythm (a lead tomorrow, a quote or payment in 3 days, a customer in a
  // month). A new lead that was called is also marked contacted, as logging a
  // call on the lead page does, and the touch is kept in its activity.
  const done = async (x) => {
    const at = nextDate(x.defaultSnoozeDays)
    if (x.kind === "lead") return actions.logFollowUp(x.record)
    // A quotation row is the customer's whole thread (lead and quotations), so
    // it is logged the same way as a lead, with the full history.
    if (x.kind === "quote") {
      const lead = x.leadId ? enquiries.find((e) => e.id === x.leadId) || null : null
      return setQuoteLog({ q: x.record, lead, quotes: lead ? linkQuotes(enquiries, quotations).quotesOf.get(lead.id) || [x.record] : [x.record] })
    }
    if (x.kind === "lead-quick") {
      const stamp = new Date().toISOString()
      const e = x.record
      const wasNew = (e.status || "new") === "new"
      try {
        await repo.update("enquiries", e.id, {
          followUpAt: at,
          followUpSetAt: stamp,
          activity: [...(e.activity || []), { id: crypto.randomUUID(), type: "call", text: "Followed up", at: stamp, by: profile?.name || "" }],
          ...(wasNew ? { status: "contacted", statusAt: { ...e.statusAt, contacted: stamp } } : {}),
        })
        toast.success("Logged. Next follow-up set")
      } catch (err) {
        toast.error(friendlyError(err, "Could not save the follow-up"))
      }
      return
    }
    return move(x, at, "Done. Next follow-up set")
  }

  const open = (x) => navigate(x.href, x.state ? { state: x.state } : undefined)

  const snoozeMenu = (x, anchor) =>
    setMenu({
      anchor,
      sections: [
        {
          title: "Follow up",
          items: [
            ...snoozePresets().map((p) => ({ icon: Clock, label: p.label, onSelect: () => move(x, p.at, "Follow-up moved") })),
            { icon: Calendar, label: "In a month", onSelect: () => move(x, nextDate(30), "Follow-up moved") },
          ],
        },
        ...(x.kind === "lead" ? [{ items: [{ icon: CheckCircle2, label: "Done, no details", onSelect: () => done({ ...x, kind: "lead-quick" }) }] }] : []),
      ],
    })

  const renderRow = (x) => {
                  const Icon = KIND_ICON[x.kind]
                  const phone = hasPhone(x.phone)
                  return (
                    <li key={key(x)} className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3.5 transition-colors hover:bg-background/60">
                      <button type="button" onClick={() => open(x)} className="flex min-w-0 flex-1 basis-80 items-center gap-3.5 text-left" aria-label={`Open ${x.name}`}>
                        <span className={cn("grid h-11 w-11 flex-none place-items-center rounded-full", KIND_CHIP[x.kind])}>
                          <Icon variant="Bold" className="h-5 w-5" />
                        </span>
                        <span className="min-w-0">
                          <span className="flex items-center gap-1.5 truncate text-[14px] font-semibold text-foreground">
                            {x.name}
                            {x.starred && <Star className="h-4 w-4 flex-none text-warning [&_path]:fill-current" aria-label="Starred" />}
                            {x.company && <span className="truncate font-normal text-muted-foreground"> · {x.company}</span>}
                          </span>
                          <span className="block truncate text-[14px] text-muted-foreground">
                            <span className="font-medium text-foreground">{x.action}</span>
                            {x.detail && ` · ${x.detail}`}
                          </span>
                          <span className="block truncate text-[12px] text-subtle-foreground">{x.touch || (x.kind === "lead" ? "Not contacted yet" : "")}</span>
                        </span>
                      </button>
                      <span className="flex w-36 flex-none flex-col items-start gap-1">
                        <span className={cn("rounded-full px-2.5 py-0.5 text-[12px] font-semibold", x.group === "overdue" ? "bg-destructive/10 text-destructive-text" : x.group === "today" ? "bg-warning/15 text-warning-text" : x.group === "upcoming" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground")}>
                          {dueShort(x, now)}
                        </span>
                        <span className="text-[12px] text-subtle-foreground">{KIND_LABEL[x.kind]}</span>
                      </span>
                      <span className="hidden w-24 flex-none text-right text-[14px] font-semibold tabular text-foreground lg:block">{x.amount ? formatCurrency(x.amount, { compact: true }) : ""}</span>
                      <span className="hidden w-9 flex-none lg:block">{x.owner ? <Initials name={x.owner} size={32} /> : null}</span>
                      <div className="flex flex-none items-center gap-2">
                        <button type="button" disabled={!phone} aria-label={`Call ${x.name}`} title="Call" onClick={(ev) => callContact(ev, { name: x.name, company: x.company, phone: x.phone, email: x.email })} className="grid h-10 w-10 place-items-center rounded-full bg-primary/10 text-primary transition-colors hover:bg-primary/20 disabled:opacity-40">
                          <PhoneOutgoing variant="Bold" className="h-5 w-5" />
                        </button>
                        <button type="button" disabled={!phone} aria-label={`WhatsApp ${x.name}`} title="WhatsApp" onClick={() => window.open(whatsappLink(x.phone, x.message), "_blank", "noopener")} className="grid h-10 w-10 place-items-center rounded-full bg-whatsapp/10 text-whatsapp transition-colors hover:bg-whatsapp/20 disabled:opacity-40">
                          <MessageCircle variant="Bold" className="h-5 w-5" />
                        </button>
                        {/* One width for "Follow up" and "Done", so every row's columns line up. */}
                        <Button className="w-32" onClick={() => done(x)} title={x.kind === "lead" || x.kind === "quote" ? "Log how it went and set the next follow-up" : "I followed up. Schedule the next one."}>
                          {x.kind === "lead" || x.kind === "quote" ? <ClipboardCheck className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />} {x.kind === "lead" || x.kind === "quote" ? "Follow up" : "Done"}
                        </Button>
                        <Button variant="outline" icon aria-label="Snooze" title="Move the follow-up" onClick={(ev) => snoozeMenu(x, ev.currentTarget)}>
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </div>
                    </li>
                  )
  }

  // The same follow-up as a roomy card, for the day panel: who and why on top,
  // the due time beside the name, and the four actions in one row underneath.
  const renderCard = (x) => {
    const Icon = KIND_ICON[x.kind]
    const phone = hasPhone(x.phone)
    const chip = x.group === "overdue" ? "bg-destructive/10 text-destructive-text" : x.group === "today" ? "bg-warning/15 text-warning-text" : x.group === "upcoming" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
    return (
      <li key={key(x)} className="space-y-3 px-4 py-4">
        <button type="button" onClick={() => open(x)} className="flex w-full items-start gap-3 text-left" aria-label={`Open ${x.name}`}>
          <span className={cn("grid h-10 w-10 flex-none place-items-center rounded-full", KIND_CHIP[x.kind])}>
            <Icon variant="Bold" className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-start justify-between gap-2">
              <span className="min-w-0 truncate text-[16px] font-semibold leading-6 text-foreground">
                {x.name}
                {x.starred && <Star className="ml-1 inline h-4 w-4 text-warning [&_path]:fill-current" aria-label="Starred" />}
              </span>
              <span className={cn("flex-none rounded-full px-2.5 py-0.5 text-[12px] font-semibold", chip)}>{dueShort(x, now)}</span>
            </span>
            {x.company && <span className="block truncate text-[14px] text-muted-foreground">{x.company}</span>}
            <span className="mt-1 block text-[14px] text-foreground">
              <span className="font-medium">{x.action}</span>
              {x.detail && <span className="text-muted-foreground">{` · ${x.detail}`}</span>}
            </span>
            <span className="mt-1 flex flex-wrap items-center gap-x-2 text-[12px] text-subtle-foreground">
              <span>{KIND_LABEL[x.kind]}</span>
              {x.amount ? <span className="font-semibold text-foreground tabular">{formatCurrency(x.amount, { compact: true })}</span> : null}
              {(x.touch || x.kind === "lead") && <span>{x.touch || "Not contacted yet"}</span>}
            </span>
          </span>
        </button>
        <div className="flex items-center gap-2 sm:pl-[52px]">
          <button type="button" disabled={!phone} aria-label={`Call ${x.name}`} title="Call" onClick={(ev) => callContact(ev, { name: x.name, company: x.company, phone: x.phone, email: x.email })} className="grid h-10 w-10 flex-none place-items-center rounded-full bg-primary/10 text-primary transition-colors hover:bg-primary/20 disabled:opacity-40">
            <PhoneOutgoing variant="Bold" className="h-5 w-5" />
          </button>
          <button type="button" disabled={!phone} aria-label={`WhatsApp ${x.name}`} title="WhatsApp" onClick={() => window.open(whatsappLink(x.phone, x.message), "_blank", "noopener")} className="grid h-10 w-10 flex-none place-items-center rounded-full bg-whatsapp/10 text-whatsapp transition-colors hover:bg-whatsapp/20 disabled:opacity-40">
            <MessageCircle variant="Bold" className="h-5 w-5" />
          </button>
          <Button className="flex-1" onClick={() => done(x)} title={x.kind === "lead" || x.kind === "quote" ? "Log how it went and set the next follow-up" : "I followed up. Schedule the next one."}>
            {x.kind === "lead" || x.kind === "quote" ? <ClipboardCheck className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />} {x.kind === "lead" || x.kind === "quote" ? "Follow up" : "Done"}
          </Button>
          <Button variant="outline" icon aria-label="Snooze" title="Move the follow-up" onClick={(ev) => snoozeMenu(x, ev.currentTarget)}>
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        </div>
      </li>
    )
  }

  const pills = [
    { key: "all", label: "All", count: counts.all },
    { key: "today", label: "Due today", count: counts.today, dot: "bg-warning" },
    { key: "lead", label: "Leads to call", count: counts.lead },
    { key: "quote", label: "Quotes to chase", count: counts.quote },
    { key: "invoice", label: "Payments to collect", count: counts.invoice },
    { key: "customer", label: "Repeat orders", count: counts.customer },
  ]
  const owed = scoped.filter((x) => x.kind === "invoice").reduce((n, x) => n + (x.amount || 0), 0)
  const quoted = scoped.filter((x) => x.kind === "quote").reduce((n, x) => n + (x.amount || 0), 0)

  return (
    <div className="space-y-5 pb-8">
      <ListHeader title="Follow-ups" summary={counts.all ? "Everyone the team owes a call, a decision or a payment. Work from the top." : "Nothing is waiting on you."}>
        <Button variant="outline" onClick={onList}>
          Back to leads
        </Button>
      </ListHeader>

      <StatStrip
        stats={[
          { icon: AlertTriangle, tone: "destructive", label: "Overdue", value: counts.overdue, alert: counts.overdue > 0, sub: counts.stale ? `${counts.stale.toLocaleString("en-IN")} older than ${STALE_DAYS} days` : counts.overdue ? "call first" : "" },
          { icon: Calendar, tone: "warning", label: "Due today", value: counts.today },
          { icon: Wallet, tone: "success", label: "Payments to collect", value: formatCurrency(owed, { compact: true }), sub: counts.invoice ? `${counts.invoice} invoice${counts.invoice === 1 ? "" : "s"}` : "" },
          { icon: FileText, tone: "info", label: "Quotes waiting", value: formatCurrency(quoted, { compact: true }), sub: counts.quote ? `${counts.quote} open` : "" },
        ]}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Pills items={pills} value={kind} onChange={setKind} />
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
        <Button variant={mine ? "primaryTonal" : "outline"} aria-pressed={mine} onClick={() => setMine(!mine)} title="Show only the follow-ups you own">
          <Users className="h-4 w-4" /> Mine
        </Button>
        <div role="group" aria-label="View" className="squircle flex items-center gap-0.5 rounded-btn-md border border-input bg-card p-[3px]">
          <Button variant={view === "list" ? "primaryTonal" : "ghost"} size="sm" aria-pressed={view === "list"} onClick={() => setView("list")}><List className="h-4 w-4" /> List</Button>
          <Button variant={view === "calendar" ? "primaryTonal" : "ghost"} size="sm" aria-pressed={view === "calendar"} onClick={() => setView("calendar")}><Calendar className="h-4 w-4" /> Calendar</Button>
        </div>
        <SearchInput value={query} onChange={(ev) => setQuery(ev.target.value)} placeholder="Search name, company or item" aria-label="Search follow-ups" className="w-full sm:w-72" />
        </div>
      </div>

      {view === "calendar" ? (
        <>
          <FollowUpCalendar items={calendarShown} month={month} onMonth={setMonth} today={new Date(now)} selected={day} onSelect={(k) => { setDay(k); setDayOpen(true); setDayLimit(100); const d = new Date(`${k}T12:00:00`); if (d.getMonth() !== month.getMonth()) setMonth(new Date(d.getFullYear(), d.getMonth(), 1)) }} />
        </>
      ) : !shown.length ? (
        <EmptyState
          icon={CheckCircle2}
          title={kind === "all" ? "All caught up" : "Nothing here"}
          description="Leads, quotations, payments and customers who need a call show here when their follow-up is due."
        />
      ) : (
        GROUPS.map((g) => {
          const all = shown.filter((x) => x.group === g.key)
          if (!all.length) return null
          const cold = g.key === "stale"
          // A cold group is collapsed; a long one shows its first 50 until asked.
          const rows = cold && !showCold ? [] : all.slice(0, cold ? 50 : 200)
          return (
            <section key={g.key} aria-label={g.label}>
              <h2 className="mb-2 flex items-center gap-2 px-1 text-[14px] font-semibold text-foreground">
                <span className={cn("h-2 w-2 rounded-full", GROUP_DOT[g.key])} />
                {g.label}
                <span className="text-[12px] font-medium text-muted-foreground">{all.length.toLocaleString("en-IN")}</span>
                {cold && (
                  <button type="button" onClick={() => setShowCold((v) => !v)} className="ml-1 text-[14px] font-medium text-primary hover:underline">
                    {showCold ? "Hide" : "Review"}
                  </button>
                )}
              </h2>
              {cold && !showCold && <p className="squircle rounded-card bg-card px-4 py-3 text-[14px] text-muted-foreground">These have waited over {STALE_DAYS} days, so they are kept out of the way. Review them to follow up once more, or close them as lost from Leads.</p>}
              <ul className="squircle divide-y divide-line overflow-hidden rounded-card bg-card">
                {rows.map(renderRow)}
              </ul>
            </section>
          )
        })
      )}
      <Drawer
        open={view === "calendar" && dayOpen}
        onClose={() => setDayOpen(false)}
        width="max-w-2xl"
        title={new Date(`${day}T12:00:00`).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
        subtitle={dayItems.length ? `${dayItems.length.toLocaleString("en-IN")} follow-up${dayItems.length === 1 ? "" : "s"}, most urgent first` : "Nothing is due this day"}
        bodyClassName="bg-background"
      >
        {dayItems.length ? (
          <div className="space-y-3">
            <ul className="squircle divide-y divide-line overflow-hidden rounded-card bg-card">{dayItems.slice(0, dayLimit).map(renderCard)}</ul>
            {dayItems.length > dayLimit && (
              <Button variant="outline" className="w-full" onClick={() => setDayLimit((n) => n + 100)}>
                Show {Math.min(100, dayItems.length - dayLimit).toLocaleString("en-IN")} more ({(dayItems.length - dayLimit).toLocaleString("en-IN")} left)
              </Button>
            )}
          </div>
        ) : (
          <EmptyState icon={CheckCircle2} title="No follow-ups on this day" description="Pick another day on the calendar." />
        )}
      </Drawer>
      {actions.element}
      {quoteLog && (
        <LogFollowUp
          kind="quote"
          lead={quoteLog.q}
          thread={quoteLog.lead ? followUpThread({ lead: quoteLog.lead, quotes: quoteLog.quotes }).touches : null}
          open
          onClose={() => setQuoteLog(null)}
          onSave={(input) => saveQuoteFollowUp(quoteLog.q, input, profile?.name || "", quoteLog.lead, quoteLog.quotes)}
        />
      )}
      <ActionMenu open={!!menu} anchor={menu?.anchor} sections={menu?.sections || []} onClose={() => setMenu(null)} />
    </div>
  )
}
