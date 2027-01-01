import { useState } from "react"
import { Link, useLocation, useNavigate } from "react-router-dom"
import { BackArrow, CheckCircle2, ArrowDownLeft, LayoutGrid, LogOut, Menu, NavDashboard, NavLeads, NavQuotations, NavBilling, NavRecords, NavChat, Plus, Sparkles, Users } from "../ui/Icons"
import { Avatar, CountBadge, HeaderPill, MenuItem, Modal, RoundButton } from "../ui/Ui"
import { ActionMenu } from "../sales/ListParts"
import { useCompany } from "../../hooks/useCompany"
import { useChatInbox } from "../../hooks/useChat"
import { usePageBack } from "../../hooks/usePageBack"
import { stepsBack } from "../../hooks/useBackClose"
import { mayLeave } from "../../hooks/useLeaveGuard"
import { displayNameOf } from "../../lib/companyName"
import { isOwner, roleLabel } from "../../lib/roles"
import { cn } from "../../lib/cn"
import { startProductTour } from "./ProductTour"

// The console on a phone (below 640px): the header names the page and carries
// Back, the bottom bar holds the everyday pages, New and the Menu, and the
// Menu is a sheet with every page this person can open.

// In order of use; the first three this person can open sit in the bar.
const TABS = [
  { to: "/", label: "Home", icon: NavDashboard, at: (p) => p === "/" },
  { to: "/crm", label: "Leads", icon: NavLeads, at: (p, tab) => p.startsWith("/enquiries/") || (p.startsWith("/crm") && tab !== "followups" && tab !== "pipeline") },
  { to: "/quotations", label: "Quotes", icon: NavQuotations, at: (p) => p.startsWith("/quotations") },
  { to: "/billing", label: "Billing", icon: NavBilling, at: (p) => p.startsWith("/billing") },
  { to: "/my-records", label: "My records", icon: NavRecords, at: (p) => p.startsWith("/my-records") },
]
const tabsFor = (pages) => TABS.filter((t) => pages.some((p) => p.to === t.to)).slice(0, 3)

const EXTRA_TITLES = [["/chat", "Team chat"], ["/profile", "My profile"], ["/whats-new", "What's new"], ["/components", "Components"], ["/enquiries/", "Lead"]]

function titleFor(pages, pathname, search) {
  const here = pages.find((p) => p.to === pathname + search) || pages.find((p) => p.to === pathname)
  if (here) return here.label
  const extra = EXTRA_TITLES.find(([path]) => pathname.startsWith(path))
  if (extra) return extra[1]
  return pages.filter((p) => p.to !== "/" && pathname.startsWith(p.to.split("?")[0])).sort((a, b) => b.to.length - a.to.length)[0]?.label || "Ortex"
}

/** The left of the phone header: Back (or the logo on Home), the page's name, and the company in view. */
export function PhoneTitle({ pages }) {
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  const pageBack = usePageBack()
  const { companies, current, set, canAll, multi } = useCompany()
  const [menu, setMenu] = useState(null)
  const tab = new URLSearchParams(search).get("tab")
  const root = tabsFor(pages).some((t) => t.at(pathname, tab)) && !pageBack
  const options = [...(canAll ? [{ id: "all", name: "All companies" }] : []), ...companies]
  const company = displayNameOf(options.find((c) => c.id === current)) || "Company"
  const back = () => {
    if (pageBack) return pageBack.run()
    return window.history.state?.idx > 0 ? navigate(stepsBack()) : navigate("/")
  }
  const title = <span className="block truncate text-[18px] font-semibold leading-6 tracking-[-0.01em] text-foreground">{titleFor(pages, pathname, search)}</span>

  return (
    <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:hidden">
      {root ? (
        pathname === "/" && <img src="/icons/app-icon-192.png" alt="" className="h-8 w-8 flex-none rounded-lg" />
      ) : (
        <RoundButton tone="ghost" size="lg" onClick={back} aria-label="Back" className="-ml-2">
          <BackArrow variant="Linear" className="h-5 w-5 text-foreground" />
        </RoundButton>
      )}
      {multi ? (
        <>
          <HeaderPill onClick={(e) => setMenu(e.currentTarget)} aria-haspopup="menu" aria-label={`Company: ${company}`} className="min-w-0 flex-col items-start justify-center rounded-lg bg-transparent px-1 text-left">
            {title}
            <span className="flex max-w-full items-center gap-1 text-[12px] leading-4 text-muted-foreground">
              <span className="truncate">{company}</span>
              <ArrowDownLeft variant="Bold" className="h-3 w-3 flex-none" />
            </span>
          </HeaderPill>
          <ActionMenu
            open={!!menu}
            anchor={menu}
            onClose={() => setMenu(null)}
            sections={[{ title: "Switch company", items: options.map((c) => ({ label: displayNameOf(c), checked: c.id === current, onSelect: () => set(c.id) })) }]}
          />
        </>
      ) : (
        <span className="min-w-0 px-1">{title}</span>
      )}
    </div>
  )
}

const ITEM = "flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-none px-0 text-[12px] font-medium transition-colors"

/** The bar at the foot of the phone: three everyday pages, New in the middle, and the Menu. Steps aside on a record page, whose own actions sit there. */
export function PhoneTabs({ nav, pages, newItems, profile, onSignOut }) {
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  const pageBack = usePageBack()
  const [create, setCreate] = useState(null)
  const [menu, setMenu] = useState(false)
  const { unread } = useChatInbox()
  if (pageBack || pathname.startsWith("/chat")) return null

  const tab = new URLSearchParams(search).get("tab")
  const tabs = tabsFor(pages)
  const go = (it) => void mayLeave().then((ok) => ok && navigate(it.to, { state: { create: true } }))
  const draw = (t) => {
    const on = t.at(pathname, tab)
    return (
      <Link key={t.to} to={t.to} aria-current={on ? "page" : undefined} className={cn(ITEM, on ? "text-primary-text" : "text-muted-foreground")}>
        <t.icon className={cn("h-[22px] w-[22px]", on && "text-primary")} />
        {t.label}
      </Link>
    )
  }

  return (
    <>
      <div className="phone-tabs no-print fixed inset-x-0 bottom-0 z-30 border-t border-line bg-card pb-[env(safe-area-inset-bottom)] sm:hidden">
        <nav aria-label="Everyday pages" data-tour="tabs" className="relative flex items-stretch px-1">
          {tabs.slice(0, 2).map(draw)}
          {newItems.length > 0 && (
            <div className="grid flex-1 place-items-center">
              <RoundButton tone="solid" size="xl" aria-label="New" aria-haspopup="menu" aria-expanded={!!create} onClick={(e) => setCreate(e.currentTarget)}>
                <Plus variant="Linear" className="h-6 w-6" />
              </RoundButton>
            </div>
          )}
          {tabs.slice(2).map(draw)}
          <MenuItem variant="compact" aria-haspopup="dialog" aria-expanded={menu} onClick={() => setMenu(true)} className={cn(ITEM, "w-auto hover:bg-transparent", tabs.some((t) => t.at(pathname, tab)) ? "text-muted-foreground" : "text-primary-text")}>
            <span className="relative">
              <Menu variant="Linear" className="h-[22px] w-[22px]" />
              {unread > 0 && <span className="absolute -right-1 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-card bg-destructive" aria-hidden="true" />}
            </span>
            Menu{unread > 0 && <span className="sr-only">, {unread} unread in Team chat</span>}
          </MenuItem>
        </nav>
      </div>
      <ActionMenu open={!!create} anchor={create} onClose={() => setCreate(null)} sections={[{ title: "New", items: newItems.map((it) => ({ icon: it.icon, label: it.label, onSelect: () => go(it) })) }]} />
      <PhoneMenu open={menu} onClose={() => setMenu(false)} nav={nav} profile={profile} unread={unread} onSignOut={onSignOut} />
    </>
  )
}

function PhoneMenu({ open, onClose, nav, profile, unread, onSignOut }) {
  const { pathname, search } = useLocation()
  const groups = [...nav.sections, ...(nav.settings ? [{ section: "Admin", items: [nav.settings] }] : [])]
  const row = "flex min-h-12 items-center gap-3 rounded-xl px-3 text-[14px] font-medium text-foreground active:bg-accent"
  const name = profile?.name || profile?.email || "Account"
  return (
    <Modal open={open} onClose={onClose} title="Menu">
      <Link to="/profile" onClick={onClose} className="squircle mb-4 flex items-center gap-3 rounded-2xl bg-background p-3 active:bg-accent">
        <Avatar name={name} src={profile?.avatar_url} className="h-10 w-10" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px] font-semibold text-foreground">{name}</span>
          <span className="block truncate text-[12px] text-muted-foreground">{profile ? roleLabel(profile) : ""}</span>
        </span>
        <span className="text-[12px] font-medium text-primary-text">My profile</span>
      </Link>
      <Link to="/chat" onClick={onClose} className="squircle mb-4 flex min-h-12 items-center gap-3 rounded-2xl bg-background px-3.5 text-[14px] font-medium text-foreground active:bg-accent">
        <NavChat className="h-6 w-6 text-primary" />
        <span className="flex-1">Team chat</span>
        {unread > 0 && <CountBadge tone="primary">{unread > 99 ? "99+" : unread}</CountBadge>}
      </Link>
      {groups.map((g) => (
        <section key={g.section} className="mb-4">
          <h3 className="mb-2 text-[12px] font-semibold uppercase tracking-[0.06em] text-subtle-foreground">{g.section}</h3>
          <div className="grid grid-cols-3 gap-2">
            {g.items.map((it) => {
              const on = it.to === pathname + search || (!search && it.to === pathname)
              return (
                <Link key={it.to} to={it.to} onClick={onClose} aria-current={on ? "page" : undefined} className={cn("squircle flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-2xl px-1.5 text-center text-[12px] font-medium leading-4", on ? "bg-primary/10 text-primary-text" : "bg-background text-foreground active:bg-accent")}>
                  <it.icon className="h-6 w-6 text-primary" />
                  {it.label}
                </Link>
              )
            })}
          </div>
        </section>
      ))}
      <div className="border-t border-border pt-2">
        <Link to="/whats-new" onClick={onClose} className={row}><Sparkles className="h-5 w-5 text-muted-foreground" /> What's new</Link>
        {isOwner(profile) && <Link to="/components" onClick={onClose} className={row}><LayoutGrid className="h-5 w-5 text-muted-foreground" /> Components</Link>}
        <MenuItem onClick={() => (onClose(), startProductTour())} className={row}><CheckCircle2 className="h-5 w-5 text-muted-foreground" /> Product tour</MenuItem>
        {!profile && <Link to="/profile" onClick={onClose} className={row}><Users className="h-5 w-5 text-muted-foreground" /> My profile</Link>}
        <MenuItem onClick={() => (onClose(), onSignOut())} className={cn(row, "text-destructive-text")}><LogOut className="h-5 w-5" /> Sign out</MenuItem>
      </div>
    </Modal>
  )
}
