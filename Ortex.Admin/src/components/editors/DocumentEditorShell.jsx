import { BackButton, Card } from "../ui/Ui"
import { FactTile } from "../sales/CrmParts"
import { cn } from "../../lib/cn"

// Full-page editor chrome for quotations and invoices, modelled on the
// Keystone invoice details page: a record subheader (icon-only back circle,
// the number as the title, the trail beside it, the record's state as the one
// label on the row, actions right), then compact money tiles, then the body.

/**
 * The header every record page shares (lead, quotation, invoice, customer,
 * user, employee): a breadcrumb strip with the round back button, an optional
 * `chain` (the DealChain) and a header card with the avatar or icon, title,
 * status badge, one meta line and the actions. `trail` is the breadcrumb;
 * its last item is the current record. The header is the lead page's: a
 * full-width band, an optional row of `facts` (FactTile props), `below` (a
 * status timeline) and `tabs` ({ items: [{ key, label, count }], value,
 * onChange }) as the band under it.
 */
export function EditorHeader({ onBack, backLabel = "Back", title, trail = [], badge, meta, actions, avatar, chain, status, facts, below, tabs }) {
  return (
    <>
      <div className="-mx-6 -mt-5 mb-4 flex items-center justify-between bg-card px-6 py-3 text-xs">
        <div className="flex min-w-0 items-center gap-2 text-muted-foreground">
          <BackButton label={backLabel} onClick={onBack} />
          {trail.map((t, i) => (
            <span key={i} className={cn("flex min-w-0 items-center gap-2", i === trail.length - 1 && "font-medium text-foreground")}>
              {i > 0 && <span aria-hidden="true">/</span>}
              {i === 0 && trail.length > 1 ? (
                <button type="button" onClick={onBack} className="hover:text-foreground">{t}</button>
              ) : (
                <span className="truncate">{t}</span>
              )}
            </span>
          ))}
        </div>
        {status}
      </div>
      <header className={cn("-mx-6 -mt-4 bg-card px-6 pb-4 pt-2", tabs ? "mb-0" : "mb-4")}>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-4">
          {avatar}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="min-w-0 truncate text-[26px] font-semibold leading-8 tracking-[-0.01em] text-foreground">{title}</h1>
              {badge}
            </div>
            {meta && <p className="mt-1.5 truncate text-[14px] text-muted-foreground">{meta}</p>}
          </div>
          {actions && <div className="flex flex-none flex-wrap items-center gap-2">{actions}</div>}
        </div>
        {facts?.length > 0 && (
          <div className="mt-5 grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-3">
            {facts.map((f) => <FactTile key={f.label} {...f} />)}
          </div>
        )}
        {below && <div className="mt-4 border-t border-border pt-3.5">{below}</div>}
      </header>
      {tabs && (
        <div className="-mx-6 mb-4 flex items-center gap-6 overflow-x-auto border-t border-b border-border bg-card px-6">
          {tabs.items.map((t) => (
            <button key={t.key} type="button" onClick={() => tabs.onChange(t.key)} className={cn("-mb-px flex h-12 items-center gap-2 border-b-2 text-[14px] font-medium", tabs.value === t.key ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>
              {t.label}
              {t.count > 0 && <span className="rounded-md bg-background px-1.5 text-[12px] text-muted-foreground tabular">{t.count}</span>}
            </button>
          ))}
        </div>
      )}
      {chain}
    </>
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
        <span className={cn("block truncate text-[24px] font-semibold leading-8 tabular text-foreground", valueClassName)}>{value}</span>
        {sub && <span className="block truncate text-[12px] leading-4 text-muted-foreground">{sub}</span>}
      </div>
    </div>
  )
}

// One white card of figures split by hairlines: the same look as StatStrip.
export function Tiles({ children, className }) {
  return (
    <div className={cn("squircle mb-4 grid grid-cols-2 rounded-card bg-card sm:flex sm:[&>*+*]:border-l sm:[&>*+*]:border-line", className)}>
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
