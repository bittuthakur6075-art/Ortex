// The page title row, the same as ListHeader's: 24px semibold title, 14px muted subtitle, actions on
// the right, 30px of air before the content.
export default function PageHeader({ eyebrow, title, subtitle, children }) {
  return (
    <div className="mb-[30px] flex flex-wrap max-sm:mb-3 max-sm:not-has-[>:nth-child(2)]:mb-0 items-center justify-between gap-x-6 gap-y-3">
      <div className="flex min-w-0 flex-col justify-center gap-2 max-sm:sr-only">
        {eyebrow && <p className="text-xs font-medium uppercase text-muted-foreground/70">{eyebrow}</p>}
        <h1 className="text-2xl font-semibold leading-[29px] tracking-[-0.01em] text-foreground">{title}</h1>
        {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {children && <div className="phone-actions flex flex-wrap items-center gap-2.5">{children}</div>}
    </div>
  )
}

// Full-bleed white band behind a hub title + tab bar, so the page chrome runs
// unbroken from the top header down to the tab underline. The negative margins
// cancel the <main> padding (px-4 pt-4 on a phone, px-6 pt-5 above). On a phone
// the top header carries the page title, so the one in the page is for screen readers only.
export function HeaderBand({ children, className }) {
  return <div className={["-mx-4 -mt-4 mb-4 border-b border-border bg-card px-4 pt-2 max-sm:not-has-[button]:hidden sm:-mx-6 sm:-mt-5 sm:mb-5 sm:border-l sm:border-t sm:px-6 sm:pt-5 sm:[&>*:first-child]:mb-4", className].filter(Boolean).join(" ")}>{children}</div>
}

// Drop-in replacement for PageHeader when a page is embedded as a tab inside a
// parent page that already owns the title: keeps the actions, drops the title.
export function ActionBar({ subtitle, children }) {
  if (!children && !subtitle) return null
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 max-sm:mb-4">
      <p className="text-sm text-muted-foreground max-sm:hidden">{subtitle}</p>
      {children && <div className="action-bar ml-auto flex flex-wrap items-center gap-2.5 max-sm:w-full">{children}</div>}
    </div>
  )
}
