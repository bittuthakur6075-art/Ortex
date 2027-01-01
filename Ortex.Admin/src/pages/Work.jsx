import { useState, useEffect, useMemo, useRef } from "react"
import { LayoutGrid, Plus, Eye, Trash2, Sparkles } from "../components/ui/Icons"
import { toast } from "sonner"
import { repo } from "../data/store/repository"
import { useCollection, useCategories } from "../hooks/useCollection"
import { newWork } from "../data/domain/schema"
import { supabase, hasSupabase } from "../data/store/supabaseClient"
import { WORK_SEED } from "../data/seed/workSeed"
import PageHeader, { ActionBar } from "../components/layout/PageHeader"
import ImageField from "../components/editors/ImageField"
import { askConfirm, Button, Card, Checkbox, Drawer, EmptyState, Field, Input, PageLoader, Select, Textarea } from "../components/ui/Ui"
import WorkDetail from "./catalog/WorkDetail"
import { friendlyError } from "../lib/friendlyError"
import useRecordRoute from "../hooks/useRecordRoute"
import RecordMissing from "../components/ui/RecordMissing"
import { LoadFailed } from "../components/ui/LoadErrorBanner"

// Sentinel option in the category dropdown that reveals a free-text input.
const OTHER = "__other"

// One labelled block inside the editor drawer.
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

export default function Work({ embedded = false }) {
  const Header = embedded ? ActionBar : PageHeader
  const { items, loading, error, reload } = useCollection("work")
  const [editing, setEditing] = useState(null) // work | "new" | null
  const route = useRecordRoute("work")

  const sortedItems = useMemo(
    () =>
      [...items].sort((a, b) => (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0) || String(a.title).localeCompare(String(b.title))),
    [items],
  )
  const viewing = route.id ? items.find((w) => w.id === route.id) || null : null
  // Where the photo lands in the public gallery: hidden photos take no slot.
  const liveItems = sortedItems.filter((w) => w.active !== false)
  const position = viewing ? liveItems.findIndex((w) => w.id === viewing.id) + 1 : 0

  // One-click seed of the curated photos that used to be hardcoded on the site.
  const seedDefaults = async () => {
    await repo.bulkCreate(
      "work",
      WORK_SEED.map((w, i) => newWork({ ...w, sortOrder: i })),
    )
    toast.success("Sample work items added")
  }

  if (route.id && !viewing && !loading) return <RecordMissing kind="work" noun="work photo" table="work" id={route.id} error={error} onRetry={reload} />

  if (error && !items.length) return <LoadFailed error={error} onRetry={reload} noun="Work photos" />

  return (
    <div>
      <Header title="Work showcase" subtitle="Photos shown on the website /work page: add, caption and reorder">
        {items.length > 0 && (
          <Button size="sm" onClick={() => setEditing("new")}>
            <Plus className="h-4 w-4" /> New work item
          </Button>
        )}
      </Header>

      {loading ? (
        <PageLoader />
      ) : items.length === 0 ? (
        <EmptyState
          icon={LayoutGrid}
          title="No work items yet"
          description="Add the sample photos to get started, or create your own."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button onClick={seedDefaults}>
                <Sparkles className="h-4 w-4" /> Add sample work
              </Button>
              <Button variant="outline" onClick={() => setEditing("new")}>
                <Plus className="h-4 w-4" /> New work item
              </Button>
            </div>
          }
        />
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {sortedItems.map((w) => (
            <Card
              key={w.id}
              className="group cursor-pointer overflow-hidden transition-colors hover:border-primary/50"
              onClick={() => route.open(w.id)}
            >
              <div className="relative aspect-square bg-muted">
                {w.image ? (
                  <img src={w.image} alt={w.alt || w.title} className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full items-center justify-center text-muted-foreground">
                    <LayoutGrid className="h-8 w-8" />
                  </div>
                )}
                {w.active === false && (
                  <span className="absolute left-2 top-2 rounded bg-foreground/80 px-1.5 py-0.5 text-[12px] font-semibold uppercase text-background">
                    Hidden
                  </span>
                )}
                <span className="absolute right-2 top-2 rounded-full bg-background/90 p-1 opacity-0 transition-opacity group-hover:opacity-100">
                  <Eye className="h-3.5 w-3.5 text-muted-foreground" />
                </span>
              </div>
              <div className="p-3">
                <div className="truncate text-sm font-medium text-foreground">{w.title || "Untitled"}</div>
                <div className="truncate text-xs text-muted-foreground">{w.category || "-"}</div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <WorkDetail
        open={viewing !== null}
        work={viewing}
        position={position}
        total={liveItems.length}
        onClose={route.close}
        onEdit={(w) => {
          setEditing(w)
          route.close()
        }}
      />

      <WorkForm open={editing !== null} work={editing === "new" ? null : editing} onClose={() => setEditing(null)} />
    </div>
  )
}

function WorkForm({ open, work, onClose }) {
  const isEdit = !!work
  const categories = useCategories()
  const [form, setForm] = useState(newWork())
  const [error, setError] = useState("")
  const [aiBusy, setAiBusy] = useState(false)
  // True once the admin picks "Other", keeps the free-text input visible even
  // while it is empty (otherwise an empty value would snap back to the select).
  const [customCategory, setCustomCategory] = useState(false)

  useEffect(() => {
    if (open) {
      setForm(work ? { ...newWork(), ...work } : newWork())
      setError("")
      setCustomCategory(false)
    }
  }, [open, work])

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))

  // Gallery filters on the website line up with catalogue categories, so the
  // dropdown offers the category master; "Other" falls back to free text (and
  // is auto-selected for legacy rows whose category no longer matches).
  const categoryNames = categories.map((c) => c.name)
  const isCustom = customCategory || (!!form.category && !categoryNames.includes(form.category))
  const onCategorySelect = (v) => {
    if (v === OTHER) {
      setCustomCategory(true)
      set("category", "")
    } else {
      setCustomCategory(false)
      set("category", v)
    }
  }

  // Generate an SEO caption + alt text with the work-copywriter Edge Function.
  const generateCopy = async () => {
    if (!hasSupabase) return toast.error("Connect Supabase to use the AI writer.")
    if (!form.category.trim() && !form.title.trim()) {
      return toast.error("Pick a category or enter a few keywords first.")
    }
    setAiBusy(true)
    try {
      const { data, error: fnErr } = await supabase.functions.invoke("work-copywriter", {
        body: { category: form.category, title: form.title, notes: form.alt },
      })
      if (fnErr) throw fnErr
      if (data?.error) throw new Error(data.error)
      setForm((f) => ({
        ...f,
        title: data.title?.trim() || f.title,
        alt: data.alt?.trim() || f.alt,
      }))
      toast.success("AI copy generated. Review before saving.")
    } catch (err) {
      console.error("Work AI copy failed:", err)
      toast.error(friendlyError(err, "Could not generate the text. Try again."))
    } finally {
      setAiBusy(false)
    }
  }

  const saving = useRef(false)
  const save = async () => {
    if (saving.current) return
    saving.current = true
    try {
      await write()
    } catch (err) {
      toast.error(friendlyError(err, "Could not save the work item"))
    } finally {
      saving.current = false
    }
  }

  const write = async () => {
    if (!form.image) return setError("An image is required")
    if (!form.title.trim()) return setError("A title is required")
    const payload = {
      ...form,
      sortOrder: Number(form.sortOrder) || 0,
      alt: form.alt.trim() || form.title.trim(),
    }
    if (isEdit) {
      await repo.update("work", work.id, payload)
      toast.success("Work item updated")
    } else {
      await repo.create("work", payload)
      toast.success("Work item added")
    }
    onClose()
  }

  const remove = async () => {
    if (!(await askConfirm({ message: `Delete work item "${work.title || "Untitled"}"?`, confirmLabel: "Delete", tone: "danger" }))) return
    try {
      await repo.remove("work", work.id)
      toast.success("Work item deleted")
      onClose()
    } catch (err) {
      toast.error(friendlyError(err, "Could not delete the work item"))
    }
  }

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={isEdit ? form.title || "Edit work photo" : "New work photo"}
      subtitle={
        isEdit
          ? [form.category || "Uncategorised", form.active === false ? "Hidden" : "Live on /work"].join(" · ")
          : "A photo for the public /work gallery"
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
            <Button onClick={save}>{isEdit ? "Save changes" : "Add work photo"}</Button>
          </div>
        </div>
      }
    >
      <div className="space-y-6">
        <Group title="Photo" note="Shown at up to 1000px on the website">
          <ImageField label="" required error={error && !form.image ? error : ""} value={form.image} onChange={(url) => set("image", url)} bucket="work" />
        </Group>

        <Group
          title="Caption & SEO"
          action={
            <Button variant="outline" size="sm" onClick={generateCopy} disabled={aiBusy}>
              <Sparkles className="h-4 w-4" /> {aiBusy ? "Writing…" : "AI writer"}
            </Button>
          }
        >
        <div className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <Field label="Title" required error={error && form.image && !form.title.trim() ? error : ""} hint="Caption shown on the photo">
            <Input value={form.title} onChange={(e) => set("title", e.target.value)} placeholder="Enter title" autoFocus />
          </Field>
          <Field label="Category" hint="Filter bucket on /work, matches catalogue categories">
            <div className="space-y-2">
              <Select value={isCustom ? OTHER : form.category} onChange={(e) => onCategorySelect(e.target.value)}>
                <option value="">- Select -</option>
                {categoryNames.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
                <option value={OTHER}>Other…</option>
              </Select>
              {isCustom && (
                <Input value={form.category} onChange={(e) => set("category", e.target.value)} placeholder="Enter category name" autoFocus />
              )}
            </div>
          </Field>
        </div>

        <Field label="Alt text" hint="Read aloud by screen readers and used by Google Images; falls back to the title">
          <Textarea
            ai={{
              purpose: "Accessibility alt text for a photo in the Ortex website's Our work gallery: one plain sentence of 12 to 20 words describing the product, material and setting shown",
              context: () => ({ title: form.title, category: form.category }),
              format: "short",
              maxChars: 160,
            }}
            value={form.alt}
            onChange={(e) => set("alt", e.target.value)}
            placeholder="Enter alt text"
          />
        </Field>
        </div>
        </Group>

        <Group title="Placement">
          <div className="grid grid-cols-2 gap-4">
            <Field label="Sort order" hint="Lower shows first">
              <Input type="number" value={form.sortOrder} onChange={(e) => set("sortOrder", e.target.value)} placeholder="Enter sort order" />
            </Field>
            <Field label="Visibility">
              <label className="flex h-[45px] items-center gap-2 text-sm">
                <Checkbox checked={form.active !== false} onChange={(e) => set("active", e.target.checked)} />
                Show on website
              </label>
            </Field>
          </div>
        </Group>
      </div>
    </Drawer>
  )
}
