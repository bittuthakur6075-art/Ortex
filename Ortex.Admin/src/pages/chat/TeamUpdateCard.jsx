import { useMemo } from "react"
import { CheckCircle2, Calendar } from "../../components/ui/Icons"
import { cn } from "../../lib/cn"
import { isQuietBlock, shortMoney, tidyCompanyName, updateTrend } from "../../lib/chat"

// Orty's daily team update drawn as a report: tiles for the headline numbers,
// bars for the biggest overdue bills, a small chart of the same number across
// the earlier updates in this thread, and one quiet line for every company with
// nothing to report. The numbers are read back from the post's own text
// (`parseTeamUpdate` in lib/chat.js), so every update already in a thread draws
// this way. Same layout as the phone's features/chat/TeamUpdateCard.tsx.

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
const shortDay = (iso) => {
  const [, m, d] = String(iso).split("-").map(Number)
  return m && d ? `${d} ${MONTHS[m - 1]}` : iso
}
const rupees = (n) => `${n < 0 ? "-" : ""}₹${Math.round(Math.abs(n)).toLocaleString("en-IN")}`
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`

function listNames(names) {
  if (names.length < 2) return names.join("")
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`
}

export default function TeamUpdateCard({ report, day, posts }) {
  const busy = report.companies.filter((b) => !isQuietBlock(b))
  const quiet = report.companies.filter((b) => isQuietBlock(b))
  const many = report.companies.length > 1
  const a = report.attendance
  return (
    <div className="flex w-[min(30rem,100%)] flex-col gap-3 pb-0.5">
      <div>
        <p className="text-title font-semibold text-foreground">Daily update</p>
        <p className="text-caption text-muted-foreground">{report.day}</p>
      </div>

      {busy.map((b) => <CompanyReport key={b.name || "one"} block={b} titled={many} day={day} posts={posts} />)}

      {quiet.length > 0 && (
        <p className="flex items-center gap-2 rounded-xl bg-success/12 px-3 py-2.5 text-ui text-success-text">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {many ? `Nothing to report for ${listNames(quiet.map((b) => tidyCompanyName(b.name)))}.` : "Nothing to report."}
        </p>
      )}

      {report.approvals && report.approvals.leave + report.approvals.corrections > 0 && (
        <div className="flex flex-col gap-2">
          <Label>Waiting for approval</Label>
          <div className="grid grid-cols-2 gap-2">
            <Tile label="Leave requests" value={String(report.approvals.leave)} tone={report.approvals.leave ? "warning" : null} />
            <Tile label="Corrections" value={String(report.approvals.corrections)} tone={report.approvals.corrections ? "warning" : null} />
          </div>
        </div>
      )}

      {a && (
        <div className="flex flex-col gap-2" aria-label={`Attendance yesterday: ${a.present} present, ${a.absent} absent, ${a.late} late`}>
          <Label>{a.wholeCompany ? "Attendance yesterday, whole company" : "Attendance yesterday"}</Label>
          <div className="flex h-2.5 overflow-hidden rounded-full bg-well">
            {a.present > 0 && <div className="bg-success" style={{ flex: a.present }} />}
            {a.absent > 0 && <div className="bg-destructive" style={{ flex: a.absent }} />}
          </div>
          <div className="flex flex-wrap gap-4 text-caption text-muted-foreground">
            <Legend dot="bg-success">{a.present} present</Legend>
            <Legend dot="bg-destructive">{a.absent} absent</Legend>
            <Legend dot="bg-warning">{a.late} late</Legend>
          </div>
        </div>
      )}

      {report.holiday && (
        <p className="flex items-center gap-2 rounded-xl bg-info/12 px-3 py-2.5 text-ui text-info-text">
          <Calendar className="h-4 w-4 shrink-0" />
          {report.holiday.name} holiday on {report.holiday.on}.
        </p>
      )}

      {report.extra.map((line) => <p key={line} className="text-ui text-muted-foreground">{line}</p>)}
    </div>
  )
}

function CompanyReport({ block: b, titled, day, posts }) {
  const overdueTrend = useMemo(() => (b.overdue ? updateTrend(posts, day, b.name, (x) => x.overdue?.amount ?? null) : []), [posts, day, b])
  const receivedTrend = useMemo(() => (b.received ? updateTrend(posts, day, b.name, (x) => x.received?.amount ?? null) : []), [posts, day, b])
  const leadsTrend = useMemo(() => (b.leads ? updateTrend(posts, day, b.name, (x) => (x.leads ? x.leads.web + x.leads.anu : null)) : []), [posts, day, b])
  const maxOwed = Math.max(1, ...(b.biggest || []).map((i) => i.amount))
  return (
    <div className="flex flex-col gap-3 border-t border-line pt-3">
      {titled && <p className="text-ui font-semibold text-foreground">{tidyCompanyName(b.name)}</p>}

      <div className="grid grid-cols-2 gap-2">
        {b.overdue && <Tile label="Overdue" value={shortMoney(b.overdue.amount)} sub={plural(b.overdue.count, "invoice", "invoices")} tone={b.overdue.count ? "danger" : null} />}
        {b.received && <Tile label="Received yesterday" value={shortMoney(b.received.amount)} sub={b.received.count ? plural(b.received.count, "payment", "payments") : "None"} tone={b.received.count ? "success" : null} />}
        {b.overdue?.dueSoon && <Tile label="Due in 3 days" value={shortMoney(b.overdue.dueSoon.amount)} sub={plural(b.overdue.dueSoon.count, "invoice", "invoices")} tone="warning" />}
        {b.leads && <Tile label="Leads yesterday" value={String(b.leads.web + b.leads.anu)} sub={`${b.leads.web} website, ${b.leads.anu} Alisha`} />}
        {b.stillNew?.count > 0 && <Tile label="Not contacted" value={String(b.stillNew.count)} sub={b.stillNew.waiting ? `${b.stillNew.waiting} over 2 days` : "All recent"} tone={b.stillNew.waiting ? "warning" : null} />}
        {b.quotes && <Tile label="Quotes sent" value={String(b.quotes.sent)} sub={shortMoney(b.quotes.sentAmount)} />}
        {b.quotes && <Tile label="Quotes won" value={String(b.quotes.won)} sub={shortMoney(b.quotes.wonAmount)} tone={b.quotes.won ? "success" : null} />}
        {b.pipeline && <Tile label="Open pipeline" value={shortMoney(b.pipeline.amount)} sub={`${b.pipeline.count} sent`} />}
      </div>

      {b.biggest?.length > 0 && (
        <div className="flex flex-col gap-2.5">
          <Label>Biggest overdue</Label>
          {b.biggest.map((i) => (
            <div key={i.number} className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-ui font-medium text-foreground">{i.party}</p>
                  <p className="truncate text-caption text-muted-foreground">{i.number}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="tabular text-ui font-semibold text-foreground">{rupees(i.amount)}</p>
                  <p className={cn("text-caption font-semibold", i.daysLate > 30 ? "text-destructive-text" : "text-warning-text")}>{plural(i.daysLate, "day", "days")} late</p>
                </div>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-well">
                <div className={cn("h-full rounded-full", i.daysLate > 30 ? "bg-destructive" : "bg-warning")} style={{ width: `${Math.max(2, Math.round((i.amount / maxOwed) * 100))}%` }} />
              </div>
            </div>
          ))}
        </div>
      )}

      {b.expiring?.length > 0 && (
        <div className="flex flex-col gap-2">
          <Label>Expiring in 3 days</Label>
          {b.expiring.map((q) => (
            <div key={q.number} className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-ui font-medium text-foreground">{q.party}</p>
                <p className="truncate text-caption text-muted-foreground">{q.number}</p>
              </div>
              <div className="shrink-0 text-right">
                <p className="tabular text-ui font-semibold text-foreground">{rupees(q.amount)}</p>
                <p className="text-caption text-warning-text">till {q.until}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      <Trend label="Overdue" points={overdueTrend} money />
      <Trend label="Received" points={receivedTrend} money />
      <Trend label="Leads" points={leadsTrend} />

      {b.extra.map((line) => <p key={line} className="text-ui text-muted-foreground">{line}</p>)}
    </div>
  )
}

function Label({ children }) {
  return <p className="text-meta font-semibold uppercase tracking-wide text-muted-foreground">{children}</p>
}

const TONE = {
  danger: "bg-destructive/10 text-destructive-text",
  success: "bg-success/12 text-success-text",
  warning: "bg-warning/12 text-warning-text",
}

function Tile({ label, value, sub, tone }) {
  return (
    <div className={cn("min-w-0 rounded-xl px-3 py-2.5", tone ? TONE[tone] : "bg-well text-foreground")}>
      <p className={cn("truncate text-caption", !tone && "text-muted-foreground")}>{label}</p>
      <p className="tabular truncate text-xl font-semibold leading-7">{value}</p>
      {sub && <p className={cn("truncate text-caption", !tone && "text-muted-foreground")}>{sub}</p>}
    </div>
  )
}

function Legend({ dot, children }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cn("h-2 w-2 rounded-full", dot)} />
      {children}
    </span>
  )
}

// Bars for the same number across the updates loaded in this thread: drawn with
// three or more, a sentence when they are all the same, nothing when all zero.
function Trend({ label, points, money = false }) {
  if (points.length < 3 || points.every((p) => !p.value)) return null
  const first = points[0]
  const last = points[points.length - 1]
  const show = (v) => (money ? shortMoney(v) : String(v))
  if (points.every((p) => p.value === last.value)) {
    return <p className="text-caption text-muted-foreground">{label} has stayed at {show(last.value)} since {shortDay(first.day)}.</p>
  }
  const max = Math.max(1, ...points.map((p) => p.value))
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <Label>{`${label}, last ${points.length} updates`}</Label>
        <span className="tabular text-caption font-semibold text-foreground">{show(last.value)}</span>
      </div>
      <div className="flex h-14 items-end gap-1.5" role="img" aria-label={`${label}, last ${points.length} updates: ${points.map((p) => `${shortDay(p.day)} ${show(p.value)}`).join(", ")}`}>
        {points.map((p, i) => (
          <div
            key={p.day}
            title={`${shortDay(p.day)}: ${show(p.value)}`}
            className={cn("flex-1 rounded-[4px] bg-primary", i === points.length - 1 ? "" : "opacity-30")}
            style={{ height: `${Math.max(5, Math.round((p.value / max) * 100))}%` }}
          />
        ))}
      </div>
      <div className="flex justify-between text-caption text-muted-foreground">
        <span>{shortDay(first.day)}</span>
        <span>{shortDay(last.day)}</span>
      </div>
    </div>
  )
}
