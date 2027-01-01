import { useCallback, useEffect, useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"
import { FileText, Sparkles, TrendingUp, Wallet, ClipboardCheck, Inbox, AlertTriangle } from "../components/ui/Icons"
import { StatStrip } from "../components/sales/CrmParts"
import { buildFollowUps, summarize } from "../lib/followUps"
import FollowUpsCard from "./dashboard/FollowUpsCard"
import GateCard from "./dashboard/GateCard"
import { useCollections } from "../hooks/useCollection"
import { useCompany } from "../hooks/useCompany"
import { useProfile } from "../hooks/useProfile"
import { canAccess } from "../data/domain/modules"
import { paymentsOrStored } from "../lib/invoiceMoney"
import { isAdmin, isSuperAdmin, roleLabel } from "../lib/roles"
import { currentUserId } from "../lib/auth"
import { approvalItems, computeToday, isWaitingQuote, monthValue, rangeFor, shiftMonthValue } from "../lib/analytics/today"
import { loadOps } from "../services/dashboard"
import { decideLeave } from "../services/leave"
import { decideCorrection } from "../services/attendance"
import { repo } from "../data/store/repository"
import { loadDemoData } from "../data/seed/seed"
import { formatNumber } from "../lib/format"
import { Button, EmptyState, Skeleton, StatStripSkeleton, Badge } from "../components/ui/Ui"
import PageHeader from "../components/layout/PageHeader"
import { canShowGateCode } from "./attendance/gate"
import { INSIGHTS_MODULE_KEYS } from "./Insights"
import { MonthNav, money } from "../components/ui/Display"
import NeedsYou from "./dashboard/NeedsYou"
import { CashFlow, Receivables } from "./dashboard/Money"
import { LeadSources, Pipeline } from "./dashboard/Sales"
import { MyRecords, PayrollCard, TeamToday } from "./dashboard/People"
import LoadErrorBanner from "../components/ui/LoadErrorBanner"

// A page for the next hour, not a report (V2). Two columns:
//   · the main column is the WORK: one queue of everything waiting on this
//     person, then how money and the pipeline are moving, then automation
//     health and payroll;
//   · the rail is LIVE OPERATIONS: the gate code, who is in today, what is
//     owed, where leads come from, who has access, what just changed.
// Every figure is a pure function in lib/analytics (tested) or a read in
// services/dashboard.js, and every card is gated by the module it reads:
//   · Sales: follow-ups, pipeline, lead sources, plus what they were given;
//   · Accounts: payments to chase, cash flow, receivables, payroll, team today;
//   · Staff: their own records, plus team today or payroll where granted;
//   · Admins: all of the business, with approvals first.
// The slower questions stay in Insights.

function greeting() {
  const h = new Date().getHours()
  if (h < 12) return "Good morning"
  if (h < 17) return "Good afternoon"
  return "Good evening"
}

export default function Dashboard() {
  const profile = useProfile()
  const navigate = useNavigate()
  const [range, setRange] = useState(() => monthValue())
  const admin = isAdmin(profile)

  const access = useMemo(
    () => ({
      invoices: canAccess(profile, "invoices"),
      payments: canAccess(profile, "payments"),
      enquiries: canAccess(profile, "enquiries"),
      voice: canAccess(profile, "voice-leads"),
      quotations: canAccess(profile, "quotations"),
      customers: canAccess(profile, "customers"),
      telecaller: canAccess(profile, "telecaller"),
      payroll: canAccess(profile, "payroll"),
      attendance: admin || canAccess(profile, "attendance-team"),
      gate: canShowGateCode(profile),
      insights: INSIGHTS_MODULE_KEYS.some((k) => canAccess(profile, k)),
    }),
    [profile, admin],
  )

  // Load a module's collection only for someone who may see it.
  const names = useMemo(
    () =>
      [
        "enquiries",
        "quotations",
        "invoices",
        "payments",
        access.telecaller && "telecaller_jobs",
        access.telecaller && "telecaller_calls",
      ].filter(Boolean),
    [access],
  )
  const { data: raw, loading, error: loadError, reload } = useCollections(names)
  // Without the payments module RLS returns no payments: each invoice's stored
  // amountPaid stands in (undated, so it never counts as cash in a period).
  const data = useMemo(
    () => (raw.invoices ? { ...raw, payments: paymentsOrStored(raw.invoices, raw.payments || [], access.payments) } : raw),
    [raw, access.payments],
  )
  const { scope } = useCompany()

  // ---- the reads outside quote-to-cash, kept live like the collections ----
  const [ops, setOps] = useState(null)
  const refreshOps = useCallback(async () => {
    if (!profile) return
    setOps(await loadOps({ attendance: access.gate || access.attendance, people: access.gate && admin, decide: admin, payroll: access.payroll, bot: false, locks: false, companies: scope }))
  }, [profile, access.gate, access.attendance, access.payroll, admin, scope])
  useEffect(() => {
    void refreshOps()
    if (!repo.subscribe) return undefined
    let t = null
    const off = repo.subscribe(() => {
      clearTimeout(t)
      t = setTimeout(() => void refreshOps(), 600)
    })
    return () => {
      clearTimeout(t)
      off?.()
    }
  }, [refreshOps])

  const t = useMemo(() => computeToday(data, range), [data, range])
  // Decisions and call outcomes only: leads, quotations and invoices waiting on a
  // person are the follow-up queue below, so nothing is counted twice.
  const items = useMemo(() => {
    return approvalItems(
      { leave: ops?.leave || [], corrections: ops?.corrections || [], runs: ops?.runs || [], calls: data.telecaller_calls || [] },
      { names: Object.fromEntries(Object.entries(ops?.names || {}).map(([id, p]) => [id, p.name])), leaveTypes: ops?.leaveTypes, selfId: currentUserId(), superAdmin: isSuperAdmin(profile) },
      { leave: admin, corrections: admin, payroll: access.payroll, calls: access.telecaller },
    )
  }, [data, ops, access, admin, profile])

  const now = useMemo(() => Date.now(), [data])
  const followUps = useMemo(() => {
    const live = access.invoices ? data.invoices || [] : []
    return buildFollowUps({
      enquiries: access.enquiries ? data.enquiries || [] : [],
      quotations: access.quotations ? data.quotations || [] : [],
      invoices: live,
      payments: data.payments || [],
      customers: [],
      now,
    })
  }, [data, access, now])
  const fu = useMemo(() => summarize(followUps), [followUps])
  const openQuotes = useMemo(() => {
    const open = (data.quotations || []).filter((q) => isWaitingQuote(q))
    return { count: open.length, drafts: (data.quotations || []).filter((q) => q.status === "draft").length, value: open.reduce((n, q) => n + (Number(q.totals?.grandTotal) || 0), 0) }
  }, [data.quotations])

  const approve = useCallback(
    async (it) => {
      const id = it.id.replace(/^(leave|corr)-/, "")
      if (it.id.startsWith("leave-")) await decideLeave(id, true)
      else await decideCorrection(id, true)
      await refreshOps()
    },
    [refreshOps],
  )

  if (loading) return <DashboardSkeleton />

  const isEmpty = (data.enquiries?.length || 0) + (data.quotations?.length || 0) + (data.invoices?.length || 0) === 0
  if (isEmpty && ops?.demo) {
    return (
      <div>
        <PageHeader title="Dashboard" subtitle="Quote-to-cash at a glance" />
        <EmptyState
          icon={Sparkles}
          title="Welcome to Ortex Console"
          description="Load demo data to explore the full quote-to-cash workflow (enquiries, products, quotations, GST invoices and payments) with a populated dashboard."
          action={
            <Button onClick={loadDemoData}>
              <Sparkles className="h-4 w-4" /> Load demo data
            </Button>
          }
        />
      </div>
    )
  }

  const firstName = (profile?.name || "").split(" ")[0]
  const today = new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })
  const approvals = items.filter((i) => i.group === "approvals").length
  const inIds = new Set((ops?.punches || []).filter((p) => p.kind === "in").map((p) => p.user_id))
  const inToday = inIds.size
  // "Of N": everyone expected in today (attendanceExpectations), plus anyone who came in anyway.
  const expectedToday = ops?.profiles
    ? new Set([...ops.profiles.filter(ops.expect ? ops.expect.expects : (p) => p.active !== false).map((p) => p.id), ...inIds]).size
    : null

  const actions = [
    access.insights && { label: "Insights", to: "/insights", icon: TrendingUp },
    access.payments && { label: "Record payment", to: "/billing?tab=payments", icon: Wallet, create: true },
    access.quotations && { label: "New quotation", to: "/quotations", icon: FileText, primary: true, create: true },
  ].filter(Boolean)

  const showPipeline = access.quotations || access.enquiries || access.voice
  const hasQueue = showPipeline || access.invoices
  const due = fu.overdue + fu.today
  const waiting = [hasQueue && (showPipeline ? `${due} follow-up${due === 1 ? "" : "s"} due` : `${due} payment${due === 1 ? "" : "s"} to chase`), approvals > 0 && `${approvals} approval${approvals === 1 ? "" : "s"} waiting`].filter(Boolean).join(", ")
  const against = (d) => (d?.dir === "flat" ? `Level with ${t.noun}` : d?.pct != null ? `${d.dir === "down" ? "Down" : "Up"} ${Math.abs(Math.round(d.pct))}% on ${t.noun}` : null)

  return (
    <div className="space-y-6">
      <LoadErrorBanner error={loadError} onRetry={reload} />
      {/* ---- header ---- */}
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <p className="text-[12px] font-semibold uppercase leading-[14px] tracking-[0.06em] text-subtle-foreground">{today}</p>
          <div className="mt-1 flex flex-wrap items-center gap-3 sm:mt-2">
            <h1 className="text-[20px] font-semibold leading-7 tracking-[-0.02em] text-foreground sm:text-2xl sm:leading-9">
              {greeting()}
              {firstName ? `, ${firstName}` : ""}
            </h1>
            {admin && <Badge tone="violet" className="max-2xl:hidden">{roleLabel(profile)}</Badge>}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-2 sm:mt-2">
            {items.length === 0 && due === 0 ? (
              <Badge tone="emerald" size="md">Nothing is waiting on you</Badge>
            ) : (
              <p className="text-[14px] text-muted-foreground">
                {waiting || `${items.length} call${items.length === 1 ? "" : "s"} to act on`}
              </p>
            )}
          </div>
        </div>
        <div className="phone-actions flex flex-wrap items-center gap-2.5">
          {(showPipeline || access.payments) && <MonthNav label={rangeFor(range).label} onPrev={() => setRange(shiftMonthValue(range, -1))} onNext={() => setRange(shiftMonthValue(range, 1))} canNext={range !== monthValue()} isCurrent={range === monthValue()} onToday={() => setRange(monthValue())} />}
          {actions.map((a) => (
            // On a phone New, in the bottom bar, makes these.
            <Button key={a.to} className={a.create ? "max-sm:hidden" : undefined} variant={a.primary ? "primary" : "outline"} onClick={() => navigate(a.to, a.create ? { state: { create: true } } : undefined)}>
              <a.icon className="h-4 w-4" /> {a.label}
            </Button>
          ))}
        </div>
      </header>


      {hasQueue || access.payments ? <StatStrip
        stats={[
          hasQueue && { icon: ClipboardCheck, tone: "primary", label: showPipeline ? "Follow-ups due" : "Payments to chase", value: due, alert: fu.overdue > 0, sub: fu.overdue ? `${fu.overdue} overdue, ${fu.today} today` : `${fu.today} today` },
          (access.enquiries || access.voice) && { icon: Inbox, tone: "info", label: "New leads", value: formatNumber(t.leads.value), sub: against(t.leads.delta) || "Web and Alisha calls" },
          access.quotations && { icon: FileText, tone: "warning", label: "Open quotations", value: money(openQuotes.value), sub: `${openQuotes.count} waiting for a decision${openQuotes.drafts ? `, ${openQuotes.drafts} draft${openQuotes.drafts === 1 ? "" : "s"} to send` : ""}` },
          access.invoices && { icon: AlertTriangle, tone: "destructive", label: "To collect", value: money(t.outstanding), alert: t.overdue > 0, sub: t.overdue > 0 ? `${money(t.overdue)} overdue` : "Nothing overdue" },
          access.payments && { icon: Wallet, tone: "success", label: "Collected", value: money(t.cash.value), sub: against(t.cash.delta) || `In ${t.period}` },
        ].filter(Boolean)}
      /> : null}

      {/* ---- work | live ---- */}
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-6">
          {items.length > 0 && <NeedsYou items={items} onApprove={approve} />}
          {hasQueue && <FollowUpsCard items={followUps} now={now} billing={!showPipeline} />}
          {showPipeline && <Pipeline t={t} data={data} access={access} />}
          {/* Without the payments module nothing dated comes back, and the chart would say ₹0 collected. */}
          {access.payments && <CashFlow data={data} />}
          {!hasQueue && !access.payments && <MyRecords />}
          {!admin && access.attendance && ops?.punches && <TeamToday ops={ops} pendingLeave={ops.leave ? ops.leave.length : null} pendingCorrections={ops.corrections?.length || 0} />}
        </div>

        <aside className="min-w-0 space-y-6">
          {!admin && access.payroll && ops?.runs && <PayrollCard ops={ops} />}
          {access.gate && <GateCard inToday={inToday} total={expectedToday} punches={ops?.punches || []} names={ops?.names || {}} />}
          {access.invoices && <Receivables t={t} invoices={data.invoices || []} payments={data.payments || []} />}
          {(access.enquiries || access.voice) && <LeadSources data={data} range={range} insights={canAccess(profile, "insights")} />}
        </aside>
      </div>
    </div>
  )
}

// Placeholders shaped like the page as it is now (header, stat strip, the
// follow-ups card with its pills and rows, the pipeline, and the rail), so the
// layout does not jump when the figures arrive.
const Bone = ({ className }) => <Skeleton className={`!rounded-xl ${className}`} />

function DashboardSkeleton() {
  return (
    <div className="space-y-6" role="status" aria-busy="true" aria-label="Loading the dashboard">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-3">
          <Bone className="h-3 w-40" />
          <Bone className="h-9 w-72" />
          <div className="flex gap-2"><Bone className="h-7 w-32 !rounded-full" /><Bone className="h-7 w-28 !rounded-full" /></div>
        </div>
        <div className="flex gap-2.5"><Bone className="h-10 w-48" /><Bone className="h-10 w-28" /><Bone className="h-10 w-32" /></div>
      </div>
      <StatStripSkeleton count={5} />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          <div className="squircle space-y-5 rounded-card bg-card p-6">
            <div className="space-y-2"><Bone className="h-5 w-32" /><Bone className="h-3 w-72" /></div>
            <div className="flex gap-2">{Array.from({ length: 4 }, (_, i) => <Bone key={i} className="h-9 w-24 !rounded-full" />)}</div>
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="flex items-center gap-3">
                <Bone className="h-10 w-10 flex-none !rounded-full" />
                <div className="flex-1 space-y-2"><Bone className="h-3.5 w-44" /><Bone className="h-3 w-64 max-w-full" /></div>
                <Bone className="hidden h-6 w-24 !rounded-full sm:block" />
                <Bone className="h-9 w-9 !rounded-full" /><Bone className="h-9 w-9 !rounded-full" />
              </div>
            ))}
          </div>
          <div className="squircle space-y-4 rounded-card bg-card p-6">
            <Bone className="h-5 w-28" />
            <div className="flex gap-1">{Array.from({ length: 5 }, (_, i) => <Bone key={i} className="h-24 flex-1" />)}</div>
          </div>
        </div>
        <div className="space-y-6">
          <div className="squircle space-y-4 rounded-card bg-card p-6"><Bone className="h-5 w-28" /><Bone className="h-10 w-48" /><Bone className="h-2.5 w-full !rounded-full" />{Array.from({ length: 4 }, (_, i) => <Bone key={i} className="h-5 w-full" />)}</div>
          <div className="squircle space-y-3 rounded-card bg-card p-6"><Bone className="h-5 w-28" />{Array.from({ length: 4 }, (_, i) => <Bone key={i} className="h-5 w-full" />)}</div>
        </div>
      </div>
    </div>
  )
}
