import { useCallback, useEffect, useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"
import { FileText, Sparkles, TrendingUp, Wallet, ClipboardCheck, Inbox, AlertTriangle } from "../components/ui/Icons"
import { StatStrip } from "../components/sales/CrmParts"
import { buildFollowUps, summarize, quoteStatus } from "../lib/followUps"
import FollowUpsCard from "./dashboard/FollowUpsCard"
import GateCard from "./dashboard/GateCard"
import { useCollections } from "../hooks/useCollection"
import { useCompany } from "../hooks/useCompany"
import { useProfile } from "../hooks/useProfile"
import { canAccess } from "../data/domain/modules"
import { paymentsOrStored } from "../lib/invoiceMoney"
import { isAdmin, roleLabel } from "../lib/roles"
import { currentUserId } from "../lib/auth"
import { approvalItems, attentionItems, computeToday, monthValue, rangeFor, shiftMonthValue } from "../lib/analytics/today"
import { loadOps } from "../services/dashboard"
import { decideLeave } from "../services/leave"
import { decideCorrection } from "../services/attendance"
import { repo } from "../data/store/repository"
import { loadDemoData } from "../data/seed/seed"
import { formatNumber } from "../lib/format"
import { Button, EmptyState } from "../components/ui/Ui"
import PageHeader from "../components/layout/PageHeader"
import { canShowGateCode } from "./attendance/gate"
import { INSIGHTS_MODULE_KEYS } from "./Insights"
import { Pill, MonthNav, money } from "./dashboard/parts"
import NeedsYou from "./dashboard/NeedsYou"
import { CashFlow, Receivables } from "./dashboard/Money"
import { LeadSources, Pipeline } from "./dashboard/Sales"
import LoadErrorBanner from "../components/ui/LoadErrorBanner"

// A page for the next hour, not a report (V2). Two columns:
//   · the main column is the WORK: one queue of everything waiting on this
//     person, then how money and the pipeline are moving, then automation
//     health and payroll;
//   · the rail is LIVE OPERATIONS: the gate code, who is in today, what is
//     owed, where leads come from, who has access, what just changed.
// Every figure is a pure function in lib/analytics (tested) or a read in
// services/dashboard.js, and every card is gated by the module it reads, so a
// Sales Executive sees their leads and quotations rather than a wall of empty
// tiles. The slower questions stay in Insights.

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
      products: canAccess(profile, "products"),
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
        access.products && !access.payroll && "products",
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
    setOps(await loadOps({ attendance: access.gate || access.attendance, people: access.gate && admin, decide: admin, payroll: false, bot: false, locks: false, companies: scope }))
  }, [profile, access.gate, access.attendance, admin, scope])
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
  const items = useMemo(() => {
    const work = attentionItems(data, access)
    const decisions = approvalItems(
      { leave: ops?.leave || [], corrections: ops?.corrections || [], runs: ops?.runs || [], calls: data.telecaller_calls || [] },
      { names: Object.fromEntries(Object.entries(ops?.names || {}).map(([id, p]) => [id, p.name])), leaveTypes: ops?.leaveTypes, selfId: currentUserId() },
      { leave: admin, corrections: admin, payroll: access.payroll, calls: access.telecaller },
    )
    return [...decisions, ...work].sort((a, b) => a.priority - b.priority || (b.amount || 0) - (a.amount || 0))
  }, [data, ops, access, admin])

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
    const open = (data.quotations || []).filter((q) => ["draft", "sent", "accepted"].includes(quoteStatus(q)))
    return { count: open.length, value: open.reduce((n, q) => n + (Number(q.totals?.grandTotal) || 0), 0) }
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
  const approvalList = items.filter((i) => i.group === "approvals")
  const approvals = approvalList.length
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

  return (
    <div className="space-y-6">
      <LoadErrorBanner error={loadError} onRetry={reload} />
      {/* ---- header ---- */}
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <p className="text-[12px] font-semibold uppercase leading-[14px] tracking-[0.06em] text-subtle-foreground">{today}</p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <h1 className="text-[30px] font-semibold leading-9 tracking-[-0.02em] text-foreground">
              {greeting()}
              {firstName ? `, ${firstName}` : ""}
            </h1>
            {admin && <Pill tone="violet">{roleLabel(profile)}</Pill>}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {items.length === 0 && fu.overdue + fu.today === 0 ? (
              <Pill tone="emerald" size="md">Nothing is waiting on you</Pill>
            ) : (
              <>
                <Pill tone="blue" size="md">{fu.overdue + fu.today} follow-ups due</Pill>
                {approvals > 0 && <Pill tone="violet" size="md">{approvals} approval{approvals === 1 ? "" : "s"}</Pill>}
              </>
            )}
            {access.invoices && t.overdue > 0 && <Pill tone="rose" size="md">{money(t.overdue)} overdue</Pill>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <MonthNav label={rangeFor(range).label} onPrev={() => setRange(shiftMonthValue(range, -1))} onNext={() => setRange(shiftMonthValue(range, 1))} canNext={range !== monthValue()} isCurrent={range === monthValue()} onToday={() => setRange(monthValue())} />
          {actions.map((a) => (
            <Button key={a.to} variant={a.primary ? "primary" : "outline"} onClick={() => navigate(a.to, a.create ? { state: { create: true } } : undefined)}>
              <a.icon className="h-4 w-4" /> {a.label}
            </Button>
          ))}
        </div>
      </header>


      <StatStrip
        stats={[
          (access.enquiries || access.quotations || access.invoices) && { icon: ClipboardCheck, tone: "primary", label: "Follow-ups due", value: fu.overdue + fu.today, alert: fu.overdue > 0, sub: fu.overdue ? `${fu.overdue} overdue, ${fu.today} today` : `${fu.today} today` },
          (access.enquiries || access.voice) && { icon: Inbox, tone: "info", label: "New leads", value: formatNumber(t.leads.value), sub: t.leads.delta?.dir === "flat" ? `Level with ${t.noun}` : t.leads.delta?.pct != null ? `${t.leads.delta.dir === "down" ? "Down" : "Up"} ${Math.abs(Math.round(t.leads.delta.pct))}% on ${t.noun}` : "Web and Alisha calls" },
          access.quotations && { icon: FileText, tone: "warning", label: "Open quotations", value: money(openQuotes.value), sub: `${openQuotes.count} waiting for a decision` },
          access.invoices && { icon: AlertTriangle, tone: "destructive", label: "To collect", value: money(t.outstanding), alert: t.overdue > 0, sub: t.overdue > 0 ? `${money(t.overdue)} overdue` : "Nothing overdue" },
          access.payments && { icon: Wallet, tone: "success", label: "Collected", value: money(t.cash.value), sub: t.winRate.pct != null ? `Win rate ${t.winRate.pct}%` : `In ${t.period}` },
        ].filter(Boolean)}
      />

      {/* ---- work | live ---- */}
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-6">
          {approvalList.length > 0 && admin && <NeedsYou items={approvalList} onApprove={approve} />}
          {followUps.length > 0 || access.enquiries || access.quotations || access.invoices ? <FollowUpsCard items={followUps} now={now} /> : null}
          {showPipeline && <Pipeline t={t} data={data} access={access} />}
          {(access.payments || access.invoices) && <CashFlow data={data} />}
        </div>

        <aside className="min-w-0 space-y-6">
          {access.gate && <GateCard inToday={inToday} total={expectedToday} punches={ops?.punches || []} names={ops?.names || {}} />}
          {access.invoices && <Receivables t={t} invoices={data.invoices || []} payments={data.payments || []} />}
          {(access.enquiries || access.voice) && <LeadSources data={data} range={range} />}
        </aside>
      </div>
    </div>
  )
}

// Placeholders shaped like the page as it is now (header, stat strip, the
// follow-ups card with its pills and rows, the pipeline, and the rail), so the
// layout does not jump when the figures arrive.
const Bone = ({ className }) => <span className={`block animate-pulse rounded-xl bg-foreground/[0.07] motion-reduce:animate-none ${className}`} />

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
      <div className="squircle grid grid-cols-2 gap-5 rounded-card bg-card p-5 sm:grid-cols-3 xl:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="flex items-center gap-3">
            <Bone className="h-12 w-12 flex-none !rounded-full" />
            <div className="min-w-0 flex-1 space-y-2"><Bone className="h-3 w-20" /><Bone className="h-6 w-24" /></div>
          </div>
        ))}
      </div>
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
