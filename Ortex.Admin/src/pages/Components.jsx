// The Owner's component library (/components): every shared piece the console
// is drawn from, live, with the file that defines it and how many places call
// it (counted at every build by scripts/kitUsage.mjs). Change a piece in its
// file and every screen that calls it changes with it; a screen that draws the
// same look by hand does not, which is why the backlog merges those into the kit.
import { useMemo, useState } from "react"
import usage, { custom } from "virtual:kit-usage"
import { toast } from "sonner"
import { cn } from "../lib/cn"
import PageHeader, { ActionBar } from "../components/layout/PageHeader"
import {
  Avatar,
  BackButton,
  Badge,
  Banner,
  Button,
  Card,
  CardFooter,
  CardHeader,
  Chip,
  ChipGroup,
  CloseButton,
  Delta,
  Drawer,
  EmptyState,
  ExportButton,
  Field,
  IconButton,
  Input,
  Kbd,
  Modal,
  Money,
  PillTabs,
  PropertyRow,
  RoundButton,
  SearchInput,
  Segmented,
  Select,
  Skeleton,
  SortTh,
  Spinner,
  StatCard,
  PageHeadSkeleton,
  StatStripSkeleton,
  StatusBadge,
  Switch,
  TableFooter,
  TableSkeleton,
  TableWrap,
  Tabs,
  Textarea,
  ToolbarButton,
} from "../components/ui/Ui"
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
import { Change, Dot, Kicker, MonthNav, PairBars, Panel, PanelLink, Pill, Row, Rows, Seg, Spark, SplitBar, Tile, Track } from "./dashboard/parts"
import { StatusTimeline } from "../components/sales/StatusTimeline"
import { Section, Tiles } from "../components/editors/DocumentEditorShell"
import ListTextarea from "../components/ui/ListTextarea"
import ClauseEditor from "../components/ui/ClauseEditor"
import LoadErrorBanner from "../components/ui/LoadErrorBanner"
import { ImageViewer } from "../components/ui/ImageViewer"
import OrtyDisc from "../components/anu/OrtyDisc"
import AnuFace from "../components/anu/AnuFace"
import { ENQUIRY_STATUS, INVOICE_STATUS, QUOTATION_STATUS } from "../data/domain/schema"

const { Mail, MessageCircle, PhoneOutgoing, Pencil, Trash2, Plus, Download, Inbox, Users, Wallet, FileText, Star } = Icons

const UI = "src/components/ui/Ui.jsx"
const LIST = "src/components/sales/ListParts.jsx"
const CRM = "src/components/sales/CrmParts.jsx"
const DASH = "src/pages/dashboard/parts.jsx"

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
function CustomEntry({ name, pattern, note, shared, states, children }) {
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
      <div className="flex flex-wrap items-center gap-3">{children}</div>
      {states && (
        <div className="flex flex-col gap-3 border-t border-line pt-4">
          <Kicker>States</Kicker>
          <div className="flex flex-wrap items-start gap-x-6 gap-y-4">{states}</div>
        </div>
      )}
      <p className="text-[12px] text-muted-foreground">
        {shared ? <>The shared piece to use instead: <span className="font-semibold text-foreground">{shared}</span>. </> : "No shared piece yet: a change has to be made in every file below. "}
        {c.files.length > 0 && (
          <button type="button" onClick={() => setOpen(!open)} className="font-semibold text-primary hover:underline">
            {open ? "Hide the files" : "Show the files"}
          </button>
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

function LineTabsDemo() {
  const [t, setT] = useState("details")
  const items = [{ key: "details", label: "Overview" }, { key: "followups", label: "Follow-ups", count: 3 }, { key: "activity", label: "Activity" }]
  return (
    <div className="flex w-full gap-6 border-b border-border">
      {items.map((x) => (
        <button key={x.key} type="button" onClick={() => setT(x.key)} className={cn("-mb-px flex h-12 items-center gap-2 border-b-2 text-[14px] font-medium", t === x.key ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>
          {x.label}
          {x.count > 0 && <span className="rounded-md bg-background px-1.5 text-[12px] text-muted-foreground tabular">{x.count}</span>}
        </button>
      ))}
    </div>
  )
}

function RadioDemo() {
  const [r, setR] = useState("sales")
  return (
    <div className="grid w-full max-w-xl gap-2 sm:grid-cols-2">
      {[["sales", "Sales", "Leads, quotations and customers"], ["accounts", "Accounts", "Billing and payments"]].map(([k, label, hint]) => (
        <label key={k} className={cn("flex cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-3 transition-colors", r === k ? "border-primary/40 bg-primary/5" : "border-input bg-card hover:bg-subtle")}>
          <input type="radio" name="components-demo-role" className="mt-1 h-4 w-4 shrink-0 accent-primary" checked={r === k} onChange={() => setR(k)} />
          <span className="min-w-0">
            <span className="block text-[14px] font-semibold text-foreground">{label}</span>
            <span className="mt-0.5 block text-[12px] leading-4 text-muted-foreground">{hint}</span>
          </span>
        </label>
      ))}
    </div>
  )
}

function CheckboxDemo() {
  const [a, setA] = useState(true)
  const [b, setB] = useState(false)
  return (
    <>
      <label className="flex items-center gap-2 text-[14px] text-foreground">
        <input type="checkbox" className="h-4 w-4 shrink-0 rounded border-border accent-primary" checked={a} onChange={(e) => setA(e.target.checked)} />
        Styled (Users, Call agent, Tally import)
      </label>
      <label className="flex items-center gap-2 text-[14px] text-foreground">
        <input type="checkbox" checked={b} onChange={(e) => setB(e.target.checked)} />
        Browser default (Categories, Work)
      </label>
    </>
  )
}

const CUSTOM = [
  { name: "Checkbox", pattern: "checkbox", note: "Every checkbox outside the lists' row tick is a plain browser input, styled in each file (or not at all).", demo: () => <CheckboxDemo /> },
  { name: "Radio button", pattern: "radio", note: "The role picker in Users is the only radio group.", demo: () => <RadioDemo /> },
  { name: "Line tabs on record pages", pattern: "lineTabs", shared: "Tabs", note: "The lead page, the quotation page and the invoice editor draw their own underline tabs.", demo: () => <LineTabsDemo /> },
  { name: "Badges and pills", pattern: "badge", shared: "Badge, Tag or Pill", demo: () => (<><span className="rounded-full bg-primary/10 px-2 text-[12px] font-medium text-primary">3 new</span><span className="rounded-md bg-muted px-1.5 text-[12px] text-muted-foreground">Draft</span></>) },
  { name: "Empty text", pattern: "emptyText", shared: "EmptyState", demo: () => <p className="text-[14px] text-muted-foreground">No requests yet.</p> },
  { name: "Cards", pattern: "card", shared: "Card", demo: () => <div className="w-64 rounded-xl border border-border bg-card p-4 text-[14px] text-foreground">A card drawn with its own border and corner.</div> },
  {
    name: "File drop zones",
    pattern: "dropZone",
    note: "Imports and photo fields each draw their own dashed drop area.",
    demo: () => (
      <div className="squircle flex w-full max-w-md flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-line px-6 py-8 text-center">
        <span className="grid h-14 w-14 place-items-center rounded-2xl bg-primary/10 text-primary"><Icons.FileSpreadsheet className="h-7 w-7" /></span>
        <span className="text-[16px] font-semibold text-foreground">Drop your Excel file here, or click to choose</span>
        <span className="text-xs text-muted-foreground">.xlsx, .xls or .csv</span>
      </div>
    ),
  },
  { name: "File pickers", pattern: "fileInput", note: "A hidden browser file input behind a button or a drop zone.", demo: () => <p className="text-[14px] text-muted-foreground">Opens the computer's own file chooser.</p> },
  {
    name: "Expandable sections",
    pattern: "accordion",
    note: "Browser details and summary, styled in each file.",
    demo: () => (
      <details className="squircle w-full max-w-md overflow-hidden rounded-xl border border-line">
        <summary className="flex cursor-pointer items-center gap-2 px-3.5 py-2.5 text-[14px]"><span className="font-semibold text-foreground">Left out</span><span className="rounded-full bg-muted px-2 text-xs font-medium text-muted-foreground tabular">4</span></summary>
        <p className="border-t border-line px-3.5 py-2.5 text-[14px] text-muted-foreground">The rows that were left out, with why.</p>
      </details>
    ),
  },
  { name: "Browser pop-ups", pattern: "confirmPopup", note: "\"Are you sure?\" asked with the browser's own box, which cannot be styled (Product backlog 3.1).", demo: () => <Button variant="outline" onClick={() => window.confirm("This is how the browser asks. Nothing will happen either way.")}>Show one</Button> },
  { name: "Full-screen overlays", pattern: "overlay", shared: "Modal or Drawer", note: "Overlays that do not go through Modal or Drawer (Product backlog 3.2).", demo: () => <p className="text-[14px] text-muted-foreground">Covers the page with its own backdrop and focus handling.</p> },
  { name: "Pulsing placeholders", pattern: "pulse", shared: "Skeleton", demo: () => <div className="h-4 w-48 animate-pulse rounded bg-muted" /> },
  { name: "Round icon buttons", pattern: "roundButton", shared: "RoundButton", demo: () => <button type="button" aria-label="Example" className="grid h-9 w-9 place-items-center rounded-full bg-muted text-muted-foreground"><Plus className="h-4 w-4" /></button> },
  { name: "Initials", pattern: "initials", shared: "Avatar or Initials", demo: () => <span className="grid h-9 w-9 place-items-center rounded-full bg-primary/10 text-[12px] font-semibold text-primary">AT</span> },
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
    name: "StatCard, StatStrip, FactTile and Tile",
    names: ["StatCard", "StatStrip", "FactTile", "Tile"],
    file: `${UI} (StatCard), ${CRM} (StatStrip, FactTile), ${DASH} (Tile)`,
    note: "Four ways of showing a figure: the backlog merges them into one look.",
    demo: () => (
      <div className="grid w-full gap-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard icon={Wallet} label="Collected" value={<Money value={1250000} compact />} hint={<Delta value={12} />} />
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
    name: "Section and Tiles",
    names: ["Section", "Tiles"],
    file: EDIT,
    note: "A titled card and the fact strip on record and editor pages.",
    demo: () => (
      <div className="w-full">
        <Tiles>
          <Tile label="Items" value="4" />
          <Tile label="Taxable" value="₹41,100" />
          <Tile label="Total" value="₹48,500" />
        </Tiles>
        <Section title="Terms" description="Printed under the items" action={<Button size="sm" variant="outline">Use standard terms</Button>}>
          <p className="text-[14px] text-foreground">Section body.</p>
        </Section>
      </div>
    ),
  },
  { group: "Editors", name: "ActionBar", file: "src/components/layout/PageHeader.jsx", note: "PageHeader without the title, for a page shown as a tab.", demo: () => <div className="w-full"><ActionBar subtitle="27 invoices this month"><Button size="sm">New invoice</Button></ActionBar></div> },
  { group: "Editors", name: "ListTextarea", file: "src/components/ui/ListTextarea.jsx", note: "A textarea that keeps numbered and bulleted lists.", demo: () => <ListTextareaDemo /> },
  { group: "Editors", name: "ClauseEditor", file: "src/components/ui/ClauseEditor.jsx", note: "The quotation's terms, one clause a row.", demo: () => <ClauseDemo /> },
  { group: "Feedback", name: "LoadErrorBanner", file: "src/components/ui/LoadErrorBanner.jsx", demo: () => <LoadErrorBanner className="w-full" error={new Error("Network request failed")} onRetry={() => {}} /> },
  { group: "Feedback", name: "PageHeadSkeleton", file: UI, demo: () => <div className="w-full"><PageHeadSkeleton /></div> },
  { group: "Overlays", name: "ImageViewer", file: "src/components/ui/ImageViewer.jsx", demo: () => <ImageViewerDemo /> },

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
const box = "h-4 w-4 shrink-0 rounded border-border accent-primary"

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

const CUSTOM_STATES = {
  Checkbox: () => (
    <>
      <St label="Not ticked"><input type="checkbox" className={box} readOnly checked={false} /></St>
      <St label="Ticked"><input type="checkbox" className={box} readOnly checked /></St>
      <St label="Disabled"><input type="checkbox" className={box} disabled /></St>
      <St label="Disabled, ticked"><input type="checkbox" className={box} disabled checked readOnly /></St>
      <St label="Browser default"><input type="checkbox" readOnly checked /></St>
    </>
  ),
  "Radio button": () => (
    <>
      <St label="Not chosen"><input type="radio" className="h-4 w-4 accent-primary" readOnly checked={false} /></St>
      <St label="Chosen"><input type="radio" className="h-4 w-4 accent-primary" readOnly checked /></St>
      <St label="Disabled"><input type="radio" className="h-4 w-4 accent-primary" disabled /></St>
      <St label="Disabled, chosen"><input type="radio" className="h-4 w-4 accent-primary" disabled checked readOnly /></St>
    </>
  ),
  "Line tabs on record pages": () => (
    <>
      <St label="Default"><LineTabsDemo /></St>
      <St label="Hover" force="hover"><LineTabsDemo /></St>
    </>
  ),
}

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
for (const e of CUSTOM) if (CUSTOM_STATES[e.name]) e.states = CUSTOM_STATES[e.name]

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
          The usage counts are read from the code at every release ({kitUses.toLocaleString("en-IN")} uses of the eight most common pieces alone). Custom (not shared) lists what screens still draw by hand, such as checkboxes and radio buttons, with every file that draws it: a change to the kit does not reach those until they move onto a shared piece (Product backlog, 3.3).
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
          <CustomEntry key={e.name} name={e.name} pattern={e.pattern} note={e.note} shared={e.shared} states={e.states?.()}>
            {e.demo()}
          </CustomEntry>
        ))}
        {(group === "All" || group === "Icons") && <IconGrid query={q} />}
        {!shown.length && !shownCustom.length && group !== "Icons" && <EmptyState icon={Icons.Search} title="Nothing matches" description="Try another word, or pick All." />}
      </div>
    </div>
  )
}
