import { useState, useEffect, useMemo, useCallback } from "react"
import { useNavigate } from "react-router-dom"
import { Bell, CheckCircle2, Eye, Settings, Inbox } from "../ui/Icons"
import { Pills } from "../sales/CrmParts"
import { Avatar, Button, Drawer, Badge, RoundButton } from "../ui/Ui"
import { useCollections } from "../../hooks/useCollection"
import { useProfile } from "../../hooks/useProfile"
import { relativeTime, formatCurrency } from "../../lib/format"
import { accessFor, buildFeed } from "../../lib/notifications"
import { cn } from "../../lib/cn"
import { canAccess } from "../../data/domain/modules"

// The feed itself is built by lib/notifications.js (pure, tested). Read /
// archived flags live in localStorage keyed by notification id, so the drawer
// stays useful without a server-side inbox. Ids are deterministic (built from
// the record id + signal kind) so the flags survive reloads.
const STORE_KEY = "ortex.admin.notifications"

function loadFlags() {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY) || "{}")
  } catch {
    return {}
  }
}

function saveFlags(flags) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(flags))
  } catch {
    /* private mode / quota, flags are a convenience only */
  }
}

// ---- Row pieces -------------------------------------------------------------

function AmountCard({ amount }) {
  return (
    <div className="mt-2.5 flex items-center justify-between gap-3 rounded-xl squircle bg-background px-3.5 py-3">
      <div className="min-w-0">
        <p className="text-[12px] font-medium uppercase tracking-wide text-muted-foreground">{amount.label}</p>
        <p className="mt-0.5 text-[16px] font-semibold text-foreground">{formatCurrency(amount.value || 0)}</p>
      </div>
      {amount.sub && <span className="text-[12px] text-muted-foreground">{amount.sub}</span>}
    </div>
  )
}

function ActionButton({ primary, children, ...props }) {
  return (
    <Button
      type="button"
      size="sm"
      variant={primary ? "primary" : "outline"}
      className="transition-[background-color,opacity,transform] active:scale-[0.97]"
      {...props}
    >
      {children}
    </Button>
  )
}

const TONE_BAR = { primary: "bg-primary", amber: "bg-warning", rose: "bg-destructive", emerald: "bg-success", slate: "bg-border-strong" }

function NotificationRow({ item, read, archived, onOpen, onToggleRead, onArchive }) {
  const fresh = !read && !archived
  return (
    <li className={cn("group relative flex gap-3 border-t border-list-line px-5 py-4 transition-colors first:border-t-0 hover:bg-list-head", fresh && "bg-primary/[0.04]")}>
      <span aria-hidden="true" className={cn("absolute inset-y-3 left-0 w-[3px] rounded-r-full", fresh ? TONE_BAR[item.tone] || "bg-primary" : "bg-transparent")} />
      <Avatar name={item.avatar} className="mt-0.5 h-10 w-10 flex-none" />
      <div className="min-w-0 flex-1">
        <button type="button" onClick={() => onOpen(item)} className="block w-full text-left">
          <p className={cn("text-[14px] leading-5 text-foreground [&_b]:font-semibold", fresh && "font-medium")}>
            {item.title.map((part, i) => (typeof part === "string" ? <span key={i}>{part}</span> : <b key={i}>{part.b}</b>))}
          </p>
        </button>
        <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[12px] text-muted-foreground">
          <span>{relativeTime(item.when)}</span>
          <span aria-hidden="true">·</span>
          <span>{item.module}</span>
          {item.urgent && <span className="rounded-full bg-destructive/10 px-2 py-0.5 font-semibold text-destructive-text">Needs attention</span>}
        </p>

        {item.detail && (
          <p className={cn("mt-2 text-[14px] leading-5", item.tone === "rose" ? "text-destructive-text" : "text-muted-foreground")}>{item.detail}</p>
        )}
        {item.quote && (
          <blockquote className="mt-2.5 line-clamp-3 rounded-xl squircle bg-background px-3.5 py-3 text-[14px] leading-5 text-foreground/80">
            {item.quote}
          </blockquote>
        )}
        {item.amount && <AmountCard amount={item.amount} />}
        {item.tags?.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {item.tags.map((t) => {
              const tag = typeof t === "string" ? { label: t, tone: "slate" } : t
              return <Badge key={tag.label} tone={tag.tone}>{tag.label}</Badge>
            })}
          </div>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <ActionButton primary onClick={() => onOpen(item)}>{item.primary.label}</ActionButton>
          <ActionButton onClick={() => onArchive(item.id, !archived)}>{archived ? "Restore" : "Archive"}</ActionButton>
        </div>
      </div>

      {!archived && (
        <RoundButton
          tone={read ? "neutral" : "primary"}
          size="sm"
          onClick={() => onToggleRead(item.id)}
          aria-label={read ? "Mark as unread" : "Mark as read"}
          className="flex-none self-start opacity-0 transition-opacity focus-visible:opacity-100 group-hover:opacity-100"
        >
          {read ? <Eye variant="Bold" className="h-4 w-4" /> : <CheckCircle2 variant="Bold" className="h-4 w-4" />}
        </RoundButton>
      )}
    </li>
  )
}

/** Today, Yesterday, Earlier: what just happened first. */
function dayGroups(items) {
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  const t0 = start.getTime()
  const groups = [["Today", []], ["Yesterday", []], ["Earlier", []]]
  for (const n of items) {
    const w = new Date(n.when).getTime()
    groups[w >= t0 ? 0 : w >= t0 - 86400000 ? 1 : 2][1].push(n)
  }
  return groups.filter(([, rows]) => rows.length)
}

// ---- Bell + drawer ----------------------------------------------------------

// Top-nav notifications: a bell that opens a right-side drawer (Minimal-style
// inbox) driven by real signals, new and cold enquiries, Anu calls and
// complaints, due/overdue follow-ups, expiring quotations, overdue invoices and
// recent payments.
const BELL_TABLES = ["enquiries", "leads", "quotations", "invoices", "payments"]
const NO_TABLES = []
export function NotificationsDrawer() {
  // The bell reads five whole tables just for its badge, so it waits until the
  // page in front has drawn (and reuses whatever that page already loaded).
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setReady(true), 2500)
    return () => clearTimeout(t)
  }, [])
  const { data } = useCollections(ready ? BELL_TABLES : NO_TABLES)
  const profile = useProfile()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState("all")
  const [flags, setFlags] = useState(loadFlags)

  useEffect(() => saveFlags(flags), [flags])

  const feed = useMemo(() => buildFeed(data, { access: accessFor(profile) }), [data, profile])
  const isRead = (id) => Boolean(flags[id]?.read)
  const isArchived = (id) => Boolean(flags[id]?.archived)

  const active = feed.filter((n) => !isArchived(n.id))
  const unread = active.filter((n) => !isRead(n.id))
  const archived = feed.filter((n) => isArchived(n.id))
  const visible = tab === "unread" ? unread : tab === "archived" ? archived : active

  const update = useCallback((id, patch) => {
    setFlags((f) => ({ ...f, [id]: { ...(f[id] || {}), ...patch } }))
  }, [])

  const toggleRead = (id) => update(id, { read: !isRead(id) })
  const archive = (id, on) => update(id, { archived: on, read: true })
  const markAllRead = () => {
    setFlags((f) => {
      const next = { ...f }
      for (const n of active) next[n.id] = { ...(next[n.id] || {}), read: true }
      return next
    })
  }
  const go = (to, state) => {
    setOpen(false)
    navigate(to, state ? { state } : undefined)
  }
  const openItem = (item) => {
    update(item.id, { read: true })
    go(item.primary.to, item.primary.state)
  }

  const count = unread.length
  // Both links lead to pages not everyone may open: show each only to those who can.
  const canSettings = canAccess(profile, "settings")
  const canActivity = canAccess(profile, "insights")

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        aria-label={`Notifications${count ? ` (${count} unread)` : ""}`}
        aria-expanded={open}
        className="relative grid h-11 w-11 place-items-center rounded-full bg-background text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary [&>svg]:block"
      >
        <Bell variant="Bulk" className="h-5 w-5" />
        {count > 0 && (
          <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-destructive px-1 text-[12px] font-bold leading-none text-destructive-foreground">
            {count}
          </span>
        )}
      </button>

      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        width="max-w-md"
        bodyClassName="p-0"
        title={
          <div className="flex items-center gap-1">
            <h2 className="mr-2 text-[20px] font-semibold text-foreground">Notifications</h2>
            <RoundButton tone="primary" size="sm" onClick={markAllRead} disabled={count === 0} aria-label="Mark all as read">
              <CheckCircle2 variant="Bold" className="h-4 w-4" />
            </RoundButton>
            {canSettings && (
              <RoundButton tone="neutral" size="sm" onClick={() => go("/control?section=notifications")} aria-label="Notification settings">
                <Settings variant="Bold" className="h-4 w-4" />
              </RoundButton>
            )}
          </div>
        }
        footer={
          canActivity && <Button
            type="button"
            variant="ghost"
            size="md"
            onClick={() => go("/insights?tab=events")}
            className="w-full"
          >
            View all activity
          </Button>
        }
      >
        {/* Full-bleed rows: the drawer body is unpadded (bodyClassName="p-0") so
            the tab strip can stick flush to the top of the scroll area. */}
        <div>
          <div className="sticky top-0 z-10 bg-card px-5 pb-3 pt-1">
            <Pills
              value={tab}
              onChange={setTab}
              items={[
                { key: "all", label: "All", count: active.length },
                { key: "unread", label: "Unread", count: unread.length },
                { key: "archived", label: "Archived", count: archived.length },
              ]}
              className="[&_button]:bg-background [&_button[aria-selected=true]]:bg-primary"
            />
          </div>

          {visible.length === 0 ? (
            <div className="flex flex-col items-center px-5 py-16 text-center">
              <span className="grid h-12 w-12 place-items-center rounded-full bg-subtle text-muted-foreground">
                <Inbox className="h-6 w-6" />
              </span>
              <p className="mt-3 text-sm font-semibold text-foreground">
                {tab === "archived" ? "Nothing archived" : tab === "unread" ? "No unread notifications" : "You're all caught up"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {tab === "archived"
                  ? "Archived notifications will show up here."
                  : "New enquiries, Alisha calls, follow-ups, expiring quotes and invoice reminders land here."}
              </p>
            </div>
          ) : (
            <div>
              {dayGroups(visible).map(([label, rows]) => (
                <section key={label}>
                  <h3 className="bg-list-head px-5 py-2 text-[12px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">{label}</h3>
                  <ul>
                    {rows.map((n) => (
                      <NotificationRow key={n.id} item={n} read={isRead(n.id)} archived={tab === "archived"} onOpen={openItem} onToggleRead={toggleRead} onArchive={archive} />
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </div>
      </Drawer>
    </>
  )
}
