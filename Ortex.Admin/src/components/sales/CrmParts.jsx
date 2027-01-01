import { Fragment } from "react"
import { useActiveInView } from "../../hooks/usePageBack"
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
    <div className="squircle flex min-w-0 items-center gap-2.5 rounded-2xl bg-background px-3 py-2.5 max-sm:[&:nth-child(odd):last-child]:col-span-2 sm:gap-3 sm:rounded-[30px] sm:px-4 sm:py-3">
      <span className={cn("grid h-8 w-8 flex-none place-items-center rounded-full sm:h-10 sm:w-10", FACT_TONE[tone] || FACT_TONE.primary)}>
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0">
        <p className="text-[12px] font-medium text-muted-foreground sm:uppercase sm:tracking-[0.04em]">{label}</p>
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
  // Measured by its own width, not the window's: when the row is tight the icons go and the
  // words wrap, so a label or an amount is never cut.
  const tight = stats.length > 4 ? "@max-[1100px]:hidden" : "@max-[880px]:hidden"
  return (
    <div className={cn("@container", className)}>
    <div className={cn("swipe-row squircle rounded-card bg-card max-sm:rounded-none max-sm:bg-transparent", wraps ? "sm:grid sm:grid-cols-3 lg:grid-cols-4" : "sm:flex")}>
      {stats.map((s, i) => (
        <Fragment key={s.label}>
          {/* The separator is 80% of the 40px icon disc, centred. */}
          {i > 0 && !wraps && <span aria-hidden="true" className="hidden h-8 w-px flex-none self-center bg-line sm:block" />}
        <div role="group" aria-label={s.label} className={cn("flex flex-1 items-start gap-3.5 max-sm:rounded-2xl max-sm:bg-card max-sm:px-3.5 max-sm:py-3 sm:min-w-0 sm:px-5 sm:py-3.5")}>
          {s.icon && (
            <span className={cn("grid h-10 w-10 flex-none place-items-center rounded-full max-sm:hidden", tight, CHIP[s.tone] || CHIP.primary)}>
              <s.icon className="h-5 w-5" />
            </span>
          )}
          <div className="min-w-0">
            <div className="whitespace-nowrap text-[12px] font-medium leading-4 text-muted-foreground sm:whitespace-normal">{s.label}</div>
            <div>
              <span className={cn("block whitespace-nowrap text-[20px] font-semibold leading-7 tabular sm:text-[20px] sm:leading-7 @min-[880px]:text-[24px] @min-[880px]:leading-8", s.alert ? "text-destructive-text" : "text-foreground")}>{s.value}</span>
              {s.sub && <span className="block max-w-[168px] truncate text-[12px] leading-4 text-muted-foreground sm:max-w-none sm:whitespace-normal">{s.sub}</span>}
            </div>
          </div>
        </div>
        </Fragment>
      ))}
    </div>
    </div>
  )
}

/** Filter pills with counts. `items`: [{ key, label, count, dot }]. */
export function Pills({ items, value, onChange, className }) {
  const row = useActiveInView(value)
  return (
    // On a phone: one row that scrolls sideways, out to the edges of its card or page.
    <div ref={row} role="tablist" className={cn("no-scrollbar flex items-center gap-2 max-sm:-mx-4 max-sm:overflow-x-auto max-sm:px-4 sm:flex-wrap", className)}>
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
              "inline-flex h-9 flex-none items-center gap-2 whitespace-nowrap rounded-full px-4 text-[14px] font-medium transition-colors",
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
