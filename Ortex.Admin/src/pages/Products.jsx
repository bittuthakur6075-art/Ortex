import { useState, useMemo, useEffect } from "react"
import { useLocation, useNavigate } from "react-router-dom"
import { Package, Plus, Search, Eye, AlertTriangle, Wallet } from "../components/ui/Icons"
import { StatStrip } from "../components/sales/CrmParts"
import { toast } from "sonner"
import { useCollection, useCategories, useSorting } from "../hooks/useCollection"
import { exportCsv } from "../lib/csv"
import ProductImport from "../components/editors/ProductImport"
import { Button, ExportButton, ToolbarButton, EmptyState, PageLoader } from "../components/ui/Ui"
import ProductFilters from "./products/ProductFilters"
import ProductTable from "./products/ProductTable"
import ProductDetail from "./products/ProductDetail"
import ProductForm from "./products/ProductForm"
import { filterAndSortProducts, PRODUCT_CSV_COLUMNS, productsCsvFile } from "./products/helpers"

export default function Products() {
  const { items, loading } = useCollection("products")
  const categories = useCategories()
  const { items: quotations } = useCollection("quotations")
  const { items: invoices } = useCollection("invoices")
  const [query, setQuery] = useState("")
  const [category, setCategory] = useState("all")
  const [editing, setEditing] = useState(null) // product object or "new"
  const [presetCategory, setPresetCategory] = useState(null) // category name for a new product
  const [viewing, setViewing] = useState(null) // product details viewing
  const [importing, setImporting] = useState(false)
  const [sort, onSort, setSort] = useSorting("name", false, "products")
  const [status, setStatus] = useState("all")
  const counts = useMemo(() => ({
    all: items.length,
    active: items.filter((p) => p.status === "active").length,
    draft: items.filter((p) => p.status === "draft").length,
    archived: items.filter((p) => p.status === "archived").length,
    offsite: items.filter((p) => p.showOnWebsite === false).length,
  }), [items])
  const avgMargin = useMemo(() => {
    const costed = items.filter((p) => Number(p.costPrice) > 0 && Number(p.basePrice) > 0)
    return costed.length ? Math.round(costed.reduce((n, p) => n + ((p.basePrice - p.costPrice) / p.basePrice) * 100, 0) / costed.length) : null
  }, [items])
  const filtered = useMemo(() => {
    const byStatus = status === "all" ? items : status === "offsite" ? items.filter((p) => p.showOnWebsite === false) : items.filter((p) => p.status === status)
    return filterAndSortProducts(byStatus, query, category, sort)
  }, [items, status, query, category, sort])
  const location = useLocation()
  const navigate = useNavigate()

  // Arriving from a link that names a product to show (Anu's "open it for me"),
  // or from a category page's "Add a product here" (newProductCategory).
  useEffect(() => {
    const preset = location.state?.newProductCategory
    if (preset) {
      setPresetCategory(preset)
      setEditing("new")
      navigate(location.pathname + location.search, { replace: true })
      return
    }
    const id = location.state?.openId
    if (!id || loading) return
    const product = items.find((p) => p.id === id)
    if (product) setViewing(product)
    else toast.error("That product no longer exists.")
    navigate(location.pathname + location.search, { replace: true })
  }, [location.state, loading, items, navigate, location.pathname, location.search])

  const handleExport = () => {
    exportCsv(productsCsvFile(), PRODUCT_CSV_COLUMNS, filtered)
  }

  return (
    <div>
      <StatStrip
        className="mb-4"
        stats={[
          { icon: Package, tone: "primary", label: "Products", value: counts.all, sub: `${counts.active} active` },
          { icon: Eye, tone: "success", label: "On the website", value: counts.all - counts.offsite, sub: counts.offsite ? `${counts.offsite} hidden` : "All listed" },
          { icon: AlertTriangle, tone: "warning", label: "Drafts", value: counts.draft, alert: false, sub: counts.draft ? "Not yet in quotations" : "None waiting" },
          { icon: Wallet, tone: "info", label: "Average margin", value: avgMargin == null ? "-" : `${avgMargin}%`, sub: "Where cost is set" },
        ]}
      />

      <ProductFilters
        status={status}
        setStatus={setStatus}
        counts={counts}
        sort={sort}
        setSort={setSort}
        query={query}
        setQuery={setQuery}
        category={category}
        setCategory={setCategory}
        categories={categories}
        actions={
          <>
            <ToolbarButton onClick={() => setImporting(true)}>Import</ToolbarButton>
            <ExportButton onClick={handleExport} disabled={!filtered.length} />
          </>
        }
      />

      {loading ? (
        <PageLoader />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Package}
          title="No products yet"
          description="Add your products so quotations and invoices can pull pricing, HSN codes and GST rates automatically."
          action={
            <Button onClick={() => setEditing("new")}>
              <Plus className="h-4 w-4" /> New product
            </Button>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState icon={Search} title="No matches" description="Try a different search or category." />
      ) : (
        <ProductTable
          rows={filtered}
          sort={sort}
          onSort={onSort}
          onView={setViewing}
          onEdit={setEditing}
          title="Products"
          action={<Button onClick={() => setEditing("new")}>New product</Button>}
        />
      )}

      <ProductDetail
        open={viewing !== null}
        product={viewing}
        quotations={quotations}
        invoices={invoices}
        onClose={() => setViewing(null)}
        onEdit={(p) => {
          setEditing(p)
          setViewing(null)
        }}
      />

      <ProductForm
        open={editing !== null}
        product={editing === "new" ? null : editing}
        categories={categories}
        presetCategory={editing === "new" ? presetCategory : null}
        onClose={() => {
          setEditing(null)
          setPresetCategory(null)
        }}
      />

      <ProductImport open={importing} onClose={() => setImporting(false)} />
    </div>
  )
}
