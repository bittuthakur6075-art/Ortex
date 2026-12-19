import { useState, useEffect, useRef, useMemo, Suspense, lazy } from "react"
import { NavLink, Outlet, useNavigate, useLocation, Link } from "react-router-dom"
import {
  Users,
  FileText,
  ReceiptIndianRupee,
  LogOut,
  Menu,
  Search,
  Sparkles,
  Plus,
  ArrowDownLeft,
  Wallet,
  Companies,
  Cross,
  CheckCircle2,
  LayoutGrid,
  NavDashboard, NavChat, NavLeads, NavQuotations, NavBilling, NavCustomers, NavProducts, NavPipeline, NavFollowUps, NavCallAgent, NavMarketing, NavInsights, NavAttendance, NavPayroll, NavRecords, NavUsers, NavSettings,
} from "../ui/Icons"
import { useCompany, useCompanySync } from "../../hooks/useCompany"
import { displayNameOf } from "../../lib/companyName"
import { logout, useAuth, useAuthReady, currentEmail } from "../../lib/auth"
import { useProfile, refreshProfile } from "../../hooks/useProfile"
import { NotificationsDrawer } from "./NotificationsDrawer"
import { ProductTour, startProductTour } from "./ProductTour"
import { CommandPalette, SEARCH_SHORTCUT } from "./CommandPalette"
import { GlobalTooltips } from "../ui/Tooltip"
import { Button, PageLoader, Scrim, Skeleton, useDialog } from "../ui/Ui"
import { AnuProvider, useAnuController } from "../anu/AnuContext"
// The assistant panel is not needed to draw the page: it loads after it.
const AnuPanel = lazy(() => import("../anu/AnuPanel"))
import { AnuHeaderButton, AnuMiniCall } from "../anu/AnuLauncher"
import ChatNotifier from "../chat/ChatNotifier"
import RouteErrorBoundary from "./RouteErrorBoundary"
import { useChatInbox } from "../../hooks/useChat"
import { canAccess } from "../../data/domain/modules"
import { isOwner, roleLabel } from "../../lib/roles"
import { cn } from "../../lib/cn"
import ChoosePassword from "./ChoosePassword"
// The one version number: bump package.json and the sidebar follows. A named
// import lets Vite inline just this field rather than the whole manifest.
import { version as APP_VERSION } from "../../../package.json"

// The shell (Figma "V3 · Settings, minimal sidebar and slim top bar"): a 232px
// sidebar with Dashboard and Team chat, the modules under section headings,
// and Settings plus the account at the bottom; a 56px top bar
// with search (Ctrl K), "+ New", Anu and notifications. A person only ever sees
// the modules they can open.

const SIDEBAR_W = "w-[232px]"
const SIDEBAR_PAD = "lg:pl-[232px]"

// `key` / `keys` map each item to a module so the sidebar hides what a user
// isn't allowed to open, and a section with nothing left loses its heading.
// Ordered by use: what everyone opens first, then quote-to-cash in the order
// the work flows (lead, quote, bill, customer, and the call agent that works
// the leads), then marketing, people and admin.
const PRIMARY = [
  { to: "/", end: true, key: "dashboard", label: "Dashboard", icon: NavDashboard },
]
// Three headings keep the whole menu on one screen. Sales is everything sold
// and what is sold it with (lead, quote, bill, customer, the catalogue); Growth
// is reaching people and what came of it; People is the team, their records
// and who administers the console. Attendance and My records are two items
// because they need different permissions, and a person hunting their own
// payslip should not walk past the company's register.
const SECTIONS = [
  // The CRM keeps one row per working view: the lead list (which also holds
  // Alisha's calls as a tab), the follow-up queue and the pipeline board.
  {
    section: "CRM",
    items: [
      { to: "/crm", tab: ["enquiries", "voice"], keys: ["enquiries", "voice-leads"], label: "Leads", icon: NavLeads, also: ["/enquiries/"] },
      { to: "/crm?tab=followups", tab: "followups", key: "enquiries", label: "Follow-ups", icon: NavFollowUps },
      { to: "/crm?tab=pipeline", tab: "pipeline", key: "enquiries", label: "Pipeline", icon: NavPipeline },
      { to: "/customers", key: "customers", label: "Customers", icon: NavCustomers },
    ],
  },
  {
    section: "Sales",
    items: [
      { to: "/quotations", key: "quotations", label: "Quotations", icon: NavQuotations },
      { to: "/billing", keys: ["invoices", "payments"], label: "Billing", icon: NavBilling },
      { to: "/catalog", keys: ["products", "categories", "work"], label: "Products & work", icon: NavProducts },
      { to: "/telecaller", key: "telecaller", label: "Call agent", icon: NavCallAgent },
      { to: "/marketing", key: "social", label: "Marketing", icon: NavMarketing },
      { to: "/insights", keys: ["insights", "attendance-team"], label: "Insights", icon: NavInsights },
    ],
  },
  {
    section: "People",
    items: [
      { to: "/attendance", key: "attendance", label: "Attendance", icon: NavAttendance },
      { to: "/payroll", key: "payroll", label: "Payroll", icon: NavPayroll },
      { to: "/my-records", key: "attendance", label: "My records", icon: NavRecords },
      { to: "/users", key: "users", label: "Users", icon: NavUsers },
    ],
  },
]
// Everything the Super Admin configures, in one place (was /settings plus
// /modules plus two tabs inside Attendance).
const SETTINGS_ITEM = { to: "/control", key: "settings", label: "Control centre", icon: NavSettings }
// Not in the sidebar, but still found by search (Ctrl K).
const SEARCH_ONLY = [{ to: "/my-records?tab=payslips", key: "payslips", label: "My payslips", icon: ReceiptIndianRupee }]

// "+ New": what the person can create, each opening that page's editor.
const NEW_ITEMS = [
  { label: "Quotation", key: "quotations", to: "/quotations", icon: FileText, hotkey: "q" },
  { label: "Invoice", key: "invoices", to: "/billing?tab=invoices", icon: ReceiptIndianRupee, hotkey: "i" },
  { label: "Payment", key: "payments", to: "/billing?tab=payments", icon: Wallet, hotkey: "p" },
  { label: "Customer", key: "customers", to: "/customers", icon: Users, hotkey: "c" },
]

// Non-production environments (e.g. Staging on Vercel) set VITE_ENV_LABEL so the
// console shows an unmistakable badge, prevents test actions on the wrong env.
const ENV_LABEL = import.meta.env.VITE_ENV_LABEL || ""

function useDarkMode() {
  useEffect(() => {
    document.documentElement.classList.remove("dark")
    localStorage.setItem("ortex_admin_theme", "light")
  }, [])
}

function useAllowedNav() {
  const profile = useProfile()
  return useMemo(() => {
    const allowed = (it) => (it.keys ? it.keys.some((k) => canAccess(profile, k)) : canAccess(profile, it.key))
    return {
      primary: PRIMARY.filter(allowed),
      sections: SECTIONS.map((g) => ({ ...g, items: g.items.filter(allowed) })).filter((g) => g.items.length),
      settings: allowed(SETTINGS_ITEM) ? SETTINGS_ITEM : null,
      searchOnly: SEARCH_ONLY.filter(allowed),
    }
  }, [profile])
}

function Brand() {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2">
      <Link to="/" className="flex min-w-0 items-center">
        <img src="/img/logo.svg" alt="Ortex Industries" className="h-7 w-auto flex-none object-contain" />
      </Link>
      {ENV_LABEL && <span className="rounded bg-warning/12 px-1.5 py-0.5 text-[12px] font-bold uppercase tracking-wider text-warning-text">{ENV_LABEL}</span>}
      <Link
        to="/whats-new"
        title="What's new"
        className="squircle ml-auto rounded-[10px] bg-secondary px-2 py-0.5 text-[12px] font-medium text-muted-foreground tabular hover:text-primary"
      >
        {APP_VERSION.replace(/\.0$/, "")}
      </Link>
    </div>
  )
}

// One 38px row, 10px radius; active is a soft primary tint. `also` lists other
// path prefixes that belong to the same item (a lead's own page under Leads).
function NavRow({ to, end, label, icon: Icon, count = 0, also, tab, onNavigate }) {
  const { pathname, search } = useLocation()
  // Several items can share one path and differ by ?tab= (the CRM hub); the bare
  // path is the first tab.
  const here = tab ? pathname === to.split("?")[0] && [].concat(tab).includes(new URLSearchParams(search).get("tab") || "enquiries") : false
  const alsoActive = here || Boolean(also?.some((p) => pathname.startsWith(p)))
  return (
    <NavLink
      to={to}
      end={end}
      onClick={onNavigate}
      className={({ isActive: hit }) =>
        cn(
          "squircle group flex h-9 items-center gap-[11px] rounded-[10px] px-2.5 text-[14px] transition-colors",
          (tab ? alsoActive : hit || alsoActive) ? "bg-primary/10 font-semibold text-primary" : "font-medium text-muted-foreground hover:bg-accent hover:text-foreground",
        )
      }
    >
      {({ isActive: hit }) => (
        <>
          {/* Filled (Bulk) icons throughout: Text 2 colour at rest, brand colour when this is the page. */}
          <Icon className={cn("h-[19px] w-[19px] flex-none", (tab ? alsoActive : hit || alsoActive) ? "text-primary" : "text-muted-foreground")} />
          <span className="flex-1 truncate">{label}</span>
          {count > 0 && (
            <span
              className="grid h-[18px] min-w-[18px] place-items-center rounded-full bg-primary px-1.5 text-[12px] font-semibold text-primary-foreground"
              aria-label={`${count} unread`}
            >
              {count > 99 ? "99+" : count}
            </span>
          )}
        </>
      )}
    </NavLink>
  )
}

function NavList({ nav, onNavigate }) {
  // Unread chat messages, as a count on the Team chat row (muted chats excluded).
  const { unread } = useChatInbox()

  return (
    <nav className="flex flex-col gap-0.5" aria-label="Main">
      {nav.primary.map((it) => (
        <NavRow key={it.to} to={it.to} end={it.end} label={it.label} icon={it.icon} count={it.badge === "chat" ? unread : 0} also={it.also} onNavigate={onNavigate} />
      ))}
      {nav.sections.map((g) => (
        <div key={g.section} className="flex flex-col gap-0.5">
          <div className="px-2.5 pb-1 pt-3 text-[12px] font-semibold uppercase tracking-[0.06em] text-subtle-foreground">{g.section}</div>
          {g.items.map((it) => (
            <NavRow key={it.to} to={it.to} end={it.end} label={it.label} icon={it.icon} also={it.also} tab={it.tab} onNavigate={onNavigate} />
          ))}
        </div>
      ))}
    </nav>
  )
}

// Close a popover on an outside click or Escape.
function useDismiss(open, setOpen, ref, onKey) {
  useEffect(() => {
    if (!open) return undefined
    const down = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false)
    }
    const key = (e) => {
      if (e.key === "Escape") setOpen(false)
      else onKey?.(e)
    }
    document.addEventListener("mousedown", down)
    document.addEventListener("keydown", key)
    return () => {
      document.removeEventListener("mousedown", down)
      document.removeEventListener("keydown", key)
    }
  }, [open, setOpen, ref, onKey])
}

// "+ New": a small menu of what this person can create. Each item opens the
// page with { create: true }, which the page answers by opening its editor.
function NewMenu() {
  const profile = useProfile()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const items = useMemo(() => NEW_ITEMS.filter((it) => canAccess(profile, it.key)), [profile])
  const go = (it) => {
    setOpen(false)
    navigate(it.to, { state: { create: true } })
  }
  // While open, the item's letter picks it.
  const onKey = (e) => {
    const hit = items.find((it) => it.hotkey === e.key.toLowerCase())
    if (hit) {
      e.preventDefault()
      go(hit)
    }
  }
  useDismiss(open, setOpen, ref, onKey)
  if (!items.length) return null

  return (
    <div ref={ref} className="relative">
      <button data-tour="new"
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex h-11 items-center gap-1.5 rounded-full bg-primary py-1 pl-1 pr-5 text-[14px] font-semibold leading-none text-primary-foreground transition-colors hover:bg-primary-hover"
      >
        <span className="grid h-9 w-9 flex-none place-items-center rounded-full bg-card">
          <Plus variant="Bold" className="h-5 w-5 text-primary" />
        </span>
        <span className="hidden sm:inline">New</span>
      </button>
      {open && (
        <div role="menu" className="squircle absolute right-0 z-30 mt-2 w-64 overflow-hidden rounded-2xl bg-card py-2 shadow-menu animate-pop-in">
          {items.map((it) => (
            <button
              key={it.label}
              type="button"
              role="menuitem"
              onClick={() => go(it)}
              className="flex h-12 w-full items-center gap-3 rounded-none px-5 text-left text-[14px] font-medium text-foreground transition-colors hover:bg-border"
            >
              <it.icon className="h-[18px] w-[18px] flex-none text-primary" />
              <span className="flex-1">{it.label}</span>
              <kbd className="rounded-md bg-secondary px-1.5 text-[12px] font-semibold uppercase text-subtle-foreground">{it.hotkey}</kbd>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// Which company the console shows (0075): only for someone in more than one.
// "All companies" only for admins; every list then tags its rows with a chip.
function CompanySwitcher() {
  const { companies, current, set, canAll, multi } = useCompany()
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useDismiss(open, setOpen, ref)
  if (!multi) return null
  const options = [...(canAll ? [{ id: "all", name: "All companies" }] : []), ...companies]
  const label = displayNameOf(options.find((c) => c.id === current)) || "Company"
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={`Company: ${label}`}
        className={cn(
          "group flex h-11 max-w-[60vw] flex-none items-center sm:max-w-none gap-2 rounded-full bg-background py-1 pl-1 pr-3.5 text-[14px] font-medium text-foreground transition-colors hover:bg-primary/10 hover:text-primary",
          open && "bg-primary/10",
        )}
      >
        <span className="grid h-9 w-9 flex-none place-items-center rounded-full bg-primary">
          <Companies variant="Bold" className="h-5 w-5 text-primary-foreground" />
        </span>
        <span className="truncate whitespace-nowrap">{label}</span>
        <ArrowDownLeft variant="Bold" className={cn("h-3.5 w-3.5 flex-none text-foreground transition-[transform,color] duration-200 group-hover:text-primary", open && "rotate-180")} />
      </button>
      {open && (
        <div
          role="listbox"
          aria-label="Company"
          className="squircle absolute right-0 z-40 mt-1.5 min-w-[240px] overflow-hidden rounded-2xl bg-card py-2 shadow-menu animate-pop-in"
        >
          <div className="px-5 pb-1.5 pt-2.5 text-[12px] font-semibold uppercase tracking-[0.05em] text-muted-foreground">
            Switch company
          </div>
          {options.map((c) => {
            const active = c.id === current
            return (
              <button
                key={c.id}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  set(c.id)
                  setOpen(false)
                }}
                className={cn(
                  "flex h-12 w-full items-center justify-between gap-2.5 rounded-none px-5 text-left text-[14px] font-medium transition-colors hover:bg-border",
                  active ? "bg-primary/10 font-semibold text-primary" : "text-foreground",
                )}
              >
                <span className="truncate">{displayNameOf(c)}</span>
                {active && <CheckCircle2 className="h-4 w-4 flex-none text-primary" />}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

// The account card at the foot of the sidebar, with its popover (profile,
// what's new, sign out) opening upwards.
function AccountMenu({ onSignOut, onNavigate }) {
  const profile = useProfile()
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const email = profile?.email || currentEmail() || ""
  const name = profile?.name || email || "Account"
  const role = profile ? roleLabel(profile) : ""
  const photo = profile?.avatar_url || ""
  useDismiss(open, setOpen, ref)
  const close = () => {
    setOpen(false)
    onNavigate?.()
  }
  const initial = (name || "?").slice(0, 1).toUpperCase()

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label="Account menu"
        aria-expanded={open}
        className="squircle flex w-full items-center gap-2.5 rounded-xl bg-subtle p-2.5 text-left transition-colors hover:bg-accent"
      >
        <span className="grid h-[34px] w-[34px] flex-none place-items-center overflow-hidden rounded-full bg-primary text-[12px] font-semibold text-primary-foreground">
          {photo ? <img src={photo} alt="" className="h-full w-full object-cover" /> : initial}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px] font-semibold text-foreground">{name}</span>
          {role && <span className="block truncate text-[12px] font-medium text-info-text">{role}</span>}
        </span>
        <ArrowDownLeft className={cn("h-3.5 w-3.5 flex-none text-subtle-foreground transition-transform", !open && "rotate-180")} />
      </button>
      {open && (
        <div className="absolute bottom-full left-0 right-0 mb-2 rounded-card border border-border bg-card p-2 shadow-overlay-lg animate-pop-in">
          {email && <p className="truncate px-2 pb-1.5 pt-1 text-xs text-muted-foreground">{email}</p>}
          <NavLink to="/profile" onClick={close} className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm text-secondary-foreground hover:bg-accent">
            <Users variant="Linear" className="h-4 w-4 text-muted-foreground" /> My profile
          </NavLink>
          <NavLink to="/whats-new" onClick={close} className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm text-secondary-foreground hover:bg-accent">
            <Sparkles variant="Linear" className="h-4 w-4 text-muted-foreground" /> What's new
          </NavLink>
          {isOwner(profile) && (
            <NavLink to="/components" onClick={close} className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm text-secondary-foreground hover:bg-accent">
              <LayoutGrid variant="Linear" className="h-4 w-4 text-muted-foreground" /> Components
            </NavLink>
          )}
          <button
            onClick={() => (close(), startProductTour())}
            className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm text-secondary-foreground hover:bg-accent"
          >
            <Sparkles variant="Linear" className="h-4 w-4 text-muted-foreground" /> Product tour
          </button>
          <div className="my-1.5 h-px bg-border" />
          <button
            onClick={() => {
              setOpen(false)
              onSignOut()
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm text-secondary-foreground hover:bg-accent"
          >
            <LogOut variant="Linear" className="h-4 w-4 text-muted-foreground" /> Sign out
          </button>
        </div>
      )}
    </div>
  )
}

// The profile row could not be read (network, timeout). Without it the console
// cannot tell which pages this person may open, so it says so rather than
// showing "You do not have access" everywhere.
function AccountLoadError() {
  return (
    <section role="alert" className="flex min-h-[50vh] items-center justify-center px-4 py-16">
      <div className="max-w-md text-center">
        <h1 className="text-title font-semibold text-foreground">Could not load your account</h1>
        <p className="mt-2 text-ui text-muted-foreground">
          The console could not read your role and modules, usually because of a weak connection. Your access has not
          changed. Try again in a moment.
        </p>
        <div className="mt-5 flex justify-center">
          <Button onClick={() => refreshProfile()}>Try again</Button>
        </div>
      </div>
    </section>
  )
}

// Team chat lives in the header: a round button with the unread count.
function ChatHeaderButton() {
  const { unread } = useChatInbox()
  const { pathname } = useLocation()
  const on = pathname.startsWith("/chat")
  return (
    <Link
      to="/chat"
      aria-label={`Team chat${unread ? ` (${unread} unread)` : ""}`}
      title="Team chat"
      className={cn(
        "relative grid h-11 w-11 flex-none place-items-center rounded-full transition-colors [&>svg]:block",
        on ? "bg-primary/10 text-primary" : "bg-background text-muted-foreground hover:bg-primary/10 hover:text-primary",
      )}
    >
      <NavChat variant="Bulk" className="h-5 w-5" />
      {unread > 0 && <span className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full border-2 border-card bg-destructive" aria-hidden="true" />}
    </Link>
  )
}

export default function AdminLayout() {
  const authed = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  // Team chat runs edge to edge: no page padding, no footer.
  const fullBleed = location.pathname.startsWith("/chat")
  useDarkMode()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const nav = useAllowedNav()
  const profile = useProfile()
  useCompanySync(profile)
  const ready = useAuthReady()
  // Anu lives in the shell, so a conversation survives every route change.
  const anu = useAnuController()
  const mobileRef = useDialog(mobileOpen, () => setMobileOpen(false))

  // Search reaches every page this person can open, including those under More.
  const pages = useMemo(
    () => [
      ...nav.primary.map((it) => ({ to: it.to, label: it.label, icon: it.icon, section: "General" })),
      ...nav.sections.flatMap((g) => g.items.map((it) => ({ to: it.to, label: it.label, icon: it.icon, section: g.section }))),
      ...nav.searchOnly.map((it) => ({ to: it.to, label: it.label, icon: it.icon, section: "General" })),
      ...(nav.settings ? [{ to: nav.settings.to, label: nav.settings.label, icon: nav.settings.icon, section: "Admin" }] : []),
    ],
    [nav],
  )

  useEffect(() => {
    // Login sends the person back here once they are in.
    if (ready && !authed) navigate("/login", { replace: true, state: { from: location } })
  }, [ready, authed, navigate, location])

  // Ctrl/⌘ K opens global search from anywhere.
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setPaletteOpen((o) => !o)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  // Wait for the session to resolve before deciding, avoids a login flash on refresh.
  if (!ready) {
    return (
      <div role="status" aria-busy="true" aria-label="Loading" className="flex min-h-screen bg-background">
        <aside className="hidden w-[260px] flex-none space-y-3 p-5 lg:block">
          <Skeleton className="h-9 w-36" />
          {Array.from({ length: 9 }, (_, i) => <Skeleton key={i} soft className="h-10 w-full !rounded-xl" />)}
        </aside>
        <div className="min-w-0 flex-1">
          <div className="flex h-14 items-center gap-3 border-b border-border bg-card px-4 sm:px-6">
            <Skeleton className="h-9 w-9 !rounded-full lg:hidden" /><Skeleton className="h-9 w-full max-w-md !rounded-full" /><span className="flex-1" /><Skeleton className="h-9 w-24 !rounded-full" />
          </div>
          <div className="p-4 sm:p-6"><PageLoader variant="page" /></div>
        </div>
      </div>
    )
  }
  if (!authed) return null

  const handleLogout = () => {
    logout()
    navigate("/login", { replace: true })
  }

  const sidebarBody = (onNavigate) => (
    <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-3 pb-3 pt-1">
      <NavList nav={nav} onNavigate={onNavigate} />
    </div>
  )

  // Pinned under the scrolling nav: Settings (Super Admin) and the account.
  const sidebarFoot = (onNavigate) => (
    <div className="flex flex-none flex-col gap-1.5 px-3 pb-3 pt-1">
      {nav.settings && <NavRow to={nav.settings.to} label={nav.settings.label} icon={nav.settings.icon} onNavigate={onNavigate} />}
      <AccountMenu onSignOut={handleLogout} onNavigate={onNavigate} />
    </div>
  )

  return (
    <AnuProvider value={anu}>
      <div className="flex min-h-screen bg-background text-foreground">
        {/* Desktop sidebar */}
        <aside className={cn("no-print fixed inset-y-0 left-0 z-20 hidden shrink-0 flex-col items-stretch border-r border-border bg-card lg:flex", SIDEBAR_W)}>
          <div className="flex h-17.5 flex-none items-center px-5">
            <Brand />
          </div>
          {sidebarBody()}
          {sidebarFoot()}
        </aside>

        {/* Mobile drawer */}
        {mobileOpen && (
          <div className="fixed inset-0 z-40 lg:hidden">
            <Scrim onClick={() => setMobileOpen(false)} />
            <aside ref={mobileRef} role="dialog" aria-modal="true" aria-label="Menu" tabIndex={-1} className={cn("absolute inset-y-0 left-0 flex flex-col bg-card shadow-overlay-lg outline-none", SIDEBAR_W)}>
              <div className="flex h-17.5 items-center gap-2 px-5">
                <Brand />
                <button
                  onClick={() => setMobileOpen(false)}
                  className="grid h-8 w-8 flex-none place-items-center rounded-full bg-background text-foreground transition-colors hover:bg-primary/10 hover:text-primary"
                  aria-label="Close menu"
                >
                  <Cross className="h-4 w-4" />
                </button>
              </div>
              {sidebarBody(() => setMobileOpen(false))}
              {sidebarFoot(() => setMobileOpen(false))}
            </aside>
          </div>
        )}

        {/* Main column */}
        {/* On a wide screen the page makes room for Anu instead of hiding under her. */}
        <div className={cn("flex min-h-screen w-full flex-col transition-[padding] duration-200", SIDEBAR_PAD, anu.open && "xl:pr-[400px]")}>
          <header className="no-print sticky top-0 z-30 flex h-17.5 flex-none items-center gap-3 border-b border-line bg-card px-4 lg:px-6">
            <button
              onClick={() => setMobileOpen(true)}
              className="grid h-11 w-11 flex-none place-items-center rounded-full bg-background text-foreground transition-colors hover:bg-primary/10 hover:text-primary lg:hidden [&>svg]:block"
              aria-label="Open menu"
            >
              <Menu variant="Linear" className="h-5 w-5" />
            </button>

            {/* Search looks like a field, so every page stays one keystroke away
                while the sidebar shows only the everyday modules. */}
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="group flex h-11 min-w-0 flex-none items-center justify-center gap-3 rounded-full bg-background max-sm:w-11 sm:flex-1 sm:justify-start sm:px-4 text-left text-[14px] font-medium text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary sm:max-w-[520px]"
              aria-label={`Search (${SEARCH_SHORTCUT})`}
            >
              <Search variant="Linear" className="h-5 w-5 flex-none text-foreground transition-colors group-hover:text-primary" />
              <span className="hidden flex-1 items-center gap-1.5 truncate sm:flex">
                <span>Search by</span>
                {["Name", "Phone", "Number"].map((w, i) => (
                  <span key={w} className="flex items-center gap-1">
                    {i > 0 && <span className="text-subtle-foreground/70 transition-colors group-hover:text-primary/50">/</span>}
                    {w}
                  </span>
                ))}
              </span>
              <kbd className="hidden rounded-full bg-card px-2 py-0.5 text-[12px] font-semibold text-muted-foreground sm:inline">{SEARCH_SHORTCUT}</kbd>
            </button>

            <div className="ml-auto flex items-center gap-2">
              <CompanySwitcher />
              <NewMenu />
              <AnuHeaderButton />
              <ChatHeaderButton />
              <NotificationsDrawer />
            </div>
          </header>

          <main className={cn("w-full grow", fullBleed ? "px-0 pt-0" : "px-6 pt-5")}>
            {/* Pages are lazy chunks (App.jsx): the shell stays while one loads,
                and a page that fails to load or crashes shows a Reload screen
                instead of blanking the console (cleared by changing page). */}
            {profile?.loadError ? (
              <AccountLoadError />
            ) : profile?.must_change_password ? (
              <ChoosePassword />
            ) : (
              <RouteErrorBoundary key={location.pathname}>
                <Suspense fallback={<PageLoader variant="page" />}>
                  <div className="page-enter">
                    <Outlet />
                  </div>
                </Suspense>
              </RouteErrorBoundary>
            )}
          </main>

          {/* Hidden (html.own-footer) while a page shows its own StickyActionBar. */}
          <footer className={cn("site-footer mt-10 flex flex-wrap items-center justify-between gap-3 px-6 py-5 text-[14px] text-muted-foreground", fullBleed && "hidden")}>
            <span>
              {new Date().getFullYear()} © <span className="text-foreground">Ortex Industries</span>
            </span>
            <a href="https://bizgift.ortexindustries.in" target="_blank" rel="noreferrer" className="hover:text-primary">
              Website
            </a>
          </footer>
        </div>

        <GlobalTooltips />
        <ProductTour />
        <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} pages={pages} />
        <Suspense fallback={null}>
          <AnuPanel />
        </Suspense>
        <AnuMiniCall />
        <ChatNotifier />
      </div>
    </AnuProvider>
  )
}
