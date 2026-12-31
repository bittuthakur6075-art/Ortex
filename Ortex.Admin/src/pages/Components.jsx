// The Owner's component library (/components): every shared piece the console
// is drawn from, live, with the file that defines it and how many places call
// it (counted at every build by scripts/kitUsage.mjs). Change a piece in its
// file and every screen that calls it changes with it; a screen that draws the
// same look by hand does not, which is why the backlog merges those into the kit.
import { useMemo, useState } from "react"
import usage, { custom } from "virtual:kit-usage"
import { toast } from "sonner"
import PageHeader, { ActionBar } from "../components/layout/PageHeader"
import { ActionTile, askConfirm, askText, Avatar, BackButton, Badge, Banner, BareInput, BareSelect, BareTextarea, Button, Card, CardFooter, CardHeader, ChatBubble, ChatInput, Checkbox, Chip, ChipGroup, ChoiceCard, CloseButton, CountBadge, DayCell, Delta, Disclosure, Drawer, DropZone, EmptyNote, EmptyState, ExportButton, Field, FileInput, HeaderPill, IconButton, ImageButton, Input, InsetButton, Kbd, LinkButton, LiveDot, MenuItem, MiniButton, MiniInput, Modal, Money, OptionTile, Overlay, OverlaySelect, PageHeadSkeleton, PillTabs, PopoverPanel, PropertyRow, Radio, RoundButton, RowButton, SearchInput, Segmented, Select, showNotice, Skeleton, SortTh, Spinner, StatStripSkeleton, StatusBadge, Switch, TableFooter, TableSkeleton, TableWrap, Tabs, Textarea, ToolbarButton, TypingCaret, TypingDots, CheckField } from "../components/ui/Ui"
import * as Icons from "../components/ui/Icons"
import SectionCard from "../components/ui/SectionCard"
import Tooltip from "../components/ui/Tooltip"
import DateTimePicker from "../components/ui/DateTimePicker"
import { Advisory } from "../components/ui/Advisories"
import { AreaChart, BarChart, ColumnChart, DonutChart, PaceChart } from "../components/ui/Chart"
import {
  ActionMenu,
  Check,
  CursorBar,
  GroupRow,
  ListFooter,
  ListSearch,
  PhoneCard,
  RoundTool,
  SortMenu,
  FilterChip,
  InlineSelect,
  Initials,
  ListHeader,
  Pager,
  RowAction,
  SmartViews,
  StatusDot,
  StatusDropdown,
  Tag,
  ToolButton,
} from "../components/sales/ListParts"
import { DealDots, FactTile, MovePill, Pills, StatStrip } from "../components/sales/CrmParts"
import { Change, Dot, Kicker, MonthNav, PairBars, Panel, PanelLink, Pill, Row, Rows, Seg, Spark, SplitBar, Tile, Track, LegendItem, Block, Pair, Unset } from "../components/ui/Display"
import { StatusTimeline } from "../components/sales/StatusTimeline"
import { Section } from "../components/editors/DocumentEditorShell"
import ListTextarea from "../components/ui/ListTextarea"
import ClauseEditor from "../components/ui/ClauseEditor"
import RecordLink from "../components/ui/RecordLink"
import RecordMissing from "../components/ui/RecordMissing"
import LoadErrorBanner, { LoadFailed } from "../components/ui/LoadErrorBanner"
import { ImageViewer } from "../components/ui/ImageViewer"
import OrtyDisc from "../components/anu/OrtyDisc"
import AnuFace from "../components/anu/AnuFace"
import { ENQUIRY_STATUS, INVOICE_STATUS, QUOTATION_STATUS } from "../data/domain/schema"

const { Mail, MessageCircle, PhoneOutgoing, Pencil, Trash2, Plus, Download, Inbox, Users, Wallet, FileText, Star } = Icons

const UI = "src/components/ui/Ui.jsx"
const LIST = "src/components/sales/ListParts.jsx"
const CRM = "src/components/sales/CrmParts.jsx"
const DASH = "src/components/ui/Display.jsx"

const GROUPS = ["Foundations", "Buttons", "Forms", "Navigation", "Display", "Feedback", "Overlays", "Lists", "Dashboard", "Editors", "Charts", "Record pieces", "Custom (not shared)", "Icons"]
const EDIT = "src/components/editors/DocumentEditorShell.jsx"
const TIMELINE = "src/components/sales/StatusTimeline.jsx"

// Colour tokens (src/index.css). Brand colours are decided in .ortex/decisions.json.
const TOKENS = [
  ["primary", "Brand blue"], ["primary-hover", "Hover"], ["primary-pressed", "Pressed"], ["foreground", "Text"],
  ["muted-foreground", "Text 2"], ["subtle-foreground", "Text 3"], ["background", "Page"], ["card", "Card"],
  ["border", "Border"], ["line", "List line"], ["success", "Success"], ["warning", "Warning"],
  ["destructive", "Danger"], ["info", "Info"], ["whatsapp", "WhatsApp"],
]

/** One piece: its name, where to change it, how often it is used, and the live demo. */
/** One state of a piece: its name over it; `force` holds hover, focus or active on (index.css). */
function St({ label, force, children }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="text-[12px] text-muted-foreground">{label}</span>
      <div className={force ? `force-${force}` : undefined}>{children}</div>
    </div>
  )
}

/** A matrix: one row per variant, one column per state. */
function StateTable({ rows, cols, render }) {
  return (
    <div className="w-full overflow-x-auto">
      <table className="w-full border-separate border-spacing-x-3 border-spacing-y-2">
        <thead>
          <tr>
            <th />
            {cols.map(([label]) => <th key={label} className="text-left text-[12px] font-medium text-muted-foreground">{label}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r}>
              <td className="whitespace-nowrap text-[12px] text-muted-foreground">{r}</td>
              {cols.map(([label, force]) => <td key={label}><div className={force ? `force-${force}` : undefined}>{render(r, label)}</div></td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

const POINTER = [["Default"], ["Hover", "hover"], ["Focus", "focus"], ["Pressed", "active"], ["Disabled"]]

function Entry({ name, names, file, note, states, children }) {
  const counted = (names || [name]).map((n) => ({ n, u: usage[n] })).filter((x) => x.u)
  const uses = counted.reduce((s, x) => s + x.u.uses, 0)
  const files = counted.reduce((s, x) => s + x.u.files, 0)
  const twice = counted.filter((x) => (x.u.defined || 1) > 1)
  return (
    <Card className="gap-4 p-5" data-entry={name}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-[16px] font-semibold text-foreground">{name}</h3>
          {note && <p className="mt-0.5 text-[14px] text-muted-foreground">{note}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {names?.length === 0 ? null : uses > 0 ? (
            <Badge tone="blue">
              Used {uses} {uses === 1 ? "time" : "times"} in {files} {files === 1 ? "file" : "files"}
            </Badge>
          ) : (
            <Badge tone="slate">Not used yet</Badge>
          )}
          {twice.length > 0 && <Badge tone="amber">Also drawn elsewhere: {twice.map((x) => x.n).join(", ")}</Badge>}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">{children}</div>
      {states && (
        <div className="flex flex-col gap-3 border-t border-line pt-4">
          <Kicker>States</Kicker>
          <div className="flex flex-wrap items-start gap-x-6 gap-y-4">{states}</div>
        </div>
      )}
      <p className="text-[12px] text-muted-foreground">
        Change it in <code className="rounded bg-muted px-1.5 py-0.5 text-foreground">{file}</code>
      </p>
    </Card>
  )
}

// ---- demos that need state ----------------------------------------------------

function TabsDemo() {
  const [v, setV] = useState("open")
  const items = [{ value: "open", label: "Open" }, { value: "won", label: "Won" }, { value: "lost", label: "Lost" }]
  return <Tabs items={items} value={v} onChange={setV} className="w-full" />
}

function PillTabsDemo() {
  const [v, setV] = useState("today")
  return <PillTabs items={[{ value: "today", label: "Today", count: 4 }, { value: "week", label: "This week", count: 12 }, { value: "all", label: "All" }]} value={v} onChange={setV} />
}

function SegmentedDemo() {
  const [v, setV] = useState("list")
  return <Segmented items={[{ value: "list", label: "List" }, { value: "board", label: "Board" }]} value={v} onChange={setV} />
}

function ChipDemo() {
  const [v, setV] = useState("all")
  return (
    <ChipGroup>
      {["all", "mine", "overdue"].map((k) => (
        <Chip key={k} active={v === k} onClick={() => setV(k)}>
          {k === "all" ? "All" : k === "mine" ? "Mine" : "Overdue"}
        </Chip>
      ))}
    </ChipGroup>
  )
}

function PillsDemo() {
  const [v, setV] = useState("due")
  return <Pills items={[{ key: "due", label: "Due", count: 6 }, { key: "later", label: "Later", count: 14 }, { key: "done", label: "Done", count: 31 }]} value={v} onChange={setV} />
}

function SmartViewsDemo() {
  const [v, setV] = useState("new")
  const views = [
    { key: "new", label: "New today", value: 8, tone: "blue" },
    { key: "follow", label: "Follow up", value: 12, sub: "3 overdue", alert: true, tone: "rose" },
    { key: "quoted", label: "Quoted", value: 21, tone: "violet" },
  ]
  return <SmartViews views={views} value={v} onChange={setV} className="w-full md:grid-cols-3" />
}

function SwitchDemo() {
  const [on, setOn] = useState(true)
  return <Switch checked={on} onChange={setOn} label="Send reminders" />
}

function SelectDemo() {
  const [v, setV] = useState("18")
  return (
    <Field label="GST rate" className="w-64">
      <Select value={v} onChange={(e) => setV(e.target.value)}>
        <option value="0">0%</option>
        <option value="5">5%</option>
        <option value="18">18%</option>
        <option value="40">40%</option>
      </Select>
    </Field>
  )
}

function DateDemo() {
  const [v, setV] = useState(null)
  return <DateTimePicker value={v} onChange={setV} className="w-72" />
}

function CheckDemo() {
  const [on, setOn] = useState(true)
  return <Check checked={on} onChange={setOn} label="Select this row" />
}

function InlineSelectDemo() {
  const [v, setV] = useState("new")
  return <InlineSelect label="Sort" value={v} onChange={setV} options={[{ value: "new", label: "Newest" }, { value: "old", label: "Oldest" }, { value: "az", label: "A to Z" }]} />
}

function StatusDropdownDemo() {
  const [v, setV] = useState("contacted")
  const tones = Object.fromEntries(ENQUIRY_STATUS.map((s) => [s.id, s.tone]))
  return <StatusDropdown value={v} statuses={ENQUIRY_STATUS} tones={tones} onChange={setV} />
}

function ActionMenuDemo() {
  const [anchor, setAnchor] = useState(null)
  const sections = [
    { items: [{ icon: Pencil, label: "Edit", onSelect: () => {} }, { icon: Download, label: "Download PDF", onSelect: () => {} }] },
    { items: [{ icon: Trash2, label: "Delete", danger: true, onSelect: () => {} }] },
  ]
  return (
    <>
      <Button variant="outline" onClick={(e) => setAnchor(anchor ? null : e.currentTarget)}>
        Open the menu
      </Button>
      <ActionMenu open={!!anchor} anchor={anchor} onClose={() => setAnchor(null)} sections={sections} />
    </>
  )
}

function ModalDemo() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>Open a modal</Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Mark invoice as paid"
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={() => setOpen(false)}>Mark paid</Button>
          </>
        }
      >
        <p className="text-[14px] text-foreground">A modal asks one question or holds one short form.</p>
      </Modal>
    </>
  )
}

function DrawerDemo() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>Open a drawer</Button>
      <Drawer open={open} onClose={() => setOpen(false)} title="New lead" subtitle="A drawer holds a longer form" footer={<Button onClick={() => setOpen(false)}>Save</Button>}>
        <div className="space-y-4">
          <Field label="Name"><Input placeholder="Customer name" /></Field>
          <Field label="Phone"><Input placeholder="10 digits" /></Field>
        </div>
      </Drawer>
    </>
  )
}

function TableDemo() {
  const [sort, setSort] = useState({ key: "name", desc: false })
  const [page, setPage] = useState(1)
  const rows = [
    { name: "Aarav Traders", city: "Delhi", amount: 48500 },
    { name: "Bharat Gifts", city: "Noida", amount: 12900 },
    { name: "Crescent Corp", city: "Gurugram", amount: 230000 },
  ].sort((a, b) => (a[sort.key] > b[sort.key] ? 1 : -1) * (sort.desc ? -1 : 1))
  const onSort = (key) => setSort((s) => ({ key, desc: s.key === key ? !s.desc : false }))
  return (
    <TableWrap className="w-full">
      <table className="w-full text-left">
        <thead className="mt-head">
          <tr>
            <SortTh sortKey="name" sort={sort} onSort={onSort}>Customer</SortTh>
            <SortTh sortKey="city" sort={sort} onSort={onSort}>City</SortTh>
            <SortTh sortKey="amount" sort={sort} onSort={onSort} align="right">Amount</SortTh>
          </tr>
        </thead>
        <tbody className="mt-body">
          {rows.map((r) => (
            <tr key={r.name}>
              <td>{r.name}</td>
              <td>{r.city}</td>
              <td className="text-right"><Money value={r.amount} /></td>
            </tr>
          ))}
        </tbody>
      </table>
      <TableFooter page={page} pageCount={3} total={27} pageSize={10} onPage={setPage} onPageSize={() => {}} />
    </TableWrap>
  )
}

function PagerDemo() {
  const [page, setPage] = useState(2)
  return (
    <div className="w-full rounded-card bg-card">
      <Pager page={page} pageSize={25} total={559} noun="leads" onPage={setPage} onPageSize={() => {}} shortcuts={[["J", "Next row"], ["K", "Previous row"]]} />
    </div>
  )
}

function SegDemo() {
  const [v, setV] = useState("month")
  return <Seg items={[{ value: "week", label: "Week" }, { value: "month", label: "Month" }, { value: "year", label: "Year" }]} value={v} onChange={setV} />
}

function MonthNavDemo() {
  const [m, setM] = useState(0)
  const d = new Date(2026, 11 + m, 1)
  return <MonthNav label={d.toLocaleDateString("en-IN", { month: "long", year: "numeric" })} onPrev={() => setM(m - 1)} onNext={() => setM(m + 1)} canNext={m < 0} onToday={() => setM(0)} isCurrent={m === 0} />
}

function SortMenuDemo() {
  const presets = [{ value: "new", label: "Newest", sort: { key: "date", desc: true } }, { value: "az", label: "A to Z", sort: { key: "name", desc: false } }]
  const [sort, setSort] = useState(presets[0].sort)
  return <SortMenu presets={presets} sort={sort} setSort={setSort} />
}

function TimelineDemo() {
  const [at, setAt] = useState(1)
  const steps = ENQUIRY_STATUS.filter((x) => x.id !== "lost").map((x, i) => ({ id: x.id, label: x.label, when: i <= at ? new Date(2026, 11, 10 + i).toISOString() : null }))
  return <div className="w-full"><StatusTimeline steps={steps} reached={at} onPick={(id) => setAt(steps.findIndex((x) => x.id === id))} /></div>
}

function ListTextareaDemo() {
  const [v, setV] = useState("1. Prices are ex-works Delhi\n2. Delivery in 7 working days")
  return <ListTextarea className="w-full max-w-lg" value={v} onChange={(e) => setV(e.target.value)} />
}

function ClauseDemo() {
  const [v, setV] = useState("1. 50% advance with the order\n2. Balance before dispatch")
  return <div className="w-full max-w-xl"><ClauseEditor value={v} onChange={setV} suggestions={[{ id: "gst", label: "GST", text: "GST extra as applicable" }, { id: "freight", label: "Freight", text: "Freight extra" }]} /></div>
}

function ImageViewerDemo() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>Open the viewer</Button>
      <ImageViewer open={open} images={["/logo.svg"]} alt="Ortex logo" onClose={() => setOpen(false)} />
    </>
  )
}

// Pieces that need a real record or the live database to show: listed with
// where to see them working, never drawn here (no reads or writes from this page).
function ChoicesDemo() {
  const [tick, setTick] = useState(true)
  const [role, setRole] = useState("sales")
  return (
    <div className="flex w-full flex-col gap-3">
      <label className="flex items-center gap-2 text-[14px] text-foreground"><Checkbox checked={tick} onChange={(e) => setTick(e.target.checked)} /> Email them the login details</label>
      <label className="flex items-center gap-2 text-[14px] text-foreground"><Radio name="components-radio" checked={role === "sales"} onChange={() => setRole("sales")} /> Sales</label>
      <div className="grid max-w-xl gap-2 sm:grid-cols-2">
        <ChoiceCard name="components-role" label="Sales Executive" description="Leads, customers and quotations" checked={role === "sales"} onChange={() => setRole("sales")} />
        <ChoiceCard name="components-role" label="Accounts" description="Billing and payroll" checked={role === "accounts"} onChange={() => setRole("accounts")} />
      </div>
    </div>
  )
}

function OverlayDemo() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>Open a full-screen layer</Button>
      <Overlay open={open} onClose={() => setOpen(false)} label="Example layer" className="z-[70] grid place-items-center bg-primary">
        <div className="flex flex-col items-center gap-4 text-primary-foreground">
          <p className="text-[20px] font-semibold">A full-screen layer. Escape closes it.</p>
          <Button variant="onDark" onClick={() => setOpen(false)}>Close</Button>
        </div>
      </Overlay>
    </>
  )
}

function AskDemo() {
  return (
    <>
      <Button variant="outline" onClick={async () => toast((await askConfirm({ title: "Delete this product?", message: "This cannot be undone.", confirmLabel: "Delete", tone: "danger" })) ? "You chose Delete" : "You cancelled")}>askConfirm</Button>
      <Button variant="outline" onClick={async () => { const why = await askText({ title: "Undo this adjustment?", label: "Why" }); toast(why === null ? "You cancelled" : `You wrote: ${why || "(nothing)"}`) }}>askText</Button>
      <Button variant="outline" onClick={() => showNotice({ title: "This invoice cannot be deleted", message: "It has payments. Mark it cancelled instead." })}>showNotice</Button>
    </>
  )
}

function DropDemo() {
  const [name, setName] = useState("")
  return (
    <div className="flex w-full flex-col gap-3">
      <DropZone accept=".xlsx,.xls,.csv" icon={Icons.FileSpreadsheet} title={(drag) => (drag ? "Drop it here" : "Drop your Excel file here, or click to choose")} hint=".xlsx, .xls or .csv" onFiles={(f) => setName(f[0]?.name || "")} className="max-w-md" />
      <DropZone size="row" accept="image/*" icon={Icons.ImageIcon} title="Add a photo" onFiles={(f) => setName(f[0]?.name || "")} className="max-w-md" />
      <label className="w-fit"><Button variant="outline" size="sm" onClick={(e) => e.currentTarget.nextElementSibling?.click()}>Choose a photo</Button><FileInput accept="image/*" onFiles={(f) => setName(f[0]?.name || "")} /></label>
      {name && <p className="text-[12px] text-muted-foreground">Chosen: {name}</p>}
    </div>
  )
}

function SegTrackDemo() {
  const [v, setV] = useState("all")
  const [ch, setCh] = useState("whatsapp")
  return (
    <div className="flex w-full flex-col items-start gap-3">
      <Segmented variant="track" items={[{ value: "all", label: "All" }, { value: "calls", label: "Calls" }, { value: "notes", label: "Notes" }]} value={v} onChange={setV} />
      <Segmented variant="track" size="md" fill className="max-w-md" items={[{ value: "whatsapp", label: "WhatsApp", icon: MessageCircle, iconClassName: "text-success-text" }, { value: "email", label: "Email", icon: Mail }]} value={ch} onChange={setCh} />
    </div>
  )
}

function DayCellDemo() {
  const [day, setDay] = useState(3)
  return (
    <div className="flex flex-wrap items-start gap-6">
      <div className="grid grid-cols-4 gap-1.5">
        {[["P", "bg-success/12 text-success-text"], ["A", "bg-destructive/10 text-destructive-text"], ["L", "bg-info/10 text-info-text"], ["WO", "bg-subtle text-muted-foreground"]].map(([k, tone]) => (
          <DayCell key={k} size="dot" tone={tone} aria-label={k}>{k}</DayCell>
        ))}
      </div>
      <div className="grid w-64 grid-cols-4 gap-1.5">
        {[1, 2, 3, 4].map((d) => <DayCell key={d} tone={d === 2 ? "bg-success/12 text-success-text" : "bg-subtle text-muted-foreground"} today={d === day} onClick={() => setDay(d)}>{d}</DayCell>)}
      </div>
    </div>
  )
}

const ON_ITS_PAGE = [
  ["StickyActionBar", TIMELINE, "The save bar at the foot of a lead page."],
  ["EditorHeader and EditorFooter", EDIT, "The invoice editor's header and save bar.", ["EditorHeader", "EditorFooter"]],
  ["HeaderBand", "src/components/layout/PageHeader.jsx", "The white band behind a record page's header."],
  ["Scrim", UI, "The dimmed backdrop behind every Modal and Drawer."],
  ["CompanyChip and CompanyField", "src/components/ui/CompanyChip.jsx", "Lists in All companies view, and the Company field in every editor.", ["CompanyChip", "CompanyField"]],
  ["AiWriter", "src/components/ui/AiWriter.jsx", "Write with AI in product and quotation fields (calls the AI, so not run here)."],
  ["RecordActivity", "src/components/ui/RecordActivity.jsx", "Who made and changed a customer, lead, quotation, invoice or payment."],
  ["DealChain", "src/components/sales/DealChain.jsx", "Lead, quotation and invoice links on a record page."],
  ["LogFollowUp", "src/components/sales/LogFollowUp.jsx", "The Follow up dialog on leads and quotations."],
  ["CustomerPicker, CustomerFields and ShipToFields", "src/components/editors/", "The customer block of the quotation and invoice editors.", ["CustomerPicker", "CustomerFields", "ShipToFields"]],
  ["LineItemsEditor", "src/components/editors/LineItemsEditor.jsx", "The items table of quotations and invoices."],
  ["LivePreview", "src/components/editors/LivePreview.jsx", "The invoice editor's live A4 preview."],
  ["FixSummary", "src/components/editors/FixSummary.jsx", "\"N things to fix\" in an editor's save bar."],
  ["ImageField and PhotoStudioModal", "src/components/editors/", "Product photos and the AI photo studio.", ["ImageField", "PhotoStudioModal"]],
  ["ProductImport and EnquiryImport", "src/components/editors/", "Excel imports on Products and Leads.", ["ProductImport", "EnquiryImport"]],
  ["DocumentView, ReceiptView and CompanyMark", "src/components/documents/", "Printed quotations, invoices and receipts.", ["DocumentView", "ReceiptView", "CompanyMark"]],
  ["PasswordCard", "src/components/ui/PasswordCard.jsx", "My profile, Change password."],
  ["OfficeMap", "src/components/ui/OfficeMap.jsx", "A work site's pin in the attendance settings."],
].map(([name, file, note, names]) => ({ group: "Record pieces", name, names: names || [name], file, note, demo: () => <p className="text-[14px] text-muted-foreground">Needs a real record, so it is shown on its own page, not here.</p> }))

// ---- custom pieces: drawn by hand on screens, not shared yet ------------------------

/** A hand-drawn look: a sample of how it is drawn today, and every file drawing it. */
function CustomEntry({ name, pattern, note, shared }) {
  const c = custom[pattern] || { count: 0, files: [] }
  const [open, setOpen] = useState(false)
  return (
    <Card className="gap-4 p-5" data-entry={name}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-[16px] font-semibold text-foreground">{name}</h3>
          {note && <p className="mt-0.5 text-[14px] text-muted-foreground">{note}</p>}
        </div>
        <Badge tone={c.count ? "amber" : "emerald"}>{c.count ? `Drawn by hand ${c.count} ${c.count === 1 ? "time" : "times"} in ${c.files.length} ${c.files.length === 1 ? "file" : "files"}` : "None left"}</Badge>
      </div>
      <p className="text-[12px] text-muted-foreground">
        Use instead: <span className="font-semibold text-foreground">{shared}</span>.{" "}
        {c.files.length > 0 && (
          <LinkButton strong onClick={() => setOpen(!open)}>
            {open ? "Hide the files" : "Show the files"}
          </LinkButton>
        )}
      </p>
      {open && (
        <ul className="grid gap-1 sm:grid-cols-2">
          {c.files.map((file) => (
            <li key={file}><code className="rounded bg-muted px-1.5 py-0.5 text-[12px] text-foreground">src/{file}</code></li>
          ))}
        </ul>
      )}
    </Card>
  )
}

// What screens used to draw by hand, each with the shared piece that replaced it.
// customUsage() counts the pattern in every screen at each build: anything above
// zero is a screen that a kit change does not reach.
const CUSTOM = [
  { name: "Checkboxes", pattern: "checkbox", shared: "Checkbox (or Check in a list row)" },
  { name: "Radio buttons", pattern: "radio", shared: "Radio or ChoiceCard" },
  { name: "Line tabs on record pages", pattern: "lineTabs", shared: "Tabs variant=\"record\"" },
  { name: "Badges and counts", pattern: "badge", shared: "Badge, CountBadge, MovePill or Tag" },
  { name: "Empty text", pattern: "emptyText", shared: "EmptyNote or EmptyState" },
  { name: "Cards", pattern: "card", shared: "Card, PopoverPanel or ChatBubble" },
  { name: "File drop zones", pattern: "dropZone", shared: "DropZone" },
  { name: "File pickers", pattern: "fileInput", shared: "FileInput" },
  { name: "Expandable sections", pattern: "accordion", shared: "Disclosure" },
  { name: "Browser pop-ups", pattern: "confirmPopup", shared: "askConfirm, askText or showNotice" },
  { name: "Full-screen overlays", pattern: "overlay", shared: "Modal, Drawer or Overlay" },
  { name: "Pulsing placeholders", pattern: "pulse", shared: "Skeleton or LiveDot" },
  { name: "Round icon buttons", pattern: "roundButton", shared: "RoundButton" },
  { name: "Initials", pattern: "initials", shared: "Avatar or Initials" },
  { name: "Buttons drawn by hand", pattern: "rawButton", shared: "Button, RoundButton, LinkButton, MiniButton, MenuItem, RowButton, ImageButton, Chip, OptionTile or DayCell" },
  { name: "Fields drawn by hand", pattern: "rawField", shared: "Input, Textarea, Select, BareInput, BareTextarea, ChatInput, MiniInput, OverlaySelect or BareSelect" },
  { name: "Key labels", pattern: "rawKbd", shared: "Kbd" },
].map((e) => ({ ...e, group: "Custom (not shared)" }))

// ---- the library -------------------------------------------------------------------

const ENTRIES = [
  // Foundations
  {
    group: "Foundations",
    name: "Colour tokens",
    names: [],
    file: "src/index.css (brand colours: .ortex/decisions.json, then node .ortex/engine/sync.mjs)",
    note: "Every colour on screen comes from these. Change a token and everything using it follows.",
    demo: () =>
      TOKENS.map(([t, label]) => (
        <div key={t} className="flex w-36 items-center gap-2.5">
          <span className="h-9 w-9 flex-none rounded-lg border border-border" style={{ background: `hsl(var(--${t}))` }} />
          <span className="min-w-0">
            <span className="block truncate text-[14px] font-medium text-foreground">{label}</span>
            <span className="block truncate text-[12px] text-muted-foreground">--{t}</span>
          </span>
        </div>
      )),
  },
  {
    group: "Foundations",
    name: "Type sizes",
    names: [],
    file: "src/index.css (--text-meta, --text-ui, --text-title)",
    note: "Even sizes only, never under 12px (ui-guard checks).",
    demo: () => (
      <div className="space-y-1.5">
        <p className="text-[12px] text-muted-foreground">12px: labels, meta and table heads</p>
        <p className="text-[14px] text-foreground">14px: body text and controls</p>
        <p className="text-[16px] font-semibold text-foreground">16px: card titles</p>
        <p className="text-[20px] font-semibold text-foreground">20px: figures</p>
        <p className="text-[24px] font-semibold text-foreground">24px: page titles</p>
      </div>
    ),
  },

  // Buttons
  {
    group: "Buttons",
    name: "Button",
    file: UI,
    note: "Three sizes only (sm 30px, md 40px, lg 50px). Pick a variant, never restyle one on a page.",
    demo: () => (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {["primary", "secondary", "outline", "ghost", "subtle", "danger", "dangerGhost", "dangerTonal", "success"].map((v) => (
            <Button key={v} variant={v}>{v}</Button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button size="sm">Small</Button>
          <Button>Medium</Button>
          <Button size="lg">Large</Button>
          <Button icon aria-label="Add"><Plus className="h-4 w-4" /></Button>
          <Button disabled>Disabled</Button>
        </div>
      </div>
    ),
  },
  {
    group: "Buttons",
    name: "RoundButton and RowAction",
    names: ["RoundButton", "RowAction"],
    file: `${UI} (RoundButton), ${LIST} (RowAction)`,
    note: "The 36px round action on every row and record: Call, WhatsApp, then More.",
    demo: () => (
      <>
        <RoundButton tone="primary" aria-label="Call"><PhoneOutgoing variant="Bold" className="h-[18px] w-[18px]" /></RoundButton>
        <RoundButton tone="whatsapp" aria-label="WhatsApp"><MessageCircle variant="Bold" className="h-[18px] w-[18px]" /></RoundButton>
        <RoundButton tone="info" aria-label="Email"><Mail variant="Bold" className="h-[18px] w-[18px]" /></RoundButton>
        <RoundButton tone="success" aria-label="Done"><Icons.CheckCircle2 variant="Bold" className="h-[18px] w-[18px]" /></RoundButton>
        <RoundButton tone="destructive" aria-label="Delete"><Trash2 variant="Bold" className="h-[18px] w-[18px]" /></RoundButton>
        <RoundButton tone="neutral" aria-label="Star"><Star className="h-[18px] w-[18px]" /></RoundButton>
        <RowAction icon={PhoneOutgoing} label="Call" tone="blue" onClick={() => {}} />
        <RowAction icon={MessageCircle} label="WhatsApp" tone="green" onClick={() => {}} />
      </>
    ),
  },
  {
    group: "Buttons",
    name: "Other buttons",
    names: ["IconButton", "BackButton", "CloseButton", "ToolbarButton", "ExportButton", "ToolButton"],
    file: `${UI}; ToolButton in ${LIST}`,
    demo: () => (
      <>
        <IconButton icon={Pencil} label="Edit" />
        <BackButton onClick={() => {}} />
        <CloseButton onClick={() => {}} />
        <ToolbarButton>Filters</ToolbarButton>
        <ExportButton onClick={() => {}} />
        <ToolButton count={2}>Columns</ToolButton>
      </>
    ),
  },

  // Forms
  {
    group: "Forms",
    name: "Field and Input",
    names: ["Field", "Input"],
    file: UI,
    note: "Field ties the label, hint and error to its control.",
    demo: () => (
      <div className="grid w-full gap-4 sm:grid-cols-3">
        <Field label="Customer name" required><Input placeholder="Aarav Traders" /></Field>
        <Field label="GSTIN" hint="15 characters"><Input placeholder="07ABCDE1234F1Z5" /></Field>
        <Field label="Phone" error="Enter 10 digits"><Input defaultValue="98765" /></Field>
      </div>
    ),
  },
  {
    group: "Forms",
    name: "Input types",
    names: ["Input"],
    file: UI,
    note: "The same Input for dates, times, numbers and passwords: one look for all of them.",
    demo: () => (
      <div className="grid w-full gap-4 sm:grid-cols-4">
        <Field label="Date"><Input type="date" /></Field>
        <Field label="Time"><Input type="time" /></Field>
        <Field label="Quantity"><Input type="number" defaultValue={100} /></Field>
        <Field label="Password"><Input type="password" defaultValue="secret12" /></Field>
      </div>
    ),
  },
  { group: "Forms", name: "Textarea", file: UI, demo: () => <Textarea className="w-full max-w-lg" rows={3} placeholder="Notes for this lead" /> },
  { group: "Forms", name: "Select", file: UI, note: "A listbox drawn by the console, not the browser's own.", demo: () => <SelectDemo /> },
  { group: "Forms", name: "SearchInput", file: UI, demo: () => <SearchInput className="w-72" placeholder="Search leads" onClear={() => {}} /> },
  { group: "Forms", name: "Switch", file: UI, demo: () => <SwitchDemo /> },
  { group: "Forms", name: "DateTimePicker", file: "src/components/ui/DateTimePicker.jsx", demo: () => <DateDemo /> },
  { group: "Forms", name: "Check", file: LIST, note: "The row checkbox of the lists.", demo: () => <CheckDemo /> },

  // Navigation
  { group: "Navigation", name: "Tabs", file: UI, note: "The underline switch at the top of a hub page.", demo: () => <TabsDemo /> },
  { group: "Navigation", name: "PillTabs", file: UI, note: "A row of pages on the canvas.", demo: () => <PillTabsDemo /> },
  { group: "Navigation", name: "Segmented", file: UI, demo: () => <SegmentedDemo /> },
  { group: "Navigation", name: "Chip and ChipGroup", names: ["Chip", "ChipGroup"], file: UI, note: "Filters on the left of a toolbar.", demo: () => <ChipDemo /> },
  { group: "Navigation", name: "Pills", file: CRM, note: "Filter pills with counts (Follow-ups, Pipeline, Customers).", demo: () => <PillsDemo /> },
  { group: "Navigation", name: "SmartViews", file: LIST, note: "The saved views above a list.", demo: () => <SmartViewsDemo /> },
  { group: "Navigation", name: "InlineSelect", file: LIST, demo: () => <InlineSelectDemo /> },

  // Display
  {
    group: "Display",
    name: "Card",
    names: ["Card", "CardHeader", "CardFooter"],
    file: UI,
    demo: () => (
      <Card className="w-full max-w-md">
        <CardHeader title="Receivables" description="What customers owe" action={<Button size="sm" variant="outline">View</Button>} />
        <div className="px-5 pb-4 text-[14px] text-foreground"><Money value={482500} /> across 12 invoices</div>
        <CardFooter><span className="text-[12px] text-muted-foreground">Updated just now</span></CardFooter>
      </Card>
    ),
  },
  {
    group: "Display",
    name: "SectionCard",
    file: "src/components/ui/SectionCard.jsx",
    demo: () => (
      <SectionCard title="Company details" description="Printed on every document" className="w-full max-w-md">
        <PropertyRow label="GSTIN">07ABCDE1234F1Z5</PropertyRow>
        <PropertyRow label="State">Delhi (07)</PropertyRow>
      </SectionCard>
    ),
  },
  {
    group: "Display",
    name: "StatStrip, FactTile and Tile",
    names: ["StatStrip", "FactTile", "Tile"],
    file: `${CRM} (StatStrip, FactTile), ${DASH} (Tile)`,
    note: "Four ways of showing a figure: the backlog merges them into one look.",
    demo: () => (
      <div className="grid w-full gap-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <FactTile icon={Users} tone="info" label="Owner" value="S L Thakur" sub="Sales" />
          <Tile label="Open quotations" value="21" sub="₹8.4L" />
        </div>
        <StatStrip
          stats={[
            { label: "Due today", value: 6, icon: Inbox, tone: "warning" },
            { label: "Overdue", value: 3, icon: Icons.Clock, tone: "destructive" },
            { label: "Won this month", value: 9, icon: Icons.Trophy, tone: "success" },
          ]}
        />
      </div>
    ),
  },
  {
    group: "Display",
    name: "Badge and StatusBadge",
    names: ["Badge", "StatusBadge"],
    file: UI,
    note: "The status words come from data/domain/schema.js, so a status looks the same everywhere.",
    demo: () => (
      <div className="space-y-2.5">
        <div className="flex flex-wrap gap-2">
          {["blue", "amber", "violet", "emerald", "rose", "slate", "outline"].map((t) => (
            <Badge key={t} tone={t}>{t}</Badge>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          {QUOTATION_STATUS.map((s) => (
            <StatusBadge key={s.id} list={QUOTATION_STATUS} status={s.id} />
          ))}
        </div>
      </div>
    ),
  },
  {
    group: "Display",
    name: "Tag, MovePill, Pill, StatusDot and Dot",
    names: ["Tag", "MovePill", "Pill", "StatusDot", "Dot"],
    file: `${LIST} (Tag, StatusDot), ${CRM} (MovePill), ${DASH} (Pill, Dot)`,
    note: "Small labels drawn in three files: candidates to merge with Badge.",
    demo: () => (
      <>
        <Tag tone="rose">Overdue</Tag>
        <MovePill tone="warning">Due today</MovePill>
        <Pill tone="emerald">Paid</Pill>
        <StatusDot tone="blue">New</StatusDot>
        <Dot tone="amber" />
      </>
    ),
  },
  {
    group: "Display",
    name: "Avatar and Initials",
    names: ["Avatar", "Initials"],
    file: `${UI} (Avatar), ${LIST} (Initials)`,
    demo: () => (
      <>
        <Avatar name="Louis Sharma" className="h-10 w-10" />
        <Initials name="Priya Verma" size={40} />
        <Initials name="Rohit Kumar" size={32} />
      </>
    ),
  },
  { group: "Display", name: "Money and Delta", names: ["Money", "Delta"], file: UI, demo: () => (<><Money value={1234567} className="text-[20px] font-semibold" /><Money value={1234567} compact /><Delta value={12} /><Delta value={-4} /></>) },
  { group: "Display", name: "DealDots", file: CRM, note: "Lead, quotation, invoice, paid.", demo: () => <DealDots done={[true, true, false, false]} /> },
  { group: "Display", name: "Track", file: DASH, demo: () => <Track pct={64} className="w-64" /> },
  { group: "Display", name: "Kbd and PropertyRow", names: ["Kbd", "PropertyRow"], file: UI, demo: () => (<><span className="text-[14px] text-muted-foreground">Search <Kbd>Ctrl</Kbd> <Kbd>K</Kbd></span><div className="w-72"><PropertyRow label="Place of supply">Delhi (07)</PropertyRow></div></>) },
  { group: "Display", name: "Tooltip", file: "src/components/ui/Tooltip.jsx", note: "Any title or icon-only aria-label also shows one (GlobalTooltips).", demo: () => <Tooltip content="Shown on hover and focus"><Button variant="outline">Hover me</Button></Tooltip> },

  // Feedback
  {
    group: "Feedback",
    name: "Banner",
    file: UI,
    demo: () => (
      <div className="grid w-full gap-2">
        {["info", "success", "warning", "danger"].map((t) => (
          <Banner key={t} tone={t}>A {t} banner across the top of a card or page.</Banner>
        ))}
      </div>
    ),
  },
  {
    group: "Feedback",
    name: "Advisory",
    names: ["Advisory", "Advisories"],
    file: "src/components/ui/Advisories.jsx",
    note: "Advice before a call, phrased as the question to ask.",
    demo: () => (
      <div className="grid w-full gap-2">
        <Advisory tone="info">Ask which city the order ships to.</Advisory>
        <Advisory tone="warning">No GSTIN yet: ask for it before quoting.</Advisory>
      </div>
    ),
  },
  {
    group: "Feedback",
    name: "Toast",
    names: [],
    file: "sonner (the Toaster is mounted in src/App.jsx)",
    note: "The short message in the top right after a save or an error. Every screen calls toast(), so its look is set once in App.jsx.",
    demo: () => (
      <>
        <Button variant="outline" onClick={() => toast.success("Quotation saved")}>Success</Button>
        <Button variant="outline" onClick={() => toast.error("Could not save. Check the connection and try again.")}>Error</Button>
        <Button variant="outline" onClick={() => toast("Lead moved to Quoted")}>Plain</Button>
      </>
    ),
  },
  { group: "Feedback", name: "EmptyState", file: UI, note: "Thirteen screens still write their own empty text: the backlog moves them here.", demo: () => <EmptyState icon={Inbox} title="No leads yet" description="New enquiries from the website and calls appear here." action={<Button size="sm">Add a lead</Button>} className="w-full" /> },
  {
    group: "Feedback",
    name: "Loading: Skeleton, TableSkeleton, StatStripSkeleton, Spinner",
    names: ["Skeleton", "TableSkeleton", "StatStripSkeleton", "PageLoader", "Spinner"],
    file: UI,
    note: "Pages load as skeletons, never a centred spinner.",
    demo: () => (
      <div className="grid w-full gap-4">
        <div className="flex items-center gap-3"><Skeleton className="h-10 w-10 !rounded-full" /><Skeleton className="h-4 w-48" /><Spinner className="h-5 w-5" /></div>
        <StatStripSkeleton count={3} />
        <TableSkeleton rows={3} />
      </div>
    ),
  },

  // Overlays
  { group: "Overlays", name: "Modal", file: UI, note: "Focus moves in and stays; Escape closes the top one only.", demo: () => <ModalDemo /> },
  { group: "Overlays", name: "Drawer", file: UI, demo: () => <DrawerDemo /> },
  { group: "Overlays", name: "ActionMenu", file: LIST, note: "The More menu on rows and records.", demo: () => <ActionMenuDemo /> },
  { group: "Overlays", name: "StatusDropdown", file: LIST, demo: () => <StatusDropdownDemo /> },

  // Lists
  { group: "Lists", name: "Table, SortTh and TableFooter", names: ["TableWrap", "SortTh", "TableFooter"], file: `${UI} (header and rows: .mt-head and .mt-body in src/index.css)`, demo: () => <TableDemo /> },
  { group: "Lists", name: "Pager", file: LIST, note: "The footer of the V2 lists (Leads, Quotations, Customers...).", demo: () => <PagerDemo /> },
  { group: "Lists", name: "ListHeader and FilterChip", names: ["ListHeader", "FilterChip"], file: LIST, demo: () => (<div className="w-full space-y-3"><ListHeader title="Leads" summary="559 leads, 12 due today" /><FilterChip onClear={() => {}}>City: Delhi</FilterChip></div>) },

  // Charts
  // Lists (continued)
  {
    group: "Lists",
    name: "GroupRow and CursorBar",
    names: ["GroupRow", "CursorBar"],
    file: LIST,
    note: "A group heading inside a V2 list, and the blue bar on the row the keyboard is on.",
    demo: () => (
      <div className="w-full overflow-hidden rounded-card bg-card">
        <table className="w-full">
          <thead className="v2-head"><tr><th>Lead</th><th>Next step</th></tr></thead>
          <tbody className="v2-body">
            <GroupRow tone="rose" label="Overdue" count={2} hint="Oldest first" colSpan={2} />
            <tr className="relative"><td><CursorBar on />Aarav Traders</td><td>Call back</td></tr>
            <tr><td>Bharat Gifts</td><td>Send quotation</td></tr>
          </tbody>
        </table>
      </div>
    ),
  },
  { group: "Lists", name: "ListSearch, RoundTool and SortMenu", names: ["ListSearch", "RoundTool", "SortMenu"], file: LIST, note: "The V2 list toolbar.", demo: () => (<><ListSearch placeholder="Search leads" /><RoundTool icon={Download} label="Export" onClick={() => {}} /><SortMenuDemo /></>) },
  { group: "Lists", name: "ListFooter", file: LIST, demo: () => <div className="w-full rounded-card bg-card"><ListFooter shown={25} total={80} help="J and K move" onMore={() => {}} /></div> },
  {
    group: "Lists",
    name: "PhoneCard",
    file: LIST,
    note: "One row of a list on a phone, where the wide table is hidden.",
    demo: () => (
      <div className="w-full max-w-sm overflow-hidden rounded-card bg-card">
        <PhoneCard avatar={<Initials name="Aarav Traders" size={40} />} title="Aarav Traders" sub="QTN-2627-0042 · Delhi" amount={<Money value={48500} />} amountSub="Sent 2 days ago" status={<StatusDot tone="violet">Sent</StatusDot>} next="Follow up today" actions={<RowAction icon={PhoneOutgoing} label="Call" tone="blue" onClick={() => {}} />} onOpen={() => {}} />
      </div>
    ),
  },
  { group: "Lists", name: "StatusTimeline", file: TIMELINE, note: "The progress track on a lead or quotation page. Click a stage.", demo: () => <TimelineDemo /> },

  // Dashboard
  {
    group: "Dashboard",
    name: "Panel, PanelLink and Kicker",
    names: ["Panel", "PanelLink", "Kicker"],
    file: DASH,
    note: "The Dashboard's cards. Panel is drawn on Card.",
    demo: () => (
      <Panel title="Receivables" description="What customers owe" action={<PanelLink to="/billing">Open billing</PanelLink>} className="w-full max-w-md">
        <Kicker>Due this week</Kicker>
        <p className="text-[20px] font-semibold text-foreground"><Money value={185000} /></p>
      </Panel>
    ),
  },
  { group: "Dashboard", name: "Rows and Row", names: ["Rows", "Row"], file: DASH, demo: () => (<Rows className="w-full max-w-md"><Row><Dot tone="emerald" />Collected today<span className="ml-auto tabular"><Money value={42000} /></span></Row><Row><Dot tone="rose" />Overdue<span className="ml-auto tabular"><Money value={128000} /></span></Row></Rows>) },
  { group: "Dashboard", name: "Change", file: DASH, note: "The small up or down change pill.", demo: () => (<><Change d={{ dir: "up", pct: 12 }} /><Change d={{ dir: "down", pct: -6 }} /><Change d={{ dir: "up", pct: null }} /><Change d={{ dir: "flat" }} /></>) },
  { group: "Dashboard", name: "Seg", file: DASH, note: "The Dashboard's period switch (Segmented elsewhere).", demo: () => <SegDemo /> },
  { group: "Dashboard", name: "MonthNav", file: DASH, demo: () => <MonthNavDemo /> },
  { group: "Dashboard", name: "SplitBar", file: DASH, demo: () => <SplitBar className="w-full max-w-md" parts={[{ key: "p", label: "Paid", value: 62, tone: "emerald" }, { key: "d", label: "Due", value: 28, tone: "amber" }, { key: "o", label: "Overdue", value: 10, tone: "rose" }]} /> },
  { group: "Dashboard", name: "Spark", file: DASH, demo: () => <div className="w-40"><Spark values={[3, 5, 4, 8, 6, 9, 12]} /></div> },
  { group: "Dashboard", name: "PairBars", file: DASH, note: "Invoiced against collected.", demo: () => <div className="w-full max-w-xl"><PairBars height={180} format={(v) => `₹${Math.round(v / 1000)}k`} series={["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].map((label, i) => ({ label, invoiced: 120000 + i * 20000, collected: 90000 + i * 22000 }))} /></div> },
  { group: "Dashboard", name: "OrtyDisc and AnuFace", names: ["OrtyDisc", "AnuFace"], file: "src/components/anu/", note: "Orty as drawn in the panel, the chat avatar and the welcome.", demo: () => (<><OrtyDisc size={28} /><OrtyDisc size={48} /><AnuFace size={96} /></>) },

  // Editors
  {
    group: "Editors",
    name: "Section",
    names: ["Section"],
    file: EDIT,
    note: "A titled card on record and editor pages.",
    demo: () => (
      <div className="w-full">
        <Section title="Terms" description="Printed under the items" action={<Button size="sm" variant="outline">Use standard terms</Button>}>
          <p className="text-[14px] text-foreground">Section body.</p>
        </Section>
      </div>
    ),
  },
  { group: "Editors", name: "ActionBar", file: "src/components/layout/PageHeader.jsx", note: "PageHeader without the title, for a page shown as a tab.", demo: () => <div className="w-full"><ActionBar subtitle="27 invoices this month"><Button size="sm">New invoice</Button></ActionBar></div> },
  { group: "Editors", name: "ListTextarea", file: "src/components/ui/ListTextarea.jsx", note: "A textarea that keeps numbered and bulleted lists.", demo: () => <ListTextareaDemo /> },
  { group: "Editors", name: "ClauseEditor", file: "src/components/ui/ClauseEditor.jsx", note: "The quotation's terms, one clause a row.", demo: () => <ClauseDemo /> },
  { group: "Feedback", name: "LoadFailed and RecordMissing", names: ["LoadFailed", "RecordMissing"], file: "src/components/ui/LoadErrorBanner.jsx, RecordMissing.jsx", note: "A list that could not be read; an address whose record is not here.", demo: () => <div className="grid w-full gap-3"><LoadFailed error={new Error("Failed to fetch")} onRetry={() => {}} noun="Invoices" /><RecordMissing kind="quotation" noun="quotation" table="quotations" id="none" /></div> },
  { group: "Dashboard", name: "Block, Pair, Unset and LegendItem", names: ["Block", "Pair", "Unset", "LegendItem"], file: DASH, note: "The inside of a record drawer, and a chart's key.", demo: () => <div className="grid w-full max-w-md gap-4"><Block title="Pricing" note="Before GST"><dl><Pair label="Base price" value="₹210" mono /></dl></Block><Block title="Photos"><Unset>No photo yet.</Unset></Block><LegendItem className="bg-primary">Collected</LegendItem></div> },
  { group: "Forms", name: "CheckField", file: UI, note: "A checkbox with its label and a hint.", demo: () => <CheckField id="cf-demo" label="Pay overtime" hint="At the rate set below" checked onChange={() => {}} /> },
  { group: "Lists", name: "RecordLink", file: "src/components/ui/RecordLink.jsx", note: "A record's number in a list: a real link, so it opens in a new tab.", demo: () => <RecordLink kind="quotation" id="demo">QTN-2627-0001</RecordLink> },
  { group: "Feedback", name: "LoadErrorBanner", file: "src/components/ui/LoadErrorBanner.jsx", demo: () => <LoadErrorBanner className="w-full" error={new Error("Network request failed")} onRetry={() => {}} /> },
  { group: "Feedback", name: "PageHeadSkeleton", file: UI, demo: () => <div className="w-full"><PageHeadSkeleton /></div> },
  { group: "Overlays", name: "ImageViewer", file: "src/components/ui/ImageViewer.jsx", demo: () => <ImageViewerDemo /> },

  // Pieces added so that no screen draws its own (console 1.67)
  { group: "Buttons", name: "LinkButton", file: UI, note: "Words that act: Show all, Undo, Resend code. Tones primary, muted, danger, inherit; underline on hover, always or none.", demo: () => (<><LinkButton size="md">Show all</LinkButton><LinkButton size="sm" tone="muted">Reset to defaults</LinkButton><LinkButton tone="danger">Delete quotation</LinkButton><span className="text-[14px] text-foreground">Payments recorded. <LinkButton tone="inherit" underline="always">Undo</LinkButton></span></>) },
  { group: "Buttons", name: "MiniButton and InsetButton", names: ["MiniButton", "InsetButton"], file: UI, note: "A 12px word-button inside a row, a field or a photo; the icon at the right end of a field.", demo: () => (<><MiniButton>Save to catalogue</MiniButton><MiniButton tone="outline">+ Add</MiniButton><div className="relative rounded-lg bg-muted p-3"><MiniButton tone="overlay">Cover</MiniButton></div><div className="relative w-64"><Input placeholder="Password" type="password" /><InsetButton aria-label="Show password"><Icons.Eye className="h-4 w-4" /></InsetButton></div></>) },
  { group: "Buttons", name: "RowButton", file: UI, note: "A whole row or card that opens something. Looks: plain, list, card, tile, field, pill, notice, well, strip.", demo: () => (<div className="grid w-full gap-2 sm:grid-cols-2">{["list", "card", "tile", "field", "notice", "well"].map((l) => <RowButton key={l} look={l} className="flex items-center gap-3 px-3 py-2.5 text-[14px]"><Users className="h-4 w-4" /> look=&quot;{l}&quot;</RowButton>)}</div>) },
  { group: "Buttons", name: "ImageButton", file: UI, note: "A photo that opens bigger, or a thumbnail that picks itself.", demo: () => (<><ImageButton className="aspect-square w-32"><img src="/logo.svg" alt="" className="h-full w-full object-contain p-4" /></ImageButton><ImageButton zoom={false} selected className="h-11 w-11"><img src="/logo.svg" alt="" className="h-full w-full object-contain p-1" /></ImageButton><ImageButton zoom={false} selected={false} className="h-11 w-11"><img src="/logo.svg" alt="" className="h-full w-full object-contain p-1" /></ImageButton></>) },
  { group: "Buttons", name: "HeaderPill and ActionTile", names: ["HeaderPill", "ActionTile"], file: UI, note: "The 44px controls of the header bar; the tall Call / WhatsApp / Email actions of the lead preview.", demo: () => (<><HeaderPill tone="primary" className="gap-1.5 py-1 pl-1 pr-5"><span className="grid h-9 w-9 place-items-center rounded-full bg-card"><Plus variant="Bold" className="h-5 w-5 text-primary" /></span>New</HeaderPill><HeaderPill className="gap-2 px-4">Company</HeaderPill><HeaderPill active className="gap-2 px-4">Open</HeaderPill><div className="grid w-72 grid-cols-3 gap-2"><ActionTile icon={PhoneOutgoing} label="Call" k="C" onClick={noop} /><ActionTile icon={MessageCircle} label="WhatsApp" k="W" tone="green" onClick={noop} /><ActionTile icon={Mail} label="Email" k="E" primary onClick={noop} /></div></>) },
  { group: "Navigation", name: "MenuItem", file: UI, note: "One row of a menu or a list of choices: compact (popover menus), sheet (the New menu), option (pickers, search), nav (Control centre sections).", demo: () => (<div className="grid w-full gap-4 sm:grid-cols-2"><PopoverPanel className="w-56 animate-none"><MenuItem><Users className="h-4 w-4" /> My profile</MenuItem><MenuItem active><Star className="h-4 w-4" /> What&apos;s new</MenuItem><MenuItem danger><Trash2 className="h-4 w-4" /> Delete</MenuItem></PopoverPanel><div className="rounded-card bg-subtle p-2"><MenuItem variant="nav" active><Wallet className="h-4 w-4" /> Company</MenuItem><MenuItem variant="nav"><FileText className="h-4 w-4" /> Documents</MenuItem></div><div className="rounded-card bg-card p-1"><MenuItem variant="option" active>Vikram Singh</MenuItem><MenuItem variant="option">Priya Verma</MenuItem></div><div className="rounded-card bg-card"><MenuItem variant="sheet">New quotation</MenuItem><MenuItem variant="sheet" active>New lead</MenuItem></div></div>) },
  { group: "Forms", name: "Checkbox, Radio and ChoiceCard", names: ["Checkbox", "Radio", "ChoiceCard"], file: UI, note: "The browser's own control in the brand colour, and a bordered option picked by one.", demo: () => <ChoicesDemo /> },
  { group: "Forms", name: "OptionTile", file: UI, note: "A choice drawn as a filled tile (next follow-up dates, follow-up types).", demo: () => (<><OptionTile on>Tomorrow</OptionTile><OptionTile>In 3 days</OptionTile><OptionTile disabled>Next week</OptionTile></>) },
  { group: "Forms", name: "FileInput and DropZone", names: ["FileInput", "DropZone"], file: UI, note: "The hidden file chooser, and the dashed area to drop a file on (sizes lg, md, row).", demo: () => <DropDemo /> },
  { group: "Forms", name: "Bare fields", names: ["BareInput", "BareTextarea", "OverlaySelect", "BareSelect", "MiniInput", "ChatInput"], file: UI, note: "Fields with no box of their own, for a control that draws the box around them; the small discount box; the chat message box.", demo: () => (<div className="flex w-full flex-col gap-3"><div className="flex h-11 w-80 items-center gap-2 rounded-full bg-card px-4"><Icons.Search className="h-4 w-4 text-muted-foreground" /><BareInput placeholder="BareInput inside a pill" /></div><div className="flex items-center gap-2 text-[14px] text-muted-foreground">Extra discount <MiniInput type="number" defaultValue={5} aria-label="Discount" /> %</div><label className="relative inline-flex w-fit items-center gap-1 text-[12px] text-muted-foreground">Station: <BareSelect defaultValue="a" aria-label="Station"><option value="a">Main gate</option><option value="b">Back gate</option></BareSelect></label><div className="flex w-full max-w-md"><ChatInput placeholder="Message" /></div><BareTextarea className="w-full max-w-md" rows={2} placeholder="BareTextarea" /><label className="relative inline-flex w-fit items-center gap-1.5 rounded-full bg-card px-3 py-1.5 text-[12px]"><span className="text-muted-foreground">Sort</span><span className="font-semibold text-foreground">Newest</span><OverlaySelect defaultValue="new" aria-label="Sort"><option value="new">Newest</option><option value="old">Oldest</option></OverlaySelect></label></div>) },
  { group: "Display", name: "CountBadge", file: UI, note: "A number in a small pill: tab counts, unread counts. Tones quiet, muted, card, primary, soft, destructive, danger.", demo: () => ["quiet", "muted", "card", "primary", "soft", "destructive", "danger"].map((t) => <CountBadge key={t} tone={t}>{t === "primary" ? 12 : 3}</CountBadge>) },
  { group: "Display", name: "Disclosure", file: UI, note: "A section that opens and closes (box or plain).", demo: () => (<div className="flex w-full max-w-md flex-col gap-2"><Disclosure summary="Left out (2)">The rows that were left out, with why.</Disclosure><Disclosure variant="plain" summary="More details">Plain, with no box.</Disclosure></div>) },
  { group: "Display", name: "ChatBubble", file: UI, note: "One Team chat message: blue for mine, a card for theirs; tail squares the last of a run.", demo: () => (<div className="flex w-full max-w-md flex-col gap-1.5"><div className="flex"><ChatBubble tail>Has the lanyard order gone out?</ChatBubble></div><div className="flex justify-end"><ChatBubble mine tail>Yes, this morning.</ChatBubble></div><div className="flex justify-end"><ChatBubble mine failed>Not sent</ChatBubble></div></div>) },
  { group: "Display", name: "DayCell", file: UI, note: "One day in a calendar or register (dot, tile, cell); its status colour comes from the status map.", demo: () => <DayCellDemo /> },
  { group: "Feedback", name: "EmptyNote", file: UI, note: "A one-line 'Nothing here yet' inside a card; boxed draws it in a dashed box.", demo: () => (<div className="flex w-full max-w-md flex-col gap-2"><EmptyNote>No follow-ups yet.</EmptyNote><EmptyNote boxed>No requests yet.</EmptyNote></div>) },
  { group: "Feedback", name: "LiveDot, TypingDots and TypingCaret", names: ["LiveDot", "TypingDots", "TypingCaret"], file: UI, demo: () => (<><span className="flex items-center gap-2 text-[14px]"><LiveDot /> Live</span><span className="flex items-center gap-2 text-[14px]"><LiveDot tone="warning" pulse={false} /> Reconnecting</span><TypingDots /><span className="text-[14px]">Writing<TypingCaret /></span></>) },
  { group: "Overlays", name: "askConfirm, askText and showNotice", names: ["askConfirm", "askText", "showNotice", "ConfirmHost"], file: UI, note: "The console's only pop-ups, never the browser's own. Each returns a promise; ConfirmHost is mounted once in App.", demo: () => <AskDemo /> },
  { group: "Overlays", name: "PopoverPanel", file: UI, note: "The floating panel of a small menu (account menu, row actions, contact card).", demo: () => <PopoverPanel className="w-64 animate-none"><p className="px-2 py-1.5 text-[14px] text-foreground">Anything floating goes in here.</p></PopoverPanel> },
  { group: "Overlays", name: "Overlay", file: UI, note: "A full-screen layer that is not a Modal or Drawer (the gate kiosk, the product tour, the import); modal={false} keeps the page's keys working.", demo: () => <OverlayDemo /> },
  { group: "Charts", name: "BarChart", file: "src/components/ui/Chart.jsx", demo: () => <div className="w-full max-w-xl"><BarChart categories={["Website", "Calls", "IndiaMART", "Referral"]} series={[{ name: "Leads", data: [42, 31, 18, 9] }]} height={200} /></div> },
  { group: "Charts", name: "ColumnChart", file: "src/components/ui/Chart.jsx", demo: () => <div className="w-full max-w-xl"><ColumnChart categories={["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]} series={[{ name: "Sales", data: [12, 18, 15, 22, 26, 30] }]} height={200} /></div> },
  { group: "Charts", name: "AreaChart", file: "src/components/ui/Chart.jsx", demo: () => <div className="w-full max-w-xl"><AreaChart categories={["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]} series={[{ name: "Visits", data: [120, 180, 150, 210, 260, 190] }]} height={200} /></div> },
  { group: "Charts", name: "DonutChart", file: "src/components/ui/Chart.jsx", demo: () => <div className="w-full max-w-sm"><DonutChart labels={["Paid", "Due", "Overdue"]} series={[62, 28, 10]} height={220} /></div> },
  { group: "Charts", name: "PaceChart", file: "src/components/ui/Chart.jsx", demo: () => <div className="w-full max-w-xl"><PaceChart labels={["1", "5", "10", "15", "20", "25", "30"]} current={[2, 6, 9, 14, 18]} previous={[1, 4, 8, 11, 15, 19, 24]} /></div> },
  ...ON_ITS_PAGE,
]

// Every icon Icons.jsx exports (components only).
const ICON_LIST = Object.entries(Icons).filter(([n, v]) => /^[A-Z]/.test(n) && typeof v !== "string")

const noop = () => {}
const VARIANTS = ["primary", "secondary", "primaryTonal", "outline", "ghost", "subtle", "danger", "dangerGhost", "dangerTonal", "success"]

const STATES = {
  Button: () => (
    <StateTable
      rows={VARIANTS}
      cols={[...POINTER, ["Busy"]]}
      render={(v, st) =>
        st === "Busy" ? (
          <Button variant={v} disabled><Spinner className="h-4 w-4" />Saving</Button>
        ) : (
          <Button variant={v} disabled={st === "Disabled"}>Save</Button>
        )
      }
    />
  ),
  "RoundButton and RowAction": () => (
    <>
      <StateTable
        rows={["primary", "whatsapp", "info", "success", "destructive", "neutral"]}
        cols={POINTER}
        render={(t, st) => <RoundButton tone={t} aria-label={t} disabled={st === "Disabled"}><PhoneOutgoing variant="Bold" className="h-[18px] w-[18px]" /></RoundButton>}
      />
      <St label="RowAction default"><RowAction icon={PhoneOutgoing} label="Call" tone="blue" onClick={noop} /></St>
      <St label="RowAction hover" force="hover"><RowAction icon={MessageCircle} label="WhatsApp" tone="green" onClick={noop} /></St>
      <St label="RowAction on"><RowAction icon={Star} label="Starred" active onClick={noop} /></St>
      <St label="RowAction disabled"><RowAction icon={PhoneOutgoing} label="No phone" disabled onClick={noop} /></St>
    </>
  ),
  "Other buttons": () => (
    <StateTable
      rows={["IconButton", "ToolbarButton", "ExportButton", "BackButton", "CloseButton"]}
      cols={POINTER}
      render={(r, st) => {
        const d = st === "Disabled"
        if (r === "IconButton") return <IconButton icon={Pencil} label="Edit" disabled={d} />
        if (r === "ToolbarButton") return <ToolbarButton disabled={d}>Filters</ToolbarButton>
        if (r === "ExportButton") return <ExportButton disabled={d} onClick={noop} />
        if (r === "BackButton") return <BackButton onClick={noop} />
        return <CloseButton onClick={noop} />
      }}
    />
  ),
  "Field and Input": () => (
    <div className="grid w-full gap-4 sm:grid-cols-4">
      <St label="Empty"><Input placeholder="Customer name" /></St>
      <St label="Filled"><Input defaultValue="Aarav Traders" /></St>
      <St label="Hover" force="hover"><Input defaultValue="Aarav Traders" /></St>
      <St label="Focus" force="focus"><Input defaultValue="Aarav Traders" /></St>
      <St label="Disabled"><Input defaultValue="Aarav Traders" disabled /></St>
      <St label="Read-only"><Input defaultValue="QTN-2627-0042" readOnly /></St>
      <St label="Error"><Field label="Phone" error="Enter 10 digits"><Input defaultValue="98765" /></Field></St>
      <St label="Warning"><Field label="GSTIN" warning="No GSTIN: this will be a Bill of Supply"><Input /></Field></St>
      <St label="Required"><Field label="Name" required><Input /></Field></St>
      <St label="With hint"><Field label="HSN" hint="4, 6 or 8 digits"><Input defaultValue="4421" /></Field></St>
    </div>
  ),
  Textarea: () => (
    <div className="grid w-full gap-4 sm:grid-cols-4">
      <St label="Empty"><Textarea rows={2} placeholder="Notes" /></St>
      <St label="Focus" force="focus"><Textarea rows={2} defaultValue="Call after 4 pm" /></St>
      <St label="Disabled"><Textarea rows={2} defaultValue="Call after 4 pm" disabled /></St>
      <St label="Error"><Field label="Reason" error="Write a reason"><Textarea rows={2} /></Field></St>
    </div>
  ),
  Select: () => (
    <div className="grid w-full gap-4 sm:grid-cols-4">
      <St label="Nothing chosen"><Select value="" onChange={noop} placeholder="Choose a rate"><option value="18">18%</option></Select></St>
      <St label="Chosen"><Select value="18" onChange={noop}><option value="18">18%</option></Select></St>
      <St label="Hover" force="hover"><Select value="18" onChange={noop}><option value="18">18%</option></Select></St>
      <St label="Focus" force="focus"><Select value="18" onChange={noop}><option value="18">18%</option></Select></St>
      <St label="Disabled"><Select value="18" onChange={noop} disabled><option value="18">18%</option></Select></St>
      <St label="Error"><Field label="GST rate" error="Choose a rate"><Select value="" onChange={noop} placeholder="Choose a rate"><option value="18">18%</option></Select></Field></St>
    </div>
  ),
  SearchInput: () => (
    <div className="grid w-full gap-4 sm:grid-cols-4">
      <St label="Empty"><SearchInput placeholder="Search leads" /></St>
      <St label="Typed"><SearchInput defaultValue="Aarav" onClear={noop} /></St>
      <St label="Focus" force="focus"><SearchInput placeholder="Search leads" /></St>
      <St label="Disabled"><SearchInput placeholder="Search leads" disabled /></St>
    </div>
  ),
  Switch: () => (
    <>
      <St label="Off"><Switch checked={false} onChange={noop} label="Off" /></St>
      <St label="On"><Switch checked onChange={noop} label="On" /></St>
      <St label="Focus" force="focus"><Switch checked onChange={noop} label="Focus" /></St>
      <St label="Disabled, off"><Switch checked={false} onChange={noop} label="Disabled" disabled /></St>
      <St label="Disabled, on"><Switch checked onChange={noop} label="Disabled" disabled /></St>
    </>
  ),
  DateTimePicker: () => (
    <>
      <St label="Empty"><DateTimePicker value={null} onChange={noop} className="w-64" /></St>
      <St label="Chosen"><DateTimePicker value={new Date(2026, 11, 22, 11, 30).getTime()} onChange={noop} className="w-64" /></St>
      <St label="Focus" force="focus"><DateTimePicker value={null} onChange={noop} className="w-64" /></St>
    </>
  ),
  Check: () => (
    <>
      <St label="Not ticked"><Check checked={false} onChange={noop} /></St>
      <St label="Ticked"><Check checked onChange={noop} /></St>
      <St label="Hover" force="hover"><Check checked={false} onChange={noop} /></St>
      <St label="Focus" force="focus"><Check checked={false} onChange={noop} /></St>
    </>
  ),
  Tabs: () => (
    <>
      <St label="One selected"><Tabs items={[{ value: "a", label: "Open" }, { value: "b", label: "Won" }]} value="a" onChange={noop} /></St>
      <St label="Hover" force="hover"><Tabs items={[{ value: "a", label: "Open" }, { value: "b", label: "Won" }]} value="a" onChange={noop} /></St>
      <St label="Focus" force="focus"><Tabs items={[{ value: "a", label: "Open" }, { value: "b", label: "Won" }]} value="a" onChange={noop} /></St>
    </>
  ),
  PillTabs: () => (
    <>
      <St label="Selected and not"><PillTabs items={[{ value: "a", label: "Today", count: 4 }, { value: "b", label: "Week" }]} value="a" onChange={noop} /></St>
      <St label="Hover" force="hover"><PillTabs items={[{ value: "a", label: "Today", count: 4 }, { value: "b", label: "Week" }]} value="a" onChange={noop} /></St>
    </>
  ),
  Segmented: () => (
    <>
      <St label="Selected and not"><Segmented items={[{ value: "a", label: "List" }, { value: "b", label: "Board" }]} value="a" onChange={noop} /></St>
      <St label="Hover" force="hover"><Segmented items={[{ value: "a", label: "List" }, { value: "b", label: "Board" }]} value="a" onChange={noop} /></St>
    </>
  ),
  "Chip and ChipGroup": () => (
    <>
      <St label="Default"><Chip>Mine</Chip></St>
      <St label="Hover" force="hover"><Chip>Mine</Chip></St>
      <St label="Selected"><Chip active>Mine</Chip></St>
      <St label="Focus" force="focus"><Chip>Mine</Chip></St>
      <St label="Disabled"><Chip disabled>Mine</Chip></St>
    </>
  ),
  Pills: () => (
    <>
      <St label="Selected and not"><Pills items={[{ key: "a", label: "Due", count: 6 }, { key: "b", label: "Later", count: 14 }]} value="a" onChange={noop} /></St>
      <St label="Hover" force="hover"><Pills items={[{ key: "a", label: "Due", count: 6 }, { key: "b", label: "Later", count: 14 }]} value="a" onChange={noop} /></St>
    </>
  ),
  SmartViews: () => (
    <St label="Selected, plain, alert and hover">
      <div className="force-hover w-full">
        <SmartViews views={[{ key: "a", label: "Selected", value: 8 }, { key: "b", label: "Alert", value: 3, sub: "overdue", alert: true, tone: "rose" }]} value="a" onChange={noop} className="md:grid-cols-2" />
      </div>
    </St>
  ),
  "Badge and StatusBadge": () => (
    <>
      {[["Lead", ENQUIRY_STATUS], ["Quotation", QUOTATION_STATUS], ["Invoice", INVOICE_STATUS]].map(([label, list]) => (
        <St key={label} label={`${label} statuses`}>
          <div className="flex flex-wrap gap-1.5">{list.map((x) => <StatusBadge key={x.id} list={list} status={x.id} />)}</div>
        </St>
      ))}
    </>
  ),
  StatusDropdown: () => {
    const tones = Object.fromEntries(ENQUIRY_STATUS.map((x) => [x.id, x.tone]))
    return (
      <>
        {ENQUIRY_STATUS.map((x) => <St key={x.id} label={x.label}><StatusDropdown value={x.id} statuses={ENQUIRY_STATUS} tones={tones} onChange={noop} size="sm" /></St>)}
        <St label="Hover" force="hover"><StatusDropdown value="new" statuses={ENQUIRY_STATUS} tones={tones} onChange={noop} /></St>
      </>
    )
  },
  "Avatar and Initials": () => (
    <>
      <St label="Photo"><Avatar name="Ortex" src="/logo.svg" className="h-10 w-10" /></St>
      <St label="Initials"><Avatar name="Louis Sharma" className="h-10 w-10" /></St>
      <St label="No name"><Avatar name="" className="h-10 w-10" /></St>
      <St label="Initials 32"><Initials name="Priya Verma" size={32} /></St>
      <St label="Initials 44"><Initials name="Priya Verma" size={44} /></St>
      <St label="With badge"><Initials name="Rohit Kumar" size={40} badge={<Star className="h-3 w-3 text-warning-text" />} /></St>
    </>
  ),
  EmptyState: () => (
    <div className="grid w-full gap-4 sm:grid-cols-3">
      <St label="With an action"><EmptyState icon={Inbox} title="No leads yet" action={<Button size="sm">Add a lead</Button>} /></St>
      <St label="Text only"><EmptyState icon={Inbox} title="Nothing due" description="You are all caught up." /></St>
      <St label="No icon"><EmptyState title="No matches" /></St>
    </div>
  ),
  Modal: () => <St label="With unsaved changes (asks before closing)"><DirtyModalDemo /></St>,
  Drawer: () => <St label="With unsaved changes (asks before closing)"><DirtyDrawerDemo /></St>,
  ActionMenu: () => <St label="Plain, ticked, disabled, danger and with a key"><RichMenuDemo /></St>,
  Pager: () => (
    <div className="grid w-full gap-3">
      {[["First page", 1, 559], ["Last page", 23, 559], ["One page", 1, 12], ["Empty", 1, 0]].map(([label, page, total]) => (
        <St key={label} label={label}><div className="rounded-card bg-card"><Pager page={page} pageSize={25} total={total} noun="leads" onPage={noop} onPageSize={noop} /></div></St>
      ))}
    </div>
  ),
  "Table, SortTh and TableFooter": () => (
    <div className="grid w-full gap-3">
      {[["First page", 1, 3], ["Last page", 3, 3], ["One page", 1, 1]].map(([label, page, pages]) => (
        <St key={label} label={label}><TableWrap><TableFooter page={page} pageCount={pages} total={pages * 10 - 3} pageSize={10} onPage={noop} onPageSize={noop} /></TableWrap></St>
      ))}
    </div>
  ),
  ListFooter: () => (
    <div className="grid w-full gap-3">
      <St label="More to load"><div className="rounded-card bg-card"><ListFooter shown={25} total={80} onMore={noop} /></div></St>
      <St label="All shown"><div className="rounded-card bg-card"><ListFooter shown={80} total={80} /></div></St>
    </div>
  ),
  "ListSearch, RoundTool and SortMenu": () => (
    <>
      <St label="Search empty"><ListSearch placeholder="Search leads" /></St>
      <St label="Search focus" force="focus"><ListSearch placeholder="Search leads" /></St>
      <St label="RoundTool hover" force="hover"><RoundTool icon={Download} label="Export" onClick={noop} /></St>
    </>
  ),
  StatusTimeline: () => (
    <div className="grid w-full gap-4">
      <St label="Lost at Quoted"><StatusTimeline steps={["New", "Contacted", "Qualified", "Quoted"].map((l, i) => ({ id: l, label: l, when: new Date(2026, 11, 10 + i).toISOString() }))} reached={3} end={{ label: "Lost", tone: "rose", when: new Date(2026, 11, 15).toISOString() }} /></St>
      <St label="Won"><StatusTimeline steps={["New", "Contacted", "Qualified", "Quoted", "Won"].map((l, i) => ({ id: l, label: l, when: new Date(2026, 11, 10 + i).toISOString() }))} reached={4} /></St>
    </div>
  ),
  MonthNav: () => (
    <>
      <St label="This month (next locked)"><MonthNav label="December 2026" onPrev={noop} onNext={noop} canNext={false} onToday={noop} isCurrent /></St>
      <St label="An earlier month"><MonthNav label="October 2026" onPrev={noop} onNext={noop} canNext onToday={noop} isCurrent={false} /></St>
    </>
  ),
  "Money and Delta": () => (
    <>
      <St label="Up"><Delta value={12} /></St>
      <St label="Down"><Delta value={-4} /></St>
      <St label="No change"><Delta value={0} /></St>
      <St label="Negative money"><Money value={-2500} /></St>
      <St label="Zero"><Money value={0} /></St>
    </>
  ),
  LoadErrorBanner: () => <St label="With and without Try again"><div className="grid gap-2"><LoadErrorBanner error={new Error("timeout")} onRetry={noop} /><LoadErrorBanner error={new Error("timeout")} /></div></St>,
}

// States of the pieces added so that no screen draws its own.
Object.assign(STATES, {
  LinkButton: () => (
    <StateTable
      rows={["primary", "muted", "danger"]}
      cols={POINTER}
      render={(t, st) => <LinkButton tone={t} size="md" disabled={st === "Disabled"}>Show all</LinkButton>}
    />
  ),
  "MiniButton and InsetButton": () => (
    <StateTable
      rows={["primary", "outline", "overlay"]}
      cols={POINTER}
      render={(t, st) => <MiniButton tone={t} disabled={st === "Disabled"}>+ Add</MiniButton>}
    />
  ),
  RowButton: () => (
    <StateTable
      rows={["list", "card", "tile", "field"]}
      cols={[...POINTER, ["Selected"]]}
      render={(l, st) => <RowButton look={l} selected={st === "Selected"} disabled={st === "Disabled"} className="w-40 px-3 py-2 text-[14px]">Vikram Singh</RowButton>}
    />
  ),
  "HeaderPill and ActionTile": () => (
    <>
      <StateTable rows={["plain", "primary"]} cols={[...POINTER.slice(0, 4), ["Open"]]} render={(t, st) => <HeaderPill tone={t} active={st === "Open"} className="px-4">Company</HeaderPill>} />
      <St label="ActionTile disabled"><div className="w-24"><ActionTile icon={PhoneOutgoing} label="Call" k="C" disabled onClick={noop} /></div></St>
      <St label="ActionTile hover" force="hover"><div className="w-24"><ActionTile icon={PhoneOutgoing} label="Call" k="C" onClick={noop} /></div></St>
    </>
  ),
  MenuItem: () => (
    <StateTable
      rows={["compact", "sheet", "option", "nav"]}
      cols={[...POINTER, ["Active"], ["Danger"]]}
      render={(v, st) => <MenuItem variant={v} active={st === "Active"} danger={st === "Danger"} disabled={st === "Disabled"} className="w-40">Edit</MenuItem>}
    />
  ),
  "Checkbox, Radio and ChoiceCard": () => (
    <>
      <St label="Not ticked"><Checkbox readOnly checked={false} /></St>
      <St label="Ticked"><Checkbox readOnly checked /></St>
      <St label="Focus" force="focus"><Checkbox readOnly checked /></St>
      <St label="Disabled"><Checkbox disabled /></St>
      <St label="Disabled, ticked"><Checkbox disabled checked readOnly /></St>
      <St label="Radio chosen"><Radio readOnly checked /></St>
      <St label="Radio disabled"><Radio disabled /></St>
      <St label="ChoiceCard chosen"><ChoiceCard label="Sales" description="Leads and quotations" checked readOnly /></St>
      <St label="ChoiceCard not"><ChoiceCard label="Accounts" description="Billing" checked={false} readOnly /></St>
      <St label="ChoiceCard disabled"><ChoiceCard label="Super Admin" description="Only the Owner can give it" disabled readOnly /></St>
    </>
  ),
  OptionTile: () => <StateTable rows={["Off", "On"]} cols={POINTER} render={(r, st) => <OptionTile on={r === "On"} disabled={st === "Disabled"}>Tomorrow</OptionTile>} />,
  "Bare fields": () => (
    <>
      <St label="MiniInput"><MiniInput type="number" defaultValue={5} aria-label="Discount" /></St>
      <St label="MiniInput error"><MiniInput type="number" defaultValue={150} aria-invalid aria-label="Discount" /></St>
      <St label="ChatInput disabled"><div className="flex w-60"><ChatInput disabled placeholder="Message" /></div></St>
      <St label="ChatInput focus"><div className="flex w-60"><ChatInput className="border-ring ring-2 ring-ring/30" placeholder="Message" /></div></St>
    </>
  ),
  CountBadge: () => (
    <>
      <St label="Small"><CountBadge size="sm" tone="primary">4</CountBadge></St>
      <St label="Medium"><CountBadge tone="primary">4</CountBadge></St>
      <St label="Large"><CountBadge size="lg" tone="primary">42</CountBadge></St>
    </>
  ),
  Disclosure: () => (
    <>
      <St label="Closed"><div className="w-64"><Disclosure summary="Left out (2)">Rows</Disclosure></div></St>
      <St label="Open"><div className="w-64"><Disclosure summary="Left out (2)" open>Rows that were left out.</Disclosure></div></St>
    </>
  ),
  DayCell: () => (
    <>
      <St label="Status"><DayCell size="dot" tone="bg-success/12 text-success-text">P</DayCell></St>
      <St label="No record"><DayCell size="dot" tone="text-subtle-foreground">-</DayCell></St>
      <St label="Hover" force="hover"><DayCell size="dot" tone="bg-success/12 text-success-text">P</DayCell></St>
      <St label="Focus" force="focus-visible"><DayCell size="dot" tone="bg-success/12 text-success-text">P</DayCell></St>
      <St label="Today"><div className="w-14"><DayCell today tone="bg-subtle text-muted-foreground">18</DayCell></div></St>
      <St label="Selected cell"><div className="w-28"><DayCell size="cell" selected>19</DayCell></div></St>
      <St label="Another month"><div className="w-28"><DayCell size="cell" outside>30</DayCell></div></St>
    </>
  ),
  "FileInput and DropZone": () => (
    <>
      <St label="Default"><div className="w-72"><DropZone size="md" title="Drop a file" hint=".xlsx" onFiles={noop} /></div></St>
      <St label="Hover" force="hover"><div className="w-72"><DropZone size="md" title="Drop a file" hint=".xlsx" onFiles={noop} /></div></St>
      <St label="Disabled"><div className="w-72"><DropZone size="md" title="Choose a company first" disabled onFiles={noop} /></div></St>
    </>
  ),
})
STATES.Segmented = ((before) => () => (
  <>
    {before()}
    <St label="Grey track"><SegTrackDemo /></St>
  </>
))(STATES.Segmented)
STATES["RoundButton and RowAction"] = ((before) => () => (
  <>
    {before()}
    <StateTable
      rows={["ghost", "plain", "card", "solid", "dangerSolid", "dangerGhost", "quiet"]}
      cols={POINTER}
      render={(t, st) => <RoundButton tone={t} aria-label={t} disabled={st === "Disabled"}><Pencil variant="Bold" className="h-4 w-4" /></RoundButton>}
    />
    {["mini", "sm", "md", "lg", "xl", "field"].map((sz) => <St key={sz} label={`size ${sz}`}><RoundButton size={sz} aria-label={sz}><Plus variant="Bold" className="h-4 w-4" /></RoundButton></St>)}
  </>
))(STATES["RoundButton and RowAction"])
STATES["Chip and ChipGroup"] = ((before) => () => (
  <>
    {before()}
    <StateTable
      rows={["soft", "solid", "quiet"]}
      cols={[["Off"], ["Hover", "hover"], ["On"], ["Disabled"]]}
      render={(v, st) => <Chip size="md" variant={v} active={st === "On"} disabled={st === "Disabled"}>Called</Chip>}
    />
    <St label="size sm"><Chip size="sm" variant="quiet">Asked for samples</Chip></St>
  </>
))(STATES["Chip and ChipGroup"])
STATES.Tabs = ((before) => () => (
  <>
    {before()}
    <St label="variant record"><Tabs variant="record" items={[{ value: "a", label: "Overview" }, { value: "b", label: "Follow-ups", count: 3 }]} value="a" onChange={noop} /></St>
    <St label="variant compact"><Tabs variant="compact" items={[{ value: "a", label: "Note" }, { value: "b", label: "WhatsApp" }]} value="a" onChange={noop} /></St>
  </>
))(STATES.Tabs)
STATES["Avatar and Initials"] = ((before) => () => (
  <>
    {before()}
    {["primary", "success", "kiosk", "kioskIn", "kioskOut"].map((t) => <St key={t} label={`tone ${t}`}><div className={t.startsWith("kiosk") ? "rounded-lg bg-primary p-1.5" : undefined}><Avatar name="Priya Verma" tone={t} className="h-10 w-10" /></div></St>)}
  </>
))(STATES["Avatar and Initials"])
STATES["Kbd and PropertyRow"] = () => (
  <>
    {["box", "pill", "tag", "plain"].map((t) => <St key={t} label={`tone ${t}`}><div className="rounded-lg bg-background p-2"><Kbd tone={t}>Ctrl K</Kbd></div></St>)}
    <St label="tone dark"><div className="rounded-lg bg-primary p-2"><Kbd tone="dark">Esc</Kbd></div></St>
  </>
)

// Rich state demos with their own state
function DirtyModalDemo() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>Open, then close it</Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Edit customer" dirty footer={<Button onClick={() => setOpen(false)}>Save</Button>}>
        <p className="text-[14px] text-foreground">This form has unsaved changes, so closing asks first.</p>
      </Modal>
    </>
  )
}

function DirtyDrawerDemo() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>Open, then close it</Button>
      <Drawer open={open} onClose={() => setOpen(false)} title="New lead" dirty footer={<Button onClick={() => setOpen(false)}>Save</Button>}>
        <p className="text-[14px] text-foreground">This form has unsaved changes, so closing asks first.</p>
      </Drawer>
    </>
  )
}

function RichMenuDemo() {
  const [anchor, setAnchor] = useState(null)
  const sections = [
    { title: "Sort by", items: [{ icon: Icons.Tick, label: "Newest", checked: true, onSelect: noop }, { icon: Icons.Tick, label: "Oldest", onSelect: noop }] },
    { items: [{ icon: Pencil, label: "Edit", key: "E", onSelect: noop }, { icon: Download, label: "Download PDF (not saved yet)", disabled: true, onSelect: noop }] },
    { items: [{ icon: Trash2, label: "Delete", danger: true, onSelect: noop }] },
  ]
  return (
    <>
      <Button variant="outline" onClick={(e) => setAnchor(anchor ? null : e.currentTarget)}>Open the menu</Button>
      <ActionMenu open={!!anchor} anchor={anchor} onClose={() => setAnchor(null)} sections={sections} />
    </>
  )
}

for (const e of ENTRIES) if (STATES[e.name]) e.states = STATES[e.name]

function IconGrid({ query }) {
  const shown = ICON_LIST.filter(([n]) => !query || n.toLowerCase().includes(query))
  return (
    <Entry name={`Icons (${shown.length})`} names={[]} file="src/components/ui/Icons.jsx" note="Iconsax, Bulk everywhere except the header (Linear). Import from Icons.jsx only.">
      <div className="grid w-full grid-cols-[repeat(auto-fill,minmax(112px,1fr))] gap-2">
        {shown.map(([n, Icon]) => {
          return (
            <div key={n} className="flex flex-col items-center gap-1.5 rounded-lg bg-background px-2 py-3" title={n}>
              <Icon variant="Bulk" className="h-6 w-6 text-primary" />
              <span className="max-w-full truncate text-[12px] text-muted-foreground">{n}</span>
            </div>
          )
        })}
      </div>
    </Entry>
  )
}

export default function Components() {
  const [group, setGroup] = useState("All")
  const [query, setQuery] = useState("")
  const q = query.trim().toLowerCase()
  const shown = useMemo(
    () => ENTRIES.filter((e) => (group === "All" || e.group === group) && (!q || `${e.name} ${(e.names || []).join(" ")} ${e.note || ""}`.toLowerCase().includes(q))),
    [group, q],
  )
  const shownCustom = CUSTOM.filter((e) => (group === "Custom (not shared)" || group === "All") && (!q || `${e.name} ${e.note || ""}`.toLowerCase().includes(q)))
  const kitUses = ["Button", "Input", "Card", "Badge", "Modal", "Drawer", "Select", "EmptyState"].reduce((s, n) => s + (usage[n]?.uses || 0), 0)
  return (
    <div className="mx-auto max-w-6xl pb-10">
      <PageHeader
        title="Components"
        subtitle="Every shared piece the console is drawn from. Change one in its file and every screen that calls it changes too. Only the Owner sees this page."
      />
      <Banner tone="info" className="mb-5">
        <FileText variant="Bulk" className="h-5 w-5 flex-none" />
        <span>
          The usage counts are read from the code at every release ({kitUses.toLocaleString("en-IN")} uses of the eight most common pieces alone). Every screen is drawn from these pieces only. Custom (not shared) watches for anything drawn by hand again, with the piece to use instead, and npm run lint refuses it.
        </span>
      </Banner>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <PillTabs items={["All", ...GROUPS].map((g) => ({ value: g, label: g }))} value={group} onChange={setGroup} />
        <SearchInput className="w-64" placeholder="Find a component" value={query} onChange={(e) => setQuery(e.target.value)} onClear={() => setQuery("")} />
      </div>
      <div className="grid gap-4">
        {shown.map((e) => (
          <Entry key={e.name} name={e.name} names={e.names} file={e.file} note={e.note} states={e.states?.()}>
            {e.demo()}
          </Entry>
        ))}
        {shownCustom.map((e) => (
          <CustomEntry key={e.name} name={e.name} pattern={e.pattern} note={e.note} shared={e.shared} />
        ))}
        {(group === "All" || group === "Icons") && <IconGrid query={q} />}
        {!shown.length && !shownCustom.length && group !== "Icons" && <EmptyState icon={Icons.Search} title="Nothing matches" description="Try another word, or pick All." />}
      </div>
    </div>
  )
}
