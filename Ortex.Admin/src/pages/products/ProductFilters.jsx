import { SearchInput, Select } from "../../components/ui/Ui"
import { Pills } from "../../components/sales/CrmParts"
import { SortMenu } from "../../components/sales/ListParts"

// The Sort menu's presets; a column header still sorts by that column.
export const PRODUCT_SORTS = [
  { value: "name", label: "Name A to Z", sort: { key: "name", desc: false } },
  { value: "price-high", label: "Highest price", sort: { key: "basePrice", desc: true } },
  { value: "margin", label: "Best margin", sort: { key: "margin", desc: true } },
  { value: "category", label: "Category", sort: { key: "category", desc: false } },
]

export default function ProductFilters({ query, setQuery, category, setCategory, categories, status, setStatus, counts, sort, setSort, actions }) {
  return (
    <div className="mb-4 space-y-3">
      <Pills
        value={status}
        onChange={setStatus}
        items={[
          { key: "all", label: "All", count: counts.all },
          { key: "active", label: "Active", count: counts.active, dot: "bg-success" },
          { key: "draft", label: "Drafts", count: counts.draft },
          { key: "offsite", label: "Off website", count: counts.offsite, dot: "bg-warning" },
          { key: "archived", label: "Archived", count: counts.archived },
        ]}
      />
      <div className="flex flex-wrap items-center gap-2.5">
        <SearchInput className="w-full sm:w-[320px]" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, SKU or HSN" />
        <Select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)} className="sm:w-64">
          <option value="all">All categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.name}>{c.name}</option>
          ))}
        </Select>
        <div className="ml-auto flex items-center gap-2.5">
          <SortMenu presets={PRODUCT_SORTS} sort={sort} setSort={setSort} />
          {actions}
        </div>
      </div>
    </div>
  )
}
