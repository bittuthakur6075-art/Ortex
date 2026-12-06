import { usePreventRemove, type NavigationAction } from "@react-navigation/native"
import { Image } from "expo-image"
import * as ImagePicker from "expo-image-picker"
import React from "react"
import { ScrollView, StyleSheet, Text, type TextInput } from "react-native"
import { SmoothView as View, SmoothPressable as Pressable } from "@/ui/SmoothView"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import { repo } from "@/data/repo"
import { errorMessage } from "@/data/supabase"
import { canAccess } from "@/domain/modules"
import {
  GST_RATES,
  PRODUCT_CATEGORIES,
  UNITS,
  newProduct,
  type Category,
  type Product,
  type Row,
} from "@/domain/schema"
import PhotoStudioSheet from "@/features/ai/PhotoStudioSheet"
import { useCollection } from "@/hooks/useCollection"
import { aiProductCopy, isUploadedPhoto } from "@/lib/ai"
import { useAuth } from "@/store/AuthContext"
import { base64Bytes } from "@/lib/avatarUpload"
import { feedback } from "@/lib/feedback"
import { MAX_PHOTO_MB, removeProductImage, uploadProductImage } from "@/lib/productImages"
import type { StackScreenProps } from "@/navigation/types"
import { useTheme } from "@/store/ThemeContext"
import { border, gutter, radius, size as sizes, spacing } from "@/theme/tokens"
import { font, textVariants } from "@/theme/typography"
import {
  Button,
  Dialog,
  Icon,
  IconButton,
  OptionSheet,
  Panel,
  Spinner,
  Switch,
  TextField,
  useToast,
  SkeletonPanel,
} from "@/ui"
import KeyboardAwareScrollView from "@/ui/KeyboardAwareScrollView"

/**
 * Creating and editing a product from the phone.
 *
 * The console stays the richer editor — bulk import, the photo pipeline, cost
 * analysis — but a rep who finds a product missing (or priced wrong) in front of
 * a customer should not have to phone the office. This writes the SAME
 * `products` row shape the console writes, so an edit here is an edit there:
 * `newProduct()` is the mirror of the console's factory, and `repo.update` does
 * the console's own top-level `{...existing, ...patch}` merge, so a field this
 * form does not show (costPrice on a create, say) is never clobbered.
 *
 * Access is the console's too: only a user granted the `products` module gets
 * this tab, and the `staff_products` RLS policy (migration 0007) enforces the
 * same rule on write, so a Sales Executive without it is refused by the database
 * rather than merely by the UI.
 */

type Draft = ReturnType<typeof newProduct>

/** Digits in, number out — an empty field is 0, not NaN. */

const toNumber = (v: string) => {
  const n = Number(String(v).replace(/[^0-9.]/g, ""))
  return Number.isFinite(n) ? n : 0
}

export default function ProductEditorScreen({ route, navigation }: StackScreenProps<"ProductEditor">) {
  const t = useTheme()
  const insets = useSafeAreaInsets()
  const toast = useToast()

  const editingId = route.params?.id

  const [draft, setDraft] = React.useState<Draft>(() => newProduct())
  const [loading, setLoading] = React.useState(Boolean(editingId))
  const [saving, setSaving] = React.useState(false)
  const [uploading, setUploading] = React.useState(false)
  const [dirty, setDirty] = React.useState(false)
  const [confirmLeave, setConfirmLeave] = React.useState(false)
  const [picker, setPicker] = React.useState<null | "category" | "unit" | "gst">(null)
  const [touched, setTouched] = React.useState<Partial<Record<keyof Draft, boolean>>>({})
  const [writingCopy, setWritingCopy] = React.useState(false)
  // The photo the AI studio is open for, or null.
  const [studioFor, setStudioFor] = React.useState<string | null>(null)
  // Photos taken off the product: deleted from storage only once Save succeeds,
  // so Undo and Discard both keep them.
  const removed = React.useRef<string[]>([])
  // Swipe back, the hardware back and the app bar all ask before dropping changes.
  const allowLeave = React.useRef(false)
  const pendingLeave = React.useRef<NavigationAction | null>(null)
  usePreventRemove(dirty, ({ data }) => {
    if (allowLeave.current) return navigation.dispatch(data.action)
    pendingLeave.current = data.action
    setConfirmLeave(true)
  })
  const skuRef = React.useRef<TextInput>(null)
  const hsnRef = React.useRef<TextInput>(null)
  const materialRef = React.useRef<TextInput>(null)
  const descriptionRef = React.useRef<TextInput>(null)
  const costRef = React.useRef<TextInput>(null)
  const moqRef = React.useRef<TextInput>(null)
  const leadRef = React.useRef<TextInput>(null)

  // The picker used to offer a hardcoded list, so a category the office added
  // last week did not exist on the phone and a product saved here could not be
  // filed under it. Read the real `categories` collection, and keep the
  // constant only as the fallback for a project whose table is still empty.
  const { items: categories } = useCollection<Category & Row>("categories")
  const { profile } = useAuth()
  // Categories are their own module in the database (staff_categories, 0007),
  // not part of `products`: offering "New category" to someone the row-level
  // policy will refuse is a promise the phone cannot keep.
  const canAddCategory = canAccess(profile, "categories")
  const categoryOptions = React.useMemo(() => {
    const live = categories
      .map((c) => (c.name || "").trim())
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b))
    // Whatever this product already says, even if that category was since
    // renamed or deleted — dropping it would silently re-file the product on
    // the next save.
    const current = (draft.category || "").trim()
    const base = live.length ? live : [...PRODUCT_CATEGORIES]
    return current && !base.includes(current) ? [current, ...base] : base
  }, [categories, draft.category])

  // CategoryEditorScreen navigates back here with merge: true rather than
  // handing over a callback (a function is not a serialisable route param), so
  // the category someone just created is the one selected when they return.
  const presetCategory = route.params?.presetCategory
  React.useEffect(() => {
    if (!presetCategory) return
    setDraft((prev) => ({ ...prev, category: presetCategory }))
    setDirty(true)
    navigation.setParams({ presetCategory: undefined })
  }, [presetCategory, navigation])

  React.useEffect(() => {
    if (!editingId) return
    let alive = true
    void (async () => {
      try {
        const found = await repo.get<Product>("products", editingId)
        // Over the factory, not in place of it: a row written before a field
        // existed still opens with that field's default rather than undefined.
        if (alive && found) {
          setDraft(newProduct(found))
          // An EXISTING product is different: its values were entered long ago, so
          // a bad HSN or a zero MOQ already sitting in the row is worth showing at
          // once rather than waiting for someone to happen to touch that field.
          setTouched({ name: true, hsn: true, moq: true, leadTimeDays: true })
        }
      } catch (e) {
        toast.show({ message: errorMessage(e, "Could not load the product"), tone: "danger" })
      } finally {
        if (alive) setLoading(false)
      }
    })()
    return () => {
      alive = false
    }
  }, [editingId, toast])

  const set = (patch: Partial<Draft>) => {
    setDraft((d) => ({ ...d, ...patch }))
    setDirty(true)
    // A field counts as touched once it has been typed in. Until then its message
    // stays hidden: a blank NEW product is not a mistake the person has made yet,
    // and a form that opens already scolding them is noise they learn to ignore.
    setTouched((t2) => ({ ...t2, ...Object.fromEntries(Object.keys(patch).map((k) => [k, true])) }))
  }

  const leave = () => navigation.goBack()

  /**
   * Photos upload as they are picked rather than on save, so the form always
   * holds real URLs and a slow connection blocks the photo instead of the whole
   * record. A picked-then-abandoned photo leaves an object behind; that is a few
   * kilobytes, against a save that could otherwise sit spinning on four uploads.
   */
  const addPhoto = async () => {
    // Asked for explicitly rather than left to the picker: on iOS
    // `launchImageLibraryAsync` returns a plain `canceled` result when the
    // library is denied, which is indistinguishable from the person backing out
    // — the picker appears to open and nothing happens. This turns that into a
    // sentence. Android 13+'s system photo picker grants without a prompt.
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync()
    if (!permission.granted) {
      feedback.warn()
      toast.show({
        message: "Ortex needs access to your photos. Allow it in Settings",
        tone: "danger",
      })
      return
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      // The picker's own cropper, as on the profile photo. SQUARE on purpose:
      // iOS ignores `aspect` and always crops square when editing, so 1:1 is the
      // only ratio that produces the same photo on both platforms — and a
      // catalogue whose photos are all one shape is the point of cropping at all.
      allowsEditing: true,
      aspect: [1, 1],
      // 0.7, not 0.8: the bucket's own ceiling is 5MB (migration 0010) and a
      // modern phone camera clears that at 0.8 often enough to matter.
      quality: 0.7,
      base64: true,
    })
    if (result.canceled) return
    const asset = result.assets?.[0]
    if (!asset?.base64) {
      feedback.error()
      toast.show({ message: "That photo could not be read. Try another", tone: "danger" })
      return
    }

    if (base64Bytes(asset.base64) > MAX_PHOTO_MB * 1024 * 1024) {
      feedback.warn()
      toast.show({ message: `That photo is over ${MAX_PHOTO_MB}MB. Pick a smaller one`, tone: "danger" })
      return
    }

    setUploading(true)
    try {
      const url = await uploadProductImage(asset.base64, asset.mimeType ?? "image/jpeg")
      // Appended off the LIVE draft, not the one this closure captured: two
      // photos added in quick succession would otherwise leave only the second.
      setDraft((d) => ({ ...d, images: [...(d.images || []), url] }))
      setDirty(true)
      feedback.created()
    } catch (e) {
      feedback.error()
      toast.show({ message: errorMessage(e, "Could not upload the photo"), tone: "danger" })
    } finally {
      setUploading(false)
    }
  }

  /**
   * Name, description and category from the console's `product-copywriter`,
   * which LOOKS AT the first uploaded photo when there is one. It fills a
   * material only into an empty field: a material the person typed is a fact
   * about the product, and the model's guess from a photo is not.
   */
  const writeCopy = async () => {
    if (writingCopy) return
    const photo = (draft.images || []).find(isUploadedPhoto)
    if (!photo && !draft.name.trim() && !draft.material.trim()) {
      feedback.warn()
      toast.show({ message: "Add a photo or a product name first", tone: "danger" })
      return
    }
    feedback.tap()
    setWritingCopy(true)
    const res = await aiProductCopy({
      name: draft.name,
      category: draft.category,
      material: draft.material,
      basePrice: draft.basePrice,
      unit: draft.unit,
      moq: draft.moq,
      allowedCategories: categoryOptions,
      imageUrl: photo,
    })
    setWritingCopy(false)
    if (res.error || !res.data) {
      feedback.error()
      toast.show({ message: res.error || "The copywriter returned nothing", tone: "danger" })
      return
    }
    const copy = res.data
    // What the copywriter is about to overwrite, for Undo.
    const before = {
      name: draft.name,
      description: draft.description,
      category: draft.category,
      material: draft.material,
    }
    set({
      ...(copy.name ? { name: copy.name } : {}),
      ...(copy.description ? { description: copy.description } : {}),
      ...(copy.category ? { category: copy.category } : {}),
      ...(copy.material && !draft.material.trim() ? { material: copy.material } : {}),
    })
    feedback.created()
    toast.show({
      message: copy.usedPhoto
        ? "Written from your photo. Check it before saving"
        : "Written. Check it before saving",
      tone: "success",
      onUndo: () => {
        feedback.tap()
        setDraft((d) => ({ ...d, ...before }))
      },
    })
  }

  /**
   * The MAIN photo is simply the first in `images`: the list row, the product
   * page, the console's table and the website (via products_public) all lead
   * with images[0]. So choosing it is a move to the front, the same as the
   * console's "Make primary", and nothing else about the product changes.
   */
  const makeMainPhoto = (url: string) => {
    feedback.tap()
    setDraft((d) => {
      const rest = (d.images || []).filter((u) => u !== url)
      return { ...d, images: [url, ...rest] }
    })
    // Dirty, so leaving without saving asks first rather than dropping the choice.
    setDirty(true)
    toast.show({ message: "Main photo set. Save to keep it", tone: "success" })
  }

  // Off the form at once with Undo; the file is deleted only after Save.
  const removePhoto = (url: string) => {
    const at = (draft.images || []).indexOf(url)
    setDraft((d) => ({ ...d, images: (d.images || []).filter((u) => u !== url) }))
    removed.current.push(url)
    setDirty(true)
    feedback.deleted()
    toast.show({
      message: "Photo removed. Save to keep this",
      onUndo: () => {
        removed.current = removed.current.filter((u) => u !== url)
        setDraft((d) => {
          const images = (d.images || []).filter((u) => u !== url)
          images.splice(Math.max(0, Math.min(at, images.length)), 0, url)
          return { ...d, images }
        })
      },
    })
  }

  /**
   * Only the name was required before, so a product could be saved with a 4-digit
   * typo for an HSN or an MOQ of zero — and MOQ is not cosmetic here: the
   * quotation editor's `pickProduct` RAISES a line's quantity to the MOQ, so a
   * zero silently disables that and a wrong one silently overrides what the
   * salesperson typed.
   *
   * A price of zero stays legal: plenty of this catalogue is quoted on request,
   * and the console lists such products at zero rather than blocking them.
   */
  const problems = {
    name: draft.name.trim() ? undefined : "Give the product a name",
    // 4, 6 or 8 digits — the only lengths India's HSN/SAC schedule uses.
    hsn:
      !draft.hsn.trim() || /^(\d{4}|\d{6}|\d{8})$/.test(draft.hsn.trim())
        ? undefined
        : "An HSN code is 4, 6 or 8 digits",
    moq: draft.moq >= 1 ? undefined : "A minimum order is at least 1",
    leadTimeDays: draft.leadTimeDays >= 0 ? undefined : "Lead time cannot be negative",
  }
  const canSave = !Object.values(problems).some(Boolean) && !saving && !uploading

  const save = async () => {
    if (saving || uploading) return
    const firstProblem = Object.values(problems).find(Boolean)
    if (firstProblem) {
      setTouched({ name: true, hsn: true, moq: true, leadTimeDays: true })
      feedback.warn()
      toast.show({ message: firstProblem, tone: "danger" })
      return
    }
    setSaving(true)
    try {
      const payload = { ...draft, name: draft.name.trim(), sku: draft.sku.trim() }
      if (editingId) {
        await repo.update("products", editingId, payload)
      } else {
        await repo.create("products", payload)
      }
      // Only now are removed photos really gone: ours to delete, and off the record.
      for (const url of removed.current) if (!payload.images?.includes(url)) void removeProductImage(url)
      removed.current = []
      feedback.created()
      toast.show({ message: editingId ? "Product saved" : "Product added", tone: "success" })
      allowLeave.current = true
      navigation.goBack()
    } catch (e) {
      feedback.error()
      toast.show({ message: errorMessage(e, "Could not save the product"), tone: "danger" })
    } finally {
      setSaving(false)
    }
  }

  const head = (
    <View
      style={[
        styles.head,
        { paddingTop: insets.top, height: insets.top + sizes.appBar, borderBottomColor: t.divider },
      ]}
    >
      <IconButton name="back" onPress={leave} accessibilityLabel="Back" />
      <Text style={[styles.headTitle, { color: t.text }]}>{editingId ? "Edit product" : "New product"}</Text>
    </View>
  )

  // The bar stays real while the product loads, so a slow connection never
  // strands someone on a page with no way back.
  if (loading) {
    return (
      <View style={[styles.root, { backgroundColor: t.background }]}>
        {head}
        <SkeletonPanel block={160} lines={1} />
        <SkeletonPanel lines={4} />
        <SkeletonPanel lines={3} />
      </View>
    )
  }

  const images = draft.images || []

  return (
    <View style={[styles.root, { backgroundColor: t.background }]}>
      {head}

      {/* The form's own scroll view is keyboard-aware: pricing, MOQ and lead time
          sit at the bottom, exactly where the keyboard lands. It replaces a
          `KeyboardAvoidingView` that did nothing here — on Android it was handed
          `behavior={undefined}`, which is a no-op. `bottomOffset` is the sticky
          save footer, which the keyboard height alone does not account for. */}
      <KeyboardAwareScrollView contentContainerStyle={styles.content} bottomOffset={spacing.lg}>
        <Panel title="Photos">
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.photoRail}
          >
            {images.map((uri, index) => (
              <View
                key={uri}
                style={[
                  styles.photo,
                  index === 0 && images.length > 1 ? { borderWidth: 2, borderColor: t.primary } : null,
                ]}
              >
                <Image
                  source={{ uri }}
                  style={styles.photoImage}
                  contentFit="cover"
                  transition={120}
                  accessible
                  accessibilityLabel={index === 0 ? "Main photo" : `Photo ${index + 1}`}
                />
                {images.length > 1 ? (
                  index === 0 ? (
                    <View
                      style={[styles.photoMain, { backgroundColor: t.primary }]}
                      accessibilityLabel="Main photo"
                    >
                      <Icon name="star" size={12} color={t.textOnPrimary} variant="Bold" />
                      <Text style={[styles.photoMainText, { color: t.textOnPrimary }]}>Main</Text>
                    </View>
                  ) : (
                    <Pressable
                      onPress={() => makeMainPhoto(uri)}
                      hitSlop={11}
                      accessibilityRole="button"
                      accessibilityLabel="Make this the main photo"
                      style={[styles.photoMakeMain, { backgroundColor: t.surface }]}
                    >
                      <Icon name="star" size={16} color={t.textSecondary} variant="Linear" />
                    </Pressable>
                  )
                ) : null}
                {isUploadedPhoto(uri) ? (
                  <Pressable
                    onPress={() => {
                      feedback.tap()
                      setStudioFor(uri)
                    }}
                    hitSlop={12}
                    accessibilityRole="button"
                    accessibilityLabel="Enhance this photo with AI"
                    style={[styles.photoEnhance, { backgroundColor: t.surface }]}
                  >
                    <Icon name="assistant" size={16} color={t.primary} variant="Bulk" />
                    <Text style={[styles.photoEnhanceText, { color: t.primary }]}>Enhance</Text>
                  </Pressable>
                ) : null}
                <Pressable
                  onPress={() => removePhoto(uri)}
                  hitSlop={11}
                  accessibilityRole="button"
                  accessibilityLabel="Remove photo"
                  style={[styles.photoRemove, { backgroundColor: t.surface }]}
                >
                  <Icon name="close" size={20} color={t.danger} variant="Bulk" />
                </Pressable>
              </View>
            ))}
            <Pressable
              onPress={() => void addPhoto()}
              disabled={uploading}
              accessibilityRole="button"
              accessibilityLabel="Add photo"
              style={({ pressed }) => [
                styles.photoAdd,
                { borderColor: t.border, opacity: pressed || uploading ? 0.6 : 1 },
              ]}
            >
              {uploading ? (
                <Spinner />
              ) : (
                <>
                  <Icon name="camera" size={24} color={t.primary} variant="Bulk" />
                  <Text style={[styles.photoAddText, { color: t.textSecondary }]}>Add</Text>
                </>
              )}
            </Pressable>
          </ScrollView>
          <Text style={[styles.hint, styles.photoHint, { color: t.textTertiary }]}>
            The Main photo leads the list, the product page and the website. Tap the star on any photo to make
            it the main one, or Enhance for an AI studio shot.
          </Text>
        </Panel>

        <Panel title="Details" padded>
          <View style={styles.form}>
            {/* One tap for the whole listing: name, description, category and,
                if empty, material, written from the first photo. Every field
                stays editable, and nothing saves until the person does. */}
            <Pressable
              onPress={() => void writeCopy()}
              disabled={writingCopy}
              accessibilityRole="button"
              accessibilityLabel="Write the product details with AI"
              style={({ pressed }) => [
                styles.aiBanner,
                { backgroundColor: t.primary10, opacity: pressed || writingCopy ? 0.7 : 1 },
              ]}
            >
              {writingCopy ? (
                <Spinner />
              ) : (
                <Icon name="assistant" size={24} color={t.primary} variant="Bulk" />
              )}
              <View style={styles.aiBannerBody}>
                <Text style={[styles.aiBannerTitle, { color: t.primary }]}>
                  {writingCopy ? "Writing the details" : "Write with AI"}
                </Text>
                <Text style={[styles.aiBannerHint, { color: t.textSecondary }]}>
                  Name, description and category from your photo and details
                </Text>
              </View>
            </Pressable>
            <TextField
              fieldStyle={styles.flush}
              label="Product Name"
              error={touched.name ? problems.name : undefined}
              required
              value={draft.name}
              onChangeText={(v) => set({ name: v })}
              placeholder="Enter product name"
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => skuRef.current?.focus()}
              ai={{
                purpose:
                  "Product title for the catalogue and website, keyword rich, under 60 characters, Title Case",
                format: "short",
                maxChars: 60,
                context: () => ({
                  category: draft.category,
                  material: draft.material,
                  description: draft.description,
                  unit: draft.unit,
                  moq: draft.moq,
                }),
              }}
            />
            <PickerRow
              label="Category"
              value={draft.category || "Choose a category"}
              onPress={() => setPicker("category")}
            />
            <View style={styles.row}>
              <View style={styles.half}>
                <TextField
                  ref={skuRef}
                  fieldStyle={styles.flush}
                  label="SKU"
                  value={draft.sku}
                  onChangeText={(v) => set({ sku: v })}
                  placeholder="Enter SKU"
                  returnKeyType="next"
                  submitBehavior="submit"
                  onSubmitEditing={() => hsnRef.current?.focus()}
                  autoCapitalize="characters"
                />
              </View>
              <View style={styles.half}>
                <TextField
                  ref={hsnRef}
                  fieldStyle={styles.flush}
                  label="HSN"
                  value={draft.hsn}
                  onChangeText={(v) => set({ hsn: v })}
                  error={touched.hsn ? problems.hsn : undefined}
                  placeholder="Enter HSN code"
                  returnKeyType="next"
                  submitBehavior="submit"
                  onSubmitEditing={() => materialRef.current?.focus()}
                  keyboardType="number-pad"
                />
              </View>
            </View>
            <TextField
              ref={materialRef}
              fieldStyle={styles.flush}
              label="Material"
              value={draft.material}
              onChangeText={(v) => set({ material: v })}
              placeholder="Enter material"
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => descriptionRef.current?.focus()}
            />
            <TextField
              ref={descriptionRef}
              fieldStyle={styles.flush}
              label="Description"
              value={draft.description}
              onChangeText={(v) => set({ description: v })}
              placeholder="Enter description"
              multiline
              numberOfLines={4}
              ai={{
                purpose:
                  "Product description for the Ortex catalogue and website: material, how it is customised with the buyer's branding, and real use cases. 3 to 5 sentences.",
                maxChars: 700,
                context: () => ({
                  name: draft.name,
                  category: draft.category,
                  material: draft.material,
                  unit: draft.unit,
                  minimumOrder: draft.moq,
                  leadTimeDays: draft.leadTimeDays,
                }),
              }}
            />
          </View>
        </Panel>

        <Panel title="Pricing" padded>
          <View style={styles.form}>
            <View style={styles.row}>
              <View style={styles.half}>
                <TextField
                  fieldStyle={styles.flush}
                  label="Selling Price"
                  value={draft.basePrice ? String(draft.basePrice) : ""}
                  onChangeText={(v) => set({ basePrice: toNumber(v) })}
                  placeholder="Enter selling price"
                  returnKeyType="next"
                  submitBehavior="submit"
                  onSubmitEditing={() => costRef.current?.focus()}
                  keyboardType="decimal-pad"
                />
              </View>
              <View style={styles.half}>
                <TextField
                  ref={costRef}
                  fieldStyle={styles.flush}
                  label="Cost Price"
                  value={draft.costPrice ? String(draft.costPrice) : ""}
                  onChangeText={(v) => set({ costPrice: toNumber(v) })}
                  placeholder="Enter cost price"
                  returnKeyType="next"
                  submitBehavior="submit"
                  onSubmitEditing={() => moqRef.current?.focus()}
                  keyboardType="decimal-pad"
                  hint="Never leaves the console"
                />
              </View>
            </View>
            <View style={styles.row}>
              <View style={styles.half}>
                <PickerRow label="Sold In" value={draft.unit} onPress={() => setPicker("unit")} />
              </View>
              <View style={styles.half}>
                <PickerRow label="GST Rate" value={`${draft.gstRate}%`} onPress={() => setPicker("gst")} />
              </View>
            </View>
            <View style={styles.row}>
              <View style={styles.half}>
                <TextField
                  ref={moqRef}
                  fieldStyle={styles.flush}
                  label="Minimum Order"
                  value={draft.moq ? String(draft.moq) : ""}
                  onChangeText={(v) => set({ moq: toNumber(v) })}
                  error={touched.moq ? problems.moq : undefined}
                  placeholder="Enter minimum order"
                  returnKeyType="next"
                  submitBehavior="submit"
                  onSubmitEditing={() => leadRef.current?.focus()}
                  keyboardType="number-pad"
                />
              </View>
              <View style={styles.half}>
                <TextField
                  ref={leadRef}
                  fieldStyle={styles.flush}
                  label="Lead Time (Days)"
                  value={draft.leadTimeDays ? String(draft.leadTimeDays) : ""}
                  onChangeText={(v) => set({ leadTimeDays: toNumber(v) })}
                  error={touched.leadTimeDays ? problems.leadTimeDays : undefined}
                  placeholder="Enter lead time in days"
                  returnKeyType="done"
                  keyboardType="number-pad"
                />
              </View>
            </View>
          </View>
        </Panel>

        <Panel title="Visibility" padded>
          <View style={styles.form}>
            {/* No status control on purpose. A product added from the field is
                active — that is what adding it means — and draft/archived stay
                the console's call, the same rule the Products tab reads by. An
                existing product keeps whatever status it already has: `status`
                rides along in the payload untouched. */}
            <Switch
              value={draft.showOnWebsite !== false}
              onValueChange={(v) => set({ showOnWebsite: v })}
              label="Show on the website"
              description="Listed in the public catalogue on ortex.in"
            />
          </View>
        </Panel>
      </KeyboardAwareScrollView>

      <View
        style={[
          styles.footer,
          {
            backgroundColor: t.surface,
            borderTopColor: t.border,
            paddingBottom: insets.bottom + spacing.sm,
          },
        ]}
      >
        <Button
          label={editingId ? "Save changes" : "Add product"}
          onPress={() => void save()}
          loading={saving}
          disabled={saving || uploading}
          fullWidth
        />
      </View>

      <OptionSheet
        visible={picker === "category"}
        title="Category"
        options={categoryOptions}
        value={draft.category}
        extra={
          canAddCategory ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setPicker(null)
                navigation.navigate("CategoryEditor", { pickFor: "ProductEditor" })
              }}
              android_ripple={{ color: t.accentTint }}
              style={styles.newCategoryRow}
            >
              <Icon name="add" size={20} color={t.primary} variant="Linear" />
              <Text style={[styles.newCategoryLabel, { color: t.primary }]}>New category</Text>
            </Pressable>
          ) : null
        }
        onClose={() => setPicker(null)}
        onPick={(v) => {
          set({ category: v })
          setPicker(null)
        }}
      />
      <OptionSheet
        visible={picker === "unit"}
        title="Sold In"
        options={UNITS}
        value={draft.unit}
        onClose={() => setPicker(null)}
        onPick={(v) => {
          set({ unit: v })
          setPicker(null)
        }}
      />
      <OptionSheet
        visible={picker === "gst"}
        title="GST Rate"
        options={GST_RATES.map((r) => `${r}%`)}
        value={`${draft.gstRate}%`}
        onClose={() => setPicker(null)}
        onPick={(v) => {
          set({ gstRate: toNumber(v) })
          setPicker(null)
        }}
      />

      <PhotoStudioSheet
        visible={studioFor !== null}
        onClose={() => setStudioFor(null)}
        imageUrl={studioFor || ""}
        productName={draft.name}
        onReplace={(newUrl, oldUrl) => {
          setDraft((d) => ({
            ...d,
            images: (d.images || []).map((u) => (u === oldUrl ? newUrl : u)),
          }))
          setDirty(true)
          toast.show({ message: "Photo replaced with enhanced version", tone: "success" })
        }}
        onAdd={(url) => {
          setDraft((d) => ({ ...d, images: [...(d.images || []), url] }))
          setDirty(true)
          toast.show({ message: "New photo added beside the original", tone: "success" })
        }}
      />

      <Dialog
        visible={confirmLeave}
        title="Discard changes?"
        message="Nothing you have typed here has been saved yet."
        onClose={() => setConfirmLeave(false)}
        actions={[
          {
            label: "Keep editing",
            onPress: () => {
              pendingLeave.current = null
              setConfirmLeave(false)
            },
          },
          {
            label: "Discard",
            tone: "danger",
            onPress: () => {
              setConfirmLeave(false)
              // Removed photos stay: the saved product still shows them.
              removed.current = []
              allowLeave.current = true
              if (pendingLeave.current) navigation.dispatch(pendingLeave.current)
              else navigation.goBack()
            },
          },
        ]}
      />
    </View>
  )
}

/** A field-shaped row that opens a sheet — the app's rule for a short choice list. */
function PickerRow({ label, value, onPress }: { label: string; value: string; onPress: () => void }) {
  const t = useTheme()
  return (
    <View>
      {/* TextField's own label style, so a picker and the field beside it read as one form. */}
      <Text style={[textVariants.label, styles.fieldLabel, { color: t.textStrong }]}>{label}</Text>
      <Pressable
        onPress={() => {
          feedback.tap()
          onPress()
        }}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value}`}
        style={({ pressed }) => [
          styles.pickerRow,
          { backgroundColor: t.fieldBg, borderColor: t.border, opacity: pressed ? 0.7 : 1 },
        ]}
      >
        <Text numberOfLines={1} style={[styles.pickerValue, { color: t.text }]}>
          {value}
        </Text>
        <Icon name="down" size={18} color={t.textTertiary} />
      </Pressable>
    </View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  centre: { alignItems: "center", justifyContent: "center" },

  head: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    borderBottomWidth: border.hairline,
  },
  headTitle: { marginLeft: 4, fontSize: 18, fontFamily: font.semibold, textTransform: "capitalize" },

  // Full bleed: every section is a panel that pads itself and draws its own 2dp
  // band (ui/Panel.tsx). Loose content carries the gutter.
  content: { paddingBottom: spacing.xxl },
  pageBlock: { paddingHorizontal: gutter },
  // ONE source of vertical rhythm: the form's gap. TextField carries its own
  // bottom margin for loose use, which stacked on this gap gave text fields twice
  // the spacing of the pickers beside them, so every field here is `flush`.
  form: { gap: spacing.lg },
  flush: { marginBottom: 0 },
  // Top-aligned, so a field with a hint or an error under it grows downwards
  // without pulling its neighbour's box out of line.
  row: { flexDirection: "row", alignItems: "flex-start", gap: spacing.md },
  half: { flex: 1 },
  hint: { fontSize: 12.5, lineHeight: 18, fontFamily: font.regular },
  fieldLabel: { marginBottom: spacing.xs },
  photoHint: { paddingHorizontal: gutter, paddingBottom: gutter },

  photoRail: { paddingHorizontal: gutter, paddingBottom: spacing.md, gap: spacing.sm },
  photo: { width: 96, height: 96, borderRadius: radius.card, overflow: "hidden" },
  photoImage: { width: "100%", height: "100%" },
  photoRemove: {
    position: "absolute",
    top: 4,
    right: 4,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  photoEnhance: {
    position: "absolute",
    left: 4,
    bottom: 4,
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    height: 24,
    paddingHorizontal: 6,
    borderRadius: radius.pill,
  },
  photoEnhanceText: { fontSize: 11, fontFamily: font.semibold },
  photoMain: {
    position: "absolute",
    top: 4,
    left: 4,
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    height: 22,
    paddingHorizontal: 6,
    borderRadius: radius.pill,
  },
  photoMainText: { fontSize: 11, fontFamily: font.semibold },
  photoMakeMain: {
    position: "absolute",
    top: 4,
    left: 4,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  aiBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.card,
  },
  aiBannerBody: { flex: 1 },
  aiBannerTitle: { fontSize: 15, fontFamily: font.semibold },
  aiBannerHint: { fontSize: 12.5, lineHeight: 17, fontFamily: font.regular, marginTop: 2 },
  photoAdd: {
    width: 96,
    height: 96,
    borderRadius: radius.card,
    borderWidth: 1,
    borderStyle: "dashed",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  photoAddText: { fontSize: 12, fontFamily: font.medium },

  pickerRow: {
    flexDirection: "row",
    alignItems: "center",
    height: sizes.field,
    paddingHorizontal: 14,
    borderRadius: radius.sm,
    // 1, as TextField draws its permanent border, not a hairline.
    borderWidth: 1,
  },
  pickerValue: { flex: 1, fontSize: 15, fontFamily: font.medium },

  newCategoryRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 14,
    paddingHorizontal: 4,
  },
  newCategoryLabel: { fontSize: 15.5, fontFamily: font.semibold },

  footer: {
    paddingHorizontal: gutter,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
})
