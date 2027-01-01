import { useState, useEffect, useMemo, useRef } from "react"
import { Tags, Plus, Trash2, Sparkles, ArrowRight } from "../components/ui/Icons"
import { toast } from "sonner"
import { repo } from "../data/store/repository"
import { useCollection, useSorting } from "../hooks/useCollection"
import { newCategory, slugifyCategory, GST_RATES, PRODUCT_CATEGORIES } from "../data/domain/schema"
import { supabase, hasSupabase } from "../data/store/supabaseClient"
import ImageField from "../components/editors/ImageField"
import { askConfirm, Button, Card, CardHeader, Checkbox, Drawer, EmptyState, Field, Input, PageLoader, Select, SortTh, Textarea } from "../components/ui/Ui"
import CategoryDetail from "./catalog/CategoryDetail"
import { friendlyError } from "../lib/friendlyError"
import { suggestHsn, hsnTitle } from "../lib/hsnDirectory"
import useRecordRoute from "../hooks/useRecordRoute"
import RecordMissing from "../components/ui/RecordMissing"
import { LoadFailed } from "../components/ui/LoadErrorBanner"

export default function Categories() {
  const { items, loading, error, reload } = useCollection("categories")
  const { items: products } = useCollection("products")
  const [editing, setEditing] = useState(null) // category | "new" | null
  const route = useRecordRoute("category")
  const viewing = route.id ? items.find((c) => c.id === route.id) || null : null
  const [sort, onSort] = useSorting("name")
  const countFor = (name) => products.filter((p) => p.category === name).length

  const sortedItems = useMemo(() => {
    const { key, desc } = sort
    const sorted = [...items].sort((a, b) => {
      let valA = a[key]
      let valB = b[key]
      if (key === "productsCount") {
        valA = countFor(a.name)
        valB = countFor(b.name)
      }
      if (valA === undefined || valA === null) valA = ""
      if (valB === undefined || valB === null) valB = ""
      if (typeof valA === "string") return valA.localeCompare(valB)
      return valA - valB
    })
    return desc ? sorted.reverse() : sorted
  }, [items, sort, products])

  // One-click seed of the standard Ortex categories the first time.
  const seeding = useRef(false)
  const seedDefaults = async () => {
    if (seeding.current) return
    seeding.current = true
    try {
      await repo.bulkCreate(
        "categories",
        PRODUCT_CATEGORIES.map((name) => newCategory({ name, gstRate: 18 })),
      )
      toast.success("Standard categories added")
    } catch (err) {
      toast.error(friendlyError(err, "Could not add the categories"))
    } finally {
      seeding.current = false
    }
  }

  if (route.id && !viewing && !loading) return <RecordMissing kind="category" noun="category" table="categories" id={route.id} error={error} onRetry={reload} />

  if (error && !items.length) return <LoadFailed error={error} onRetry={reload} noun="Categories" />

  return (
    <div>
      {loading ? (
        <PageLoader />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Tags}
          title="No categories yet"
          description="Add the standard Ortex categories to get started, or create your own."
          action={
            <div className="flex gap-2">
              <Button onClick={seedDefaults}>
                <Sparkles className="h-4 w-4" /> Add standard categories
              </Button>
              <Button variant="outline" onClick={() => setEditing("new")}>
                <Plus className="h-4 w-4" /> New category
              </Button>
            </div>
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <CardHeader
            title="Product categories"
            action={<Button onClick={() => setEditing("new")}>New category</Button>}
          />
          <div className="phone-cards relative overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="mt-head">
                <tr>
                  <SortTh sortKey="name" sort={sort} onSort={onSort}>Category</SortTh>
                  <SortTh sortKey="hsn" sort={sort} onSort={onSort}>Default HSN</SortTh>
                  <SortTh sortKey="gstRate" sort={sort} onSort={onSort} align="right">Default GST</SortTh>
                  <SortTh sortKey="productsCount" sort={sort} onSort={onSort} align="right">Products</SortTh>
                  <th className="px-4 py-3"><span className="sr-only">Open</span></th>
                </tr>
              </thead>
              <tbody className="mt-body">
                {sortedItems.map((c) => (
                  <tr key={c.id} className="cursor-pointer" tabIndex={0} onClick={() => route.open(c.id)} onKeyDown={(e) => e.key === "Enter" && route.open(c.id)}>
                    <td className="px-4 py-3">
                      <div className="font-medium text-foreground">{c.name}</div>
                      {c.description && <div className="max-w-md truncate text-xs text-muted-foreground">{c.description}</div>}
                    </td>
                    <td className="px-4 py-3 tabular text-muted-foreground">{c.hsn || "-"}</td>
                    <td className="px-4 py-3 text-right tabular text-muted-foreground">{c.gstRate}%</td>
                    <td className="px-4 py-3 text-right tabular text-muted-foreground">{countFor(c.name)}</td>
                    <td className="px-4 py-3 text-right">
                      <ArrowRight variant="Linear" className="ml-auto h-4 w-4 text-muted-foreground" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <CategoryDetail
        open={viewing !== null}
        category={viewing}
        products={products}
        onClose={route.close}
        onEdit={(c) => {
          setEditing(c)
          route.close()
        }}
      />

      <CategoryForm
        open={editing !== null}
        category={editing === "new" ? null : editing}
        products={products}
        usage={editing && editing !== "new" ? countFor(editing.name) : 0}
        onClose={() => setEditing(null)}
      />
    </div>
  )
}

function CategoryForm({ open, category, products, usage, onClose }) {
  const isEdit = !!category
  const [form, setForm] = useState(newCategory())
  // The form as it opened, so Escape or the scrim asks before losing edits.
  const [opened, setOpened] = useState("")
  const dirty = open && opened !== "" && JSON.stringify(form) !== opened
  const [error, setError] = useState("")
  const [aiBusy, setAiBusy] = useState(false)
  // A second click while a save is running must not add the category twice.
  const saving = useRef(false)
  // The HSN the form filled from the name (lib/hsnDirectory.js); "" once typed by hand.
  const [autoHsn, setAutoHsn] = useState("")

  useEffect(() => {
    if (open) {
      const start = category ? { ...newCategory(), ...category } : newCategory()
      setForm(start)
      setOpened(JSON.stringify(start))
      setAutoHsn("")
      setError("")
    }
  }, [open, category])

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))
  // A blank (or still auto-filled) HSN follows the name: "Lanyards" gives 6307.
  const nameChanged = (name) => {
    if (form.hsn && form.hsn !== autoHsn) return set("name", name)
    const guess = suggestHsn(name)?.code || ""
    setAutoHsn(guess)
    setForm((f) => ({ ...f, name, hsn: guess }))
  }

  // Generate the intro paragraph + SEO title/description with Gemini via the
  // category-copywriter Edge Function (key held server-side).
  const generateCopy = async () => {
    if (!hasSupabase) return toast.error("Connect Supabase to use the AI writer.")
    if (!form.name.trim() && !form.displayName.trim() && !form.description.trim()) {
      return toast.error("Enter a category name or a few keywords first.")
    }
    setAiBusy(true)
    try {
      const { data, error: fnErr } = await supabase.functions.invoke("category-copywriter", {
        body: {
          name: form.name,
          displayName: form.displayName,
          hsn: form.hsn,
          description: form.description,
        },
      })
      if (fnErr) throw fnErr
      if (data?.error) throw new Error(data.error)
      setForm((f) => ({
        ...f,
        intro: data.intro?.trim() || f.intro,
        seoTitle: data.seoTitle?.trim() || f.seoTitle,
        seoDescription: data.seoDescription?.trim() || f.seoDescription,
      }))
      toast.success("AI copy generated. Review before saving.")
    } catch (err) {
      console.error("Category AI copy failed:", err)
      toast.error(friendlyError(err, "Could not generate the text. Try again."))
    } finally {
      setAiBusy(false)
    }
  }

  const save = async () => {
    if (saving.current) return
    saving.current = true
    try {
      await write()
    } catch (err) {
      toast.error(friendlyError(err, "Could not save the category"))
    } finally {
      saving.current = false
    }
  }

  const write = async () => {
    const name = form.name.trim()
    if (!name) return setError("Name is required")
    const payload = {
      ...form,
      name,
      gstRate: Number(form.gstRate),
      sortOrder: Number(form.sortOrder) || 0,
      // Auto-derive a URL slug from the name when the admin leaves it blank;
      // a typed one is normalised too (the database refuses anything else).
      slug: slugifyCategory(form.slug) || slugifyCategory(name),
    }
    if (isEdit) {
      await repo.update("categories", category.id, payload)
      // Products reference categories by name, so a rename would orphan them
      // (they'd drop out of the category filter and product counts). Move
      // every product still on the old name across to the new one.
      if (name !== category.name) {
        const orphans = (products || []).filter((p) => p.category === category.name)
        if (orphans.length) {
          const moved = await Promise.allSettled(orphans.map((p) => repo.update("products", p.id, { category: name })))
          const left = moved.filter((r) => r.status === "rejected").length
          if (left) toast.error(`Category renamed, but ${left} of ${orphans.length} products are still on "${category.name}". Press Save again to move them.`)
          if (left) return
          toast.success(`Category renamed. ${orphans.length} product(s) moved to "${name}".`)
        } else {
          toast.success("Category renamed")
        }
      } else {
        toast.success("Category updated")
      }
    } else {
      await repo.create("categories", payload)
      toast.success("Category added")
    }
    onClose()
  }

  const remove = async () => {
    if (usage > 0) return toast.error(`${usage} product(s) use this category. Reassign them first.`)
    if (!(await askConfirm({ message: `Delete category "${category.name}"?`, confirmLabel: "Delete", tone: "danger" }))) return
    try {
      await repo.remove("categories", category.id)
      toast.success("Category deleted")
      onClose()
    } catch (err) {
      toast.error(friendlyError(err, "Could not delete the category"))
    }
  }

  return (
    <Drawer
      open={open}
      onClose={onClose}
      dirty={dirty}
      title={isEdit ? form.name || "Edit category" : "New category"}
      subtitle={
        isEdit
          ? `${usage} product${usage === 1 ? "" : "s"} in this category · /${form.slug || slugifyCategory(form.name) || "…"}`
          : "A shelf on the website, and the default HSN & GST for its products"
      }
      width="w-full sm:w-[40vw] sm:min-w-[460px] max-w-none"
      footer={
        <div className="flex w-full items-center justify-between">
          {isEdit ? (
            <Button variant="dangerGhost" onClick={remove}>
              <Trash2 className="h-4 w-4" /> Delete
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={save}>{isEdit ? "Save changes" : "Add category"}</Button>
          </div>
        </div>
      }
    >
      <div className="space-y-6">
        <Group title="Identity">
        <div className="grid grid-cols-2 gap-4">
          <Field label="Category name" required error={error} hint="Must match the name on products">
            <Input value={form.name} maxLength={120} onChange={(e) => nameChanged(e.target.value)} placeholder="Enter category name" autoFocus />
          </Field>
          <Field label="URL slug" hint="Auto-filled from name if blank">
            <Input value={form.slug} maxLength={120} onChange={(e) => set("slug", e.target.value)} placeholder={slugifyCategory(form.name) || "acrylic-products"} />
          </Field>
        </div>

        </Group>

        <Group title="Tax defaults" note="Copied onto every new product in this category">
        <div className="grid grid-cols-2 gap-4">
          <Field label="Default HSN" hint={hsnTitle(form.hsn) ? `${hsnTitle(form.hsn)}${form.hsn === autoHsn ? ". Suggested from the name, check it" : ""}` : "4, 6 or 8 digits"}>
            <Input
              value={form.hsn}
              maxLength={8}
              inputMode="numeric"
              onChange={(e) => {
                setAutoHsn("")
                set("hsn", e.target.value.replace(/\D/g, ""))
              }}
              placeholder="Enter default HSN"
            />
          </Field>
          <Field label="Default GST">
            <Select value={form.gstRate} onChange={(e) => set("gstRate", e.target.value)}>
              {GST_RATES.map((r) => (
                <option key={r} value={r}>
                  {r}%
                </option>
              ))}
            </Select>
          </Field>
        </div>
        </Group>

        <Group
          title="Website"
          note={form.active === false ? "Hidden from the site" : "Live on the site"}
          action={
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-2 text-[14px] text-muted-foreground">
                <Checkbox checked={form.active !== false} onChange={(e) => set("active", e.target.checked)} />
                Show on website
              </label>
              <Button variant="outline" size="sm" onClick={generateCopy} disabled={aiBusy}>
                <Sparkles className="h-4 w-4" /> {aiBusy ? "Writing…" : "AI writer"}
              </Button>
            </div>
          }
        >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Field label="Display heading" hint="Shown on site; falls back to name">
              <Input value={form.displayName} maxLength={120} onChange={(e) => set("displayName", e.target.value)} placeholder={form.name || "Custom Acrylic Products"} />
            </Field>
            <Field label="Sort order" hint="Lower shows first">
              <Input type="number" value={form.sortOrder} onChange={(e) => set("sortOrder", e.target.value)} placeholder="Enter sort order" />
            </Field>
          </div>

          <Field label="Intro paragraph" hint="Marketing copy on the category page">
            <Textarea
              ai={{
                purpose: "Intro paragraph at the top of a product category page on the Ortex website, 2 to 3 persuasive SEO-friendly sentences for B2B buyers",
                context: () => ({ category: form.name, displayName: form.displayName, hsn: form.hsn, internalNotes: form.description }),
                maxChars: 450,
              }}
              value={form.intro}
              onChange={(e) => set("intro", e.target.value)}
              placeholder="Enter intro paragraph"
            />
          </Field>

          <ImageField label="Category image" value={form.image} onChange={(url) => set("image", url)} bucket="categories" />

          <div className="grid grid-cols-1 gap-4">
            <Field label="SEO title" hint="Browser tab + Google result title">
              <Input value={form.seoTitle} maxLength={120} onChange={(e) => set("seoTitle", e.target.value)} placeholder="Enter SEO title" />
            </Field>
            <Field
              label="SEO description"
              hint={`Google result snippet, ${(form.seoDescription || "").length}/155 characters`}
            >
              <Textarea
                ai={{
                  purpose: "Google meta description for a product category page, 140 to 155 characters, includes the main keyword and a call to action",
                  context: () => ({ category: form.name, displayName: form.displayName, seoTitle: form.seoTitle, intro: form.intro }),
                  format: "short",
                  maxChars: 155,
                }}
                value={form.seoDescription}
                onChange={(e) => set("seoDescription", e.target.value)}
                placeholder="Enter SEO description"
              />
            </Field>
          </div>
        </div>
        </Group>

        <Group title="Internal">
          <Field label="Notes" hint="Private. Never shown on the website">
            <Textarea
              ai={{
                purpose: "Private internal notes about a product category for the Ortex team, never shown on the website",
                context: () => ({ category: form.name, displayName: form.displayName, hsn: form.hsn, gstRate: form.gstRate }),
                maxChars: 500,
              }}
              value={form.description}
              onChange={(e) => set("description", e.target.value)}
              placeholder="Enter notes"
            />
          </Field>
        </Group>
      </div>
    </Drawer>
  )
}

// One labelled block inside an editor drawer. A hairline and an uppercase
// caption is enough separation, nesting cards inside a drawer reads as clutter.
function Group({ title, note, action, children }) {
  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2">
        <div className="flex items-baseline gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</h3>
          {note && <span className="text-xs text-subtle-foreground">{note}</span>}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}
