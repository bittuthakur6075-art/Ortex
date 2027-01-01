import { useEffect, useMemo, useState } from "react"
import { stepsBack } from "../hooks/useBackClose"
import { useLocation, useNavigate, useParams } from "react-router-dom"
import { toast } from "sonner"
import { formatReceived, formatCurrency } from "../lib/format"
import { AlertTriangle, Timer, User, NavLeads, Contacted, ClipboardCheck, PhoneOutgoing, MessageCircle, Mail, FileText, MoreHorizontal, Clock, UserCheck, Trash2, ImageIcon, ShieldCheck, Mic, Globe, ArrowRight, Calendar, Pencil, CheckCircle2, Users, MapPin, Package, Wallet, Star } from "../components/ui/Icons"
import { repo } from "../data/store/repository"
import { useCollection, useSettingsFor } from "../hooks/useCollection"
import { useProfile } from "../hooks/useProfile"
import { isAdmin } from "../lib/roles"
import { OUTCOMES, TYPE_LABEL, attemptsOf, touchSummary, touchesOf } from "../lib/followUpLog"
import { followUpThread, linkQuotes } from "../lib/followUpThread"
import { ENQUIRY_STATUS, LEAD_SOURCES, PRODUCT_CATEGORIES, QUOTATION_STATUS, newEnquiry, sourceLabel } from "../data/domain/schema"
import { sameCustomer } from "../data/domain/domain"
import { enquiryAdvisories } from "../lib/advisories"
import { rfqToQuotationLines } from "../lib/quoteRfq"
import { dueLabel, rupees } from "../lib/salesWork"
import { stateName } from "../lib/gstStates"
import { prettyPhone } from "./voice-leads/helpers"
import { cn } from "../lib/cn"
import AiWriter from "../components/ui/AiWriter"
import { RecordActivity } from "../components/ui/RecordActivity"
import { BackButton, BareTextarea, Button, EmptyNote, Field, Input, LinkButton, MiniButton, Modal, PageLoader, RoundButton, RowButton, Segmented, Select, Tabs, Textarea, Badge } from "../components/ui/Ui"
import { ActionMenu, Initials, StatusDropdown } from "../components/sales/ListParts"
import { StatusTimeline, StickyActionBar } from "../components/sales/StatusTimeline"
import { FactTile } from "../components/sales/CrmParts"
import { buildLead, channelMeta, STATUS_TONE, gstRead, historyWith } from "./leads/model"
import { useLeadActions, useStaffNames, telHref, waHref, mailHref, firstName, contactOf } from "./leads/actions"
import { callContact } from "../components/sales/ContactCard"
import DealChain from "../components/sales/DealChain"
import { friendlyError } from "../lib/friendlyError"
import { companyName } from "../data/store/company"
import { sameCompany } from "../lib/sameCompany"
import { validateCustomer } from "../lib/validateCustomer"
import RecordMissing from "../components/ui/RecordMissing"
import { recordPath } from "../lib/recordLinks"

const TRACK = ["new", "contacted", "qualified", "quoted", "won"]
const dayMonth = (ts) => new Date(ts).toLocaleDateString("en-IN", { day: "numeric", month: "short" })
const stamp = (ts) => formatReceived(ts).full

// One lead on its own page (Figma "V2 · Lead detail"): the header says who and
// where it stands, the next action is said once with the buttons to do it, the
// main column is what they asked for and the conversation, the rail is facts.
// Everything writes straight back; there is no Save.
export default function EnquiryDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const { items, loading, error, reload } = useCollection("enquiries")
  const { items: products } = useCollection("products")
  const { items: quotations } = useCollection("quotations")
  const { items: invoices } = useCollection("invoices")
  const { items: customers } = useCollection("customers")
  const settingsOf = useSettingsFor()
  // The GST check compares against the enquiry's own company.
  const settings = settingsOf?.(items.find((x) => x.id === id)?.companyId) ?? null
  const profile = useProfile()
  const staff = useStaffNames(profile)
  const actions = useLeadActions({ products, staff, me: profile?.name || "" })
  const [tab, setTab] = useState("overview")
  const [menu, setMenu] = useState(null)
  const [editing, setEditing] = useState(null) // "contact" | "request"
  const [now] = useState(Date.now)

  const enquiry = useMemo(() => items.find((e) => e.id === id) || null, [items, id])
  // The customer's one follow-up thread: this lead and its quotations
  // (lib/followUpThread.js). Its next follow-up is the lead's next action, so
  // a date set on the quotation shows here too.
  const links = useMemo(() => linkQuotes(items, quotations), [items, quotations])
  const thread = useMemo(() => (enquiry ? followUpThread({ lead: enquiry, quotes: links.quotesOf.get(enquiry.id) || [] }, now) : null), [enquiry, links, now])
  const l = useMemo(() => (enquiry ? buildLead(enquiry, { products, quotations, now, links }) : null), [enquiry, products, quotations, now, links])
  const related = useMemo(() => (enquiry ? quotations.filter((q) => q.enquiryId === enquiry.id || (sameCompany(enquiry, q) && sameCustomer(enquiry.customer, q.customer))) : []), [enquiry, quotations])
  const history = useMemo(() => (enquiry ? historyWith(enquiry.customer, { invoices, quotations, customers }, enquiry.companyId) : null), [enquiry, invoices, quotations, customers])
  const advice = useMemo(() => (l ? enquiryAdvisories(l.e, { rfq: l.rfq, products, related }) : []), [l, products, related])
  const lines = useMemo(() => (l?.items.length ? rfqToQuotationLines(l.items, products) : []), [l, products])
  const anuCalls = useMemo(() => {
    const digits = (enquiry?.customer?.phone || "").replace(/\D/g, "").slice(-10)
    return digits ? items.filter((e) => e.source === "Voice assistant (Anu)" && (e.customer?.phone || "").replace(/\D/g, "").slice(-10) === digits) : []
  }, [items, enquiry])

  // "Next lead" walks the order of the list this page was opened from (its ids
  // arrive as router state); opened from anywhere else, the open leads by due date.
  const listIds = location.state?.ids
  const siblings = useMemo(() => {
    if (Array.isArray(listIds) && listIds.length) {
      const known = new Set(items.map((e) => e.id))
      return listIds.filter((x) => known.has(x)).map((x) => ({ id: x }))
    }
    return items
      .map((e) => buildLead(e, { products: [], quotations: [], now }))
      .filter((x) => x.open)
      .sort((a, b) => a.step.due - b.step.due)
  }, [items, now, listIds])
  // Back returns to the list as it was left (its view and filters are in the
  // URL); a lead opened from a link with no history goes to the Leads list.
  const back = () => (location.key !== "default" ? navigate(stepsBack()) : navigate("/crm"))

  if (loading) return <PageLoader variant="detail" />
  if (!enquiry || !l) {
    return <RecordMissing kind="enquiry" noun="lead" table="enquiries" id={id} error={error} onRetry={reload} />
  }

  const e = enquiry
  const c = e.customer || {}
  const ch = channelMeta(l.channel)
  const status = e.status || "new"
  const gst = gstRead(c, settings?.company?.stateCode)
  const pos = siblings.findIndex((x) => x.id === e.id)
  const nextSibling = siblings[pos + 1] || siblings[0]
  const lastWin = history?.quotes.filter((q) => ["accepted", "invoiced"].includes(q.status)).sort((a, b) => new Date(b.issueDate) - new Date(a.issueDate))[0]
  const ready = l.items.length > 0 && lines.every((ln) => ln.rate > 0) && (!gst || gst.ok)
  const quote = () => actions.quote({ ...e, rfqItems: l.items })

  // Admins only, as on Voice calls. The database (0007 `staff_enquiries`) still
  // lets anyone with the Leads module delete, so this gate is the console's.
  const canDelete = isAdmin(profile)
  const remove = () => actions.confirmDelete([e], () => navigate("/crm", { replace: true }))

  const tabs = [
    { key: "overview", label: "Overview" },
    { key: "followups", label: "Follow-ups", count: thread.touches.length + (thread.next?.record.followUpAt ? 1 : 0) },
    { key: "activity", label: "Activity", count: (e.activity || []).length },
    { key: "quotations", label: "Quotations", count: related.length },
    l.flags.artwork && { key: "files", label: "Files", count: 1 },
    anuCalls.length > 0 && { key: "anu", label: "Alisha calls", count: anuCalls.length },
  ].filter(Boolean)

  return (
    // At least one window tall, so the sticky action bar rests on the bottom
    // edge even when the lead is short (56px header + 20px top padding).
    <div className="flex min-h-[calc(100dvh-76px)] flex-col gap-4">
      {/* Breadcrumb */}
      <div className={cn("-mx-4 -mt-4 flex items-center justify-between bg-card px-4 py-3 text-xs max-sm:justify-end max-sm:pb-0 sm:-mx-6 sm:-mt-5 sm:px-6", !(pos >= 0 && siblings.length > 1) && "max-sm:hidden")}>
        <div className="flex items-center gap-2 text-muted-foreground max-sm:hidden">
          <BackButton page label="Back to leads" onClick={back} />
          <LinkButton tone="muted" underline="none" onClick={back} className="font-normal">Leads</LinkButton>
          <span>/</span>
          <span className="font-medium text-foreground">{e.reference || l.name || "Lead"}</span>
        </div>
        {pos >= 0 && siblings.length > 1 && (
          <div className="flex items-center gap-2 text-muted-foreground">
            {pos + 1} of {siblings.length}{listIds ? "" : " open"}
            <RoundButton tone="neutral" size="sm" onClick={() => navigate(`/enquiries/${nextSibling.id}`, { state: location.state, replace: true })} title="Next lead" aria-label="Next lead">
              <ArrowRight variant="Linear" className="h-4 w-4" />
            </RoundButton>
          </div>
        )}
      </div>

      {/* Header */}
      <section className="-mx-4 -mt-4 bg-card px-4 pb-4 pt-4 sm:-mx-6 sm:px-6 sm:pt-2">
        {/* Who it is, and the buttons to reach them or move the deal */}
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-4 sm:gap-x-5">
          <Initials name={l.name} size={64} className="max-sm:size-12!" icon={NavLeads} />
          <div className="min-w-0 flex-1 sm:min-w-[300px]">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="truncate text-[20px] font-semibold leading-7 sm:text-2xl sm:leading-8 tracking-[-0.01em] text-foreground">{l.name || "Unnamed caller"}</h1>
              <StatusDropdown value={status} statuses={ENQUIRY_STATUS} tones={STATUS_TONE} onChange={(s) => actions.setStatus(e, s)} />
            </div>
            <p className="mt-1.5 truncate text-[14px] text-muted-foreground sm:whitespace-normal">
              {[c.designation, [c.company, c.city].filter(Boolean).join(" · "), `via ${l.flags.quote ? "Website RFQ" : ch.label}`, stamp(e.createdAt || now)].filter(Boolean).join(" · ")}
            </p>
          </div>
          <div className="record-actions flex flex-wrap items-center gap-2">
            <RoundButton
              tone="neutral"
              title={e.starred ? "Starred. The Call agent may follow this lead up. Click to remove." : "Star this lead so the Call agent may follow it up"}
              aria-label="Star this lead"
              aria-pressed={!!e.starred}
              onClick={() => actions.patch(e, { starred: !e.starred })}
              className={e.starred ? "bg-warning/20 text-warning hover:bg-warning/25 hover:text-warning" : "text-muted-foreground hover:bg-warning/10 hover:text-warning"}
            >
              <Star variant="Linear" className={cn("h-5 w-5", e.starred && "[&_path]:fill-current")} />
            </RoundButton>
            <RoundButton tone="primary" title={telHref(c.phone) ? "Call" : "No phone number"} aria-label="Call" disabled={!telHref(c.phone)} onClick={(ev) => callContact(ev, contactOf(e))}>
              <PhoneOutgoing variant="Bold" className="h-5 w-5" />
            </RoundButton>
            <RoundButton tone="whatsapp" title={waHref(c.phone) ? "WhatsApp" : "No phone number"} aria-label="WhatsApp" disabled={!waHref(c.phone)} onClick={() => window.open(waHref(c.phone), "_blank", "noopener")}>
              <MessageCircle variant="Bold" className="h-5 w-5" />
            </RoundButton>
            <RoundButton tone="info" title={mailHref(c.email) ? "Email" : "No email on file"} aria-label="Email" disabled={!mailHref(c.email)} onClick={() => (window.location.href = mailHref(c.email))}>
              <Mail variant="Bold" className="h-5 w-5" />
            </RoundButton>
            <span aria-hidden="true" className="mx-1 hidden h-6 w-px bg-line lg:block" />
            <Button variant="primaryTonal" onClick={() => actions.logFollowUp(e, thread?.touches)}>
              <ClipboardCheck className="h-4 w-4" /> Follow up
            </Button>
            <Button onClick={quote} disabled={status === "won" || status === "lost"}>
              <FileText className="h-4 w-4" /> Create quotation
            </Button>
            <Button variant="outline" icon onClick={(ev) => setMenu(ev.currentTarget)} aria-label="More actions" title="More actions">
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* The facts a caller needs before dialling: what they want, how much, what is due, what happened last. */}
        <div className="mt-4 grid grid-cols-2 gap-2 sm:mt-5 sm:grid-cols-[repeat(auto-fit,minmax(170px,1fr))] sm:gap-3">
          {l.asked && l.asked !== "Not given" && <FactTile icon={Package} tone="info" label="Wants" value={l.asked} sub={l.askedSub && !/not given/i.test(l.askedSub) ? l.askedSub : ""} />}
          {l.value > 0 && <FactTile icon={Wallet} tone="success" label="Value" value={formatCurrency(l.value, { compact: true })} sub={l.valueNote} />}
          {touchSummary(e, now) && <FactTile icon={Contacted} tone="info" label="Last contact" value={touchSummary(e, now)} />}
          {e.owner && <FactTile icon={User} tone="primary" label="Owner" value={e.owner} />}
          <FactTile icon={Timer} tone="warning" label="Age" value={ageText(e, now)} sub="since it came in" />
        </div>

        {/* Status timeline New → Won, with Close as lost beside it */}
        <div className="mt-4 flex flex-col gap-3 border-t border-border pt-3.5 sm:flex-row sm:items-center sm:gap-4">
          <StatusTimeline
            label="Lead status timeline"
            steps={TRACK.map((s) => ({ id: s, label: ENQUIRY_STATUS.find((x) => x.id === s).label, when: s === "new" ? e.createdAt : e.statusAt?.[s] }))}
            // A lost lead shows the furthest stage it has a date for.
            reached={status === "lost" ? Math.max(0, ...TRACK.map((s, i) => (e.statusAt?.[s] ? i : 0))) : Math.max(0, TRACK.indexOf(status))}
            end={status === "lost" ? { label: `Lost${e.lostReason ? `: ${e.lostReason}` : ""}`, tone: "rose", when: e.statusAt?.lost } : null}
            onPick={(s) => s !== status && actions.setStatus(e, s)}
          />
          {status !== "lost" && (
            <Button variant="dangerTonal" size="sm" className="flex-none self-start max-sm:hidden sm:self-auto" onClick={() => actions.setStatus(e, "lost")}>
              Close as lost
            </Button>
          )}
        </div>
      </section>

      {/* Tabs: a full-width band joined to the header above it */}
      <Tabs variant="record" className="-mx-4 -mt-4 border-t border-b border-border bg-card px-4 sm:-mx-6 sm:px-6" items={tabs.map((t) => ({ value: t.key, label: t.label, count: t.count }))} value={tab} onChange={setTab} />

      <DealChain anchor={{ lead: enquiry }} current="lead" onCreateQuote={status === "won" || status === "lost" ? undefined : quote} />

      {/* Next action, said once, with the buttons to act on it */}
      {l.step && (() => {
        const urgentTone = l.step.overdue ? "destructive" : l.step.today ? "warning" : "primary"
        const urgent = { destructive: "bg-destructive/10 text-destructive-text", warning: "bg-warning/15 text-warning-text", primary: "bg-primary/10 text-primary-text" }[urgentTone]
        const last = thread.touches.at(-1)
        const how = last?.nextAt && last?.nextType && new Date(last.nextAt).getTime() === l.step.due ? TYPE_LABEL[last.nextType] : ""
        const exact = new Date(l.step.due).toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).replace(/\b(am|pm)\b/i, (m) => m.toLowerCase())
        const tries = attemptsOf({ activity: thread.touches })
        const asks = !ready ? advice.slice(0, 3) : []
        return (
          <section className="squircle flex flex-wrap items-start gap-x-5 gap-y-4 rounded-card bg-card p-5">
            <span className={cn("grid h-12 w-12 flex-none place-items-center rounded-full", urgent)}>
              <Calendar className="h-6 w-6" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[12px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">Next action</span>
                <Badge tone={urgentTone}>{dueLabel(l.step.due, now)}</Badge>
                {tries >= 2 && <Badge tone="warning">{tries} tries, no contact</Badge>}
              </div>
              <p className="mt-1 text-[18px] font-semibold leading-6 text-foreground">
                {l.step.label}
                {l.name ? <span className="font-medium text-muted-foreground"> · {firstName(l.name)}</span> : null}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[12px] text-muted-foreground">
                <span className="inline-flex items-center gap-1.5"><Clock className="h-4 w-4" /> {exact}</span>
                {how && <span className="inline-flex items-center gap-1.5"><PhoneOutgoing className="h-4 w-4" /> By {how.toLowerCase()}</span>}
                <span className="inline-flex items-center gap-1.5"><UserCheck className="h-4 w-4" /> {e.owner || "Unassigned"}</span>
              </div>
              {(lastWin || ready || asks.length > 0) && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {lastWin && (
                    <Badge tone="slate" className="h-5 gap-1">
                      <FileText className="h-3 w-3" /> {c.company || firstName(c.name)} accepted {lastWin.number}, {rupees(lastWin.totals?.taxable)}, in {new Date(lastWin.issueDate).toLocaleDateString("en-IN", { month: "short" })}
                    </Badge>
                  )}
                  {ready && (
                    <Badge tone="emerald" className="h-5 gap-1">
                      <CheckCircle2 className="h-3 w-3" /> Ready to quote: {[l.flags.artwork === "attached" && "artwork", gst?.ok && "GSTIN", "all items in the catalogue"].filter(Boolean).join(", ")}
                    </Badge>
                  )}
                </div>
              )}
              {asks.length > 0 && (
                <div className="squircle mt-3 rounded-xl bg-background px-3.5 py-2.5">
                  <p className="mb-1 text-[12px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">Before you call, ask</p>
                  <ul className="space-y-1">
                    {asks.map((a) => (
                      <li key={a.text} className="flex items-start gap-2 text-[12px] text-foreground">
                        <span className={cn("mt-1.5 h-1.5 w-1.5 flex-none rounded-full", a.tone === "danger" ? "bg-destructive" : "bg-warning")} />
                        {a.text}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
            <div className="flex flex-none flex-wrap items-center gap-2 max-sm:w-full">
              <Button variant="primaryTonal" onClick={(ev) => actions.pickFollowUp(e, ev.currentTarget)}>
                <Timer className="h-4 w-4" /> Snooze
              </Button>
              <Button variant="primaryTonal" onClick={(ev) => actions.pickOwner(e, ev.currentTarget)}>
                <UserCheck className="h-4 w-4" /> {e.owner ? "Reassign" : "Assign"}
              </Button>
              <Button onClick={() => actions.logFollowUp(e, thread?.touches)}>
                <ClipboardCheck className="h-4 w-4" /> Follow up
              </Button>
            </div>
          </section>
        )
      })()}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-4">
          {tab === "overview" && (
            <>
              <Box
                attached
                title="What they asked for"
                sub={l.items.length ? "From the website quote builder. Quantities only; rates come from your catalogue." : "As the customer put it. Edit to record what was agreed on the call."}
                action={
                  <>
                    <Button variant="outline" onClick={() => setEditing("request")}>
                      {l.items.length ? "Edit details" : "Edit items"}
                    </Button>
                  </>
                }
              >
                <AskedTable l={l} lines={lines} gst={gst} />
                {l.flags.artwork && (
                  <div className={cn("squircle mt-3 flex items-center gap-3 rounded-xl border px-3 py-2.5", l.flags.artwork === "attached" ? "border-success/30 bg-success/[0.05]" : "border-destructive/30 bg-destructive/[0.05]")}>
                    <span className="grid h-9 w-9 flex-none place-items-center rounded-lg border border-line bg-card text-[12px] font-semibold text-muted-foreground">
                      <ImageIcon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-[14px] font-semibold text-foreground">{artworkName(e)}</div>
                      <div className="text-[12px] text-muted-foreground">{l.flags.artwork === "attached" ? "Artwork uploaded with the request" : "The upload failed. Ask them to resend it."}</div>
                    </div>
                  </div>
                )}
                {(l.summary.trim() || l.timeline) && (
                  <div className="squircle mt-3 flex gap-2.5 rounded-xl bg-muted px-3.5 py-3 text-[14px] leading-5 text-muted-foreground">
                    {l.flags.voice ? <Mic className="mt-0.5 h-4 w-4 flex-none" /> : <Mail className="mt-0.5 h-4 w-4 flex-none" />}
                    <div className="min-w-0">
                      {l.summary.trim() && <p className="whitespace-pre-wrap">“{l.summary.trim()}”</p>}
                      {l.timeline && <p className="mt-1 text-xs font-medium text-foreground">Timeline: {l.timeline}</p>}
                    </div>
                  </div>
                )}
              </Box>
              <FollowUpTimeline e={e} thread={thread} now={now} actions={actions} limit={3} onAll={() => setTab("followups")} />
              <ActivityBox e={e} l={l} related={related} anuCalls={anuCalls} actions={actions} />
            </>
          )}

          {tab === "followups" && <FollowUpTimeline e={e} thread={thread} now={now} actions={actions} />}

          {tab === "activity" && (
            <Box attached title="Change history" sub="Who changed this lead, and when.">
              <RecordActivity collection="enquiries" record={e} bare title="" />
            </Box>
          )}

          {tab === "quotations" && (
            <Box attached title="Quotations" sub="Everything quoted to this customer, newest first." action={<Button onClick={quote}>New quotation</Button>}>
              <QuoteList quotes={related} onOpen={(q) => navigate(recordPath("quotation", q.id))} />
            </Box>
          )}

          {tab === "files" && (
            <Box attached title="Files" sub="Sent with the enquiry.">
              <p className="text-[14px] text-foreground">{artworkName(e)}</p>
            </Box>
          )}

          {tab === "anu" && (
            <Box attached title="Alisha calls" sub="Calls from this number to the website assistant." action={<Button variant="outline" onClick={() => navigate("/crm?tab=voice")}>Open Voice calls</Button>}>
              <ul className="divide-y divide-border">
                {anuCalls.map((r) => (
                  <li key={r.id} className="flex items-start gap-3 py-2.5 text-[14px]">
                    <Mic className="mt-0.5 h-4 w-4 flex-none text-info-text" />
                    <span className="min-w-0 flex-1 text-foreground">{r.message || r.productInterest || "Call captured"}</span>
                    <span className="flex-none text-xs text-muted-foreground">{stamp(r.createdAt)}</span>
                  </li>
                ))}
              </ul>
            </Box>
          )}
        </div>

        {/* Rail */}
        <div className="space-y-4">
          <RailCard title="Contact and GST" action={<TextBtn onClick={() => setEditing("contact")}>Edit</TextBtn>}>
            <Rows>
              <Row label="Phone" value={c.phone ? prettyPhone(c.phone) : null} copy={c.phone} />
              {e.altPhone && <Row label="Alt. mobile" value={prettyPhone(e.altPhone)} copy={e.altPhone} />}
              <Row label="Email" value={c.email} copy={c.email} />
              <Row label="Location" value={l.location || null} />
              {c.address && c.address !== l.location && <Row label="Address" value={<span className="whitespace-normal">{c.address}</span>} />}
              <Row label="GSTIN" value={c.gstin || null} />
            </Rows>
            {gst && (
              <div className={cn("squircle mt-3 flex gap-2 rounded-lg px-3 py-2 text-[12px] leading-4", gst.ok ? "bg-success/[0.08] text-success-text" : "bg-warning/10 text-warning-text")}>
                <ShieldCheck className="h-4 w-4 flex-none" />
                {gst.ok
                  ? `Valid · ${stateName(gst.state) || "State"} (${gst.state}). ${gst.inter ? `Interstate from ${stateName(settings?.company?.stateCode) || "your state"}, so IGST.` : "Same state, so CGST plus SGST."}`
                  : "The GSTIN does not match its state code. Check it before quoting."}
              </div>
            )}
          </RailCard>

          <RailCard title="Lead details">
            <Rows>
              {e.reference && <Row label="Reference" value={e.reference} />}
              <Row label="Channel" value={<Badge tone="blue" className="h-5 gap-1"><ch.icon className="h-3 w-3" /> {l.flags.quote ? "Website RFQ" : ch.label}</Badge>} />
              {(l.units || l.qtyText) && <Row label="Quantity" value={l.units ? `${l.units.toLocaleString("en-IN")} units` : l.qtyText} />}
              {l.timeline && <Row label="Timeline" value={l.timeline} />}
              {e.rate && <Row label="Target rate" value={`₹${e.rate}`} />}
              <Row
                label="Tags"
                value={
                  <span className="flex flex-wrap gap-1">
                    {history?.invoices.length > 0 && <Badge tone="blue" className="h-5">Repeat buyer</Badge>}
                    {l.flags.artwork === "attached" && <Badge tone="emerald" className="h-5">Artwork</Badge>}
                    {(e.tags || []).map((t) => (
                      <Badge key={t} tone="blue" className="h-5">{t}</Badge>
                    ))}
                    <MiniButton tone="outline" onClick={(ev) => setMenu(ev.currentTarget)} className="rounded-full font-normal">+ Add</MiniButton>
                  </span>
                }
              />
            </Rows>
          </RailCard>

          {history && (history.quotes.length > 0 || history.invoices.length > 0) && (
            <RailCard title={`History with ${c.company || firstName(c.name) || "this customer"}`} action={history.master && <TextBtn onClick={() => navigate(`/customers/${history.master.id}`)}>Open customer</TextBtn>}>
              <div className="grid grid-cols-3 gap-2">
                <MiniTile label="Lifetime" value={compactRs(history.lifetime)} />
                <MiniTile label="Invoices" value={history.invoices.length} />
                <MiniTile label="Last order" value={history.last ? dayMonth(history.last) : "-"} />
              </div>
              <QuoteList quotes={history.quotes.filter((q) => q.enquiryId !== e.id).slice(0, 3)} onOpen={(q) => navigate(recordPath("quotation", q.id))} compact />
            </RailCard>
          )}

          {!l.rfq && (
            <Fold title="Internal notes" sub={e.notes?.trim() ? "Private to your team" : "None yet"}>
              <Textarea
                ai={{
                  purpose: "Private internal notes on a sales enquiry: what the customer wants, what was discussed, and the next step for the sales team",
                  context: () => ({ source: e.source, status: e.status, productInterest: e.productInterest, customerMessage: e.message }),
                  maxChars: 600,
                  onApplied: (notes) => actions.patch(e, { notes }),
                }}
                defaultValue={e.notes || ""}
                onBlur={(ev) => ev.target.value !== (e.notes || "") && actions.patch(e, { notes: ev.target.value })}
                placeholder="Enter internal notes"
                rows={4}
              />
            </Fold>
          )}

          {e.tracking && (e.tracking.userId || e.tracking.sessionId || e.tracking.utmSource) && (
            <Fold title="Source and attribution" sub={[e.tracking.utmSource, e.tracking.utmMedium, e.tracking.landingPage].filter(Boolean).join(" · ") || "Website session"}>
              <Rows>
                {Object.entries(e.tracking).filter(([, v]) => v && typeof v !== "object").map(([k, v]) => (
                  <Row key={k} label={k} value={<span className="break-all">{String(v)}</span>} />
                ))}
              </Rows>
            </Fold>
          )}
        </div>
      </div>

      <StickyActionBar
        pinned={false}
        left={
          canDelete && (
            <Button variant="dangerGhost" size="sm" onClick={remove}>
              <Trash2 className="h-3.5 w-3.5" /> Delete lead
            </Button>
          )
        }
      >
      </StickyActionBar>

      <ActionMenu open={!!menu} anchor={menu} onClose={() => setMenu(null)} sections={menu ? actions.menu(l, menu) : []} />
      {actions.element}
      <EditModal kind={editing} e={e} onClose={() => setEditing(null)} />
    </div>
  )
}

// ---- main column ----------------------------------------------------------


const TOUCH_ICON = { call: PhoneOutgoing, whatsapp: MessageCircle, email: Mail, meeting: Users, visit: MapPin, sample: Package }
// Disc and pill colours per outcome tone; the same four tones the dialog uses.
const TOUCH_TONE = {
  success: "bg-success/12 text-success-text",
  info: "bg-info/10 text-info-text",
  warning: "bg-warning/15 text-warning-text",
  danger: "bg-destructive/10 text-destructive-text",
}
const clock = (iso) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }).replace(/\b(am|pm)\b/i, (m) => m.toLowerCase())
const dayOf = (iso) => new Date(iso).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })
// One reading of a moment: "Today, 11:57 pm", "Yesterday, 4:10 pm", else "Sat, 12 Dec, 11:57 pm".
const whenFull = (iso, now = Date.now()) => {
  const d = Math.round((new Date(new Date(iso).toDateString()) - new Date(new Date(now).toDateString())) / 86400000)
  const day = d === 0 ? "Today" : d === -1 ? "Yesterday" : d === 1 ? "Tomorrow" : dayOf(iso)
  return `${day}, ${clock(iso)}`
}

// Follow-ups as a timeline of cards: what is scheduled next on top (with the
// button to act on it), then every logged touch, newest first, each with who
// did it, who was spoken to, how long, the note and what was planned next.
// Written by the Follow up dialog (lib/followUpLog.js).
function FollowUpTimeline({ e, thread, now, actions, limit, onAll }) {
  const touches = (thread?.touches || touchesOf(e)).slice().reverse()
  const shown = limit ? touches.slice(0, limit) : touches
  // Shared with a quotation: each entry says where it was logged.
  const shared = touches.some((t) => t.source === "quote")
  const next = thread?.next
  const scheduled = next?.record.followUpAt ? { at: new Date(next.at).toISOString(), label: next.label, overdue: next.at < now, on: next.source === "quote" ? next.record.number || "the quotation" : "" } : null
  const tries = attemptsOf({ activity: touches.slice().reverse() })
  const last = touches[0]
  return (
    <Box
      title="Follow-ups"
      sub={touches.length ? `${touches.length} logged${shared ? " on the lead and its quotations" : ""} · last ${whenFull(last.at, now).toLowerCase()}` : "Every call, message and visit, with what was agreed next."}
      action={limit ? null : <Button onClick={() => actions.logFollowUp(e, thread?.touches)}><ClipboardCheck className="h-4 w-4" /> Follow up</Button>}
    >
      {tries >= 2 && (
        <p className="squircle mb-3 flex items-center gap-2 rounded-xl bg-warning/12 px-3.5 py-2 text-[14px] font-medium text-warning-text">
          <AlertTriangle variant="Bold" className="h-4 w-4 flex-none" /> {tries} tries in a row without reaching them. Try WhatsApp, or a different time of day.
        </p>
      )}

      {scheduled && (
        <div className={cn("squircle mb-4 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-[20px] p-4", scheduled.overdue ? "bg-destructive/8" : "bg-primary/8")}>
          <span className={cn("grid h-11 w-11 flex-none place-items-center rounded-full", scheduled.overdue ? "bg-destructive/15 text-destructive-text" : "bg-primary/15 text-primary-text")}>
            <Calendar variant="Bold" className="h-6 w-6" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[12px] font-medium uppercase tracking-[0.04em] text-muted-foreground">Up next</p>
            <p className="truncate text-[16px] font-semibold leading-6 text-foreground">{scheduled.label}</p>
            <p className="text-[14px] text-muted-foreground">
              {whenFull(scheduled.at, now)}
              {e.owner ? ` · ${e.owner}` : ""}
              {scheduled.on ? ` · set on ${scheduled.on}` : ""}
            </p>
          </div>
          <span className={cn("rounded-full px-3 py-1 text-[12px] font-semibold", scheduled.overdue ? "bg-destructive/15 text-destructive-text" : "bg-primary/15 text-primary-text")}>{dueLabel(new Date(scheduled.at).getTime(), now)}</span>
          <Button onClick={() => actions.logFollowUp(e, thread?.touches)}>
            <ClipboardCheck className="h-4 w-4" /> Log it
          </Button>
        </div>
      )}

      <ol className="relative">
        {shown.map((t, i) => {
          const o = OUTCOMES[t.outcome]
          const Icon = TOUCH_ICON[t.type] || PhoneOutgoing
          const body = t.text && t.text !== o?.label ? t.text : ""
          const who = [t.by && `by ${t.by}`, t.spokeWith && `with ${t.spokeWith}`].filter(Boolean).join(" ")
          return (
            <li key={`${t.sourceId || ""}-${t.id}`} className="relative flex gap-3.5 pb-4 last:pb-0">
              {i < shown.length - 1 && <span aria-hidden="true" className="absolute bottom-0 left-[19px] top-11 w-px bg-line" />}
              <span className={cn("relative z-10 grid h-10 w-10 flex-none place-items-center rounded-full", TOUCH_TONE[o?.tone] || TOUCH_TONE.info)}>
                <Icon variant="Bold" className="h-5 w-5" />
              </span>
              <div className="squircle min-w-0 flex-1 rounded-[20px] bg-background px-4 py-3">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <p className="text-[14px] font-semibold text-foreground">{TYPE_LABEL[t.type] || "Follow-up"}</p>
                  {shared && t.source && <Badge tone="card">{t.source === "quote" ? t.sourceLabel : "Lead"}</Badge>}
                  {o && <Badge tone={o.tone}>{o.label}</Badge>}
                  <span className="ml-auto text-[12px] font-medium text-muted-foreground">{whenFull(t.at, now)}</span>
                </div>
                {(who || t.duration) && (
                  <p className="mt-1 flex flex-wrap items-center gap-x-3 text-[14px] text-muted-foreground">
                    {who && <span>{who}</span>}
                    {t.duration && <span className="inline-flex items-center gap-1"><Timer className="h-4 w-4" /> {t.duration}</span>}
                  </p>
                )}
                {body && <p className="mt-2 whitespace-pre-line border-l-2 border-line pl-3 text-[14px] leading-5 text-foreground">{body}</p>}
                {t.nextAt && (
                  <p className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-[12px] font-medium text-primary-text">
                    <ArrowRight variant="Bold" className="h-3.5 w-3.5" /> Next: {t.nextType ? TYPE_LABEL[t.nextType] : "Follow up"}, {whenFull(t.nextAt, now)}
                  </p>
                )}
              </div>
            </li>
          )
        })}
      </ol>

      {!scheduled && !shown.length && (
        <EmptyNote boxed>No follow-ups yet. Log the first call or message and set what happens next.</EmptyNote>
      )}
      {limit && touches.length > limit && (
        <LinkButton size="md" onClick={onAll} className="mt-3">
          See all {touches.length} follow-ups
        </LinkButton>
      )}
    </Box>
  )
}

function Box({ title, sub, action, children }) {
  return (
    <section className="squircle rounded-card bg-card p-[18px] max-sm:p-4">
      <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[16px] font-semibold leading-5 text-foreground">{title}</h2>
          {sub && <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>}
        </div>
        {action && <div className="flex flex-none items-center gap-2">{action}</div>}
      </header>
      {children}
    </section>
  )
}

function AskedTable({ l, lines, gst }) {
  const e = l.e
  if (!l.items.length) {
    return (
      <div className="phone-cards squircle relative overflow-x-auto rounded-xl border border-line">
        <table className="w-full min-w-[480px] text-left text-[14px]">
          <thead className="v2-head">
            <tr>
              <th>Item</th>
              <th className="text-right">Qty</th>
              <th className="text-right">Their rate</th>
              <th className="text-right">Est. amount</th>
            </tr>
          </thead>
          <tbody className="v2-body">
            {(l.askedItems.length ? l.askedItems : [{ product: "Not given yet", quantity: "" }]).map((it, i, list) => (
              <tr key={i}>
                <td>
                  <div className="font-medium text-foreground">{it.product}</div>
                  {it.notes && <div className="text-[12px] text-muted-foreground">{it.notes}</div>}
                </td>
                <td className="text-right tabular">{it.quantity || "-"}</td>
                <td className="text-right tabular">{e.rate ? `₹${e.rate}` : "-"}</td>
                <td className="text-right font-semibold tabular">{list.length === 1 && l.value > 0 && !l.quote ? rupees(l.value) : "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  }
  const total = lines.reduce((s, ln) => s + (ln.rate || 0) * (Number(ln.quantity) || 0), 0)
  return (
    <div className="phone-cards squircle relative overflow-x-auto rounded-xl border border-line">
      <table className="w-full min-w-[480px] text-left text-[14px]">
        <thead className="v2-head">
          <tr>
            <th>Item</th>
            <th className="text-right">Qty</th>
            <th className="text-right">Catalogue rate</th>
            <th className="text-right">Est. amount</th>
          </tr>
        </thead>
        <tbody className="v2-body">
          {lines.map((ln, i) => {
            const it = l.items[i] || {}
            return (
              <tr key={i}>
                <td>
                  <div className="font-medium text-foreground">{ln.description}</div>
                  <div className="text-[12px] text-muted-foreground">{[it.sku, it.category].filter(Boolean).join(" · ") || "Not in the catalogue"}</div>
                </td>
                <td className="text-right tabular">{Number(ln.quantity || 0).toLocaleString("en-IN")}</td>
                <td className="text-right tabular">{ln.rate ? `₹${ln.rate.toFixed(2)}` : <span className="text-warning-text">No rate</span>}</td>
                <td className="text-right font-semibold tabular">{ln.rate ? rupees(ln.rate * ln.quantity) : "-"}</td>
              </tr>
            )
          })}
          <tr className="bg-muted">
            <td className="font-semibold text-foreground">Estimated total, excl. GST{gst?.ok ? ` (${gst.inter ? "IGST" : "CGST + SGST"} applies)` : ""}</td>
            <td className="text-right font-semibold tabular">{l.units.toLocaleString("en-IN")}</td>
            <td />
            <td className="text-right font-semibold tabular">{rupees(total)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  )
}

const COMPOSER = [
  { key: "note", label: "Note", placeholder: "Add a note for the team.", button: "Save" },
  { key: "whatsapp", label: "WhatsApp", placeholder: "Type the message. It opens in WhatsApp and is logged here.", button: "Open WhatsApp" },
]
const FEED = [
  { key: "all", label: "All" },
  { key: "calls", label: "Calls" },
  { key: "notes", label: "Notes" },
  { key: "system", label: "System" },
]
const KIND = {
  note: { icon: Pencil, tone: "slate", title: "Note", filter: "notes" },
  call: { icon: PhoneOutgoing, tone: "blue", title: "Call logged", filter: "calls" },
  whatsapp: { icon: MessageCircle, tone: "emerald", title: "WhatsApp sent", filter: "calls" },
  followup: { icon: Calendar, tone: "amber", title: "Follow-up set", filter: "notes" },
  email: { icon: Mail, tone: "blue", title: "Email", filter: "calls" },
  meeting: { icon: Users, tone: "violet", title: "Meeting", filter: "calls" },
  visit: { icon: MapPin, tone: "violet", title: "Site visit", filter: "calls" },
  sample: { icon: Package, tone: "amber", title: "Sample", filter: "calls" },
  anu: { icon: Mic, tone: "violet", title: "Alisha call", filter: "calls" },
  system: { icon: Globe, tone: "slate", title: "", filter: "system" },
  quote: { icon: FileText, tone: "blue", title: "", filter: "system" },
}

function ActivityBox({ e, l, related, anuCalls, actions }) {
  const [mode, setMode] = useState("note")
  const [feed, setFeed] = useState("all")
  const [text, setText] = useState("")
  const [sending, setSending] = useState(false)

  const entries = useMemo(() => {
    const out = (e.activity || []).filter((a) => !OUTCOMES[a.outcome]).map((a) => {
      const o = OUTCOMES[a.outcome]
      // A logged follow-up reads "Call · No answer" with what comes next under the note.
      if (!o) return { ...a, kind: a.type }
      const next = a.nextAt ? `Next: ${a.nextType ? TYPE_LABEL[a.nextType] : "follow up"}, ${stamp(a.nextAt)}` : ""
      const body = a.text && a.text !== o.label ? a.text : ""
      return { ...a, kind: a.type, title: `${TYPE_LABEL[a.type] || "Follow-up"} · ${o.label}${a.spokeWith ? ` · with ${a.spokeWith}` : ""}${a.duration ? ` · ${a.duration}` : ""}`, text: [body, next].filter(Boolean).join("\n") }
    })
    for (const r of anuCalls) if (r.id !== e.id) out.push({ id: r.id, kind: "anu", at: r.createdAt, text: r.message || r.productInterest || "", by: "Alisha" })
    for (const q of related) out.push({ id: `q-${q.id}`, kind: "quote", at: q.createdAt || q.issueDate, title: `Quotation ${q.number} ${q.status === "draft" ? "drafted" : q.status}`, text: `${rupees(q.totals?.grandTotal)} incl. GST`, by: q.sellerName })
    out.push({
      id: "received",
      kind: "system",
      at: e.createdAt,
      title: l.flags.quote ? "Quote request received from the website" : l.flags.voice ? "Captured by Alisha on a call" : e.imported ? "Imported from a sheet" : `Received · ${e.source || "Direct"}`,
      text: l.items.length ? `${l.items.length} item${l.items.length === 1 ? "" : "s"}${l.flags.artwork === "attached" ? ` · artwork ${artworkName(e)} attached` : ""}` : "",
      by: e.imported ? "Import" : l.channel === "website" ? "Website" : l.flags.voice ? "Alisha" : "",
    })
    return out.filter((x) => x.at).sort((a, b) => new Date(b.at) - new Date(a.at))
  }, [e, l, related, anuCalls])

  const shown = feed === "all" ? entries : entries.filter((x) => KIND[x.kind]?.filter === feed)
  const current = COMPOSER.find((m) => m.key === mode)

  const submit = async () => {
    if (sending) return
    const t = text.trim()
    if (!t) return toast.error("Write something first")
    if (mode === "whatsapp") {
      const href = waHref(e.customer?.phone)
      if (!href) return toast.error("No WhatsApp number on this lead")
      window.open(`${href}?text=${encodeURIComponent(t)}`, "_blank", "noopener")
    }
    // A logged call answers the follow-up that was due, as the preview's does.
    setSending(true)
    const saved = await actions.logActivity(e, mode, t, {}, mode === "whatsapp" ? "Logged" : "Note saved")
    setSending(false)
    // Not saved: what was typed stays, to try again.
    if (saved) setText("")
  }

  return (
    <Box
      title="Notes and messages"
      sub="Team notes, WhatsApp and what the website and Alisha captured."
      action={
        <div className="flex flex-wrap items-center gap-2">
        <Segmented variant="track" items={FEED.map((f) => ({ value: f.key, label: f.label }))} value={feed} onChange={setFeed} />
        </div>
      }
    >
      <div id="composer" className="squircle rounded-xl border border-line">
        <Tabs variant="compact" className="border-b border-border px-3.5" items={COMPOSER.map((m) => ({ value: m.key, label: m.label }))} value={mode} onChange={setMode} />
        <div className="flex flex-wrap items-end gap-2 p-3">
          <BareTextarea
            value={text}
            onChange={(ev) => setText(ev.target.value)}
            placeholder={current.placeholder}
            rows={text.includes("\n") ? 3 : 1}
            onKeyDown={(ev) => ev.key === "Enter" && (ev.metaKey || ev.ctrlKey) && submit()}
            className="min-h-9 min-w-[200px] py-2"
          />
          {(
            <AiWriter
              value={text}
              onApply={setText}
              purpose={mode === "whatsapp" ? `A short, polite WhatsApp message from ${companyName(e.companyId) || "Ortex Industries"} sales to this lead` : "A short internal note on a sales lead for the team"}
              context={() => ({ asked: l.asked, quantity: e.quantity, status: e.status, customerMessage: e.message })}
              maxChars={400}
            />
          )}
          <Button size="sm" onClick={submit} disabled={sending}>
            {current.button}
          </Button>
        </div>
      </div>

      <ol className="mt-4">
        {shown.map((x, i) => {
          const k = KIND[x.kind] || KIND.system
          return (
            <li key={x.id} className="relative flex gap-3 pb-4">
              {i < shown.length - 1 && <span className="absolute bottom-0 left-[13px] top-7 w-px bg-border" />}
              <span className={cn("relative grid h-7 w-7 flex-none place-items-center rounded-full", toneBg(k.tone))}>
                <k.icon className="h-3.5 w-3.5" />
              </span>
              <div className="min-w-0 flex-1 pt-1">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className="text-[14px] font-semibold text-foreground">{x.title || k.title}</span>
                  <span className="text-[12px] text-muted-foreground">
                    {stamp(x.at)}
                    {x.by ? ` · ${x.by}` : ""}
                  </span>
                </div>
                {x.text && (
                  <p className={cn("mt-1 whitespace-pre-wrap text-[12px] leading-5", x.kind === "anu" ? "squircle rounded-xl bg-info/[0.06] px-3 py-2 text-foreground" : "text-muted-foreground")}>{x.text}</p>
                )}
              </div>
            </li>
          )
        })}
      </ol>
    </Box>
  )
}

const toneBg = (t) =>
  ({ blue: "bg-primary/10 text-primary-text", emerald: "bg-success/12 text-success-text", amber: "bg-warning/12 text-warning-text", violet: "bg-info/10 text-info-text" })[t] || "bg-background text-muted-foreground"

function QuoteList({ quotes, onOpen, compact }) {
  if (!quotes.length) return compact ? null : <EmptyNote>No quotations yet.</EmptyNote>
  return (
    <ul className={cn("divide-y divide-border", compact && "mt-3")}>
      {quotes.map((q) => {
        const s = QUOTATION_STATUS.find((x) => x.id === q.status)
        return (
          <li key={q.id}>
            <RowButton onClick={() => onOpen(q)} className="flex items-center gap-2.5 py-2.5 hover:opacity-80">
              <FileText className="h-4 w-4 flex-none text-muted-foreground" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-semibold text-foreground">{q.number}</span>
                <span className="block truncate text-[12px] text-muted-foreground">
                  {(q.lines || [])[0]?.description || "No lines"} · {dayMonth(q.issueDate)}
                </span>
              </span>
              <span className="flex flex-none flex-col items-end gap-1">
                <span className="text-[14px] font-semibold text-foreground tabular">{rupees(q.totals?.taxable)}</span>
                {s && <Badge tone={s.tone === "cyan" ? "blue" : s.tone}>{s.label}</Badge>}
              </span>
            </RowButton>
          </li>
        )
      })}
    </ul>
  )
}

// ---- rail -----------------------------------------------------------------

function RailCard({ title, action, children }) {
  return (
    <section className="squircle rounded-card bg-card p-[18px] max-sm:p-4">
      <header className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-[16px] font-semibold text-foreground">{title}</h2>
        {action}
      </header>
      {children}
    </section>
  )
}

function Fold({ title, sub, children }) {
  const [open, setOpen] = useState(false)
  return (
    <section className="squircle rounded-card bg-card">
      <RowButton onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex items-center gap-3 px-[18px] py-3.5">
        <span className="min-w-0 flex-1">
          <span className="block text-[14px] font-semibold text-foreground">{title}</span>
          <span className="block truncate text-xs text-muted-foreground">{sub}</span>
        </span>
        <ArrowRight className={cn("h-4 w-4 flex-none text-muted-foreground transition-transform", open && "rotate-90")} />
      </RowButton>
      {open && <div className="border-t border-border px-[18px] py-3.5">{children}</div>}
    </section>
  )
}

function MiniTile({ label, value, sub, danger, good }) {
  return (
    <div className="squircle min-w-0 rounded-xl bg-muted px-3 py-2.5">
      <div className="truncate text-[12px] text-muted-foreground">{label}</div>
      <div className={cn("truncate text-[18px] font-semibold leading-6 tabular", danger ? "text-destructive-text" : good ? "text-success-text" : "text-foreground")}>{value}</div>
      {sub && <div className="truncate text-[12px] text-muted-foreground">{sub}</div>}
    </div>
  )
}

const Rows = ({ children }) => <div className="space-y-3 text-[14px]">{children}</div>

function Row({ label, value, copy, action }) {
  return (
    <div className="flex items-center gap-3">
      <span className="w-[110px] flex-none text-[14px] text-muted-foreground">{label}</span>
      <span className="min-w-0 flex-1 truncate text-[14px] font-medium text-foreground">{value || <span className="font-normal text-subtle-foreground">Not given</span>}</span>
      {copy && (
        <TextBtn onClick={() => navigator.clipboard?.writeText(copy).then(() => toast.success(`${label} copied`))}>Copy</TextBtn>
      )}
      {action}
    </div>
  )
}

const TextBtn = ({ onClick, children, plain }) => (
  <LinkButton size="md" tone={plain ? "inherit" : "primary"} onClick={onClick} className="flex-none">
    {children}
  </LinkButton>
)

// ---- edit dialogs ---------------------------------------------------------

function EditModal({ kind, e, onClose }) {
  const [form, setForm] = useState(null)
  const [start, setStart] = useState(null) // the lead as the form opened: only what differs is saved
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    if (!kind) return
    const opened = { ...newEnquiry(), ...e, customer: { ...newEnquiry().customer, ...e.customer } }
    setForm(opened)
    setStart(opened)
    // Only when it opens: a background refresh hands over a new copy of the same
    // lead, and filling the form again would wipe what is being typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, e?.id])
  if (!kind || !form) return null
  const setC = (k, v) => setForm((f) => ({ ...f, customer: { ...f.customer, [k]: v } }))
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))
  // The customer rules (lib/validateCustomer.js). A problem the lead already had,
  // or a detail left blank, does not stop another correction.
  const found = kind === "contact" ? validateCustomer(form.customer) : {}
  const standing = kind === "contact" ? validateCustomer(start.customer) : {}
  const problem = (k) => (form.customer[k] && found[k] && found[k] !== standing[k] ? found[k] : undefined)
  const blocked = ["name", "company", "phone", "email", "gstin", "stateCode"].map(problem).find(Boolean)
  const changedOf = (now, was) => Object.fromEntries(Object.keys(now).filter((k) => JSON.stringify(now[k]) !== JSON.stringify(was[k])).map((k) => [k, now[k]]))
  const save = async () => {
    if (saving) return
    if (blocked) return toast.error(`Not saved. ${blocked}`)
    const { customer: _c, ...fields } = changedOf(form, start)
    const contact = changedOf(form.customer, start.customer)
    setSaving(true)
    try {
      await repo.update("enquiries", e.id, (now) => ({ ...fields, ...(Object.keys(contact).length ? { customer: { ...now.customer, ...contact } } : {}) }))
      toast.success("Saved")
      onClose()
    } catch (err) {
      toast.error(friendlyError(err, "Could not save"))
    } finally {
      setSaving(false)
    }
  }
  return (
    <Modal
      open
      onClose={onClose}
      title={kind === "contact" ? "Contact and GST" : "What they asked for"}
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose}>Cancel</Button>
          <Button size="sm" onClick={save} disabled={saving}>{saving ? "Saving…" : "Save"}</Button>
        </>
      }
    >
      {kind === "contact" ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Name" error={problem("name")}><Input value={form.customer.name} onChange={(ev) => setC("name", ev.target.value)} /></Field>
          <Field label="Company" error={problem("company")}><Input value={form.customer.company} onChange={(ev) => setC("company", ev.target.value)} /></Field>
          <Field label="Phone" error={problem("phone")}><Input value={form.customer.phone} onChange={(ev) => setC("phone", ev.target.value)} /></Field>
          <Field label="Alternate mobile"><Input value={form.altPhone || ""} onChange={(ev) => set("altPhone", ev.target.value)} /></Field>
          <Field label="Email" error={problem("email")}><Input type="email" value={form.customer.email} onChange={(ev) => setC("email", ev.target.value)} /></Field>
          <Field label="City"><Input value={form.customer.city || ""} onChange={(ev) => setC("city", ev.target.value)} /></Field>
          <Field label="GSTIN" error={problem("gstin")}><Input value={form.customer.gstin} onChange={(ev) => setC("gstin", ev.target.value.toUpperCase())} placeholder="Enter GSTIN" /></Field>
          <Field label="State code" error={problem("stateCode")} hint="e.g. 07 Delhi, 27 Maharashtra"><Input value={form.customer.stateCode} onChange={(ev) => setC("stateCode", ev.target.value)} placeholder="Enter state code" /></Field>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Source">
              <Select value={form.source} onChange={(ev) => set("source", ev.target.value)}>
                {[...new Set([form.source, ...LEAD_SOURCES].filter(Boolean))].map((s) => (
                  <option key={s} value={s}>{sourceLabel(s)}</option>
                ))}
              </Select>
            </Field>
            <Field label="Product interest">
              <Select value={form.productInterest} onChange={(ev) => set("productInterest", ev.target.value)}>
                <option value="">Not set</option>
                {[...new Set([form.productInterest, ...PRODUCT_CATEGORIES].filter(Boolean))].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </Select>
            </Field>
            <Field label="Quantity"><Input value={form.quantity} onChange={(ev) => set("quantity", ev.target.value)} placeholder="e.g. 5000" /></Field>
            <Field label="Rate" hint="Per piece, as discussed"><Input value={form.rate} onChange={(ev) => set("rate", ev.target.value)} placeholder="e.g. 6.50" /></Field>
          </div>
          <Field label="Message"><Textarea value={form.message} onChange={(ev) => set("message", ev.target.value)} rows={4} /></Field>
        </div>
      )}
    </Modal>
  )
}

// ---- helpers --------------------------------------------------------------

function artworkName(e) {
  try {
    const d = JSON.parse(e.notes || "")
    return d?.artwork?.fileName || d?.artworkError?.fileName || "Artwork"
  } catch {
    return "Artwork"
  }
}

function ageText(e, now) {
  const days = Math.floor((now - new Date(e.createdAt || now)) / 86400000)
  return days < 1 ? "Today" : `${days} day${days === 1 ? "" : "s"}`
}

function compactRs(v) {
  const n = Number(v) || 0
  if (n >= 1e7) return `₹${+(n / 1e7).toFixed(1)}Cr`
  if (n >= 1e5) return `₹${+(n / 1e5).toFixed(1)}L`
  return rupees(n)
}

