import { Link } from "react-router-dom"
import { formatCurrency, initials } from "../../lib/format"
import { cn } from "../../lib/cn"
import { Card, EmptyNote } from "./Ui"

// The console's display pieces: cards, tiles, pills, figures and small bars, used by
// every page (a page never draws its own). Measured off the Figma V2 frames
// ("Dashboard v2" page). One spacing scale: 24px around and between cards,
// 16/12px inside them. Radii step down as they nest: card 16 (rounded-card),
// tile 12 (rounded-xl), pill 10, and every rounded surface carries `squircle`
// so its corners are smoothed like Figma's 100% corner smoothing.

export const money = (v) => formatCurrency(v, { compact: true })

// Tone → the semantic classes a tinted well or pill needs.
export const TONE = {
  blue: { soft: "bg-primary/10", text: "text-primary", fill: "bg-primary" },
  violet: { soft: "bg-info/10", text: "text-info-text", fill: "bg-info" },
  emerald: { soft: "bg-success/12", text: "text-success-text", fill: "bg-success" },
  amber: { soft: "bg-warning/12", text: "text-warning-text", fill: "bg-warning" },
  orange: { soft: "bg-warning/12", text: "text-warning-text", fill: "bg-warning-text" },
  rose: { soft: "bg-destructive/10", text: "text-destructive-text", fill: "bg-destructive" },
  slate: { soft: "bg-background", text: "text-muted-foreground", fill: "bg-subtle-foreground/40" },
}

/** A dashboard card (the kit Card): 24px padding, 20px between blocks. */
export function Panel({ title, description, action, className, children, ...props }) {
  return (
    <Card className={cn("gap-5 p-6", className)} {...props}>
      {(title || action) && (
        <header className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-semibold leading-5 tracking-[-0.01em] text-foreground">{title}</h2>
            {description && <p className="mt-1 text-[14px] leading-4 text-subtle-foreground">{description}</p>}
          </div>
          {action && <div className="flex flex-none items-center gap-2">{action}</div>}
        </header>
      )}
      {children}
    </Card>
  )
}

export function PanelLink({ to, children }) {
  return (
    <Link to={to} className="inline-flex items-center gap-1 whitespace-nowrap text-[14px] font-semibold text-primary hover:underline">
      {children} <span aria-hidden="true">→</span>
    </Link>
  )
}

export const Kicker = ({ children, className }) => (
  <p className={cn("text-[12px] font-semibold uppercase leading-[14px] tracking-[0.06em] text-subtle-foreground", className)}>{children}</p>
)

/** Figma pill: 3px × 9px padding, radius 10, 11.5px medium. `size="md"` is the 12.5px header pill. */
export function Pill({ tone = "slate", size = "sm", className, children }) {
  const t = TONE[tone] || TONE.slate
  return (
    <span
      className={cn(
        "squircle inline-flex items-center gap-1 whitespace-nowrap rounded-[10px] px-[9px] py-[3px] font-medium",
        size === "md" ? "text-[12px] leading-[15px]" : "text-[12px] leading-[14px]",
        t.soft,
        t.text,
        className,
      )}
    >
      {children}
    </span>
  )
}

export const Dot = ({ tone = "slate", size = 8, className }) => (
  <span className={cn("flex-none rounded-full", (TONE[tone] || TONE.slate).fill, className)} style={{ width: size, height: size }} aria-hidden="true" />
)

/**
 * One figure in a soft box: label, value, a line under it. `tone` tints the box when the
 * figure needs attention (TONE key), `strong` marks the total, `extra` sits beside the
 * value and `children` under it (a change against last month).
 */
export function Tile({ label, value, sub, extra, tone, strong, valueSize = 20, className, children }) {
  const t = tone && TONE[tone]
  return (
    <div className={cn("squircle flex min-w-0 flex-1 flex-col gap-1.5 rounded-xl bg-subtle px-3.5 py-3", t && t.soft, className)}>
      <div className={cn("truncate text-xs font-medium leading-[15px] text-muted-foreground", t && t.text)} title={typeof label === "string" ? label : undefined}>{label}</div>
      <div className="flex min-w-0 items-center gap-1.5">
        <span className={cn("truncate font-semibold leading-tight tracking-[-0.01em] tabular", t ? t.text : strong ? "text-primary-text" : "text-foreground")} style={{ fontSize: valueSize }}>
          {value}
        </span>
        {extra}
      </div>
      {sub && <div className={cn("truncate text-[12px] leading-[14px] text-subtle-foreground", t && t.text)}>{sub}</div>}
      {children}
    </div>
  )
}

/** A chart key: a coloured dot and its name. `className` is the dot's fill. */
export function LegendItem({ className, children }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cn("h-2 w-2 flex-none rounded-full", className)} aria-hidden="true" />
      {children}
    </span>
  )
}

/** A captioned block inside a record drawer: small capitals, an optional note or action on the right. */
export function Block({ title, note, action, className, children }) {
  return (
    <section className={className}>
      <div className="mb-2.5 flex items-baseline justify-between gap-3">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</h3>
        {note && <span className="text-xs text-subtle-foreground">{note}</span>}
        {action}
      </div>
      {children}
    </section>
  )
}

/** A label over its value, inside a `<dl>`. */
export function Pair({ label, value, mono, className }) {
  return (
    <div className={className}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={cn("mt-0.5 break-words font-medium text-foreground", mono && "tabular")}>{value}</dd>
    </div>
  )
}

/** "Not set yet" in a dashed box, where a block of a record would be. */
export const Unset = ({ children }) => (
  <EmptyNote boxed className="py-3.5 text-left leading-relaxed">
    {children}
  </EmptyNote>
)

/** Up / down / no change against the previous window: 2px × 7px, radius 10, 11px semibold. */
export function Change({ d, unit = "%" }) {
  const base = "squircle inline-flex items-center whitespace-nowrap rounded-[10px] px-[7px] py-[2px] text-[12px] font-semibold leading-[14px] tabular"
  if (!d || d.dir === "flat") return <span className={cn(base, "bg-background text-muted-foreground")}>No change</span>
  const up = d.dir === "up"
  return <span className={cn(base, up ? "bg-success/12 text-success-text" : "bg-destructive/10 text-destructive-text")}>{up ? "↑" : "↓"} {d.pct == null ? "New" : `${Math.abs(d.pct)}${unit}`}</span>
}

/**
 * Figma's segmented switch: a chip-grey track (4px padding, radius 12) with
 * 6px × 12px options (radius 9); the active one sits on white.
 */
export function Seg({ items, value, onChange, className }) {
  return (
    <div className={cn("squircle inline-flex items-center gap-0.5 rounded-xl bg-table-head p-1", className)} role="group">
      {items.map((it) => {
        const active = it.value === value
        return (
          <button
            key={it.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(it.value)}
            className={cn(
              "squircle whitespace-nowrap rounded-[9px] px-3 py-1.5 text-[12px] leading-[15px] transition-colors",
              active ? "bg-card font-semibold text-foreground" : "font-medium text-muted-foreground hover:text-foreground",
            )}
          >
            {it.label}
            {it.count != null && ` ${it.count}`}
          </button>
        )
      })}
    </div>
  )
}

/** A bar split into weighted parts: 10px tall, 3px gaps, each part fully rounded. */
export function SplitBar({ parts, className }) {
  const shown = parts.filter((p) => p.value > 0)
  const total = shown.reduce((s, p) => s + p.value, 0)
  if (!total) return <div className={cn("h-2.5 rounded-full bg-background", className)} />
  return (
    <div className={cn("flex h-2.5 gap-[3px]", className)}>
      {shown.map((p) => (
        <span key={p.key} title={p.label} className={cn("h-full rounded-full", (TONE[p.tone] || TONE.slate).fill)} style={{ flex: `${p.value} 1 0%` }} />
      ))}
    </div>
  )
}

/** A thin progress track: 6px, radius 3. */
export function Track({ pct, tone = "blue", className, fillClassName }) {
  return (
    <div className={cn("h-1.5 overflow-hidden rounded-full bg-background", className)}>
      <div className={cn("h-full rounded-full", (TONE[tone] || TONE.blue).fill, fillClassName)} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
    </div>
  )
}

/** Divided rows, for short label → value lists. */
export function Rows({ children, className }) {
  return <ul className={cn("divide-y divide-border", className)}>{children}</ul>
}
export function Row({ children, className }) {
  return <li className={cn("flex items-center gap-2.5 py-2.5 text-[14px] leading-4", className)}>{children}</li>
}

export const Initials = ({ name, tone = "slate", className }) => {
  const t = TONE[tone] || TONE.slate
  return <span className={cn("grid h-8 w-8 flex-none place-items-center rounded-full text-[12px] font-semibold", t.soft, t.text, className)}>{initials(name)}</span>
}

/** 14 thin bars, the last one solid: 6px wide, 3px apart, 28px tall. */
export function Spark({ values, tone = "blue" }) {
  const max = Math.max(...values, 0)
  const fill = tone === "rose" ? "bg-destructive" : "bg-primary"
  return (
    <div className="flex h-7 items-end gap-[3px]" aria-hidden="true">
      {values.map((v, i) => (
        <span key={i} className={cn("w-1.5 rounded-[3px]", fill, i === values.length - 1 ? "" : "opacity-[0.22]")} style={{ height: `${max ? Math.max(6, Math.round((v / max) * 28)) : 6}px` }} />
      ))}
    </div>
  )
}

/**
 * The paired-bar chart from the Figma Cash flow card: a 32px value axis and,
 * per bucket, a light "invoiced" and a solid "collected" bar, 14px wide with
 * 5px top corners, 3px apart; the last label is bold.
 */
export function PairBars({ series, height = 220, format }) {
  const top = Math.max(1, ...series.flatMap((s) => [s.invoiced, s.collected]))
  const plot = height - 24
  const ticks = [top, (top * 2) / 3, top / 3, 0]
  return (
    <div className="flex gap-2" style={{ height }}>
      <div className="flex w-8 flex-none flex-col justify-between text-[12px] leading-[13px] text-subtle-foreground" style={{ height: plot }}>
        {ticks.map((t, i) => (
          <span key={i}>{i === 3 ? "0" : format(t)}</span>
        ))}
      </div>
      {/* On a phone the bars narrow and every other label hides, so twelve
          weeks fit the card instead of widening the page. */}
      <div className="flex min-w-0 flex-1 items-end justify-between gap-0.5">
        {series.map((s, i) => (
          <div key={s.label} className="flex min-w-0 flex-1 flex-col items-center gap-2" title={`${s.label}: invoiced ${format(s.invoiced)}, collected ${format(s.collected)}`}>
            <div className="flex items-end gap-px sm:gap-[3px]" style={{ height: plot }}>
              <span className="w-1.5 rounded-t-[3px] bg-primary-soft sm:w-3.5 sm:rounded-t-[5px]" style={{ height: Math.max(2, (s.invoiced / top) * plot) }} />
              <span className={cn("w-1.5 rounded-t-[3px] bg-primary sm:w-3.5 sm:rounded-t-[5px]", i !== series.length - 1 && "opacity-90")} style={{ height: Math.max(2, (s.collected / top) * plot) }} />
            </div>
            <span className={cn("whitespace-nowrap text-[12px] leading-[13px]", i === series.length - 1 ? "font-semibold text-foreground" : "text-subtle-foreground", (series.length - 1 - i) % 2 === 1 && "invisible sm:visible")}>{s.label}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

/** Month picker: back and forward by calendar month, the name between. Forward stops at the current month. */
export function MonthNav({ label, onPrev, onNext, canNext, onToday, isCurrent }) {
  const arrow = "grid h-8 w-8 flex-none place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-card hover:text-foreground disabled:opacity-40 disabled:hover:bg-transparent"
  return (
    <div className="squircle inline-flex items-center gap-0.5 rounded-xl bg-table-head p-1" role="group" aria-label="Month">
      <button type="button" onClick={onPrev} aria-label="Previous month" className={arrow}><span aria-hidden="true">‹</span></button>
      <button type="button" onClick={onToday} disabled={isCurrent} title={isCurrent ? undefined : "Back to this month"} className="min-w-[128px] rounded-lg px-3 py-1.5 text-[14px] font-semibold text-foreground">{label}</button>
      <button type="button" onClick={onNext} disabled={!canNext} aria-label="Next month" className={arrow}><span aria-hidden="true">›</span></button>
    </div>
  )
}
