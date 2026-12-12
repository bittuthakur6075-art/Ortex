import { SearchInput } from "../../components/ui/Ui"
import { Pills } from "../../components/sales/CrmParts"
import { SortMenu } from "../../components/sales/ListParts"

// The status pills carry their counts; "Needs chasing" is overdue plus part-paid,
// the two that still owe money and have gone past a friendly reminder.
// The Sort menu's presets; a column header still sorts by that column.
export const INVOICE_SORTS = [
  { value: "newest", label: "Newest", sort: { key: "issueDate", desc: true } },
  { value: "due", label: "Due soonest", sort: { key: "dueDate", desc: false } },
  { value: "balance", label: "Most owed", sort: { key: "_balance", desc: true } },
  { value: "total", label: "Largest total", sort: { key: "grandTotal", desc: true } },
  { value: "customer", label: "Customer A to Z", sort: { key: "customer", desc: false } },
]

export default function InvoiceFilters({ query, setQuery, statusFilter, setStatusFilter, counts, sort, setSort, actions }) {
  const items = [
    { key: "all", label: "All", count: counts.all },
    { key: "overdue", label: "Overdue", count: counts.overdue, dot: "bg-destructive" },
    { key: "partial", label: "Part-paid", count: counts.partial, dot: "bg-warning" },
    { key: "sent", label: "Awaiting payment", count: counts.sent, dot: "bg-primary" },
    { key: "paid", label: "Paid", count: counts.paid, dot: "bg-success" },
    { key: "draft", label: "Drafts", count: counts.draft },
    { key: "cancelled", label: "Cancelled", count: counts.cancelled },
  ]
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <Pills items={items} value={statusFilter} onChange={setStatusFilter} />
      <div className="flex items-center gap-2.5">
        <SearchInput className="w-full md:w-[320px]" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search number, customer or quotation" />
        <SortMenu presets={INVOICE_SORTS} sort={sort} setSort={setSort} />
        {actions}
      </div>
    </div>
  )
}
