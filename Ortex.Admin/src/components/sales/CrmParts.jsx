import { Fragment } from "react"
import { cn } from "../../lib/cn"
import { Tick } from "../ui/Icons"
import Tooltip from "../ui/Tooltip"

const CHIP = { primary: "bg-primary/10 text-primary-text", info: "bg-info/10 text-info-text", success: "bg-success/12 text-success-text", warning: "bg-warning/15 text-warning-text", destructive: "bg-destructive/10 text-destructive-text" }

// Small pieces the three CRM pages (Follow-ups, Pipeline, Customers) share, so
// they read as one product: a stat strip and a row of filter pills.

/** One white card of figures split by hairlines; more than five wrap into a grid. Empty entries are skipped. `alert` paints a figure red; `icon` (a Bulk icon) with `tone` draws a tinted disc before the figure. */
const FACT_TONE = { primary: "bg-primary/10 text-primary-text", info: "bg-info/10 text-info-text", success: "bg-success/12 text-success-text", warning: "bg-warning/15 text-warning-text", destructive: "bg-destructive/10 text-destructive-text" }

// One fact under a record's header (Lead and Quotation pages): a tinted icon
// disc, a small caps label, the value and an optional second line.
export function FactTile({ icon: Icon, tone, label, value, sub, alert }) {
  return (
    <div className="squircle flex min-w-0 items-center gap-3 rounded-[30px] bg-background px-4 py-3">
      <span className={cn("grid h-10 w-10 flex-none place-items-center rounded-full", FACT_TONE[tone] || FACT_TONE.primary)}>
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0">
        <p className="text-[12px] font-medium uppercase tracking-[0.04em] text-muted-foreground">{label}</p>
        <p className={cn("truncate text-[14px] font-semibold", alert ? (FACT_TONE[tone] || FACT_TONE.primary).split(" ")[1] : "text-foreground")}>{value}</p>
        {sub && <p className="truncate text-[12px] text-muted-foreground">{sub}</p>}
      </div>
    </div>
  )
}

// Plain elements, not a <dl>: the icons and separators a <dl> may not hold. Each
// figure is read with its label as one group.
export function StatStrip({ stats: given, className }) {
  const stats = given.filter(Boolean)
  const wraps = stats.length > 5
  return (
    <div className={cn("squircle grid grid-cols-2 rounded-card bg-card", wraps ? "sm:grid-cols-3 lg:grid-cols-4" : "sm:flex", className)}>
      {stats.map((s, i) => (
        <Fragment key={s.label}>
          {/* The separator is 80% of the 40px icon disc, centred. */}
          {i > 0 && !wraps && <span aria-hidden="true" className="hidden h-8 w-px flex-none self-center bg-line sm:block" />}
        <div role="group" aria-label={s.label} className="flex min-w-0 flex-1 items-center gap-3 px-3.5 py-3 sm:gap-3.5 sm:px-5 sm:py-3.5">
          {s.icon && (
            <span className={cn("grid h-9 w-9 flex-none place-items-center rounded-full sm:h-10 sm:w-10", CHIP[s.tone] || CHIP.primary)}>
              <s.icon className="h-5 w-5" />
            </span>
          )}
          <div className="min-w-0">
            <div className="text-[12px] font-medium uppercase leading-4 tracking-[0.04em] text-muted-foreground sm:truncate" title={s.label}>{s.label}</div>
            <div>
              <span className={cn("block text-[20px] font-semibold leading-7 tabular sm:truncate sm:text-[24px] sm:leading-8", s.alert ? "text-destructive-text" : "text-foreground")}>{s.value}</span>
              {s.sub && <span className="block text-[12px] leading-4 text-muted-foreground sm:truncate">{s.sub}</span>}
            </div>
          </div>
        </div>
        </Fragment>
      ))}
    </div>
  )
}

/** Filter pills with counts. `items`: [{ key, label, count, dot }]. */
export function Pills({ items, value, onChange, className }) {
  return (
    <div role="tablist" className={cn("flex flex-wrap items-center gap-2", className)}>
      {items.map((p) => {
        const on = p.key === value
        return (
          <button
            key={p.key}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(p.key)}
            className={cn(
              "inline-flex h-9 items-center gap-2 rounded-full px-4 text-[14px] font-medium transition-colors",
              on ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:bg-primary/10 hover:text-primary",
            )}
          >
            {p.dot && <span className={cn("h-2 w-2 rounded-full", p.dot)} />}
            {p.label}
            {p.count != null && <span className={cn("tabular text-[12px]", on ? "text-primary-foreground/80" : "text-subtle-foreground")}>{p.count}</span>}
          </button>
        )
      })}
    </div>
  )
}

/** Where a deal has got to, as four small bars: lead, quotation, invoice, paid.
 *  `done` is four booleans; `notes` (optional, four short strings) say what each step is.
 *  Hovering opens a tooltip that names every step. Shared by the sales lists. */
export function DealDots({ done = [], labels = ["Lead", "Quotation", "Invoice", "Paid"], notes = [], className }) {
  const reached = done.lastIndexOf(true)
  const tip = (
    <div className="space-y-1.5">
      <p className="text-[12px] font-semibold uppercase tracking-[0.04em] text-muted-foreground">Deal progress</p>
      {labels.map((l, i) => (
        <div key={l} className="flex items-center gap-2">
          <span className={cn("grid h-5 w-5 flex-none place-items-center rounded-full", done[i] ? (i === labels.length - 1 ? "bg-success/12 text-success-text" : "bg-primary/10 text-primary-text") : "bg-border text-subtle-foreground")}>
            {done[i] ? <Tick variant="Bold" className="h-3 w-3" /> : <span className="h-1 w-1 rounded-full bg-current" />}
          </span>
          <span className={cn("font-medium", !done[i] && "text-muted-foreground")}>{l}</span>
          <span className="ml-auto pl-3 text-[12px] text-muted-foreground">{notes[i] || (done[i] ? "Done" : "Not yet")}</span>
        </div>
      ))}
    </div>
  )
  return (
    <Tooltip content={tip}>
      <span className={cn("inline-flex items-center gap-1", className)} tabIndex={0} role="img" aria-label={reached >= 0 ? `${labels[reached]} reached` : "Not started"}>
        {labels.map((l, i) => (
          <span key={l} className={cn("h-1.5 w-5 rounded-full", done[i] ? (i === labels.length - 1 ? "bg-success" : "bg-primary") : "bg-border")} />
        ))}
      </span>
    </Tooltip>
  )
}

/** A short coloured sentence for what to do next: tone is destructive, warning, info, primary, ok or muted. */
// The one status pill. Takes the names every screen uses: destructive / danger
// / rose, warning / amber, info / violet, primary / blue, ok / success /
// emerald, muted / slate, and card for a pill on a tinted surface.
const PILL_TONE = {
  destructive: "bg-destructive/10 text-destructive-text",
  warning: "bg-warning/15 text-warning-text",
  info: "bg-info/10 text-info-text",
  primary: "bg-primary/10 text-primary-text",
  ok: "bg-success/12 text-success-text",
  muted: "bg-muted text-muted-foreground",
  card: "bg-card font-medium text-muted-foreground",
  plain: "",
}
Object.assign(PILL_TONE, { danger: PILL_TONE.destructive, rose: PILL_TONE.destructive, amber: PILL_TONE.warning, violet: PILL_TONE.info, blue: PILL_TONE.primary, success: PILL_TONE.ok, emerald: PILL_TONE.ok, slate: PILL_TONE.muted })

export function MovePill({ tone = "muted", children, className, ...props }) {
  return <span {...props} className={cn("inline-flex max-w-full items-center gap-1.5 truncate rounded-full px-2.5 py-0.5 text-[12px] font-semibold", tone in PILL_TONE ? PILL_TONE[tone] : PILL_TONE.muted, className)}>{children}</span>
}
