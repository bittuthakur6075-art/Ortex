import { useCallback, useEffect, useLayoutEffect, useState } from "react"
import { useLocation, useNavigate } from "react-router-dom"
import { Button, Overlay } from "../ui/Ui"
import { useProfile } from "../../hooks/useProfile"
import { cn } from "../../lib/cn"

// A guided tour of what the console can do today. Each step points at a real
// control (a CSS selector); a step whose control is missing (the person has no
// access to that module, or the sidebar is hidden on a phone) is skipped, so
// nobody is shown something they cannot open. Shown once per person after
// sign-in, replayed from the account menu ("Product tour") or Ctrl K.
//
// KEEP IN STEP: add a step here when a feature ships (and a release in
// data/domain/whatsNew.js). `to` opens that page first; `tab` is the sidebar link.

const NAV = (href) => `nav[aria-label="Main"] a[href="${href}"]`

export const TOUR_STEPS = [
  {
    id: "welcome",
    title: "Welcome to the Ortex console",
    body: "A two-minute look at where things are and what is new: the lead board, quote-to-cash on one page, Team chat, Orty and more. You can leave at any time and replay it from your account menu.",
  },
  { id: "phone", target: '[data-tour="tabs"]', title: "Made for your phone", body: "Your everyday pages sit at the bottom, with New in the middle. Menu opens every other page, your profile and Sign out. Back at the top, or your phone's own Back, closes what is open first, then goes back a page.", place: "top" },
  { id: "search", target: 'header button[aria-label^="Search"]', title: "Find anything in one keystroke", body: "Press Ctrl K and type a name, phone number or document number. Leads, customers, quotations, invoices and every page open from here, each at its own link you can copy or open in a new tab.", place: "bottom" },
  { id: "new", target: '[data-tour="new"]', title: "Create from anywhere", body: "The New button starts a quotation, invoice, payment or customer without leaving the page you are on. Single-key shortcuts are shown in the menu.", place: "bottom" },
  { id: "orty", target: 'header button[aria-label^="Ask Orty"]', title: "Ask Orty", body: "Orty answers from your own data (\"who owes us money?\", \"leads due today\") and can start a quotation or change a lead's status after you confirm. Press Ctrl J, or talk to Orty.", place: "bottom" },
  { id: "notifications", target: 'header button[aria-label^="Notifications"]', title: "Notifications that sort themselves", body: "New enquiries, follow-ups due, expiring quotations, overdue invoices and payments, grouped by day. Click a headline to open the record, or mark it read.", place: "bottom" },
  { id: "chat", target: 'header a[aria-label^="Team chat"]', title: "Team chat, edge to edge", body: "Direct messages, groups and Orty's daily team updates, now using the full screen. Attendance and sales reports post here by themselves.", place: "bottom" },
  { id: "leads", target: NAV("/crm"), tab: "/crm", title: "Leads in one place", body: "Website enquiries, Alisha's voice calls and imports arrive as leads, each with a readable ID such as LD-2627-0001, a next step and a due time.", place: "right" },
  { id: "pipeline", target: NAV("/crm?tab=pipeline"), title: "Pipeline board", body: "Every lead by stage. Drag a card to the next stage, call or WhatsApp from the card, and the freshest leads sit on top while long-cold ones wait at the bottom.", place: "right" },
  { id: "followups", target: NAV("/crm?tab=followups"), title: "Follow-ups queue", body: "Calls to make today from leads, quotations, payments and quiet customers in one list. A customer waiting on a sent quotation is one row, and the lead and its quotations share one follow-up history. Use Follow up to log the call and set the next one. Mine shows only yours. Switch to Calendar to see each follow-up on the day it is due.", place: "right" },
  { id: "customers", target: NAV("/customers"), title: "Customers", body: "One record per customer with their orders, dues and history, and quick Call, WhatsApp and Email buttons. Contact and GST details are read-only until you press Edit. On a phone each customer is a card. Each company keeps its own customers.", place: "right" },
  { id: "quotations", target: NAV("/quotations"), title: "Quotation to cash", body: "A quotation moves its lead to Quoted, an accepted one becomes an invoice, and a payment settles it. Every record page shows the same deal chain across the top.", place: "right" },
  { id: "billing", target: NAV("/billing"), title: "Billing and payments", body: "Invoices, receipts and payouts. Record a payment from a UPI or bank screenshot: the console reads the amount, reference and payer, and spots duplicates.", place: "right" },
  { id: "catalog", target: NAV("/catalog"), title: "Products and work", body: "The catalogue, categories and finished work shown on the website, with margin and stock-of-truth at a glance. Photos are optimised for you.", place: "right" },
  { id: "insights", target: NAV("/insights"), title: "Insights", body: "Sales funnel, growth sources and website events. The Dashboard shows the work for your role, and its month is compared with the same days of the month before.", place: "right" },
  { id: "attendance", target: NAV("/attendance"), title: "Attendance and payroll", body: "Staff punch in the phone app with the rotating gate QR; leave, corrections, holidays and pay runs are managed here. The bank file lists only people paid by bank, and tells you who is left out. New joiners get casual and sick leave from the day they join.", place: "right" },
  { id: "company", target: 'header button[aria-label^="Company"]', title: "Switch company", body: "Ortex, Aman, Medinetix and Nidhi run from one console. Pick the one you are working in, or All companies if you are an admin.", place: "bottom" },
  { id: "account", target: 'button[aria-label="Account menu"]', title: "Your account", body: "Your profile, password, login sessions, What's new, and this tour whenever you want it again. The Owner also finds the Components page here: every shared building block of the console in one place. Admins: open a person in Users to see who added them and who changed their access.", place: "top" },
  { id: "done", title: "You are set", body: "Everything also moves smoothly now: pages fade in, scrolling eases, and loading screens look like the page they replace. Press Ctrl K any time you are lost." },
]

const KEY = (id) => `ortex.tour.done.${id}`
const START_EVENT = "ortex:start-tour"

/** Replay the tour from anywhere. */
export function startProductTour() {
  window.dispatchEvent(new Event(START_EVENT))
}

function rectOf(el) {
  const r = el.getBoundingClientRect()
  return { top: r.top, left: r.left, width: r.width, height: r.height }
}

export function ProductTour() {
  const profile = useProfile()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [steps, setSteps] = useState(null)
  const [i, setI] = useState(0)
  const [rect, setRect] = useState(null)

  const begin = useCallback(() => {
    // Keep a step only if its control is on screen right now.
    const live = TOUR_STEPS.filter((s) => !s.target || document.querySelector(s.target)?.offsetParent != null)
    setI(0)
    setSteps(live)
  }, [])

  // First visit: start once, a moment after the console has drawn.
  useEffect(() => {
    if (!profile?.id || profile.must_change_password) return
    let done = true
    try { done = Boolean(localStorage.getItem(KEY(profile.id))) } catch { /* private mode: do not nag */ }
    if (done) return
    const t = setTimeout(begin, 1800)
    return () => clearTimeout(t)
  }, [profile?.id, profile?.must_change_password, begin])

  useEffect(() => {
    window.addEventListener(START_EVENT, begin)
    return () => window.removeEventListener(START_EVENT, begin)
  }, [begin])

  const finish = useCallback(() => {
    setSteps(null)
    try { if (profile?.id) localStorage.setItem(KEY(profile.id), "1") } catch { /* ignore */ }
  }, [profile?.id])

  const step = steps?.[i]

  // Follow the target (scroll, resize, page change).
  useLayoutEffect(() => {
    if (!step?.target) { setRect(null); return }
    const el = document.querySelector(step.target)
    if (!el) { setRect(null); return }
    const update = () => setRect(rectOf(el))
    update()
    window.addEventListener("resize", update)
    window.addEventListener("scroll", update, true)
    return () => { window.removeEventListener("resize", update); window.removeEventListener("scroll", update, true) }
  }, [step, pathname])

  useEffect(() => {
    if (!steps) return
    const onKey = (e) => {
      if (e.key === "ArrowRight" || e.key === "Enter") setI((n) => Math.min(n + 1, steps.length - 1))
      else if (e.key === "ArrowLeft") setI((n) => Math.max(n - 1, 0))
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [steps, finish])

  if (!steps || !step) return null

  const last = i === steps.length - 1
  const pad = 6
  const W = 340
  let card = { top: "50%", left: "50%", translate: "-50% -50%" } // not transform: the entry animation owns that
  if (rect) {
    const vw = window.innerWidth
    const vh = window.innerHeight
    const clampX = (x) => Math.max(12, Math.min(x, vw - W - 12))
    if (step.place === "right") card = { top: Math.max(12, Math.min(rect.top, vh - 260)), left: clampX(rect.left + rect.width + 16) }
    else if (step.place === "top") card = { top: Math.max(12, rect.top - 230), left: clampX(rect.left) }
    else card = { top: rect.top + rect.height + 16, left: clampX(rect.left + rect.width - W) }
  }

  return (
    <Overlay onClose={finish} label="Product tour" className="no-print z-[300]">
      {/* The dim layer is the spotlight's own shadow, so the control stays clickable-looking and bright. */}
      {rect ? (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed rounded-2xl ring-2 ring-primary transition-all duration-300"
          style={{ top: rect.top - pad, left: rect.left - pad, width: rect.width + pad * 2, height: rect.height + pad * 2, boxShadow: "0 0 0 9999px rgba(10, 14, 30, 0.55)" }}
        />
      ) : (
        <div aria-hidden="true" className="absolute inset-0 bg-black/55" />
      )}
      <div className="absolute inset-0" onClick={finish} aria-hidden="true" />

      <div
        key={step.id}
        className={cn("squircle fixed rounded-card bg-card p-5 shadow-overlay-lg animate-pop-in", rect ? "w-[340px]" : "w-[420px] max-w-[calc(100vw-24px)]")}
        style={card}
      >
        <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-primary">Step {i + 1} of {steps.length}</p>
        <h2 className="mt-1.5 text-[18px] font-semibold leading-6 text-foreground">{step.title}</h2>
        <p className="mt-2 text-[14px] leading-5 text-muted-foreground">{step.body}</p>

        <div className="mt-4 h-1 overflow-hidden rounded-full bg-background">
          <div className="h-full rounded-full bg-primary transition-[width] duration-300" style={{ width: `${((i + 1) / steps.length) * 100}%` }} />
        </div>

        <div className="mt-4 flex items-center justify-between gap-2">
          <Button variant="ghost" size="sm" onClick={finish}>{last ? "Close" : "Skip tour"}</Button>
          <div className="flex gap-2">
            {i > 0 && <Button variant="outline" size="sm" onClick={() => setI(i - 1)}>Back</Button>}
            {last ? (
              <Button size="sm" onClick={() => (finish(), navigate("/whats-new"))}>See what's new</Button>
            ) : (
              <Button size="sm" onClick={() => setI(i + 1)}>{i === 0 ? "Start the tour" : "Next"}</Button>
            )}
          </div>
        </div>
      </div>
    </Overlay>
  )
}
