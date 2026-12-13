import { useMemo } from "react"
import { cn } from "../../lib/cn"
import { MonthNav } from "../dashboard/parts"
import { dayKey, monthCells, groupByDay } from "../../lib/followUpCalendar"

// The Follow-ups queue laid out on a month: every follow-up sits on the day it
// is due, so a week's calls can be planned at a glance. Pure drawing; the page
// owns the month, the selected day and what happens when a day is picked.
const DOT = { lead: "bg-primary", quote: "bg-info", invoice: "bg-destructive", customer: "bg-success" }
const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]

export default function FollowUpCalendar({ items, month, onMonth, selected, onSelect, today }) {
  const byDay = useMemo(() => groupByDay(items), [items])
  const cells = useMemo(() => monthCells(month), [month])
  const todayKey = dayKey(today)
  const label = month.toLocaleDateString("en-IN", { month: "long", year: "numeric" })
  const isCurrent = month.getFullYear() === today.getFullYear() && month.getMonth() === today.getMonth()
  const shift = (n) => onMonth(new Date(month.getFullYear(), month.getMonth() + n, 1))
  const inMonth = items.filter((x) => {
    const d = new Date(x.due)
    return d.getFullYear() === month.getFullYear() && d.getMonth() === month.getMonth()
  }).length

  return (
    <div className="squircle overflow-hidden rounded-card bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
        <MonthNav label={label} onPrev={() => shift(-1)} onNext={() => shift(1)} canNext onToday={() => onMonth(new Date(today.getFullYear(), today.getMonth(), 1))} isCurrent={isCurrent} />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-muted-foreground">
          <span>{inMonth.toLocaleString("en-IN")} this month</span>
          {[["lead", "Leads"], ["quote", "Quotes"], ["invoice", "Payments"], ["customer", "Repeat orders"]].map(([k, l]) => (
            <span key={k} className="inline-flex items-center gap-1.5"><span className={cn("h-2 w-2 rounded-full", DOT[k])} />{l}</span>
          ))}
        </div>
      </div>
      <div role="grid" aria-label={label} className="grid grid-cols-7">
        {WEEK.map((w) => (
          <div key={w} role="columnheader" className="bg-list-head px-2 py-2 text-center text-[12px] font-semibold uppercase tracking-[0.04em] text-muted-foreground">{w}</div>
        ))}
        {cells.map((d) => {
          const k = dayKey(d)
          const list = byDay.get(k) || []
          const out = d.getMonth() !== month.getMonth()
          const on = selected === k
          const overdue = list.some((x) => x.group === "overdue" || x.group === "stale")
          return (
            <button
              key={k}
              type="button"
              role="gridcell"
              aria-selected={on}
              aria-label={`${d.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}, ${list.length} follow-up${list.length === 1 ? "" : "s"}`}
              onClick={() => onSelect(k)}
              className={cn(
                "flex min-h-[64px] flex-col items-stretch gap-1 border-b border-r border-line p-1.5 text-left transition-colors hover:bg-subtle sm:min-h-[92px] sm:p-2",
                out && "bg-background/60 text-subtle-foreground",
                on && "bg-primary/5 ring-2 ring-inset ring-primary/40",
              )}
            >
              <span className={cn("grid h-6 w-6 place-items-center rounded-full text-[12px] font-semibold tabular", k === todayKey ? "bg-primary text-primary-foreground" : out ? "text-subtle-foreground" : "text-foreground")}>{d.getDate()}</span>
              {/* A phone has room for dots and a count; a wider screen names the first few. */}
              <span className="hidden flex-col gap-0.5 sm:flex">
                {list.slice(0, 2).map((x) => (
                  <span key={`${x.collection}:${x.id}`} className="flex items-center gap-1.5 truncate text-[12px] leading-4 text-foreground">
                    <span className={cn("h-1.5 w-1.5 flex-none rounded-full", DOT[x.kind])} />
                    <span className="truncate">{x.name}</span>
                  </span>
                ))}
                {list.length > 2 && <span className="text-[12px] font-medium text-primary">+{list.length - 2} more</span>}
              </span>
              {list.length > 0 && (
                <span className={cn("self-start rounded-full px-1.5 text-[12px] font-semibold tabular sm:hidden", overdue ? "bg-destructive/10 text-destructive-text" : "bg-primary/10 text-primary")}>{list.length}</span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
