import { useState, useEffect, useRef } from "react"
import { moneyProblem, hsnProblem, wholeNumberProblem } from "../../lib/fieldRules"
import { Trash2 } from "../../components/ui/Icons"
import { toast } from "sonner"
import { repo } from "../../data/store/repository"
import { hasSupabase } from "../../data/store/supabaseClient"
import { PRODUCT_STATUS, UNITS, GST_RATES, newProduct, autoDetectCategory } from "../../data/domain/schema"
import { formatCurrency, round2 } from "../../lib/format"
import { askConfirm, Button, Checkbox, Drawer, Field, Input, Select, Textarea } from "../../components/ui/Ui"
import AiCopyPanel from "./AiCopyPanel"
import ImageField from "../../components/editors/ImageField"
import { MAX_IMAGES } from "./helpers"
import { suggestHsn, hsnTitle } from "../../lib/hsnDirectory"
import { aiProductCopy, isStoredPhoto } from "../../services/ai"
import { friendlyError } from "../../lib/friendlyError"

export default function ProductForm({ open, product, categories = [], presetCategory = null, onClose }) {
  const isEdit = !!product
  const [form, setForm] = useState(newProduct())
  const [errors, setErrors] = useState({})
  const [hasManuallyChangedCategory, setHasManuallyChangedCategory] = useState(false)
  const [aiBusy, setAiBusy] = useState(false)
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)
  // The form as it opened (taken on the first render after a reset), so the
  // drawer can ask before throwing edits away.
  const [baseline, setBaseline] = useState(null)
  const formJson = JSON.stringify(form)
  useEffect(() => {
    if (open && baseline === null) setBaseline(formJson)
  }, [open, baseline, formJson])
  const dirty = baseline !== null && formJson !== baseline

  // Generate SEO- and marketing-optimised title, description, category and a
  // material suggestion via the product-copywriter Edge Function (Gemini, key held
  // server-side). The first photo goes too when it is one of ours, so the copy
  // describes the product actually pictured rather than guessing from a name.
  const generateCopy = async () => {
    if (!hasSupabase) return toast.error("Connect Supabase to use AI copy.")
    const photo = (form.images || []).find(isStoredPhoto)
    if (!form.name.trim() && !form.material.trim() && !photo) {
      return toast.error("Add a photo, or enter a product name or a few keywords first.")
    }
    setAiBusy(true)
    const allowedCategories = categories.map((c) => c.name)
    const { data, error } = await aiProductCopy({
      name: form.name,
      category: form.category,
      material: form.material,
      basePrice: form.basePrice,
      unit: form.unit,
      moq: form.moq,
      allowedCategories,
      imageUrl: photo,
    })
    setAiBusy(false)
    if (error) return toast.error(error)
    // What the writer replaces, so one click puts it back.
    const before = { name: form.name, description: form.description, category: form.category, material: form.material }
    const undo = () => {
      setForm((f) => ({ ...f, ...before }))
      toast.success("Restored what was there before")
    }
    setForm((f) => ({
      ...f,
      name: data.name?.trim() || f.name,
      description: data.description?.trim() || f.description,
      category: allowedCategories.includes(data.category) ? data.category : f.category,
      // A suggestion only: a material the person already typed is never replaced.
      material: f.material?.trim() ? f.material : data.material?.trim() || f.material,
    }))
    if (data.category && allowedCategories.includes(data.category)) setHasManuallyChangedCategory(true)
    toast.success(data.usedPhoto ? "AI copy written from the photo. Review before saving" : "AI copy generated. Review before saving", {
      action: { label: "Undo", onClick: undo },
      duration: 10000,
    })
  }

  // The HSN the form filled in by itself (lib/hsnDirectory.js), "" once a
  // person types their own. Only an auto-filled HSN is ever replaced.
  const [autoHsn, setAutoHsn] = useState("")
  const categoriesRef = useRef(categories)
  useEffect(() => {
    categoriesRef.current = categories
  }, [categories])

  // Reset the form whenever the drawer target changes.
  useEffect(() => {
    if (open) {
      if (product) {
        setForm({ ...newProduct(), ...product })
      } else {
        // "Add a product here" on a category page presets the shelf, and with it
        // the HSN and GST every product on that shelf inherits.
        const defaultProd = newProduct(presetCategory ? { category: presetCategory } : {})
        const defaultCat = categoriesRef.current.find((c) => c.name === defaultProd.category)
        setForm({
          ...defaultProd,
          hsn: defaultCat?.hsn || "",
          gstRate: defaultCat && defaultCat.gstRate != null ? defaultCat.gstRate : defaultProd.gstRate,
        })
      }
      setAutoHsn("")
      setErrors({})
      setBaseline(null)
      // A preset category was chosen by a person, so typing a name must not
      // auto-detect it away.
      setHasManuallyChangedCategory(!product && !!presetCategory)
    }
  }, [open, product, presetCategory])

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }))

  // Picking a category pulls its default HSN (if the product has none or matches old category default) and GST.
  const pickCategory = (name, isManual = true, productName = form.name) => {
    if (isManual) {
      setHasManuallyChangedCategory(true)
    }
    const oldCat = categories.find((c) => c.name === form.category)
    const newCat = categories.find((c) => c.name === name)
    const guess = hsnFor(productName, newCat)
    if (!form.hsn || form.hsn === autoHsn || (oldCat && form.hsn === oldCat.hsn)) setAutoHsn(guess)
    setForm((f) => {
      const hsnUnchanged = !f.hsn || f.hsn === autoHsn || (oldCat && f.hsn === oldCat.hsn)
      const gstUnchanged = f.gstRate == null || (oldCat && Number(f.gstRate) === Number(oldCat.gstRate)) || (!oldCat && Number(f.gstRate) === 18)

      return {
        ...f,
        category: name,
        hsn: hsnUnchanged ? guess : f.hsn,
        gstRate: gstUnchanged && newCat && newCat.gstRate != null ? newCat.gstRate : f.gstRate,
      }
    })
  }

  // The HSN a product gets by itself (lib/hsnDirectory.js): a clear match on
  // its own name first ("Ceramic Mug" is 6912 whatever shelf it sits on), then
  // its category's default, then the directory's guess from both.
  const hsnFor = (productName, cat) => suggestHsn(productName)?.code || cat?.hsn || suggestHsn(productName, cat?.name)?.code || ""

  const handleNameChange = (name) => {
    const cat = categories.find((c) => c.name === form.category)
    if (form.hsn && form.hsn !== autoHsn && form.hsn !== cat?.hsn) {
      set("name", name)
    } else {
      const guess = hsnFor(name, cat)
      setAutoHsn(guess)
      setForm((f) => ({ ...f, name, hsn: guess }))
    }
    if (!hasManuallyChangedCategory && name.trim()) {
      const detectedCategory = autoDetectCategory(name, categories)
      if (detectedCategory && detectedCategory.name !== form.category) {
        pickCategory(detectedCategory.name, false, name)
      }
    }
  }

  const save = async () => {
    const e = {}
    if (!form.name.trim()) e.name = "Name is required"
    else if (form.name.trim().length > 200) e.name = "Keep the name under 200 characters"
    // A price is required and real: an empty one used to save as 0 or NaN.
    const price = moneyProblem(form.basePrice, { label: "The base price", required: true })
    if (price) e.basePrice = price
    const cost = moneyProblem(form.costPrice, { label: "The cost price" })
    if (cost) e.costPrice = cost
    else if (String(form.costPrice ?? "").trim() !== "" && !price && Number(form.costPrice) > Number(form.basePrice)) e.costPrice = "The cost is above the selling price"
    const hsn = hsnProblem(form.hsn)
    if (hsn) e.hsn = hsn
    const moq = wholeNumberProblem(form.moq, { label: "MOQ", min: 1, max: 10000000 })
    if (moq) e.moq = moq
    setErrors(e)
    if (Object.keys(e).length) return

    const payload = {
      ...form,
      basePrice: round2(form.basePrice),
      costPrice: round2(form.costPrice),
      moq: Math.max(1, parseInt(form.moq) || 1),
      gstRate: Number(form.gstRate),
    }
    if (savingRef.current) return
    savingRef.current = true
    setSaving(true)
    try {
      if (isEdit) {
        await repo.update("products", product.id, payload)
        toast.success("Product updated")
      } else {
        await repo.create("products", payload)
        toast.success("Product added")
      }
      onClose()
    } catch (err) {
      // Most likely a localStorage quota hit from large base64 images. Keep the
      // drawer open so the user can remove images and retry without losing input.
      console.error("Product save failed:", err)
      toast.error(friendlyError(err, "Couldn't save the product. Please try again."))
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!(await askConfirm({ message: `Delete "${product.name}"? This cannot be undone.`, confirmLabel: "Delete", tone: "danger" }))) return
    try {
      await repo.remove("products", product.id)
      toast.success("Product deleted")
      onClose()
    } catch (err) {
      toast.error(friendlyError(err, "Could not delete the product"))
    }
  }

  const costed = Number(form.costPrice) > 0
  const margin = round2(form.basePrice - form.costPrice)
  const marginPct = form.basePrice ? Math.round((margin / form.basePrice) * 100) : 0

  return (
    <Drawer
      open={open}
      onClose={onClose}
      dirty={dirty}
      title={isEdit ? "Edit product" : "New product"}
      subtitle={isEdit ? product.sku : "Add to the product master"}
      footer={(close) => (
        <div className="flex items-center justify-between">
          {isEdit ? (
            <Button variant="dangerGhost" size="sm" onClick={remove}>
              <Trash2 className="h-4 w-4" /> Delete
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => close()}>
              Cancel
            </Button>
            <Button size="sm" onClick={save} disabled={saving}>
              {saving ? "Saving…" : isEdit ? "Save changes" : "Add product"}
            </Button>
          </div>
        </div>
      )}
    >
      <div className="space-y-4">
        {/* AI copywriter - fills SEO title, marketing description, and category */}
        {hasSupabase && <AiCopyPanel busy={aiBusy} onGenerate={generateCopy} />}

        {/* 1. Product Name */}
        <Field label="Product name" required error={errors.name}>
          <Input value={form.name} maxLength={200} onChange={(e) => handleNameChange(e.target.value)} placeholder="Enter product name" />
        </Field>

        {/* 2. Category */}
        <Field label="Category">
          <Select value={form.category} onChange={(e) => pickCategory(e.target.value)}>
            {categories.map((c) => (
              <option key={c.id} value={c.name}>
                {c.name}
              </option>
            ))}
            {!categories.some((c) => c.name === form.category) && form.category && (
              <option value={form.category}>{form.category}</option>
            )}
          </Select>
        </Field>

        {/* 3. SKU & Status */}
        <div className="grid grid-cols-2 gap-4">
          <Field label="SKU">
            <Input value={form.sku} maxLength={60} onChange={(e) => set("sku", e.target.value)} placeholder="Enter SKU" />
          </Field>
          <Field label="Status">
            <Select value={form.status} onChange={(e) => set("status", e.target.value)}>
              {PRODUCT_STATUS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        {/* 4. Material / Spec */}
        <Field label="Material / spec">
          <Input value={form.material} maxLength={200} onChange={(e) => set("material", e.target.value)} placeholder="Enter material or spec" />
        </Field>

        {/* 5. Pricing (Base & Cost Price), console only, never published */}
        <div className="grid grid-cols-2 gap-4">
          <Field label="Base price (₹)" required error={errors.basePrice}>
            <Input type="number" min="0" step="0.01" value={form.basePrice} onChange={(e) => set("basePrice", e.target.value)} />
          </Field>
          <Field label="Cost price (₹)" hint="For margin analytics" error={errors.costPrice}>
            <Input type="number" min="0" step="0.01" value={form.costPrice} onChange={(e) => set("costPrice", e.target.value)} />
          </Field>
        </div>

        {/* Gross Margin Banner */}
        <div className="rounded-lg bg-muted/30 px-4 py-2.5 text-sm">
          <span className="text-muted-foreground">Gross margin: </span>
          {costed ? (
            <span className={margin > 0 ? "font-semibold text-success" : "font-semibold text-foreground"}>
              {formatCurrency(margin)} ({marginPct}%)
            </span>
          ) : (
            <span className="text-muted-foreground">- <span className="text-xs">Add a cost price to see it</span></span>
          )}
        </div>

        {/* 6. Taxation (HSN & GST %) */}
        <div className="grid grid-cols-2 gap-4">
          <Field label="HSN code" hint={hsnTitle(form.hsn) ? `${hsnTitle(form.hsn)}${form.hsn === autoHsn ? ". Suggested from the name, check it" : ""}` : "4, 6 or 8 digits"} error={errors.hsn}>
            <Input
              value={form.hsn}
              maxLength={8}
              inputMode="numeric"
              onChange={(e) => {
                setAutoHsn("")
                set("hsn", e.target.value.replace(/\D/g, ""))
              }}
              placeholder="Enter HSN code"
            />
          </Field>
          <Field label="GST %">
            <Select value={form.gstRate} onChange={(e) => set("gstRate", e.target.value)}>
              {GST_RATES.map((r) => (
                <option key={r} value={r}>
                  {r}%
                </option>
              ))}
            </Select>
          </Field>
        </div>

        {/* 7. Logistics (Unit, MOQ & Lead Time) */}
        <div className="grid grid-cols-3 gap-4">
          <Field label="Unit">
            <Select value={form.unit} onChange={(e) => set("unit", e.target.value)}>
              {UNITS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="MOQ" error={errors.moq}>
            <Input type="number" min="1" value={form.moq} onChange={(e) => set("moq", e.target.value)} />
          </Field>
          <Field label="Lead time (days)">
            <Input type="number" min="0" value={form.leadTimeDays} onChange={(e) => set("leadTimeDays", e.target.value)} />
          </Field>
        </div>

        <ImageField
          images={form.images || []}
          onChange={(images) => set("images", images)}
          bucket="products"
          label="Product images"
          max={MAX_IMAGES}
          enhance={hasSupabase ? { productName: form.name } : undefined}
        />

        <Field label="Description">
          <Textarea
            ai={{
              purpose:
                "Product description on the Ortex website catalogue and in quotations: 3 to 5 benefit-led, SEO-friendly sentences covering the material, how it is customised with the buyer's branding and typical use-cases",
              context: () => ({
                name: form.name,
                category: form.category,
                material: form.material,
                unit: form.unit,
                moq: form.moq,
                leadTimeDays: form.leadTimeDays,
              }),
              maxChars: 900,
            }}
            value={form.description}
            onChange={(e) => set("description", e.target.value)}
            placeholder="Enter description"
          />
        </Field>

        {/* 8. Where it appears */}
        <div className="squircle space-y-3 rounded-[16px] border border-border p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Visibility</p>

          <label className="flex cursor-pointer items-start gap-2.5 text-sm text-foreground">
            <Checkbox
              className="mt-0.5"
              checked={form.showOnWebsite !== false}
              onChange={(e) => set("showOnWebsite", e.target.checked)}
            />
            <span>
              Show on the website
              <span className="mt-0.5 block text-xs text-muted-foreground">
                Controls the public catalogue and the website quote builder. Untick to keep selling it from the
                console without listing it publicly. Status "draft" or "archived" hides it either way.
              </span>
            </span>
          </label>

          <p className="border-t border-dashed border-border pt-3 text-xs text-muted-foreground">
            Price, cost, HSN and GST never reach the website. It reads a view that hands out name, photos,
            material, MOQ and lead time only. Rates appear when <em>you</em> build a quotation, and stay editable
            per line so you can price to the quantity in front of you.
          </p>
        </div>
      </div>
    </Drawer>
  )
}
