import { BackButton, Card } from "../ui/Ui"
import { cn } from "../../lib/cn"

// Full-page editor chrome for quotations and invoices, modelled on the
// Keystone invoice details page: a record subheader (icon-only back circle,
// the number as the title, the trail beside it, the record's state as the one
// label on the row, actions right), then compact money tiles, then the body.

export function EditorHeader({ onBack, backLabel = "Back", title, trail = [], badge, meta, actions }) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-border pb-4">
      <div className="flex min-w-0 items-center gap-3">
        <BackButton label={backLabel} onClick={onBack} />
        <div className="h-6 w-px bg-border" />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="truncate text-[20px] font-semibold leading-7 tracking-[-0.02em] text-foreground">{title}</h1>
            {trail.length > 0 && (
              <span className="hidden items-center gap-2 text-[14px] font-medium text-muted-foreground sm:flex">
                {trail.map((t, i) => (
                  <span key={i} className="flex items-center gap-2">
                    {i > 0 && <span aria-hidden="true">•</span>}
                    {t}
                  </span>
                ))}
              </span>
            )}
            {badge}
          </div>
          {meta && <p className="mt-0.5 text-[14px] text-muted-foreground">{meta}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

// Compact tile: 50px tinted icon disc beside the figure, label above it.
export function Tile({ icon: Icon, label, value, sub, tone = "primary", valueClassName }) {
  const tones = {
    primary: "bg-primary/10 text-primary",
    success: "bg-success/12 text-success-text",
    warning: "bg-warning/15 text-warning-text",
    danger: "bg-destructive/10 text-destructive-text",
    info: "bg-info/10 text-info-text",
    slate: "bg-border text-muted-foreground",
  }
  return (
    <div className="flex min-w-0 flex-1 items-center gap-3.5 px-5 py-3.5">
      {Icon && (
        <span className={cn("grid h-10 w-10 flex-none place-items-center rounded-full", tones[tone] || tones.primary)}>
          <Icon className="h-5 w-5" />
        </span>
      )}
      <div className="min-w-0">
        <div className="truncate text-[12px] font-medium uppercase tracking-[0.04em] text-muted-foreground">{label}</div>
        <div className="mt-0.5 flex items-baseline gap-1.5">
          <span className={cn("truncate text-[24px] font-semibold leading-8 tabular text-foreground", valueClassName)}>{value}</span>
          {sub && <span className="truncate text-[12px] text-muted-foreground">{sub}</span>}
        </div>
      </div>
    </div>
  )
}

// One white card of figures split by hairlines: the same look as StatStrip.
export function Tiles({ children, className }) {
  return (
    <div className={cn("squircle mb-4 grid grid-cols-2 rounded-card border border-line bg-card sm:flex sm:[&>*+*]:border-l sm:[&>*+*]:border-line", className)}>
      {children}
    </div>
  )
}

// Section card with a titled header row, as on Keystone's record pages.
export function Section({ title, description, action, children, className, bodyClassName }) {
  return (
    <Card className={className}>
      <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-3.5">
        <div className="min-w-0">
          <h3 className="text-[16px] font-semibold leading-5 text-foreground">{title}</h3>
          {description && <p className="mt-0.5 text-[14px] text-muted-foreground">{description}</p>}
        </div>
        {action && <div className="flex flex-none items-center gap-2">{action}</div>}
      </div>
      <div className={cn("p-5", bodyClassName)}>{children}</div>
    </Card>
  )
}

// Sticky action bar at the foot of the editor.
// The editor's action bar, pinned to the bottom of the viewport.
//
// It used to be `sticky bottom-0`, which only holds while its containing block
// is on screen, scroll to the end of the record and the bar reached the bottom
// of the editor <div> and stopped, leaving the layout's own page footer below
// it. Fixed positioning keeps Delete and Save reachable no matter how long the
// record is. The left inset matches AdminLayout's sidebar padding, and the
// spacer below reserves the bar's height so the last field is never covered.
export function EditorFooter({ left, right }) {
  return (
    <>
      <div className="h-[76px]" aria-hidden="true" />
      <div className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 backdrop-blur lg:left-[260px]">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center gap-2">{left}</div>
          <div className="flex flex-wrap items-center gap-2">{right}</div>
        </div>
      </div>
    </>
  )
}
