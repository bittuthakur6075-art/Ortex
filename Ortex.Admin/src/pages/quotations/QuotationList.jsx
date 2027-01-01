import { useEffect, useMemo, useRef, useState } from "react"
import { useNavigate } from "react-router-dom"
import { toast } from "sonner"
import { FileText, Search, Plus, MessageCircle, MoreHorizontal, Send, Eye, Mail, Download, ExportFile, RefreshCw, ClipboardCheck, CheckCircle2, FileCheck2, Copy, AlertTriangle, Calendar, Inbox, Clock } from "../../components/ui/Icons"
import { QUOTATION_STATUS, LOST_REASONS } from "../../data/domain/schema"
import { formatReceived } from "../../lib/format"
import { downloadListWorkbook } from "../../lib/excelExport"
import { cn } from "../../lib/cn"
import { compareValues, dateValue } from "../../lib/listSort"
import { useStoredChoice } from "../../hooks/useCollection"
import { QUOTE_GROUPS, QUOTE_TONE, rupees } from "../../lib/salesWork"
import { Button, Chip, EmptyState, Modal, PageLoader, Badge } from "../../components/ui/Ui"
import { CompanyChip } from "../../components/ui/CompanyChip"
import { ListHeader, ListSearch, ToolButton, InlineSelect, Check, CursorBar, GroupRow, StatusDot, Initials, RowAction, PhoneCard, ActionMenu, Pager, useListKeys } from "../../components/sales/ListParts"
import { DealDots, Pills, StatStrip } from "../../components/sales/CrmParts"
import LogFollowUp from "../../components/sales/LogFollowUp"
import { useProfile } from "../../hooks/useProfile"
import { buildQuoteRow } from "./model"
import { followUpThread, linkQuotes } from "../../lib/followUpThread"
import { downloadPdf, duplicateDraft, extendValidity, sendQuotation, saveQuoteFollowUp, setQuoteStatus, startWhatsAppShare } from "./actions"
import { useConvertConfirm } from "./ConvertDialog"
import RecordLink from "../../components/ui/RecordLink"

const COLS = 9
const DAY = 86400000

const AMOUNT = [
  { value: "any", label: "any", test: () => true },
  { value: "s", label: "under ₹50K", test: (v) => v < 50000 },
  { value: "m", label: "₹50K to ₹2L", test: (v) => v >= 50000 && v <= 200000 },
  { value: "l", label: "over ₹2L", test: (v) => v > 200000 },
]
const GROUP_BY = [
  { value: "none", label: "None" },
  { value: "next", label: "Next step" },
  { value: "status", label: "Status" },
]
const SORT_BY = [
  { value: "newest", label: "Newest" },
  { value: "oldest", label: "Oldest" },
  { value: "amount", label: "Amount, high to low" },
  { value: "number", label: "Number" },
  { value: "customer", label: "Customer A to Z" },
  { value: "follow", label: "Follow-up" },
]

const compact = (v) => {
  const n = Number(v) || 0
  if (n >= 1e7) return `₹${+(n / 1e7).toFixed(1)}Cr`
  if (n >= 1e5) return `₹${+(n / 1e5).toFixed(1)}L`
  if (n >= 1e3) return `₹${+(n / 1e3).toFixed(1)}K`
  return `₹${Math.round(n)}`
}
const dm = (ts) => formatReceived(ts).date
const dmt = (ts) => formatReceived(ts).full
const monthKey = (t) => `${new Date(t).getFullYear()}-${new Date(t).getMonth()}`

// Quotations (Figma "V2 · Quotations · List"): grouped by what each one needs
// next, with its age since sending, validity countdown, source lead, owner and
// the send / remind / invoice action on the row itself.
export default function QuotationList({ items, loading, settingsOf, enquiries = [], invoices = [], onOpen, onNew, onSend, onPreview }) {
  const navigate = useNavigate()
  const [view, setView] = useState("all")
  const [query, setQuery] = useState("")
  const [status] = useState("all")
  const [owner, setOwner] = useState("")
  const [amount, setAmount] = useState("any")
  const [groupBy, setGroupBy] = useState("none")
  const [sortBy, setSortBy] = useStoredChoice("quotations", "newest", SORT_BY.map((o) => o.value))
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(25)
  const [selected, setSelected] = useState(() => new Set())
  const [activeId, setActiveId] = useState(null)
  const [menu, setMenu] = useState(null)
  const [filterMenu, setFilterMenu] = useState(null)
  const [lostFor, setLostFor] = useState(null)
  const [logging, setLogging] = useState(null)
  const profile = useProfile()
  const searchRef = useRef(null)
  const convert = useConvertConfirm()
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60000)
    return () => clearInterval(t)
  }, [])

  // Each quotation's lead, for one follow-up thread per customer.
  const links = useMemo(() => linkQuotes(enquiries, items), [enquiries, items])
  const rows = useMemo(
    () =>
      items.map((q) => buildQuoteRow(q, { enquiries, invoices, links, now })),
    [items, enquiries, invoices, links, now],
  )

  const views = useMemo(() => {
    const sum = (list) => list.reduce((s, r) => s + r.total, 0)
    const needs = rows.filter((r) => r.fu.group === "needs")
    const drafts = rows.filter((r) => r.st === "draft")
    const follow = rows.filter((r) => r.st === "sent" && (r.fu.overdue || r.fu.today))
    const expiring = rows.filter((r) => r.st === "sent" && r.left != null && r.left >= 0 && r.left <= 7)
    const accepted = rows.filter((r) => r.st === "accepted")
    const mk = monthKey(now)
    const issued = rows.filter((r) => monthKey(r.q.issueDate) === mk)
    const won = issued.filter((r) => ["accepted", "invoiced"].includes(r.st))
    const month = new Date(now).toLocaleDateString("en-IN", { month: "short" })
    return [
      { key: "needs", label: "Needs you", value: needs.length, sub: compact(sum(needs)), match: (r) => r.fu.group === "needs" },
      { key: "drafts", label: "Drafts to send", tone: "slate", value: drafts.length, sub: compact(sum(drafts)), match: (r) => r.st === "draft" },
      { key: "follow", label: "Follow up today", tone: "rose", alert: follow.length > 0, value: follow.length, sub: `${follow.filter((r) => r.fu.overdue).length} overdue`, match: (r) => r.st === "sent" && (r.fu.overdue || r.fu.today) },
      { key: "expiring", label: "Expiring in 7 days", tone: "amber", value: expiring.length, sub: `${compact(sum(expiring))} at risk`, match: (r) => r.st === "sent" && r.left != null && r.left >= 0 && r.left <= 7 },
      { key: "accepted", label: "Accepted, not invoiced", tone: "emerald", value: accepted.length, sub: `${compact(sum(accepted))} to bill`, match: (r) => r.st === "accepted" },
      { key: "won", label: `Won · ${month}`, tone: "emerald", value: compact(sum(won)), sub: `${won.length} of ${issued.length} · ${issued.length ? Math.round((won.length / issued.length) * 100) : 0}%`, match: (r) => monthKey(r.q.issueDate) === mk && ["accepted", "invoiced"].includes(r.st) },
      { key: "lost", label: "Lost", value: rows.filter((r) => r.st === "rejected").length, match: (r) => r.st === "rejected" },
      { key: "all", label: "All quotations", value: rows.length, sub: "every status", match: () => true },
    ]
  }, [rows, now])

  const owners = useMemo(() => [...new Set(items.map((q) => q.sellerName).filter(Boolean))].sort(), [items])

  const filtered = useMemo(() => {
    const match = views.find((v) => v.key === view)?.match || (() => true)
    const amt = AMOUNT.find((a) => a.value === amount).test
    const s = query.trim().toLowerCase()
    let list = rows.filter(match).filter((r) => amt(r.total))
    if (view === "all") {
      if (status === "open") list = list.filter((r) => r.open)
      else if (status === "closed") list = list.filter((r) => !r.open)
      else if (status !== "all") list = list.filter((r) => r.st === status)
    }
    if (owner) list = list.filter((r) => r.q.sellerName === owner)
    if (s) {
      list = list.filter((r) =>
        [r.q.number, r.q.customer?.name, r.q.customer?.company, r.q.customer?.phone, r.lead?.reference, ...(r.q.lines || []).map((l) => l.description)]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(s)),
      )
    }
    const due = (r) => (r.fu.due == null ? Infinity : r.fu.due)
    // Newest first by the quotation's date (when it was made if undated), then
    // the highest number, so the order is the same on every load.
    const dated = (r) => dateValue(r.q.issueDate) ?? dateValue(r.q.createdAt)
    const byNumber = (a, b) => compareValues(a.q.number, b.q.number, true)
    const newer = (a, b) => compareValues(dated(a), dated(b), true) || byNumber(a, b)
    const customerOf = (r) => r.q.customer?.company || r.q.customer?.name || ""
    const sorters = {
      follow: (a, b) => due(a) - due(b) || newer(a, b),
      newest: newer,
      oldest: (a, b) => compareValues(dated(a), dated(b)) || compareValues(a.q.number, b.q.number),
      amount: (a, b) => (Number(b.total) || 0) - (Number(a.total) || 0) || newer(a, b),
      number: byNumber,
      customer: (a, b) => compareValues(customerOf(a), customerOf(b)) || newer(a, b),
    }
    return list.sort(sorters[sortBy])
  }, [rows, views, view, amount, query, status, owner, sortBy])

  useEffect(() => setPage(1), [view, query, status, owner, amount, sortBy, pageSize])
  useEffect(() => setSelected(new Set()), [view, query, status, owner, amount])
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
  const cur = Math.min(page, pageCount)
  const shown = filtered.slice((cur - 1) * pageSize, cur * pageSize)

  const groups = useMemo(() => {
    if (groupBy === "none") return [{ key: "all", rows: shown }]
    if (groupBy === "status") return QUOTATION_STATUS.map((s) => ({ key: s.id, label: s.label, tone: QUOTE_TONE[s.id], rows: shown.filter((r) => r.st === s.id) })).filter((g) => g.rows.length)
    return QUOTE_GROUPS.map((g) => ({ ...g, rows: shown.filter((r) => r.fu.group === g.key) })).filter((g) => g.rows.length)
  }, [shown, groupBy])

  const flat = groups.flatMap((g) => g.rows)
  const active = flat.find((r) => r.id === activeId) || null
  const move = (d) => {
    if (!flat.length) return
    const i = flat.findIndex((r) => r.id === activeId)
    const next = flat[Math.max(0, Math.min(flat.length - 1, i < 0 ? 0 : i + d))]
    setActiveId(next.id)
    document.getElementById(`quote-${next.id}`)?.scrollIntoView({ block: "nearest" })
  }

  const primary = async (r) => {
    if (r.fu.action === "send" || r.fu.action === "remind") return onSend(r.q)
    if (r.fu.action === "invoice") return convert.ask(r.q)
    if (r.fu.action === "revise") return onOpen(duplicateDraft(r.q))
  }

  useListKeys(
    {
      j: () => move(1),
      k: () => move(-1),
      Enter: () => active && onOpen(active.q),
      p: () => active && onPreview(active.q),
      s: () => active && onSend(active.q),
      f: () => active && !["rejected", "invoiced"].includes(active.st) && setLogging(active.q),
      w: () => active && startWhatsAppShare(active.q, settingsOf(active.q.companyId)),
      i: () => active && active.st === "accepted" && convert.ask(active.q),
      "/": () => searchRef.current?.focus(),
    },
    [flat, activeId, active],
  )

  const menuFor = (r) => {
    const q = r.q
    return [
      {
        title: "Share",
        items: [
          { icon: Eye, label: "Preview", key: "P", onSelect: () => onPreview(q) },
          { icon: Mail, label: r.st === "draft" ? "Send by email" : "Send reminder by email", key: "E", disabled: r.st === "invoiced", onSelect: () => sendQuotation(q, settingsOf(q.companyId)) },
          { icon: MessageCircle, label: r.st === "draft" ? "Send on WhatsApp" : "Remind on WhatsApp", key: "W", tone: "green", onSelect: () => startWhatsAppShare(q, settingsOf(q.companyId)) },
          { icon: Download, label: "Download PDF", key: "D", onSelect: () => downloadPdf(q, settingsOf(q.companyId)) },
        ],
      },
      {
        title: "Update",
        items: [
          { icon: ClipboardCheck, label: "Follow up", key: "F", disabled: ["rejected", "invoiced"].includes(r.st), onSelect: () => setLogging(q) },
          { icon: RefreshCw, label: "Revise as a new draft", key: "V", onSelect: () => onOpen(duplicateDraft(q)) },
          { icon: Calendar, label: "Extend validity", hint: "+15 days", key: "X", disabled: !["draft", "sent", "expired"].includes(r.st), onSelect: () => extendValidity(q, 15) },
          { icon: CheckCircle2, label: "Mark accepted", key: "A", disabled: !["draft", "sent", "expired"].includes(r.st), onSelect: () => setQuoteStatus(q, "accepted").then((ok) => ok && toast.success("Marked accepted")) },
          ...(r.st === "accepted" ? [{ icon: FileCheck2, label: "Convert to invoice", key: "I", onSelect: () => convert.ask(q) }] : []),
          { icon: Copy, label: "Duplicate", key: "⇧D", onSelect: () => onOpen(duplicateDraft(q)) },
        ],
      },
      { items: [{ icon: AlertTriangle, label: "Mark as lost", key: "L", danger: true, disabled: ["rejected", "invoiced"].includes(r.st), onSelect: () => setLostFor(q) }] },
    ]
  }

  const bulkSend = async () => {
    const list = rows.filter((r) => selected.has(r.id) && ["draft", "sent", "expired"].includes(r.st))
    let ok = 0
    for (const r of list) if (await sendQuotation(r.q, settingsOf(r.q.companyId))) ok++
    toast.success(`${ok} of ${list.length} sent by email`)
    setSelected(new Set())
  }

  const handleExport = () =>
    downloadListWorkbook({
      filename: `ortex-quotations-${new Date().toISOString().slice(0, 10)}.xlsx`,
      title: "Quotations",
      summaryLine: `Open ${compact(filtered.filter((r) => r.open).reduce((s, r) => s + r.total, 0))}  ·  Total ${compact(filtered.reduce((s, r) => s + r.total, 0))}`,
      filterLine: [view !== "all" && `View: ${views.find((v) => v.key === view)?.label}`, query.trim() && `Search: "${query.trim()}"`].filter(Boolean).join("  ·  "),
      columns: [
        { header: "Quotation no.", value: (r) => r.q.number, width: 18 },
        { header: "Date", value: (r) => r.q.issueDate, type: "date" },
        { header: "Customer", value: (r) => r.q.customer?.company || r.q.customer?.name },
        { header: "Contact", value: (r) => r.q.customer?.name },
        { header: "Status", value: (r) => r.st, tone: true, width: 12 },
        { header: "Taxable value", value: (r) => r.q.totals?.taxable, type: "money", total: true },
        { header: "GST", value: (r) => r.q.totals?.gstTotal, type: "money", total: true },
        { header: "Grand total", value: (r) => r.q.totals?.grandTotal, type: "money", total: true },
        { header: "Valid until", value: (r) => r.q.validUntil, type: "date" },
        { header: "Sales owner", value: (r) => r.q.sellerName },
        { header: "Source lead", value: (r) => r.lead?.reference, width: 18 },
      ],
      rows: filtered,
    })

  const open = rows.filter((r) => r.open)
  const ninety = rows.filter((r) => now - new Date(r.q.issueDate) <= 90 * DAY && ["accepted", "invoiced", "rejected", "expired"].includes(r.st))
  const winRate = ninety.length ? Math.round((ninety.filter((r) => ["accepted", "invoiced"].includes(r.st)).length / ninety.length) * 100) : null
  const summary = [`${compact(open.reduce((s, r) => s + r.total, 0))} open across ${open.length} quotation${open.length === 1 ? "" : "s"}`, winRate != null && `${winRate}% win rate over 90 days`].filter(Boolean).join(" · ")
  const allOn = shown.length > 0 && shown.every((r) => selected.has(r.id))

  return (
    <div className="space-y-4 pb-8">
      <ListHeader title="Quotations" summary={summary}>
        <Button variant="outline" onClick={handleExport} disabled={!filtered.length} aria-label="Export" className="max-sm:w-11 max-sm:px-0">
          <ExportFile className="h-4 w-4" /> <span className="max-sm:hidden">Export</span>
        </Button>
        <Button variant="outline" className="max-sm:hidden" onClick={() => navigate("/crm")} title="Start a quotation from a lead">
          <Inbox className="h-4 w-4" /> From a lead
        </Button>
        <Button onClick={onNew}>
          <Plus className="h-4 w-4" /> New quotation
        </Button>
      </ListHeader>

      <StatStrip
        stats={[
          { icon: FileText, tone: "primary", label: "Open quotations", value: compact(open.reduce((n, r) => n + r.total, 0)), sub: `${open.length} waiting` },
          { icon: Clock, tone: "warning", label: "Follow up", value: views.find((v) => v.key === "follow")?.value ?? 0, alert: (views.find((v) => v.key === "follow")?.value ?? 0) > 0, sub: views.find((v) => v.key === "follow")?.sub },
          { icon: FileCheck2, tone: "info", label: "Accepted, to bill", value: views.find((v) => v.key === "accepted")?.value ?? 0, sub: views.find((v) => v.key === "accepted")?.sub },
          { icon: CheckCircle2, tone: "success", label: "Won this month", value: views.find((v) => v.key === "won")?.value ?? 0, sub: winRate != null ? `${winRate}% win rate, 90 days` : views.find((v) => v.key === "won")?.sub },
        ]}
      />
      <Pills
        value={view}
        onChange={setView}
        items={[
          { key: "needs", label: "Needs you", count: views.find((v) => v.key === "needs")?.value },
          { key: "drafts", label: "Drafts", count: views.find((v) => v.key === "drafts")?.value },
          { key: "follow", label: "Follow up", count: views.find((v) => v.key === "follow")?.value, dot: "bg-destructive" },
          { key: "expiring", label: "Expiring soon", count: views.find((v) => v.key === "expiring")?.value, dot: "bg-warning" },
          { key: "accepted", label: "Accepted", count: views.find((v) => v.key === "accepted")?.value, dot: "bg-success" },
          { key: "lost", label: "Lost", count: views.find((v) => v.key === "lost")?.value },
          { key: "all", label: "All", count: rows.length },
        ]}
      />

      <div id="quotes-table" className="squircle scroll-mt-4 overflow-hidden rounded-card bg-card">
        <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
          <ListSearch inputRef={searchRef} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search number, customer, item" />
          <ToolButton count={(owner ? 1 : 0) + (amount !== "any" ? 1 : 0)} onClick={(e) => setFilterMenu(e.currentTarget)}>
            Filters
          </ToolButton>
          <div className="ml-auto flex items-center gap-2">
            <InlineSelect label="Group" value={groupBy} onChange={setGroupBy} options={GROUP_BY} />
            <InlineSelect label="Sort" value={sortBy} onChange={setSortBy} options={SORT_BY} />
          </div>
        </div>

        {loading ? (
          <PageLoader />
        ) : items.length === 0 ? (
          <EmptyState icon={FileText} title="No quotations yet" description="Create one from scratch, or turn a lead into one." action={<Button onClick={onNew}><Plus className="h-4 w-4" /> New quotation</Button>} />
        ) : filtered.length === 0 ? (
          <EmptyState icon={Search} title="Nothing here" description={view === "needs" ? "No drafts, overdue follow-ups or acceptances to bill. Nice." : "Try another view, or clear the filters."} />
        ) : (
          <>
          <div className="sm:hidden">
            {shown.map((r) => (
              <QuoteCard key={r.id} r={r} checked={selected.has(r.id)} onOpen={() => onOpen({ ...r.q })} onPrimary={() => primary(r)} onWhatsApp={() => startWhatsAppShare(r.q, settingsOf(r.q.companyId))} onMenu={(anchor) => (setActiveId(r.id), setMenu({ id: r.id, anchor }))} />
            ))}
          </div>
          <div className="relative hidden overflow-x-auto sm:block">
            <table className="w-full stick-actions table-fixed text-left">
              <colgroup>
                <col className="w-[40px]" />
                <col className="w-[138px]" />
                <col className="w-[172px] max-[1240px]:w-[140px]" />
                <col className="w-[112px] max-[1240px]:hidden" />
                <col className="w-[94px]" />
                <col className="w-[118px] max-[1240px]:w-[114px]" />
                <col className="w-[114px] max-[1400px]:hidden" />
                <col className="w-[132px] max-[1240px]:hidden" />
                <col className="w-[194px]" />
              </colgroup>
              <thead className="v2-head">
                <tr>
                  <th>
                    <Check checked={allOn} label="Select all" onChange={(on) => setSelected(on ? new Set(shown.map((r) => r.id)) : new Set())} />
                  </th>
                  <th>Quotation</th>
                  <th>Customer</th>
                  <th className="max-[1240px]:hidden">Items</th>
                  <th className="text-right">Amount</th>
                  <th>Status</th>
                  <th className="max-[1400px]:hidden">Deal</th>
                  <th className="max-[1240px]:hidden">Next move</th>
                  <th className="text-right">Quick actions</th>
                </tr>
              </thead>
              <tbody className="v2-body">
                {groups.map((g) => (
                  <Group key={g.key} g={g} show={groupBy !== "none"}>
                    {g.rows.map((r) => (
                      <QuoteRow
                        key={r.id}
                        r={r}
                        checked={selected.has(r.id)}
                        onCheck={(on) =>
                          setSelected((s) => {
                            const n = new Set(s)
                            if (on) n.add(r.id)
                            else n.delete(r.id)
                            return n
                          })
                        }
                        active={activeId === r.id}
                        menuOpen={menu?.id === r.id}
                        onOpen={() => onOpen({ ...r.q })}
                        onPrimary={() => primary(r)}
                        onWhatsApp={() => startWhatsAppShare(r.q, settingsOf(r.q.companyId))}
                        onMenu={(anchor) => (setActiveId(r.id), setMenu({ id: r.id, anchor }))}
                      />
                    ))}
                  </Group>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}

        {selected.size > 0 ? (
          <div className="flex flex-wrap items-center gap-2 border-t border-border px-4 py-2.5 text-xs">
            <span className="font-semibold text-foreground">
              {selected.size} selected · {rupees(rows.filter((r) => selected.has(r.id)).reduce((s, r) => s + r.total, 0))}
            </span>
            <Button variant="outline" size="sm" onClick={bulkSend}>
              <Send className="h-3.5 w-3.5" /> Send by email
            </Button>
            <Button variant="ghost" size="sm" className="ml-auto" onClick={() => setSelected(new Set())}>
              Clear
            </Button>
          </div>
        ) : (
          filtered.length > 0 && (
            <Pager
              page={cur}
              pageSize={pageSize}
              total={filtered.length}
              noun={filtered.length === 1 ? "quotation" : "quotations"}
              onPage={(p) => (setPage(p), document.getElementById("quotes-table")?.scrollIntoView({ block: "start", behavior: "smooth" }))}
              onPageSize={setPageSize}
              shortcuts={[["J / K", "Move down / up"], ["Enter", "Open"], ["P", "Preview"], ["S", "Send or remind"], ["W", "WhatsApp"], ["F", "Log a follow-up"], ["I", "Convert to invoice"], ["/", "Search"]]}
            />
          )
        )}
      </div>

      {logging && (() => {
        const lead = links.leadOf.get(logging.id) || null
        const thread = lead ? followUpThread({ lead, quotes: links.quotesOf.get(lead.id) || [logging] }).touches : null
        return <LogFollowUp kind="quote" lead={logging} thread={thread} open onClose={() => setLogging(null)} onSave={(input) => saveQuoteFollowUp(logging, input, profile?.name || "", lead, lead ? links.quotesOf.get(lead.id) : [])} />
      })()}
      <ActionMenu open={!!menu} anchor={menu?.anchor} onClose={() => setMenu(null)} sections={menu ? menuFor(rows.find((r) => r.id === menu.id)) : []} />
      <ActionMenu
        open={!!filterMenu}
        anchor={filterMenu}
        onClose={() => setFilterMenu(null)}
        width={220}
        sections={[
          { title: "Owner", items: [{ value: "", label: "Anyone" }, ...owners.map((o) => ({ value: o, label: o }))].map((o) => ({ icon: null, label: o.label, checked: owner === o.value, onSelect: () => setOwner(o.value) })) },
          { title: "Amount", items: AMOUNT.map((a) => ({ icon: null, label: a.label[0].toUpperCase() + a.label.slice(1), checked: amount === a.value, onSelect: () => setAmount(a.value) })) },
        ]}
      />
      {convert.element}
      <Modal open={!!lostFor} onClose={() => setLostFor(null)} title="Why was this quotation lost?" width="max-w-sm">
        <div className="flex flex-wrap gap-2">
          {LOST_REASONS.map((reason) => (
            <Chip
              key={reason}
              onClick={async () => {
                if (!(await setQuoteStatus(lostFor, "rejected", { lostReason: reason }))) return
                toast.success("Marked as lost")
                setLostFor(null)
              }}
            >
              {reason}
            </Chip>
          ))}
        </div>
      </Modal>
    </div>
  )
}

function Group({ g, show, children }) {
  return (
    <>
      {show && <GroupRow tone={g.tone} label={g.label} count={g.rows.length} hint={g.hint} colSpan={COLS} />}
      {children}
    </>
  )
}

function statusLine(r) {
  const q = r.q
  switch (r.st) {
    case "draft":
      return "Not sent yet"
    case "sent": {
      const sends = (q.sendLog || []).length
      return `${q.sentAt ? `Sent ${dm(q.sentAt)}${sends > 1 ? ` · ${sends}×` : ""}` : `Issued ${dm(q.issueDate)}`}${r.left != null ? (r.left < 0 ? " · lapsed" : ` · ${r.left}d left`) : ""}`
    }
    case "accepted":
      return q.statusAt?.accepted ? `Accepted ${dmt(q.statusAt.accepted)}` : "Accepted"
    case "invoiced":
      return r.inv?.number || "Invoiced"
    case "rejected":
      return q.lostReason ? `Lost: ${q.lostReason.toLowerCase()}` : "Lost"
    case "expired":
      return q.validUntil ? `Lapsed ${dm(q.validUntil)}` : "Lapsed"
    default:
      return ""
  }
}

function QuoteCard({ r, checked, onOpen, onPrimary, onWhatsApp, onMenu }) {
  const q = r.q
  const label = QUOTATION_STATUS.find((s) => s.id === r.st)?.label || r.st
  const action = { send: ["Send", true], remind: ["Remind", false], invoice: ["Invoice", false], revise: ["Revise", false] }[r.fu.action]
  return (
    <PhoneCard
      checked={checked}
      onOpen={onOpen}
      avatar={<Initials name={r.customer} size={36} />}
      title={r.customer || "No customer"}
      sub={[q.number || "Draft", r.firstItem].filter(Boolean).join(" · ")}
      amount={rupees(r.total)}
      amountSub="incl. GST"
      status={<StatusDot tone={QUOTE_TONE[r.st]}>{label}</StatusDot>}
      next={r.fu.label || statusLine(r)}
      actions={
        <>
          {action && <Button size="sm" variant={action[1] ? "primary" : "outline"} className="flex-none" onClick={onPrimary}>{action[0]}</Button>}
          <RowAction icon={MessageCircle} label="WhatsApp" tone="green" onClick={onWhatsApp} />
          <RowAction icon={MoreHorizontal} label="More actions" onClick={(e) => onMenu(e.currentTarget)} />
        </>
      }
    />
  )
}

function QuoteRow({ r, checked, onCheck, active, menuOpen, onOpen, onPrimary, onWhatsApp, onMenu }) {
  const q = r.q
  const label = QUOTATION_STATUS.find((s) => s.id === r.st)?.label || r.st
  const action = { send: ["Send", true], remind: ["Remind", false], invoice: ["Invoice", false], revise: ["Revise", false] }[r.fu.action]
  return (
    <tr id={`quote-${r.id}`} className="v2-row" data-selected={checked} aria-current={active || undefined} onClick={onOpen}>
      <td className="relative" onClick={(e) => e.stopPropagation()}>
        <CursorBar on={active} />
        <Check checked={checked} onChange={onCheck} label={`Select ${q.number}`} />
      </td>
      <td>
        <RecordLink kind="quotation" id={q.id} className="font-semibold text-foreground tabular">
          {q.number || "Draft"}
        </RecordLink>
        <div className="mt-px truncate text-xs text-muted-foreground">
          <CompanyChip companyId={q.companyId} className="mr-1" />
          {r.st === "draft" ? "Draft" : dm(q.issueDate)}
          {r.lead?.reference ? ` · from ${r.lead.reference}` : ""}
        </div>
      </td>
      <td>
        <div className="flex min-w-0 items-center gap-2.5">
          <Initials name={r.customer} size={28} className="max-[1600px]:hidden" />
          <div className="min-w-0">
            <div className={cn("truncate font-semibold", r.customer ? "text-foreground" : "text-muted-foreground")} title={r.customer}>{r.customer || "No customer"}</div>
            <div className="truncate text-xs text-muted-foreground">{[r.contact, r.place].filter(Boolean).join(" · ") || "No contact details"}</div>
          </div>
        </div>
      </td>
      <td className="max-[1240px]:hidden">
        <div className={cn("line-clamp-2 font-medium", r.firstItem ? "text-foreground" : "text-muted-foreground")} title={r.firstItem}>{r.firstItem || "No items"}</div>
        <div className="mt-px truncate text-xs text-muted-foreground">{r.itemsSub}</div>
      </td>
      <td className="text-right">
        <div className="font-semibold text-foreground tabular">{rupees(r.total)}</div>
        <div className="mt-[3px] text-[12px] text-muted-foreground">incl. GST</div>
      </td>
      <td>
        <StatusDot tone={QUOTE_TONE[r.st]}>{label}</StatusDot>
        <div className="mt-0.5 line-clamp-2 pl-[14px] text-xs leading-4 max-[1400px]:pl-0 text-muted-foreground" title={statusLine(r)}>{statusLine(r)}</div>
      </td>
      <td className="max-[1400px]:hidden">
        <DealDots done={[Boolean(r.lead), true, Boolean(r.inv), r.inv?.status === "paid"]} notes={[r.lead?.reference || "", q.number || "Draft", r.inv?.number || "", r.inv?.status === "paid" ? "Paid" : ""]} />
        <div className="mt-1 truncate text-[12px] text-muted-foreground">{r.inv ? (r.inv.status === "paid" ? "Paid" : `Invoice ${r.inv.number || ""}`) : r.lead ? "From a lead" : "Direct"}</div>
      </td>
      <td className="max-[1240px]:hidden">
        {r.fu.label ? (
          <Badge tone={r.fu.overdue ? "destructive" : r.fu.group === "needs" ? "warning" : "primary"}>{r.fu.label}</Badge>
        ) : (
          <Badge tone={r.st === "invoiced" ? "ok" : "muted"}>{r.st === "invoiced" ? "Invoiced" : r.st === "rejected" ? "Closed" : "Waiting"}</Badge>
        )}
        <div className="mt-0.5 truncate text-[12px] text-muted-foreground">{q.sellerName || "No owner"}</div>
      </td>
      <td onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-end gap-1">
          {action && (
            <Button size="sm" variant={action[1] ? "primary" : "outline"} className="flex-none" onClick={onPrimary}>
              {r.fu.action === "invoice" ? <FileCheck2 className="h-3.5 w-3.5" /> : r.fu.action === "revise" ? <RefreshCw className="h-3.5 w-3.5" /> : <Send className="h-3.5 w-3.5" />}
              {action[0]}
            </Button>
          )}
          <RowAction icon={MessageCircle} label="WhatsApp (W)" tone="green" onClick={onWhatsApp} />
          <RowAction icon={MoreHorizontal} label="More actions" active={menuOpen} onClick={(e) => onMenu(e.currentTarget)} />
        </div>
      </td>
    </tr>
  )
}
