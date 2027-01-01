import { BackButton, Card, LinkButton, Tabs } from "../ui/Ui"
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
      <div className="-mx-6 -mt-5 mb-4 flex items-center justify-between bg-card px-6 py-3 text-xs max-sm:hidden">
        <div className="flex min-w-0 items-center gap-2 text-muted-foreground">
          <BackButton page label={backLabel} onClick={onBack} />
          {trail.map((t, i) => (
            <span key={i} className={cn("flex min-w-0 items-center gap-2", i === trail.length - 1 && "font-medium text-foreground")}>
              {i > 0 && <span aria-hidden="true">/</span>}
              {i === 0 && trail.length > 1 ? (
                <LinkButton tone="muted" underline="none" onClick={onBack} className="font-normal">{t}</LinkButton>
              ) : (
                <span className="truncate">{t}</span>
              )}
            </span>
          ))}
        </div>
        {status}
      </div>
      <header className={cn("-mx-4 -mt-4 bg-card px-4 pb-4 pt-4 sm:-mx-6 sm:px-6 sm:pt-2", tabs ? "mb-0" : "mb-4")}>
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-4 sm:gap-x-5">
          {avatar}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="min-w-0 truncate text-[20px] font-semibold leading-7 sm:text-2xl sm:leading-8 tracking-[-0.01em] text-foreground">{title}</h1>
              {badge}
            </div>
            {meta && <p className="mt-1.5 truncate text-[14px] text-muted-foreground sm:whitespace-normal">{meta}</p>}
          </div>
          {actions && <div className="flex flex-none flex-wrap items-center gap-2 max-sm:w-full">{actions}</div>}
        </div>
        {facts?.length > 0 && (
          <div className="mt-4 grid grid-cols-2 gap-2 sm:mt-5 sm:grid-cols-[repeat(auto-fit,minmax(170px,1fr))] sm:gap-3">
            {facts.map((f) => <FactTile key={f.label} {...f} />)}
          </div>
        )}
        {below && <div className="mt-4 border-t border-border pt-3.5">{below}</div>}
      </header>
      {tabs && (
        <Tabs variant="record" className="-mx-4 mb-4 border-t border-b border-border bg-card px-4 sm:-mx-6 sm:px-6" items={tabs.items.map((t) => ({ value: t.key, label: t.label, count: t.count }))} value={tabs.value} onChange={tabs.onChange} />
      )}
      {chain}
    </>
  )
}

// Section card with a titled header row, as on Keystone's record pages.
export function Section({ title, description, action, children, className, bodyClassName }) {
  return (
    <Card className={className}>
      <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-3.5">
        <div className="min-w-0">
          <h2 className="text-[16px] font-semibold leading-5 text-foreground">{title}</h2>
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
      <div className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 backdrop-blur pb-[env(safe-area-inset-bottom)] lg:left-[260px]">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center gap-2">{left}</div>
          <div className="flex flex-wrap items-center gap-2">{right}</div>
        </div>
      </div>
    </>
  )
}
