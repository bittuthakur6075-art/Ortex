import { useEffect, useMemo, useRef, useState } from "react"
import { DEFAULT_LEAD_OWNER } from "../lib/leadOwner"
import { cleanPhoneInput } from "../lib/validateCustomer"
import { indianPhoneProblem } from "../lib/validateDocument"
import { personNameProblem } from "../lib/fieldRules"
import { Link, useNavigate, useSearchParams } from "react-router-dom"
import { toast } from "sonner"
import { ClipboardCheck, Inbox, Pipeline, Search, Plus, PhoneOutgoing, MessageCircle, MoreHorizontal, ImportFile, ExportFile, Mic, UserCheck, RefreshCw, Trash2 } from "../components/ui/Icons"
import { useCollection, useStoredChoice } from "../hooks/useCollection"
import { compareValues, dateValue } from "../lib/listSort"
import { useProfile } from "../hooks/useProfile"
import { repo } from "../data/store/repository"
import { ENQUIRY_STATUS, PRODUCT_CATEGORIES, newEnquiry } from "../data/domain/schema"
import { isAdmin } from "../lib/roles"
import { formatReceived } from "../lib/format"
import { downloadListWorkbook } from "../lib/excelExport"
import { cn } from "../lib/cn"
import { LEAD_GROUPS, dueLabel, rupees } from "../lib/salesWork"
import EnquiryImport from "../components/editors/EnquiryImport"
import { Button, Drawer, EmptyState, Field, Input, LinkButton, PageLoader, RowButton, Select, Badge } from "../components/ui/Ui"
import { CompanyChip, CompanyField } from "../components/ui/CompanyChip"
import { useCompany } from "../hooks/useCompany"
import { ListHeader, SmartViews, ListSearch, ToolButton, FilterChip, InlineSelect, Check, CursorBar, GroupRow, StatusDot, Initials, RowAction, PhoneCard, ActionMenu, Pager, useListKeys } from "../components/sales/ListParts"
import { prettyPhone } from "./voice-leads/helpers"
import { CHANNELS, channelMeta, STATUS_TONE, buildLead, leadTags } from "./leads/model"
import { linkQuotes } from "../lib/followUpThread"
import { useLeadActions, useStaffNames, telHref, waHref, mailHref, firstName, contactOf } from "./leads/actions"
import { callContact } from "../components/sales/ContactCard"
import LeadPreview from "./leads/LeadPreview"
import { friendlyError } from "../lib/friendlyError"
import { LoadFailed } from "../components/ui/LoadErrorBanner"

const COLS = 10

const GROUP_BY = [
  { value: "none", label: "None" },
  { value: "due", label: "Due" },
  { value: "status", label: "Status" },
]
const SORT_BY = [
  { value: "newest", label: "Newest" },
  { value: "oldest", label: "Oldest" },
  { value: "name", label: "Name A to Z" },
  { value: "status", label: "Status" },
  { value: "next", label: "Next step" },
  { value: "value", label: "Value" },
]
const STATUS_RANK = Object.fromEntries(ENQUIRY_STATUS.map((s, i) => [s.id, i]))

const monthKey = (t) => {
  const d = new Date(t)
  return `${d.getFullYear()}-${d.getMonth()}`
}

// Leads (Figma "V2 · Leads · List"): every enquiry, from the website, Anu's
// calls, WhatsApp and imports, in one table grouped by when the next
// step is due. A row click (or Enter) opens the lead's page; P opens the quick
// preview. The view, search, filters and page live in the URL, so Back from a
// lead returns to the same list.
// When a lead was won: the date its status changed. An imported row has none, so its
// own date; `updatedAt` last, since any edit at all moves it.
const wonAt = (e) => e.statusAt?.won || (e.imported ? e.createdAt : e.updatedAt) || e.createdAt

export default function Enquiries() {
  const { items, loading, error, reload } = useCollection("enquiries")
  const { items: products } = useCollection("products")
  const { items: quotations } = useCollection("quotations")
  const profile = useProfile()
  // An import goes into the company in view, its duplicates judged within it (0075).
  const { current: companyNow, on: companiesOn } = useCompany()
  const staff = useStaffNames(profile)
  const actions = useLeadActions({ products, staff, me: profile?.name || "" })
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()

  const view = params.get("view") || "open"
  const query = params.get("q") || ""
  const chParam = params.get("ch") || ""
  const channels = useMemo(() => chParam.split(",").filter(Boolean), [chParam])
  const owner = params.get("owner") || "" // "" | "me" | "none"
  const page = Math.max(1, Number(params.get("page")) || 1)
  // A change to what the list shows starts again at page 1 with nothing ticked.
  const setUrl = (changes) => {
    setParams(
      (p) => {
        const n = new URLSearchParams(p)
        for (const [k, v] of Object.entries(changes)) {
          if (v) n.set(k, v)
          else n.delete(k)
        }
        if (!("page" in changes)) n.delete("page")
        return n
      },
      { replace: true },
    )
    if (!("page" in changes)) setSelected(new Set())
  }
  const setView = (v) => setUrl({ view: v === "open" ? "" : v })
  const setChannels = (fn) => setUrl({ ch: fn(channels).join(",") })
  const setOwner = (fn) => setUrl({ owner: typeof fn === "function" ? fn(owner) : fn })
  const setPage = (p) => setUrl({ page: p > 1 ? String(p) : "" })
  const [groupBy, setGroupBy] = useState("none")
  const [sortBy, setSortBy] = useStoredChoice("leads", "newest", SORT_BY.map((o) => o.value))
  const [creating, setCreating] = useState(false)
  const [pageSize, setPageSize] = useState(() => {
    try {
      return Number(localStorage.getItem("ortex.leads.pageSize")) || 25
    } catch {
      return 25
    }
  })
  const [selected, setSelected] = useState(() => new Set())
  const [activeId, setActiveId] = useState(null)
  const [previewId, setPreviewId] = useState(null)
  const [menu, setMenu] = useState(null) // { id, anchor }
  const [filterMenu, setFilterMenu] = useState(null)
  const [importing, setImporting] = useState(false)
  const searchRef = useRef(null)

  // Due labels ("Overdue 5 hours") move with the clock, once a minute.
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60000)
    return () => clearInterval(t)
  }, [])
  const me = profile?.name || ""

  // Each lead's quotations (lib/followUpThread.js), for one next follow-up per customer.
  const links = useMemo(() => linkQuotes(items, quotations), [items, quotations])
  const leads = useMemo(() => items.map((e) => buildLead(e, { products, quotations, now, links })), [items, products, quotations, now, links])

  // ---- smart views ----
  const views = useMemo(() => {
    const open = leads.filter((l) => l.open)
    const due = open.filter((l) => l.group === "overdue" || l.group === "today")
    const quotes = open.filter((l) => l.flags.quote && l.e.status !== "quoted")
    const anu = open.filter((l) => l.channel === "anu")
    const support = open.filter((l) => l.flags.support)
    const thisMonth = monthKey(now)
    const received = leads.filter((l) => monthKey(l.e.createdAt) === thisMonth)
    const won = leads.filter((l) => l.e.status === "won" && monthKey(wonAt(l.e)) === thisMonth)
    const wonValue = won.reduce((s, l) => s + l.value, 0)
    const month = new Date(now).toLocaleDateString("en-IN", { month: "short" })
    const pct = received.length ? Math.round((won.length / received.length) * 100) : 0
    return [
      { key: "open", label: "All open", value: open.length, sub: `${compact(open.reduce((s, l) => s + l.value, 0))} pipeline`, match: (l) => l.open },
      { key: "today", label: "Needs you today", tone: "rose", alert: due.length > 0, value: due.length, sub: `${due.filter((l) => l.group === "overdue").length} overdue`, match: (l) => l.open && (l.group === "overdue" || l.group === "today") },
      { key: "quotes", label: "Quote requests", tone: "blue", value: quotes.length, sub: "not yet quoted", match: (l) => l.open && l.flags.quote && l.e.status !== "quoted" },
      { key: "anu", label: "Alisha calls", tone: "violet", value: anu.length, sub: `${anu.filter((l) => l.e.status === "new").length} to call back`, match: (l) => l.open && l.channel === "anu" },
      { key: "support", label: "Support", tone: "amber", value: support.length, sub: "route to accounts", match: (l) => l.open && l.flags.support },
      { key: "won", label: `Won · ${month}`, tone: "emerald", value: won.length, sub: `${compact(wonValue)} · ${pct}%`, match: (l) => l.e.status === "won" && monthKey(wonAt(l.e)) === thisMonth },
    ]
  }, [leads, now])

  const filtered = useMemo(() => {
    const match = views.find((v) => v.key === view)?.match || (() => true)
    const q = query.trim().toLowerCase()
    let rows = leads.filter(match)
    if (channels.length) rows = rows.filter((l) => channels.includes(l.channel))
    if (owner === "me") rows = rows.filter((l) => l.e.owner && l.e.owner === me)
    if (owner === "none") rows = rows.filter((l) => !l.e.owner)
    if (q) {
      rows = rows.filter((l) =>
        [l.e.reference, l.e.customer?.name, l.e.customer?.company, l.e.customer?.email, l.e.customer?.phone, l.e.productInterest, l.e.message, l.e.source, l.asked]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q)),
      )
    }
    const due = (l) => (l.step ? l.step.due : Infinity)
    // Ties always settle newest first, then by reference, so the order is stable.
    const newest = (a, b) =>
      compareValues(dateValue(a.e.createdAt), dateValue(b.e.createdAt), true) || compareValues(a.e.reference, b.e.reference, true)
    const nameOf = (l) => l.e.customer?.name || l.e.customer?.company || ""
    const sorters = {
      next: (a, b) => due(a) - due(b) || newest(a, b),
      newest,
      oldest: (a, b) => compareValues(dateValue(a.e.createdAt), dateValue(b.e.createdAt)) || compareValues(a.e.reference, b.e.reference),
      name: (a, b) => compareValues(nameOf(a), nameOf(b)) || newest(a, b),
      status: (a, b) => (STATUS_RANK[a.e.status || "new"] ?? 99) - (STATUS_RANK[b.e.status || "new"] ?? 99) || newest(a, b),
      value: (a, b) => b.value - a.value || newest(a, b),
    }
    return [...rows].sort(sorters[sortBy])
  }, [leads, views, view, query, channels, owner, me, sortBy])

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
  const shown = filtered.slice((Math.min(page, pageCount) - 1) * pageSize, Math.min(page, pageCount) * pageSize)

  const groups = useMemo(() => {
    if (groupBy === "none") return [{ key: "all", rows: shown }]
    if (groupBy === "status") {
      return ENQUIRY_STATUS.map((s) => ({ key: s.id, label: s.label, tone: STATUS_TONE[s.id], rows: shown.filter((l) => (l.e.status || "new") === s.id) })).filter((g) => g.rows.length)
    }
    return LEAD_GROUPS.map((g) => ({ ...g, rows: shown.filter((l) => l.group === g.key) })).filter((g) => g.rows.length)
  }, [shown, groupBy])

  const flat = useMemo(() => groups.flatMap((g) => g.rows), [groups])
  const byId = (id) => leads.find((l) => l.id === id) || null
  const preview = previewId ? byId(previewId) : null
  // The lead page walks this list's order with its "Next lead" arrow.
  const linkState = useMemo(() => ({ ids: filtered.map((l) => l.id) }), [filtered])
  const openLead = (id) => navigate(`/enquiries/${id}`, { state: linkState })

  // A link from elsewhere (the Dashboard, a notification) may name one lead.
  useEffect(() => {
    const id = params.get("lead")
    if (id && items.length) {
      setPreviewId(id)
      setActiveId(id)
      params.delete("lead")
      setParams(params, { replace: true })
    }
  }, [params, setParams, items.length])

  const move = (delta) => {
    if (!flat.length) return
    const i = flat.findIndex((l) => l.id === activeId)
    const next = flat[Math.max(0, Math.min(flat.length - 1, i < 0 ? 0 : i + delta))]
    setActiveId(next.id)
    if (previewId) setPreviewId(next.id)
    document.getElementById(`lead-${next.id}`)?.scrollIntoView({ block: "nearest" })
  }
  const active = activeId ? byId(activeId) : null

  useListKeys(
    {
      j: () => move(1),
      k: () => move(-1),
      Enter: () => active && openLead(active.id),
      c: () => active && callContact({ currentTarget: document.querySelector(`#lead-${active.id} [data-call] button`) }, contactOf(active.e)),
      w: () => active && waHref(active.e.customer?.phone) && window.open(waHref(active.e.customer.phone), "_blank", "noopener"),
      e: () => active?.e.customer?.email && (window.location.href = mailHref(active.e.customer.email)),
      q: () => active && !active.quote && actions.quote({ ...active.e, rfqItems: active.items }),
      r: () => active?.quote && actions.openQuote(active.quote),
      p: () => active && setPreviewId((id) => (id === active.id ? null : active.id)),
      "/": () => searchRef.current?.focus(),
    },
    [flat, activeId, previewId, active],
  )

  const toggle = (id, on) =>
    setSelected((s) => {
      const n = new Set(s)
      if (on) n.add(id)
      else n.delete(id)
      return n
    })
  const allOn = shown.length > 0 && shown.every((l) => selected.has(l.id))

  const picked = () => items.filter((e) => selected.has(e.id))
  const assignPicked = async (name) => {
    const rows = picked()
    try {
      await Promise.all(rows.map((e) => repo.update("enquiries", e.id, { owner: name })))
      toast.success(`${name ? `Assigned to ${firstName(name)}` : "Unassigned"} · ${rows.length} lead${rows.length === 1 ? "" : "s"}`)
      setSelected(new Set())
    } catch (err) {
      toast.error(friendlyError(err, "Could not update every lead"))
    }
  }
  // Won and lost leads are closed; "Mark contacted" leaves them alone.
  const markContacted = async () => {
    const rows = picked().filter((e) => !["won", "lost"].includes(e.status))
    if (!rows.length) return toast.message("Every selected lead is already won or lost")
    if (await actions.setStatus(rows[0], "contacted", rows)) setSelected(new Set())
  }

  const handleExport = () =>
    downloadListWorkbook({
      filename: `ortex-leads-${new Date().toISOString().slice(0, 10)}.xlsx`,
      title: "Leads and enquiries",
      summaryLine: `${filtered.filter((l) => l.open).length.toLocaleString("en-IN")} open  ·  ${filtered.filter((l) => l.open && !l.e.owner).length} unassigned`,
      columns: [
        { header: "Reference", value: (l) => l.e.reference, width: 18 },
        { header: "Received", value: (l) => l.e.createdAt, type: "datetime" },
        { header: "Name", value: (l) => l.e.customer?.name },
        { header: "Company", value: (l) => l.e.customer?.company },
        { header: "Phone", value: (l) => l.e.customer?.phone, width: 16 },
        { header: "Alternate mobile", value: (l) => l.e.altPhone, width: 16 },
        { header: "Email", value: (l) => l.e.customer?.email, width: 28 },
        { header: "City", value: (l) => l.e.customer?.city, width: 16 },
        { header: "Source", value: (l) => l.e.source, width: 22 },
        { header: "Interest", value: (l) => l.e.productInterest, width: 28 },
        { header: "Quantity", value: (l) => l.e.quantity, type: "int" },
        { header: "Rate", value: (l) => l.e.rate, type: "money" },
        { header: "Status", value: (l) => l.e.status, tone: true, width: 12 },
        { header: "Owner", value: (l) => l.e.owner },
        { header: "Next step", value: (l) => l.step?.label, width: 24 },
        { header: "Message", value: (l) => l.e.message, width: 48, wrap: true },
      ],
      rows: filtered,
    })

  const open = leads.filter((l) => l.open)
  const overdueCount = open.filter((l) => l.group === "overdue").length
  const unassigned = open.filter((l) => !l.e.owner).length
  const summary = [`${open.length.toLocaleString("en-IN")} open`, `${compact(open.reduce((s, l) => s + l.value, 0))} in play`, overdueCount && `${overdueCount} overdue`, unassigned && `${unassigned} unassigned`].filter(Boolean).join(" · ")
  const filterCount = channels.length + (owner ? 1 : 0)

  const filterSections = [
    {
      title: "Channel",
      items: CHANNELS.map((c) => ({
        icon: c.icon,
        label: c.label,
        checked: channels.includes(c.key),
        keepOpen: true,
        onSelect: () => setChannels((cs) => (cs.includes(c.key) ? cs.filter((k) => k !== c.key) : [...cs, c.key])),
      })),
    },
    {
      title: "Owner",
      items: [
        { icon: UserCheck, label: "Me", checked: owner === "me", keepOpen: true, onSelect: () => setOwner((o) => (o === "me" ? "" : "me")) },
        { icon: UserCheck, label: "Unassigned", checked: owner === "none", keepOpen: true, onSelect: () => setOwner((o) => (o === "none" ? "" : "none")) },
      ],
    },
  ]

  if (error && !items.length) return <LoadFailed error={error} onRetry={reload} noun="Leads" />

  return (
    <div className="space-y-4 pb-8">
      <ListHeader title="Leads" summary={summary}>
        {/* Other ways to look at the leads, as one group so the primary action stands alone */}
        <nav aria-label="Lead views" className="squircle flex items-center gap-0.5 rounded-btn-md border border-input bg-card p-[3px]">
          <Button variant="ghost" size="sm" className="text-secondary-foreground hover:text-primary" onClick={() => setParams({ tab: "followups" })} title="Everyone to call back today: leads, quotes, payments and quiet customers">
            <ClipboardCheck className="h-4 w-4 text-primary" /> Follow-ups
          </Button>
          <Button variant="ghost" size="sm" className="text-secondary-foreground hover:text-primary" onClick={() => setParams({ tab: "pipeline" })} title="See the leads as a board, one column per status">
            <Pipeline className="h-4 w-4 text-primary" /> Pipeline
          </Button>
          <Button variant="ghost" size="sm" className="text-secondary-foreground hover:text-primary" onClick={() => setParams({ tab: "voice" })} title="Alisha's calls, with recordings">
            <Mic className="h-4 w-4 text-primary" /> Voice calls
          </Button>
        </nav>
        <div className="flex items-center gap-2">
        <Button variant="outline" icon onClick={() => (companiesOn && companyNow === "all" ? toast.error("Choose one company in the header to import into") : setImporting(true))} aria-label="Import leads" title="Import enquiries from an Excel sheet">
          <ImportFile className="h-5 w-5" />
        </Button>
        <Button variant="outline" icon onClick={handleExport} disabled={!filtered.length} aria-label="Export leads" title="Download the leads in this view as an Excel file">
          <ExportFile className="h-5 w-5" />
        </Button>
        </div>
        <Button onClick={() => setCreating(true)}>
          <Plus className="h-4 w-4" /> New lead
        </Button>
      </ListHeader>

      <SmartViews views={views} value={view} onChange={setView} />

      <div id="leads-table" className="squircle scroll-mt-4 overflow-hidden rounded-card bg-card">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
          <ListSearch inputRef={searchRef} value={query} onChange={(e) => setUrl({ q: e.target.value })} placeholder="Search leads" aria-label="Search leads" />
          <ToolButton count={filterCount} onClick={(e) => setFilterMenu(e.currentTarget)}>
            Filters
          </ToolButton>
          {channels.length > 0 && <FilterChip onClear={() => setChannels(() => [])}>Channel: {channels.map((k) => channelMeta(k).label).join(", ")}</FilterChip>}
          {owner && <FilterChip onClear={() => setOwner("")}>Owner: {owner === "me" ? "Me" : "Unassigned"}</FilterChip>}
          <div className="ml-auto flex items-center gap-2">
            <InlineSelect label="Group" value={groupBy} onChange={setGroupBy} options={GROUP_BY} />
            <InlineSelect label="Sort" value={sortBy} onChange={(v) => (setSortBy(v), setPage(1))} options={SORT_BY} />
          </div>
        </div>

        {loading ? (
          <PageLoader />
        ) : items.length === 0 ? (
          <EmptyState icon={Inbox} title="No leads yet" description="Website enquiries, Alisha's calls and imported sheets appear here." />
        ) : filtered.length === 0 ? (
          <EmptyState icon={Search} title="No matches" description="Try another view, or clear the filters." />
        ) : (
          <>
          <div className="sm:hidden">
            {shown.map((l) => <LeadCard key={l.id} l={l} now={now} checked={selected.has(l.id)} onOpen={() => openLead(l.id)} onMenu={(anchor) => (setActiveId(l.id), setMenu({ id: l.id, anchor }))} />)}
          </div>
          <div className="relative hidden overflow-x-auto sm:block">
            <table className="stick-actions w-full table-fixed text-left">
              <colgroup>
                <col className="w-[40px]" />
                <col className="w-[165px]" />
                <col className="w-[130px] max-[1240px]:hidden" />
                <col className="w-[137px]" />
                <col className="w-[112px] max-[1240px]:hidden" />
                <col className="w-[104px]" />
                <col className="w-[124px]" />
                <col className="w-[76px] max-[1400px]:hidden" />
                <col className="w-[113px] max-[1400px]:hidden" />
                <col className="w-[150px]" />
              </colgroup>
              <thead className="v2-head">
                <tr>
                  <th>
                    <Check checked={allOn} label="Select all" onChange={(on) => setSelected(on ? new Set(shown.map((l) => l.id)) : new Set())} />
                  </th>
                  <th>Lead</th>
                  <th className="max-[1240px]:hidden">Phone · Location</th>
                  <th>Product · Qty</th>
                  <th className="text-right max-[1240px]:hidden">Value</th>
                  <th>Status</th>
                  <th>Next step</th>
                  <th className="max-[1400px]:hidden">Owner</th>
                  <th className="max-[1400px]:hidden">Received</th>
                  <th className="text-right">Quick actions</th>
                </tr>
              </thead>
              <tbody className="v2-body">
                {groups.map((g) => (
                  <GroupBlock key={g.key} g={g} showHeader={groupBy !== "none"}>
                    {g.rows.map((l) => (
                      <LeadRow
                        key={l.id}
                        l={l}
                        now={now}
                        checked={selected.has(l.id)}
                        onCheck={(on) => toggle(l.id, on)}
                        active={activeId === l.id || previewId === l.id}
                        menuOpen={menu?.id === l.id}
                        linkState={linkState}
                        onOpen={() => openLead(l.id)}
                        onAssign={(anchor) => actions.pickOwner(l.e, anchor)}
                        onMenu={(anchor) => (setActiveId(l.id), setMenu({ id: l.id, anchor }))}
                      />
                    ))}
                  </GroupBlock>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}

        {selected.size > 0 ? (
          <div className="flex flex-wrap items-center gap-2 border-t border-border px-4 py-2.5 text-xs">
            <span className="font-semibold text-foreground">{selected.size} selected</span>
            {me && <Button variant="outline" size="sm" onClick={() => assignPicked(me)}>Assign to me</Button>}
            <Button variant="outline" size="sm" onClick={(ev) => actions.pickOwner(null, ev.currentTarget, assignPicked)}>
              <UserCheck className="h-3.5 w-3.5" /> Assign to…
            </Button>
            <Button variant="outline" size="sm" onClick={markContacted}>Mark contacted</Button>
            <Button variant="outline" size="sm" onClick={(ev) => { const rows = picked(); if (rows.length) actions.pickStatus(rows[0], ev.currentTarget, rows) }}>
              <RefreshCw className="h-3.5 w-3.5" /> Change status
            </Button>
            {isAdmin(profile) && (
              <Button variant="dangerGhost" size="sm" onClick={() => actions.confirmDelete(picked(), () => setSelected(new Set()))}>
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </Button>
            )}
            <Button variant="ghost" size="sm" className="ml-auto" onClick={() => setSelected(new Set())}>
              Clear
            </Button>
          </div>
        ) : (
          filtered.length > 0 && (
            <Pager
              page={Math.min(page, pageCount)}
              pageSize={pageSize}
              total={filtered.length}
              noun={filtered.length === 1 ? "lead" : "leads"}
              onPage={(p) => (setPage(p), document.getElementById("leads-table")?.scrollIntoView({ block: "start", behavior: "smooth" }))}
              onPageSize={(n) => {
                setPageSize(n)
                setPage(1)
                try {
                  localStorage.setItem("ortex.leads.pageSize", String(n))
                } catch {
                  /* private window: the choice lasts this visit */
                }
              }}
              shortcuts={[["J / K", "Move down / up"], ["Enter", "Open the lead"], ["P", "Quick preview"], ["C", "Call"], ["W", "WhatsApp"], ["E", "Email"], ["Q", "Create quotation"], ["R", "Resend quotation"], ["/", "Search"]]}
            />
          )
        )}
      </div>

      <ActionMenu
        open={!!menu}
        anchor={menu?.anchor}
        onClose={() => setMenu(null)}
        sections={menu ? actions.menu(byId(menu.id), menu.anchor) : []}
      />
      <ActionMenu open={!!filterMenu} anchor={filterMenu} onClose={() => setFilterMenu(null)} sections={filterSections} width={220} />
      {actions.element}

      <LeadPreview
        lead={preview}
        now={now}
        products={products}
        quotations={quotations}
        staff={staff}
        actions={actions}
        linkState={linkState}
        position={preview ? `${flat.findIndex((l) => l.id === preview.id) + 1} of ${flat.length}` : ""}
        onMove={move}
        onClose={() => setPreviewId(null)}
      />
      <EnquiryImport open={importing} onClose={() => setImporting(false)} existing={items} staff={staff} me={me} />
      <NewLeadDrawer open={creating} onClose={() => setCreating(false)} onCreated={(id) => navigate(`/enquiries/${id}`)} />
    </div>
  )
}

// "New lead": a phone enquiry typed in by hand. Nothing is written until Save,
// so an abandoned form never leaves an empty lead behind.
function NewLeadDrawer({ open, onClose, onCreated }) {
  const { defaultCompany } = useCompany()
  // The company (0075): the one in view; chosen here in All mode.
  const blank = { name: "", phone: "", productInterest: "", companyId: defaultCompany }
  const [form, setForm] = useState(blank)
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)
  const [touched, setTouched] = useState({})
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))
  const dirty = [form.name, form.phone, form.productInterest].some((v) => v.trim())
  const close = () => (setForm(blank), setTouched({}), onClose())
  // The same rules as a customer: a real mobile (or a landline with its STD code)
  // and a name that is not a keyboard mash. Shown beside the field once it has
  // been left, and for everything on Add.
  const problems = {
    name: personNameProblem(form.name),
    phone: indianPhoneProblem(form.phone) || (!form.name.trim() && !form.phone.trim() ? "Enter a name or a phone number" : null),
  }
  const shown = (k) => (touched[k] ? problems[k] : null)
  const touch = (k) => setTouched((t) => ({ ...t, [k]: true }))
  // The company in view when it opens, not the one from when the page was opened.
  useEffect(() => {
    if (open) setForm((f) => ({ ...f, companyId: defaultCompany }))
  }, [open, defaultCompany])

  const save = async () => {
    if (savingRef.current) return
    const name = form.name.trim()
    const phone = form.phone.trim()
    if (problems.name || problems.phone) {
      setTouched({ name: true, phone: true })
      return
    }
    savingRef.current = true
    setSaving(true)
    try {
      const base = newEnquiry()
      const row = await repo.create("enquiries", newEnquiry({ ...(form.companyId ? { companyId: form.companyId } : {}), source: "Phone", owner: DEFAULT_LEAD_OWNER, productInterest: form.productInterest, customer: { ...base.customer, name, phone } }))
      toast.success("Lead added")
      close()
      onCreated(row.id)
    } catch (err) {
      toast.error(friendlyError(err, "Could not add the lead"))
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  return (
    <Drawer
      open={open}
      onClose={close}
      dirty={dirty}
      title="New lead"
      subtitle="A phone enquiry. Add the rest on the lead's page."
      footer={
        <div className="flex justify-end gap-2.5">
          <Button variant="outline" onClick={close}>Cancel</Button>
          <Button onClick={save} disabled={saving}>{saving ? "Adding…" : "Add lead"}</Button>
        </div>
      }
    >
      <form className="space-y-4" onSubmit={(ev) => (ev.preventDefault(), save())}>
        <CompanyField value={form.companyId} onChange={(id) => set("companyId", id)} />
        <Field label="Name" error={shown("name")}>
          <Input autoFocus value={form.name} maxLength={100} onChange={(ev) => set("name", ev.target.value)} onBlur={() => touch("name")} placeholder="Who called" />
        </Field>
        <Field label="Phone" error={shown("phone")}>
          <Input type="tel" inputMode="tel" value={form.phone} onChange={(ev) => set("phone", cleanPhoneInput(ev.target.value))} onBlur={() => touch("phone")} placeholder="10-digit mobile" />
        </Field>
        <Field label="Product">
          <Select value={form.productInterest} onChange={(ev) => set("productInterest", ev.target.value)}>
            <option value="">Not known yet</option>
            {PRODUCT_CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </Select>
        </Field>
        <button type="submit" hidden />
      </form>
    </Drawer>
  )
}

function GroupBlock({ g, showHeader, children }) {
  return (
    <>
      {showHeader && <GroupRow tone={g.tone} label={g.label} count={g.rows.length} hint={g.hint} colSpan={COLS} />}
      {children}
    </>
  )
}

function LeadRow({ l, now, checked, onCheck, active, menuOpen, linkState, onOpen, onAssign, onMenu }) {
  const e = l.e
  const c = e.customer || {}
  const ch = channelMeta(l.channel)
  const tags = leadTags(l)
  const status = ENQUIRY_STATUS.find((s) => s.id === (e.status || "new"))
  const received = new Date(e.createdAt || e.submittedAt || now)
  const days = Math.floor((now - received) / 86400000)
  const when = formatReceived(e.createdAt || e.submittedAt)
  return (
    <tr id={`lead-${l.id}`} className="v2-row" data-selected={checked} aria-current={active || undefined} onClick={onOpen}>
      <td className="relative" onClick={(ev) => ev.stopPropagation()}>
        <CursorBar on={active} />
        <Check checked={checked} onChange={onCheck} label={`Select ${c.name || "lead"}`} />
      </td>
      <td>
        <div className="flex min-w-0 items-center gap-2.5">
          <Initials name={l.name} badge={<ch.icon className="h-[11px] w-[11px] text-muted-foreground" />} />
          <div className="min-w-0">
            <div className="flex items-center gap-[5px]">
              <Link to={`/enquiries/${l.id}`} state={linkState} onClick={(ev) => ev.stopPropagation()} className={cn("truncate font-semibold hover:underline", l.name ? "text-foreground" : "text-muted-foreground")}>
                {l.name || "Unnamed caller"}
              </Link>
              {e.starred && <span className="flex-none text-xs text-warning" aria-label="Starred">★</span>}
              <CompanyChip companyId={e.companyId} className="flex-none" />
            </div>
            <div className="truncate text-xs text-muted-foreground">{[e.reference, c.company || ch.label].filter(Boolean).join(" · ")}</div>
          </div>
        </div>
      </td>
      <td className="max-[1240px]:hidden">
        <div className="whitespace-nowrap font-medium text-foreground tabular">
          {c.phone ? (
            <LinkButton tone="inherit" strong onClick={(ev) => callContact(ev, contactOf(e))} className="tabular hover:text-primary">{prettyPhone(c.phone)}</LinkButton>
          ) : (
            <span className="font-normal text-subtle-foreground">No phone</span>
          )}
        </div>
        <div className="mt-px truncate text-xs text-muted-foreground">{l.location || "Location not given"}</div>
      </td>
      <td>
        <div className="line-clamp-2 font-medium text-foreground" title={l.asked}>{l.asked}</div>
        <div className="mt-px flex min-w-0 items-center gap-1.5">
          <span className="truncate text-xs text-muted-foreground">{l.askedSub}</span>
          {tags.slice(0, 1).map((t) => (
            <Badge key={t.label} tone={t.tone}>{t.label}</Badge>
          ))}
        </div>
      </td>
      <td className="text-right max-[1240px]:hidden">
        {l.value > 0 ? (
          <>
            <div className="font-semibold text-foreground tabular">{rupees(l.value)}</div>
            <div className="mt-[3px] whitespace-nowrap text-[12px] text-muted-foreground">{l.valueNote}</div>
          </>
        ) : (
          <span className="text-muted-foreground">-</span>
        )}
      </td>
      <td>
        <StatusDot tone={STATUS_TONE[e.status || "new"]}>{status?.label || e.status}</StatusDot>
        {/* Narrower than 1400px the Owner and Received columns are folded in here. */}
        <div className="mt-px truncate pl-[14px] text-xs text-muted-foreground max-[1240px]:pl-0 min-[1400px]:hidden" title={`Received ${received.toLocaleString("en-IN")}`}>{when.date}</div>
        <div className="truncate pl-[14px] text-xs text-muted-foreground max-[1240px]:pl-0 min-[1400px]:hidden">{e.owner ? firstName(e.owner) : "No owner"}</div>
      </td>
      <td>
        {l.step ? (
          <>
            <div className="line-clamp-2 font-medium text-foreground">{l.step.label}</div>
            <div className={cn("mt-px truncate text-xs", l.step.overdue ? "font-semibold text-destructive-text" : l.step.today ? "font-semibold text-warning-text" : "text-muted-foreground")}>
              {dueLabel(l.step.due, now)}
            </div>
          </>
        ) : (
          <span className="text-xs text-muted-foreground">{e.status === "lost" && e.lostReason ? `Lost: ${e.lostReason}` : "Closed"}</span>
        )}
      </td>
      <td className="max-[1400px]:hidden" onClick={(ev) => ev.stopPropagation()}>
        {e.owner ? (
          <RowButton onClick={(ev) => onAssign(ev.currentTarget)} title={`Owner: ${e.owner}`} className="flex w-auto items-center gap-1.5">
            <Initials name={e.owner} size={22} />
            <span className="truncate text-xs font-medium text-muted-foreground">{firstName(e.owner)}</span>
          </RowButton>
        ) : (
          <LinkButton size="sm" onClick={(ev) => onAssign(ev.currentTarget)}>
            + Assign
          </LinkButton>
        )}
      </td>
      <td className="whitespace-nowrap text-muted-foreground max-[1400px]:hidden">
        <div className="font-medium text-foreground tabular" title={received.toLocaleString("en-IN")}>{when.date}</div>
        <div className="mt-px text-xs text-muted-foreground tabular">{[when.time, days < 1 ? "today" : days === 1 ? "yesterday" : days < 7 ? `${days}d ago` : ""].filter(Boolean).join(" · ")}</div>
      </td>
      <td onClick={(ev) => ev.stopPropagation()}>
        <div className="flex items-center justify-end gap-1">
          <span data-call className="contents">
            <RowAction icon={PhoneOutgoing} label="Call (C)" tone="blue" onClick={(ev) => callContact(ev, contactOf(e))} disabled={!telHref(c.phone)} />
          </span>
          <RowAction icon={MessageCircle} label="WhatsApp (W)" tone="green" href={waHref(c.phone)} external disabled={!waHref(c.phone)} />
          <RowAction icon={MoreHorizontal} label="More actions" active={menuOpen} onClick={(ev) => onMenu(ev.currentTarget)} />
        </div>
      </td>
    </tr>
  )
}

function LeadCard({ l, now, checked, onOpen, onMenu }) {
  const e = l.e
  const c = e.customer || {}
  const ch = channelMeta(l.channel)
  const status = ENQUIRY_STATUS.find((s) => s.id === (e.status || "new"))
  return (
    <PhoneCard
      checked={checked}
      onOpen={onOpen}
      avatar={<Initials name={l.name} badge={<ch.icon className="h-[11px] w-[11px] text-muted-foreground" />} />}
      title={l.name || "Unnamed caller"}
      sub={[l.asked, c.company || ch.label].filter(Boolean).join(" · ")}
      amount={l.value > 0 ? rupees(l.value) : null}
      amountSub={l.value > 0 ? l.valueNote : null}
      status={<StatusDot tone={STATUS_TONE[e.status || "new"]}>{status?.label || e.status}</StatusDot>}
      next={l.step ? `${l.step.label} · ${dueLabel(l.step.due, now)}` : e.status === "lost" && e.lostReason ? `Lost: ${e.lostReason}` : "Closed"}
      actions={
        <>
          <span data-call className="contents"><RowAction icon={PhoneOutgoing} label="Call" tone="blue" onClick={(ev) => callContact(ev, contactOf(e))} disabled={!telHref(c.phone)} /></span>
          <RowAction icon={MessageCircle} label="WhatsApp" tone="green" href={waHref(c.phone)} external disabled={!waHref(c.phone)} />
          <RowAction icon={MoreHorizontal} label="More actions" onClick={(ev) => onMenu(ev.currentTarget)} />
        </>
      }
    />
  )
}

function compact(v) {
  const n = Number(v) || 0
  if (n >= 1e7) return `₹${+(n / 1e7).toFixed(1)}Cr`
  if (n >= 1e5) return `₹${+(n / 1e5).toFixed(1)}L`
  if (n >= 1e3) return `₹${+(n / 1e3).toFixed(1)}K`
  return `₹${Math.round(n)}`
}

