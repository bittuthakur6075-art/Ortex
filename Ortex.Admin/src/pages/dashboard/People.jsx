import { useMemo } from "react"
import { Link } from "react-router-dom"
import { Phone, ShieldCheck } from "../../components/ui/Icons"
import { countsAsLate, missedCheckout, summarizeDay } from "../../lib/attendance"
import { monthWords, nextAction, thisMonthIST } from "../payroll/run/shared"
import { ROLES, roleLabel } from "../../lib/roles"
import { ACTION_VERB, collectionLabel } from "../../lib/auditWords"
import { relativeTime } from "../../lib/format"
import { cn } from "../../lib/cn"
import { Dot, Kicker, Panel, PanelLink, Row, Rows, SplitBar, Tile, TONE, Track, money } from "../../components/ui/Display"
import { Badge } from "../../components/ui/Ui"
import { Initials } from "../../components/sales/ListParts"

// ---- Team today ------------------------------------------------------------------

export function TeamToday({ ops, pendingLeave, pendingCorrections }) {
  const v = useMemo(() => {
    const now = Date.now()
    const by = new Map()
    for (const p of ops.punches || []) {
      if (!by.has(p.user_id)) by.set(p.user_id, [])
      by.get(p.user_id).push(p)
    }
    const summaries = [...by.entries()].map(([id, list]) => ({ id, s: summarizeDay(ops.today, list, now) })).filter((x) => x.s.firstIn)
    const inIds = new Set(summaries.map((x) => x.id))
    const today = (ops.days || []).filter((d) => d.day === ops.today)
    const status = (d) => d.override_status || d.status
    const onLeave = new Set(today.filter((d) => status(d) === "L").map((d) => d.user_id))
    const late = today.filter((d) => countsAsLate(d) && inIds.has(d.user_id)).length
    const field = summaries.filter((x) => x.s.field).length
    const active = ops.profiles ? ops.profiles.filter((p) => p.active !== false) : null
    // Not in = expected and not here: never the autoPresent list, people on
    // leave, or anyone on a weekly off or a holiday (attendanceExpectations,
    // the same rule as Attendance → Today and the gate screen).
    const notIn = active ? active.filter((p) => !inIds.has(p.id) && !onLeave.has(p.id) && (!ops.expect || ops.expect.expects(p))) : null
    return {
      in: inIds.size,
      // Everyone expected today, plus anyone who came in anyway.
      total: notIn ? inIds.size + notIn.length : null,
      late,
      field,
      present: Math.max(0, inIds.size - late - field),
      leave: onLeave.size,
      notIn,
      review: (ops.flagged || []).length,
      missed: (ops.days || []).filter((d) => d.day === ops.yesterday && missedCheckout(d)).length,
    }
  }, [ops])

  const parts = [
    { key: "present", label: "Present", value: v.present, tone: "emerald" },
    { key: "late", label: "Late", value: v.late, tone: "amber" },
    { key: "field", label: "Field", value: v.field, tone: "blue" },
    { key: "leave", label: "Leave", value: v.leave, tone: "violet" },
    v.notIn && { key: "notin", label: "Not in", value: v.notIn.length, tone: "slate" },
  ].filter(Boolean)

  return (
    <Panel title="Team today" description="From the phone app, live" action={<PanelLink to="/attendance?tab=today">Register</PanelLink>}>
      <div className="flex items-baseline gap-2">
        <span className="text-[34px] font-semibold leading-none tracking-[-0.02em] text-foreground tabular">{v.in}</span>
        <span className="text-sm font-medium leading-[17px] text-muted-foreground">{v.total ? `of ${v.total} in` : "clocked in"}</span>
      </div>
      <SplitBar parts={parts} />
      <div className="flex flex-wrap gap-x-3 gap-y-1.5">
        {parts.map((p) => (
          <span key={p.key} className="inline-flex items-center gap-1.5 text-xs font-medium leading-[15px] text-muted-foreground">
            <Dot tone={p.tone} /> {p.label} {p.value}
          </span>
        ))}
      </div>
      <div className={cn("grid gap-2", pendingLeave == null ? "grid-cols-2" : "grid-cols-3")}>
        <Flag to="/attendance?tab=today" tone="amber" value={v.review} label="Needs review" />
        <Flag to="/attendance?tab=register" tone="rose" value={v.missed} label="No check-out" />
        {pendingLeave != null && <Flag to="/attendance?tab=leave-requests" tone="violet" value={pendingLeave} label="Leave pending" />}
      </div>
      {v.notIn && v.notIn.length > 0 && (
        <div>
          <Kicker className="mb-1.5">{pendingCorrections ? `Not in yet · ${pendingCorrections} correction${pendingCorrections === 1 ? "" : "s"} waiting` : "Not in yet"}</Kicker>
          <Rows>
            {v.notIn.slice(0, 4).map((p) => (
              <Row key={p.id} className="py-2">
                <Initials name={p.name} />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium text-foreground">{p.name || p.email}</div>
                  <div className="text-[12px] text-subtle-foreground">{roleLabel(p.role)}</div>
                </div>
                {p.phone && (
                  <a
                    href={`tel:${p.phone}`}
                    aria-label={`Call ${p.name}`}
                    className="squircle grid h-8 w-8 place-items-center rounded-xl border border-input text-primary-text transition-colors hover:bg-primary/10"
                  >
                    <Phone className="h-4 w-4" />
                  </a>
                )}
              </Row>
            ))}
          </Rows>
          {v.notIn.length > 4 && <p className="mt-1 text-xs text-subtle-foreground">and {v.notIn.length - 4} more</p>}
        </div>
      )}
    </Panel>
  )
}

function Flag({ to, tone, value, label }) {
  const t = TONE[tone]
  return (
    <Link to={to} className={cn("squircle flex flex-col gap-1 rounded-xl px-3 py-2.5 transition-opacity hover:opacity-80", value ? t.soft : "bg-subtle")}>
      <div className={cn("text-lg font-semibold leading-[22px] tabular", value ? t.text : "text-subtle-foreground")}>{value}</div>
      <div className="text-[12px] font-medium leading-[14px] text-muted-foreground">{label}</div>
    </Link>
  )
}

// ---- Your own records --------------------------------------------------------------

const OWN = [
  { to: "/my-records?tab=mine", label: "My attendance", sub: "Your days, and corrections" },
  { to: "/my-records?tab=leave", label: "My leave", sub: "Balance and requests" },
  { to: "/my-records?tab=payslips", label: "My payslips", sub: "Every month paid" },
  { to: "/chat", label: "Team chat", sub: "Messages from the team" },
]

/** For someone with no sales or billing work: the pages that are theirs. */
export function MyRecords() {
  return (
    <Panel title="Your records" description="Attendance, leave and pay">
      <div className="grid gap-2 sm:grid-cols-2">
        {OWN.map((x) => (
          <Link key={x.to} to={x.to} className="squircle rounded-xl bg-subtle px-4 py-3.5 transition-opacity hover:opacity-80">
            <div className="text-[14px] font-semibold text-foreground">{x.label}</div>
            <div className="mt-0.5 text-[12px] text-muted-foreground">{x.sub}</div>
          </Link>
        ))}
      </div>
    </Panel>
  )
}

// ---- Payroll ---------------------------------------------------------------------

const STEPS = [
  { key: "draft", label: "Draft" },
  { key: "pending_approval", label: "Approval" },
  { key: "approved", label: "Approved" },
  { key: "paid", label: "Paid" },
]

export function PayrollCard({ ops }) {
  const month = thisMonthIST()
  const live = (ops.runs || []).filter((r) => r.status !== "cancelled")
  const run =
    live.find((r) => r.kind === "regular" && String(r.month).slice(0, 7) === month) ||
    live.filter((r) => r.status !== "paid").sort((a, b) => (a.month < b.month ? 1 : -1))[0] ||
    null
  const at = run ? STEPS.findIndex((s) => s.key === run.status) : -1

  return (
    <Panel title="Payroll" description={run ? `${monthWords(run.month)} pay run` : "No pay run this month yet"} action={<Badge tone="violet">Payroll access</Badge>}>
      <div className="space-y-4">
        <ol className="flex gap-1.5">
          {STEPS.map((s, i) => (
            <li key={s.key} className="flex-1">
              <div className={cn("h-1.5 rounded-[3px]", i < at ? "bg-success" : i === at ? "bg-info" : "bg-background")} />
              <div className={cn("mt-2 text-xs leading-[15px]", i === at ? "font-semibold text-info-text" : i < at ? "font-medium text-success-text" : "text-subtle-foreground")}>{s.label}</div>
            </li>
          ))}
        </ol>
        <div className="flex gap-2">
          <Tile label="Gross" value={run?.totals?.gross ? money(run.totals.gross) : "–"} />
          <Tile label="Net pay" value={run?.totals?.netPay ? money(run.totals.netPay) : "–"} sub={run?.totals?.employees ? `${run.totals.employees} employees` : null} />
        </div>
        <p className="text-[12px] text-muted-foreground">{nextAction(run)}</p>
      </div>
    </Panel>
  )
}

// ---- People and access -------------------------------------------------------

const ROLE_FILL = { super_admin: "violet", admin: "violet", accounts: "amber", sales: "blue", staff: "slate" }

export function PeopleAccess({ ops, superAdmin }) {
  const active = ops.profiles.filter((p) => p.active !== false)
  const off = ops.profiles.length - active.length
  const byRole = ROLES.map((r) => ({ key: r, label: roleLabel(r), value: active.filter((p) => p.role === r).length, tone: ROLE_FILL[r] })).filter((r) => r.value)
  const lock = ops.locks?.[0]

  return (
    <Panel title="People and access" description={superAdmin ? "Logins, roles and the payroll lock" : "Logins and roles. Permissions are set by the Super Admin"} action={<Badge tone="violet">{superAdmin ? "Super Admin" : "Users"}</Badge>}>
      <div className="flex items-baseline gap-2">
        <span className="text-[30px] font-semibold leading-none tracking-[-0.02em] text-foreground tabular">{active.length}</span>
        <span className="text-[14px] font-medium text-muted-foreground">active logins{off ? ` · ${off} deactivated` : ""}</span>
      </div>
      <SplitBar parts={byRole} />
      <Rows>
        {byRole.map((r) => (
          <Row key={r.key} className="py-2">
            <Dot tone={r.tone} />
            <span className="flex-1 text-foreground">{r.label}</span>
            <span className="font-semibold text-foreground tabular">{r.value}</span>
          </Row>
        ))}
      </Rows>
      {superAdmin && lock && (
        <div className="squircle flex items-center gap-2.5 rounded-xl bg-success/12 px-3.5 py-3">
          <ShieldCheck className="h-5 w-5 flex-none text-success-text" />
          <div className="min-w-0">
            <div className="text-[14px] font-semibold text-success-text">{monthWords(lock.month)} is locked for payroll</div>
            <div className="mt-0.5 text-xs text-muted-foreground">Only you can unlock it, with a reason</div>
          </div>
        </div>
      )}
    </Panel>
  )
}

// ---- Recent activity -------------------------------------------------------------

export function Activity({ entries, names }) {
  return (
    <Panel title="Recent activity" description="From the audit trail">
      <ul className="flex flex-col gap-3.5">
        {entries.map((e) => {
          const who = e.actor ? names[e.actor]?.name || "Someone" : "Automation"
          return (
            <li key={e.id} className="flex gap-3">
              <Initials name={e.actor ? who : "Automation"} />
              <div className="min-w-0 flex-1">
                <p className="text-[14px] leading-4 text-foreground">
                  <span className="font-semibold">{who}</span> {(ACTION_VERB[e.action] || e.action).toLowerCase()} {collectionLabel(e.collection).toLowerCase()}{" "}
                  {e.label && <span className="font-medium">{e.label}</span>}
                </p>
                <p className="mt-0.5 text-[12px] text-subtle-foreground">{relativeTime(e.at)}</p>
              </div>
            </li>
          )
        })}
      </ul>
    </Panel>
  )
}

// ---- Catalogue and website (admins without payroll) ---------------------------

export function CatalogueCard({ products }) {
  const active = products.filter((p) => (p.status || "active") === "active")
  const hidden = active.filter((p) => p.showOnWebsite === false).length
  const drafts = products.filter((p) => p.status === "draft").length
  const onSite = active.length - hidden
  return (
    <Panel title="Catalogue and website" description="What the website shows" action={<PanelLink to="/catalog">Catalogue</PanelLink>}>
      <div className="flex gap-2">
        <Tile label="Active" value={active.length} />
        <Tile label="Hidden from site" value={hidden} />
        <Tile label="Drafts" value={drafts} />
      </div>
      <div>
        <div className="mb-2 flex justify-between text-xs font-medium text-muted-foreground">
          <span>On the website</span>
          <span className="tabular">
            {onSite} of {active.length}
          </span>
        </div>
        <Track pct={active.length ? (onSite / active.length) * 100 : 0} tone="emerald" />
      </div>
    </Panel>
  )
}
