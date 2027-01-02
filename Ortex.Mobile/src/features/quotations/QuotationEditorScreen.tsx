import { usePreventRemove } from "@react-navigation/native"
import React from "react"
import { ScrollView, StyleSheet, Text, TextInput } from "react-native"
import { SmoothView as View, SmoothPressable as Pressable } from "@/ui/SmoothView"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import { repo } from "@/data/repo"
import { errorMessage } from "@/data/supabase"
import { formatCurrency, formatDate } from "@/domain/format"
import { stateLabel, stateName } from "@/domain/gstStates"
import { computeDocument } from "@/domain/pricing"
import {
  createQuotationReliably,
  emptyDraft,
  gstinState,
  isInterState,
  markEnquiryQuoted,
  placeOfSupplyState,
  updateQuotation,
  validUntilFor,
  type CreateAttempt,
  type QuotationDraft,
} from "@/domain/quotations"
import { newCustomer, type Line, type Product, type Quotation } from "@/domain/schema"
import { errorsUnder, tidyDocument, validateDocument } from "@/domain/validateDocument"
import { DEFAULT_SETTINGS } from "@/domain/settings"
import CustomerPickerSheet from "@/features/quotations/CustomerPickerSheet"
import LineItemSheet from "@/features/quotations/LineItemSheet"
import StatePickerSheet from "@/features/quotations/StatePickerSheet"
import {
  clearStoredDraft,
  draftHasContent,
  readStoredDraft,
  usePersistedDraft,
} from "@/features/quotations/useQuotationDraft"
import { useCollection } from "@/hooks/useCollection"
import { useSettings } from "@/hooks/useSettings"
import { prettyPhone } from "@/lib/contact"
import { useQuotationDefaults } from "@/lib/quotationDefaults"
import { withDefaults } from "@/domain/quotationDefaults"
import { useFocusChain } from "@/features/contacts/useFocusChain"
import { feedback } from "@/lib/feedback"
import type { StackScreenProps } from "@/navigation/types"
import { useAuth } from "@/store/AuthContext"
import { useCompany } from "@/store/CompanyContext"
import { useTheme } from "@/store/ThemeContext"
import { border, gutter, radius, size as sizes, spacing } from "@/theme/tokens"
import { font, textVariants } from "@/theme/typography"
import { titleCase } from "@/lib/titleCase"
import {
  Avatar,
  Button,
  Chip,
  Dialog,
  Divider,
  Icon,
  IconButton,
  Switch,
  TextField,
  useToast,
  DetailSkeleton,
} from "@/ui"
import ListTextField from "@/ui/ListTextField"
import OptionSheet from "@/ui/OptionSheet"
import KeyboardAwareScrollView from "@/ui/KeyboardAwareScrollView"
import { SquircleBackground } from "@/ui/Squircle"

/**
 * Make a quotation.
 *
 * REDESIGNED around what the job actually is. A quotation has exactly two
 * required parts — WHO it is for and WHAT is on it — and about a dozen optional
 * ones. The previous screen gave them equal billing: a seven-field customer form
 * sat permanently open between the picker and the items, so the thing a
 * salesperson opens this screen to do was two screenfuls down, under a wall of
 * boxes they had already filled by picking the customer.
 *
 * Now the screen reads as three answers and a receipt:
 *
 *   WHO   — the picker, then the details INLINE under a card head that names
 *           who this is for. The details stay on this page rather than moving
 *           into a sheet: they belong to the quotation being written, and
 *           checking a GSTIN mid-quote should not be a modal round trip. The
 *           place of supply is tinted as a warning while unset, because it
 *           silently decides the tax split.
 *   WHAT  — the items, each a row with its own maths, and one unmissable way to
 *           add another.
 *   HOW MUCH — a receipt whose first line says the tax treatment in words, so
 *           "IGST" is never a surprise at the bottom of a PDF.
 *
 * The footer carries the grand total at all times — it is the number being
 * watched while typing — and, when the quotation cannot be saved yet, says which
 * of the two required parts is missing INSTEAD of the total. Validation that
 * appears as a toast after you press the button is validation that arrived too
 * late.
 *
 * The maths is untouched: `computeDocument` recomputes on every keystroke exactly
 * as the console's `liveDoc` memo does, and saving still goes through the ported
 * `createQuotation` / `updateQuotation`.
 *
 * KEYBOARD: the form scrolls in a `KeyboardAwareScrollView`, which lifts the
 * focused field above the keyboard and reserves the footer's height beneath the
 * content. `adjustResize` alone (the manifest's setting) shrinks the window but
 * never moves the field you are typing in.
 */

/** The validity periods worth one tap; anything else is typed. */
const VALIDITY_PRESETS = [7, 15, 30]

export default function QuotationEditorScreen({ route, navigation }: StackScreenProps<"QuotationEditor">) {
  const t = useTheme()
  const insets = useSafeAreaInsets()
  const toast = useToast()
  const company = useCompany()
  const editingId = route.params?.id
  const prefill = route.params?.prefill
  // The company it is raised for decides the numbering, GSTIN, home state and
  // terms (Admin migration 0075): the enquiry's or customer's own, else the one
  // being worked in; in All mode the rep picks it.
  const [draft, setDraft] = React.useState<QuotationDraft>(() => ({
    ...emptyDraft(DEFAULT_SETTINGS),
    companyId: prefill?.companyId || company.defaultCompany,
  }))
  const { settings, loading: settingsLoading, error: settingsError } = useSettings(draft.companyId)
  const [companyOpen, setCompanyOpen] = React.useState(false)
  const { profile, session } = useAuth()
  const userId = session?.user?.id
  // The rep's own starting text (Profile > Quotation defaults), laid over the
  // company terms for a NEW quotation only; an edited one keeps its own text.
  const { defaults: quoteDefaults, loaded: defaultsLoaded } = useQuotationDefaults()

  const [seeded, setSeeded] = React.useState(false)
  const [saving, setSaving] = React.useState(false)
  const [customerOpen, setCustomerOpen] = React.useState(false)
  // Picking "New customer" hands back a BLANK customer, so the form cannot be
  // gated on hasCustomer alone — that check would stay false and the picker
  // would close onto a card with nothing in it.
  const [customerFormOpen, setCustomerFormOpen] = React.useState(false)
  const [stateOpen, setStateOpen] = React.useState<"customer" | "shipTo" | null>(null)
  const [editingLine, setEditingLine] = React.useState<{ index: number; line: Line | null } | null>(null)
  const [showTerms, setShowTerms] = React.useState(false)
  const [resumeOffer, setResumeOffer] = React.useState<QuotationDraft | null>(null)
  const [confirmLeave, setConfirmLeave] = React.useState(false)
  // The draft as it was seeded: leaving, or keeping a local copy, only matters once it differs.
  const original = React.useRef("")
  // One Create press and its retries share a reserved number (domain/quotations.ts).
  const attempt = React.useRef<CreateAttempt>({})
  // Set just before a saved quotation navigates away, so the guard lets it go.
  const leaving = React.useRef(false)
  const seed = (d: QuotationDraft) => {
    original.current = JSON.stringify(d)
    setDraft(d)
  }
  const chain = useFocusChain()

  // Seed once the settings row has arrived: `validityDays` and the default terms
  // both come from it, and seeding earlier would bake in the fallbacks.
  React.useEffect(() => {
    if (seeded || settingsLoading || !defaultsLoaded) return

    const run = async () => {
      if (editingId) {
        const existing = await repo.get<Quotation>("quotations", editingId)
        if (existing) {
          seed({
            id: existing.id,
            customer: existing.customer,
            shipTo: existing.shipTo,
            lines: existing.lines || [],
            extraDiscountPercent: existing.extraDiscountPercent || 0,
            paymentTerms: existing.paymentTerms || "",
            issueDate: existing.issueDate,
            validityDays: existing.validityDays ?? settings.quotation.validityDays,
            notes: existing.notes || "",
            terms: existing.terms || "",
            status: existing.status,
            lostReason: existing.lostReason || "",
            enquiryId: existing.enquiryId,
            leadId: existing.leadId,
            // Editing keeps the name the quotation was raised under until someone
            // changes it in the field below.
            sellerName: existing.sellerName || "",
            showSeller: existing.showSeller !== false,
            companyId: existing.companyId || "",
          })
        }
        setSeeded(true)
        return
      }

      // A new quotation starts with the signed-in user's name as the seller,
      // editable like any other field (the console does the same).
      const base = {
        ...withDefaults(emptyDraft(settings), quoteDefaults),
        sellerName: profile?.quotation_defaults?.sellerName?.trim() || profile?.name?.trim() || "",
        companyId: draft.companyId,
      }
      if (prefill) {
        seed({
          ...base,
          customer: { ...base.customer, ...prefill.customer },
          lines: prefill.lines ?? base.lines,
          notes: prefill.notes ?? base.notes,
          enquiryId: prefill.enquiryId ?? null,
        })
        // A quote already started from this enquiry is offered back too.
        const stored = prefill.enquiryId ? await readStoredDraft(userId, prefill.enquiryId) : null
        if (stored && draftHasContent(stored.draft)) setResumeOffer(stored.draft)
        setSeeded(true)
        return
      }

      // A blank new quotation: offer back whatever the app was killed holding.
      const stored = await readStoredDraft(userId)
      if (stored && draftHasContent(stored.draft)) setResumeOffer(stored.draft)
      seed(base)
      setSeeded(true)
    }

    void run()
    // draft.companyId is read once, at seeding.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seeded, settingsLoading, settings, editingId, prefill, defaultsLoaded, quoteDefaults, profile])

  // Another company picked on a new quotation: its validity and terms replace
  // the last company's, unless the rep had already changed them.
  const lastSettings = React.useRef(settings)
  React.useEffect(() => {
    const prev = lastSettings.current
    lastSettings.current = settings
    if (!seeded || editingId || prev === settings) return
    setDraft((d) => ({
      ...d,
      terms: d.terms === prev.quotation.terms ? settings.quotation.terms : d.terms,
      validityDays:
        d.validityDays === prev.quotation.validityDays ? settings.quotation.validityDays : d.validityDays,
    }))
  }, [settings, seeded, editingId])

  const dirty = seeded && !!original.current && JSON.stringify(draft) !== original.current
  // Only a new, unsaved quotation someone has touched is worth persisting locally.
  usePersistedDraft(userId, draft, dirty && !editingId)

  // Gesture and hardware back ask the same question as the arrow.
  usePreventRemove(dirty, ({ data }) => {
    if (leaving.current) navigation.dispatch(data.action)
    else setConfirmLeave(true)
  })

  const set = (patch: Partial<QuotationDraft>) => setDraft((d) => ({ ...d, ...patch }))

  const interState = isInterState(
    settings.company.stateCode,
    placeOfSupplyState(draft.customer, draft.shipTo),
  )
  const totals = React.useMemo(
    () =>
      computeDocument(draft.lines, {
        interState,
        extraDiscountPercent: draft.extraDiscountPercent,
      }),
    [draft.lines, draft.extraDiscountPercent, interState],
  )
  const validUntil = validUntilFor(draft.issueDate, draft.validityDays)

  const hasCustomer = !!(draft.customer.name.trim() || draft.customer.company.trim())
  const hasLines = draft.lines.length > 0

  // The console's rules (domain/validateDocument.ts): errors block Create,
  // warnings are said. A field shows its problem once it has been left, and
  // every problem once Create (or the footer's count) is pressed.
  const { items: products } = useCollection<Product>("products")
  const check = React.useMemo(
    () =>
      validateDocument(draft, {
        kind: "quotation",
        products,
        companyRequired: company.multi && !editingId,
        // Not while the company's settings are still loading: an unknown GSTIN is not a blank one.
        companyGstin: settingsLoading ? undefined : settings.company.gstin ?? "",
      }),
    [draft, products, company.multi, editingId, settingsLoading, settings.company.gstin],
  )
  const [touched, setTouched] = React.useState<Record<string, boolean>>({})
  const [tried, setTried] = React.useState(false)
  const touch = (path: string) => () => setTouched((x) => (x[path] ? x : { ...x, [path]: true }))
  const err = (path: string) => (tried || touched[path] ? check.errors[path] : undefined)
  const warn = (path: string) => (tried || touched[path] ? check.warnings[path] : undefined)
  const errorKeys = Object.keys(check.errors)
  const canSave = errorKeys.length === 0 && !saving
  // Said in the footer, in place of the total, so the block is visible before the
  // button is ever pressed.
  const blocker = errorKeys.length ? check.errors[errorKeys[0]] : null

  // Where each part of the form starts, for "N things to fix" to scroll to.
  const scrollRef = React.useRef<ScrollView | null>(null)
  const sectionY = React.useRef<Record<string, number>>({})
  const markY = (key: string) => (e: { nativeEvent: { layout: { y: number } } }) => {
    sectionY.current[key] = e.nativeEvent.layout.y
  }
  const sectionOf = (path: string) =>
    /^(companyId|customer|shipTo)/.test(path)
      ? "who"
      : /^(lines|total)/.test(path)
      ? "what"
      : path === "extraDiscountPercent"
      ? "money"
      : path === "issueDate"
      ? "top"
      : "rest"
  const reveal = () => {
    setTried(true)
    feedback.warn()
    const first = errorKeys[0]
    if (!first) return
    if (first.startsWith("customer.") && !hasCustomer) setCustomerFormOpen(true)
    const section = sectionOf(first)
    if (section === "rest") setShowTerms(true)
    scrollRef.current?.scrollTo({ y: Math.max(0, (sectionY.current[section] ?? 0) - 8), animated: true })
  }

  const save = async () => {
    if (blocker) {
      reveal()
      return
    }
    // Stored trimmed: names, contact details, item text.
    const clean = tidyDocument(draft)
    setSaving(true)
    try {
      if (editingId) {
        await updateQuotation(editingId, clean as Partial<Quotation>, settings)
        feedback.created()
        toast.show({ message: "Quotation updated", tone: "success" })
        leaving.current = true
        navigation.goBack()
      } else {
        const created = await createQuotationReliably(clean, settings, attempt.current)
        // The quotation EXISTS from here on, so nothing below may throw into the
        // catch: a "Could not save" toast after a successful insert makes the
        // rep press Save again and mint a second number for the same document.
        // The draft is cleared first, so even a crash cannot offer it back.
        await clearStoredDraft(userId, draft.enquiryId).catch(() => {})
        let followUp: string | null = null
        if (draft.enquiryId) {
          await markEnquiryQuoted(draft.enquiryId).catch(() => {
            followUp = "The enquiry could not be marked as quoted."
          })
        }
        feedback.created()
        toast.show({
          message: followUp
            ? `Quotation ${created.number} created. ${followUp}`
            : `Quotation ${created.number} created`,
          tone: followUp ? "neutral" : "success",
        })
        leaving.current = true
        navigation.replace("QuotationDetail", { id: created.id })
      }
    } catch (e) {
      feedback.error()
      // The most likely cause in the field is no signal. Say so, and leave the
      // draft exactly where it is so nothing typed is lost.
      toast.show({ message: errorMessage(e, "Could not save the quotation"), tone: "danger" })
    } finally {
      setSaving(false)
    }
  }

  // The guard above asks first when there is something to lose.
  const leave = () => navigation.goBack()

  const upsertLine = (line: Line) => {
    const index = editingLine?.index ?? draft.lines.length
    const next = draft.lines.slice()
    next[index] = line
    set({ lines: next })
    setEditingLine(null)
  }

  const removeLine = () => {
    if (!editingLine) return
    set({ lines: draft.lines.filter((_, i) => i !== editingLine.index) })
    setEditingLine(null)
    feedback.deleted()
  }

  const customerName = draft.customer.company || draft.customer.name
  // A GSTIN from one state with a place of supply in another: allowed, but said.
  const gstFrom = gstinState(draft.customer.gstin)
  const gstMismatch =
    gstFrom && draft.customer.stateCode && gstFrom !== draft.customer.stateCode ? gstFrom : ""
  const customerSub =
    draft.customer.company && draft.customer.name ? draft.customer.name : prettyPhone(draft.customer.phone)

  // The footer is drawn over the scroll, so the content reserves its height.
  const footerHeight = sizes.buttonLg + spacing.xl + insets.bottom

  if (!seeded) {
    return <DetailSkeleton onBack={() => navigation.goBack()} panels={[3, 3, 2]} />
  }

  return (
    <View style={[styles.root, { backgroundColor: t.background }]}>
      <View
        style={[
          styles.head,
          { paddingTop: insets.top, height: insets.top + sizes.appBar, borderBottomColor: t.divider },
        ]}
      >
        <IconButton name="back" onPress={leave} accessibilityLabel="Back" />
        <Text style={[textVariants.appBarTitleBack, styles.headTitle, { color: t.text }]}>
          {editingId ? "Edit quotation" : "New quotation"}
        </Text>
        {/* The issue date is a fact about the document, not chrome — it prints on
            the quotation — so it takes the strong ink rather than the tertiary
            grey that reads as a hint. */}
        <Text style={[textVariants.caption, styles.headDate, { color: t.textStrong }]}>
          {formatDate(draft.issueDate)}
        </Text>
      </View>

      <KeyboardAwareScrollView
        contentContainerStyle={styles.content}
        bottomOffset={footerHeight}
        scrollRef={scrollRef}
      >
        {/* The company itself could not be loaded, so this document is being
            priced on the built-in defaults: a placeholder GSTIN and a Delhi
            home state. Said before anything is typed, not discovered on the PDF. */}
        {!!settingsError && (
          <View style={styles.settingsWarning}>
            <SquircleBackground fill={t.warningBg} radius={radius.md} />
            <Icon name="warning" size={18} color={t.warningText} variant="Bold" />
            <Text style={[textVariants.caption, { color: t.warningText, flex: 1 }]}>
              {`Company settings could not be loaded (${settingsError}). Numbering, GSTIN and the tax split on this quotation may be wrong. Get signal and reopen before sending it.`}
            </Text>
          </View>
        )}
        {/* ── WHO ────────────────────────────────────────────────────────── */}
        <Panel title="Customer" onLayout={markY("who")}>
          {company.multi && (
            <View style={styles.form}>
              <PickerField
                label="Company"
                value={company.nameOf(draft.companyId) || "Choose a company"}
                hint={
                  editingId
                    ? "A quotation stays with the company it was raised for"
                    : "Numbering, GSTIN and terms follow it"
                }
                warn={!draft.companyId}
                error={err("companyId")}
                onPress={() => {
                  if (editingId) return
                  feedback.tap()
                  setCompanyOpen(true)
                }}
              />
            </View>
          )}
          {hasCustomer || customerFormOpen ? (
            <>
              <View style={styles.customerHead}>
                <Avatar name={customerName} size="md" />
                <View style={styles.customerBody}>
                  <Text numberOfLines={1} style={[textVariants.cardTitle, { color: t.text }]}>
                    {customerName}
                  </Text>
                  {!!customerSub && (
                    <Text numberOfLines={1} style={[textVariants.small, { color: t.textTertiary }]}>
                      {customerSub}
                    </Text>
                  )}
                </View>
                <Button label="Change" variant="ghost" size="sm" onPress={() => setCustomerOpen(true)} />
              </View>

              <Divider inset={0} />

              {/* The details stay ON THIS PAGE, under the card's own head. They
                belong to the quotation being written, and moving them into a
                sheet made checking a GSTIN mid-quote a modal round trip. The
                keyboard is handled by the scroll view, not by hiding the form. */}
              <View style={styles.form}>
                <TextField
                  label="Contact Name"
                  value={draft.customer.name}
                  onChangeText={(v) => set({ customer: { ...draft.customer, name: v } })}
                  placeholder="Enter contact name"
                  autoCapitalize="words"
                  onBlur={touch("customer.name")}
                  error={err("customer.name")}
                  {...chain(0)}
                />
                <TextField
                  label="Company"
                  value={draft.customer.company}
                  onChangeText={(v) => set({ customer: { ...draft.customer, company: v } })}
                  placeholder="Enter company name"
                  autoCapitalize="words"
                  onBlur={touch("customer.company")}
                  error={err("customer.company")}
                  {...chain(1)}
                />
                {/* One field per row. Side by side, each got half the width, which
                  is not enough for an email address — it scrolled inside its own
                  box while being typed, and a half-visible address is one nobody
                  can check before sending a quotation to it. */}
                <TextField
                  label="Phone"
                  value={draft.customer.phone}
                  onChangeText={(v) => set({ customer: { ...draft.customer, phone: v } })}
                  keyboardType="phone-pad"
                  placeholder="Enter phone number"
                  onBlur={touch("customer.phone")}
                  error={err("customer.phone")}
                  {...chain(2)}
                />
                <TextField
                  label="Email"
                  value={draft.customer.email}
                  onChangeText={(v) => set({ customer: { ...draft.customer, email: v } })}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder="Enter email address"
                  onBlur={touch("customer.email")}
                  error={err("customer.email")}
                  warning={warn("customer.email")}
                  {...chain(3)}
                />
                <TextField
                  label="GSTIN"
                  value={draft.customer.gstin}
                  onChangeText={(v) => {
                    const gstin = v.toUpperCase()
                    // The first two digits name the state: fill an empty place of supply from them.
                    const stateCode = draft.customer.stateCode || gstinState(gstin)
                    set({ customer: { ...draft.customer, gstin, stateCode } })
                  }}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  maxLength={15}
                  placeholder="Enter GSTIN"
                  onBlur={touch("customer.gstin")}
                  error={err("customer.gstin")}
                  {...chain(4, true)}
                />
                {/* The one field here that changes the money. */}
                <PickerField
                  label="Place of Supply"
                  value={
                    draft.customer.stateCode
                      ? stateLabel(draft.customer.stateCode)
                      : "Not set, taxed as local"
                  }
                  hint={
                    gstMismatch
                      ? `The GSTIN is registered in ${stateName(gstMismatch)}. Check the place of supply.`
                      : "Decides CGST + SGST or IGST"
                  }
                  warn={!draft.customer.stateCode || !!gstMismatch}
                  error={err("customer.stateCode")}
                  onPress={() => setStateOpen("customer")}
                />
                <TextField
                  label="Billing Address"
                  value={draft.customer.address}
                  onChangeText={(v) => set({ customer: { ...draft.customer, address: v } })}
                  placeholder="Enter billing address"
                  multiline
                  numberOfLines={3}
                  onBlur={touch("customer.address")}
                  error={err("customer.address")}
                  warning={warn("customer.address")}
                />
              </View>

              <Divider inset={0} />
              <View style={styles.shipToggle}>
                <Switch
                  value={!!draft.shipTo}
                  onValueChange={(on) => set({ shipTo: on ? newCustomer() : null })}
                  label="Ships Somewhere Else"
                  description="The place of supply then follows the delivery address"
                />
              </View>

              {!!draft.shipTo && (
                <View style={styles.form}>
                  <TextField
                    label="Consignee"
                    value={draft.shipTo.name}
                    onChangeText={(v) => set({ shipTo: { ...draft.shipTo!, name: v } })}
                    placeholder="Enter consignee name"
                    autoCapitalize="words"
                    onBlur={touch("shipTo.name")}
                    error={err("shipTo.name")}
                  />
                  <PickerField
                    label="Delivery State"
                    value={draft.shipTo.stateCode ? stateLabel(draft.shipTo.stateCode) : "Not set"}
                    error={err("shipTo.stateCode")}
                    onPress={() => setStateOpen("shipTo")}
                  />
                  <TextField
                    label="Delivery Address"
                    value={draft.shipTo.address}
                    onChangeText={(v) => set({ shipTo: { ...draft.shipTo!, address: v } })}
                    placeholder="Enter delivery address"
                    multiline
                    numberOfLines={3}
                    onBlur={touch("shipTo.address")}
                    error={err("shipTo.address")}
                    warning={warn("shipTo.address")}
                  />
                </View>
              )}
            </>
          ) : (
            <Pressable
              onPress={() => {
                feedback.tap()
                setCustomerOpen(true)
              }}
              accessibilityRole="button"
              accessibilityLabel="Choose a customer"
              android_ripple={{ color: t.accentTint }}
              style={({ pressed }) => [styles.emptyPick, { opacity: pressed ? 0.75 : 1 }]}
            >
              <View style={[styles.emptyPickIcon, { backgroundColor: t.primary10 }]}>
                <Icon name="customer" size={22} color={t.primary} variant="Bulk" />
              </View>
              <View style={styles.emptyPickBody}>
                <Text style={[textVariants.cardTitle, { color: t.text }]}>Choose a customer</Text>
                <Text style={[textVariants.small, { color: t.textTertiary }]}>
                  Search the master, or add someone new
                </Text>
              </View>
              <Icon name="forward" size={18} color={t.textTertiary} />
            </Pressable>
          )}
          {!hasCustomer && !customerFormOpen && !!err("customer.name") && (
            <Text style={[textVariants.caption, styles.panelError, { color: t.danger }]}>
              {err("customer.name")}
            </Text>
          )}
        </Panel>

        {/* ── WHAT ───────────────────────────────────────────────────────── */}
        <Panel
          onLayout={markY("what")}
          title="Items"
          meta={hasLines ? `${draft.lines.length} ${draft.lines.length === 1 ? "line" : "lines"}` : undefined}
        >
          {hasLines ? (
            draft.lines.map((line, index) => {
              const computed = totals.lines[index]
              return (
                <View key={index}>
                  {index > 0 && <Divider inset={gutter} />}
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      feedback.tap()
                      setEditingLine({ index, line })
                    }}
                    android_ripple={{ color: t.accentTint }}
                    style={styles.lineRow}
                  >
                    <View style={[styles.lineIndex, { backgroundColor: t.surfaceInset }]}>
                      <Text style={[textVariants.microLabel, { color: t.textSecondary }]}>{index + 1}</Text>
                    </View>
                    <View style={styles.lineBody}>
                      <Text numberOfLines={2} style={[textVariants.bodyStrong, { color: t.text }]}>
                        {line.description || "Untitled item"}
                      </Text>
                      <Text numberOfLines={1} style={[textVariants.caption, { color: t.textTertiary }]}>
                        {line.quantity} {line.unit} × {formatCurrency(line.rate)}
                        {line.discountPercent ? ` · ${line.discountPercent}% off` : ""} · {line.gstRate}% GST
                      </Text>
                    </View>
                    <Text style={[textVariants.amount, { color: t.text }]}>
                      {formatCurrency(computed?.taxable ?? 0)}
                    </Text>
                  </Pressable>
                  <LineProblem
                    error={tried ? Object.values(errorsUnder(check.errors, `lines.${index}`))[0] : undefined}
                    warning={Object.values(errorsUnder(check.warnings, `lines.${index}`))[0]}
                  />
                </View>
              )
            })
          ) : (
            <View style={styles.emptyLines}>
              <Icon name="quote" size={30} color={t.textHint} variant="Bulk" />
              <Text style={[textVariants.small, styles.emptyLinesText, { color: t.textTertiary }]}>
                Nothing quoted yet.
              </Text>
            </View>
          )}

          {tried && !!(check.errors.lines || check.errors.total) && (
            <Text style={[textVariants.caption, styles.panelError, { color: t.danger }]}>
              {check.errors.lines || check.errors.total}
            </Text>
          )}
          <Divider inset={0} />
          <Pressable
            onPress={() => {
              feedback.tap()
              setEditingLine({ index: draft.lines.length, line: null })
            }}
            android_ripple={{ color: t.accentTint }}
            accessibilityRole="button"
            accessibilityLabel="Add an item"
            style={styles.cardAction}
          >
            <Icon name="addItem" size={19} color={t.primary} />
            <Text style={[textVariants.smallStrong, { color: t.primary, marginLeft: 10 }]}>
              {hasLines ? "Add another item" : "Add the first item"}
            </Text>
          </Pressable>
        </Panel>

        {/* ── HOW MUCH ───────────────────────────────────────────────────── */}
        <Panel title="Money" onLayout={markY("money")}>
          {/* The tax treatment, said in words at the TOP. Reading "IGST" for the
              first time at the bottom of a sent PDF is how a wrong split gets
              noticed by the customer instead of by us. */}
          <View style={[styles.taxNote, { backgroundColor: interState ? t.infoBg : t.surfaceInset }]}>
            <Icon name="info" size={15} color={interState ? t.info : t.textTertiary} variant="Bulk" />
            <Text style={[textVariants.caption, styles.taxNoteText, { color: t.textSecondary }]}>
              {interState
                ? `Interstate supply, one IGST line at each item's rate`
                : `Within ${stateLabel(settings.company.stateCode) || "your state"}, CGST + SGST`}
            </Text>
          </View>

          <View style={styles.receipt}>
            <TotalRow label="Subtotal" value={formatCurrency(totals.subTotal)} />
            {totals.totalDiscount > 0 && (
              <TotalRow label="Discount" value={`−${formatCurrency(totals.totalDiscount)}`} />
            )}
            <TotalRow label="Taxable" value={formatCurrency(totals.taxable)} />
            {interState ? (
              <TotalRow label="IGST" value={formatCurrency(totals.igst)} />
            ) : (
              <>
                <TotalRow label="CGST" value={formatCurrency(totals.cgst)} />
                <TotalRow label="SGST" value={formatCurrency(totals.sgst)} />
              </>
            )}
            {!!totals.roundOff && <TotalRow label="Round Off" value={formatCurrency(totals.roundOff)} />}
            <View style={styles.receiptRule}>
              <Divider />
            </View>
            <TotalRow label="Grand Total" value={formatCurrency(totals.grandTotal)} strong />
          </View>

          <Divider inset={0} />
          {/* Compact and inline: a whole-quote discount is an occasional
              adjustment, not a field to walk past on every quotation. */}
          <View style={styles.discountRow}>
            <Icon name="discount" size={18} color={t.textTertiary} variant="Bulk" />
            <Text style={[textVariants.body, styles.discountLabel, { color: t.textSecondary }]}>
              Extra Discount
            </Text>
            {/* A raw input, not the kit's TextField: that one owns a label
                slot, a drawn squircle and a bottom margin, none of which fit a
                44px box sitting inside a row. */}
            <TextInput
              value={draft.extraDiscountPercent ? String(draft.extraDiscountPercent) : ""}
              onChangeText={(v) => set({ extraDiscountPercent: Number(v.replace(/[^0-9.]/g, "")) || 0 })}
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor={t.textTertiary}
              accessibilityLabel="Extra discount percent"
              cursorColor={t.fieldCursor}
              selectionColor={t.fieldCursor}
              style={[
                styles.discountInput,
                textVariants.bodyStrong,
                { backgroundColor: t.fieldBg, borderColor: t.border, color: t.text },
              ]}
            />
            <Text style={[textVariants.bodyStrong, { color: t.textSecondary }]}>%</Text>
          </View>
          {tried && !!check.errors.extraDiscountPercent && (
            <Text style={[textVariants.caption, styles.panelError, { color: t.danger }]}>
              {check.errors.extraDiscountPercent}
            </Text>
          )}
        </Panel>

        {/* ── THE SHEET ITSELF ───────────────────────────────────────────── */}
        {/* Not folded away with the terms: whose name goes on a document the
            customer keeps is a decision worth seeing while writing it, and it is
            one tap. Prefilled with the signed-in user's name, editable. */}
        <Panel title="On the PDF">
          <View style={styles.checkRow}>
            <TextField
              label="Seller Name"
              value={draft.sellerName || ""}
              onChangeText={(v) => set({ sellerName: v })}
              placeholder="Enter seller name"
              autoCapitalize="words"
            />
          </View>
          {/* A Switch, not the kit Checkbox: that one is a checklist "done" tick
              that greys and strikes its label when on, so ON would read as OFF. */}
          <View style={styles.checkRow}>
            <Switch
              value={draft.showSeller}
              // Switch fires the toggle haptic itself.
              onValueChange={(next) => set({ showSeller: next })}
              label="Show the seller name on the PDF"
            />
          </View>
        </Panel>

        {/* ── THE REST, folded away ──────────────────────────────────────── */}
        <Panel onLayout={markY("rest")}>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              feedback.tap()
              setShowTerms((v) => !v)
            }}
            android_ripple={{ color: t.accentTint }}
            style={styles.foldHead}
          >
            <Text style={[styles.panelTitle, { color: t.text, flex: 1 }]}>Validity, Terms and Notes</Text>
            <Icon name={showTerms ? "down" : "forward"} size={16} color={t.textTertiary} />
          </Pressable>

          {showTerms && (
            <View style={styles.foldBody}>
              <Text style={[textVariants.small, styles.validity, { color: t.textSecondary }]}>
                Issued {formatDate(draft.issueDate)} · valid until {formatDate(validUntil)}
              </Text>
              <Text style={[textVariants.label, { color: t.textStrong, marginBottom: 8 }]}>Valid For</Text>
              <View style={styles.validityChips}>
                {VALIDITY_PRESETS.map((days) => (
                  <Chip
                    key={days}
                    label={`${days} days`}
                    active={draft.validityDays === days}
                    onPress={() => {
                      feedback.select()
                      set({ validityDays: days })
                    }}
                  />
                ))}
                {!VALIDITY_PRESETS.includes(draft.validityDays) && (
                  <Chip label={`${draft.validityDays} days`} active />
                )}
              </View>
              <TextField
                label="Custom Validity (Days)"
                value={String(draft.validityDays)}
                onChangeText={(v) => set({ validityDays: Number(v.replace(/[^0-9]/g, "")) || 0 })}
                placeholder="Enter number of days"
                keyboardType="number-pad"
                onBlur={touch("validityDays")}
                error={err("validityDays")}
                warning={warn("validityDays")}
              />
              <TextField
                label="Payment Terms"
                value={draft.paymentTerms}
                onChangeText={(v) => set({ paymentTerms: v })}
                placeholder="Enter payment terms"
                onBlur={touch("paymentTerms")}
                error={err("paymentTerms")}
                ai={{
                  purpose:
                    "Payment terms printed on a B2B quotation, one short line (for example the advance and when the balance is due)",
                  format: "short",
                  maxChars: 160,
                  context: () => ({ validityDays: draft.validityDays, lineCount: draft.lines.length }),
                }}
              />
              <ListTextField
                label="Terms and Conditions"
                value={draft.terms}
                onChangeText={(v) => set({ terms: v })}
                placeholder="Enter terms and conditions"
                hint={check.warnings.terms}
                numberOfLines={6}
                ai={{
                  purpose:
                    "Terms and conditions on a B2B quotation for custom manufactured products: validity, artwork approval, production after confirmation, delivery and taxes. One clause per line.",
                  maxChars: 1200,
                  context: () => ({
                    validityDays: draft.validityDays,
                    paymentTerms: draft.paymentTerms,
                    items: draft.lines
                      .map((l) => l.description)
                      .filter(Boolean)
                      .slice(0, 10),
                  }),
                }}
              />
              <ListTextField
                label="Notes"
                value={draft.notes}
                onChangeText={(v) => set({ notes: v })}
                placeholder="Enter notes"
                hint={check.warnings.notes}
                numberOfLines={4}
                ai={{
                  purpose:
                    "Short notes to the customer printed on the quotation, such as artwork proofs, samples or delivery notes. One note per line.",
                  maxChars: 500,
                  context: () => ({
                    items: draft.lines
                      .map((l) => l.description)
                      .filter(Boolean)
                      .slice(0, 10),
                    paymentTerms: draft.paymentTerms,
                  }),
                }}
              />
            </View>
          )}
        </Panel>
      </KeyboardAwareScrollView>

      {/* The running total is what a salesperson watches while typing, so it
          stays on screen — replaced by the blocking reason while the quotation
          cannot be saved at all. */}
      <View
        style={[
          styles.footer,
          { backgroundColor: t.appBar, borderTopColor: t.border, paddingBottom: insets.bottom + spacing.sm },
        ]}
      >
        <View style={styles.footerTotal}>
          {blocker ? (
            // The count is a button: it shows every problem and scrolls to the first.
            <Pressable
              onPress={reveal}
              accessibilityRole="button"
              accessibilityLabel={`${errorKeys.length} to fix: ${blocker}`}
              hitSlop={8}
            >
              <Text style={[textVariants.microLabel, { color: t.danger }]}>
                {errorKeys.length === 1 ? "1 THING TO FIX" : `${errorKeys.length} THINGS TO FIX`}
              </Text>
              <Text numberOfLines={2} style={[textVariants.cardTitle, { color: t.warningText }]}>
                {blocker}
              </Text>
            </Pressable>
          ) : (
            <>
              <Text style={[textVariants.microLabel, { color: t.textTertiary }]}>
                {(interState ? "INCL. IGST" : "INCL. CGST + SGST") +
                  ` · ${draft.lines.length} ${draft.lines.length === 1 ? "ITEM" : "ITEMS"}`}
              </Text>
              <Text style={[textVariants.rowAmount, { color: t.text }]}>
                {formatCurrency(totals.grandTotal)}
              </Text>
            </>
          )}
        </View>
        <Button
          label={editingId ? "Save" : "Create"}
          onPress={() => void save()}
          loading={saving}
          disabled={!canSave}
        />
      </View>

      <OptionSheet
        visible={companyOpen}
        title="Company"
        options={company.companies.map((c) => c.name)}
        value={company.nameOf(draft.companyId)}
        onClose={() => setCompanyOpen(false)}
        onPick={(name) => {
          const picked = company.companies.find((c) => c.name === name)
          if (picked) set({ companyId: picked.id })
          touch("companyId")()
          setCompanyOpen(false)
        }}
      />

      <CustomerPickerSheet
        companyId={draft.companyId || undefined}
        visible={customerOpen}
        onClose={() => setCustomerOpen(false)}
        onPick={(customer) => {
          setCustomerOpen(false)
          set({ customer })
          // "New customer" hands back a BLANK record, so `hasCustomer` stays
          // false and the card would not open on its own — this is what puts the
          // form on screen with somewhere to type.
          setCustomerFormOpen(true)
        }}
      />

      <StatePickerSheet
        visible={stateOpen !== null}
        value={stateOpen === "shipTo" ? draft.shipTo?.stateCode : draft.customer.stateCode}
        onClose={() => setStateOpen(null)}
        onPick={(code) => {
          feedback.select()
          if (stateOpen === "shipTo" && draft.shipTo) set({ shipTo: { ...draft.shipTo, stateCode: code } })
          else set({ customer: { ...draft.customer, stateCode: code } })
          touch(stateOpen === "shipTo" ? "shipTo.stateCode" : "customer.stateCode")()
          setStateOpen(null)
        }}
      />

      <LineItemSheet
        visible={editingLine !== null}
        line={editingLine?.line ?? null}
        onClose={() => setEditingLine(null)}
        onSave={upsertLine}
        onRemove={editingLine?.line ? removeLine : undefined}
      />

      <Dialog
        visible={!!resumeOffer}
        onClose={() => setResumeOffer(null)}
        title="Continue where you left off?"
        message="You have an unfinished quotation from last time."
        actions={[
          {
            label: "Start fresh",
            onPress: () => {
              setResumeOffer(null)
              void clearStoredDraft(userId, draft.enquiryId)
            },
          },
          {
            label: "Continue",
            onPress: () => {
              // Merged over a fresh base so a draft persisted by an older build
              // still carries every field this one expects.
              if (resumeOffer)
                setDraft({
                  ...withDefaults(emptyDraft(settings), quoteDefaults),
                  ...resumeOffer,
                  companyId: resumeOffer.companyId || draft.companyId,
                })
              setResumeOffer(null)
            },
          },
        ]}
      />

      <Dialog
        visible={confirmLeave}
        onClose={() => setConfirmLeave(false)}
        title="Leave without saving?"
        message={
          editingId
            ? "Your changes to this quotation are not saved."
            : "The draft is kept on this phone, so you can pick it up again."
        }
        actions={[
          { label: "Keep editing", onPress: () => setConfirmLeave(false) },
          {
            label: "Leave",
            tone: "danger",
            onPress: () => {
              setConfirmLeave(false)
              leaving.current = true
              navigation.goBack()
            },
          },
        ]}
      />
    </View>
  )
}

/**
 * A field-shaped button that opens a picker sheet. `warn` tints it while the
 * place of supply is unset, because "not set" is not a neutral state there — it
 * quietly taxes the whole document as a local supply.
 */
function PickerField({
  label,
  value,
  hint,
  warn,
  error,
  onPress,
}: {
  label: string
  value: string
  hint?: string
  warn?: boolean
  /** Outranks the hint and the warning tint, as on TextField. */
  error?: string
  onPress: () => void
}) {
  const t = useTheme()
  return (
    <View style={styles.pickerWrap}>
      <Text style={[textVariants.label, { color: t.textStrong, marginBottom: 6 }]}>{label}</Text>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value}`}
        accessibilityHint={error || hint || undefined}
        style={({ pressed }) => [
          styles.picker,
          {
            backgroundColor: warn && !error ? t.warningBg : t.fieldBg,
            borderColor: error ? t.danger : warn ? t.warning : t.border,
            opacity: pressed ? 0.7 : 1,
          },
        ]}
      >
        <Text numberOfLines={1} style={[textVariants.body, { color: t.text, flex: 1 }]}>
          {value}
        </Text>
        <Icon name="down" size={16} color={t.textTertiary} />
      </Pressable>
      {!!(error || hint) && (
        <Text style={[textVariants.caption, { color: error ? t.danger : t.textTertiary, marginTop: 5 }]}>
          {error || hint}
        </Text>
      )}
    </View>
  )
}

/**
 * A section of the page.
 *
 * THE SECTION LANGUAGE IS CAPNIX'S, not a card's. A panel is full-bleed — no
 * radius, no border, no shadow — sitting on `surface`, and what separates it from
 * the panel above and below is a literal 2dp band of `colors.border`. The
 * SEPARATION is the object boundary; a rounded bordered card floating on a page
 * of the same colour was drawing that boundary twice and reading as a stack of
 * lozenges. (See C:\code\capnix\Capnix.Mobile.Partner AppCard: "on a sheet page
 * it is a FLAT PANEL … separated by the 2px band the screen draws".)
 *
 * Each panel carries its own bottom band rather than the screen inserting bands
 * between children — Capnix learned that the hard way: a screen that maps over
 * its children and inserts separators breaks the moment a panel is conditional or
 * wrapped, and the band then belongs to whatever renders it.
 */
function Panel({
  title,
  meta,
  onLayout,
  children,
}: {
  title?: string
  meta?: string
  onLayout?: (e: { nativeEvent: { layout: { y: number } } }) => void
  children: React.ReactNode
}) {
  const t = useTheme()
  return (
    <>
      <View style={{ backgroundColor: t.surface }} onLayout={onLayout}>
        {!!title && (
          <View style={styles.panelHead}>
            {/* The shared ui/Panel heading: 20 medium, title case. */}
            <Text style={[styles.panelTitle, { color: t.text }]}>{titleCase(title)}</Text>
            {!!meta && (
              <Text style={[textVariants.caption, { color: t.textTertiary, marginLeft: 8 }]}>{meta}</Text>
            )}
          </View>
        )}
        {children}
      </View>
      <View style={[styles.band, { backgroundColor: t.surfaceInset }]} />
    </>
  )
}

/** A line's first problem under its row: an error once Create was pressed, else a warning. */
function LineProblem({ error, warning }: { error?: string; warning?: string }) {
  const t = useTheme()
  const text = error || warning
  if (!text) return null
  return (
    <Text style={[textVariants.caption, styles.lineProblem, { color: error ? t.danger : t.warningText }]}>
      {text}
    </Text>
  )
}

function TotalRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  const t = useTheme()
  return (
    <View style={styles.totalRow}>
      <Text
        style={[
          strong ? textVariants.bodyStrong : textVariants.body,
          { color: strong ? t.text : t.textSecondary },
        ]}
      >
        {label}
      </Text>
      <Text
        style={[
          strong ? textVariants.amount : textVariants.factValue,
          { color: t.text, fontSize: strong ? 19 : 15 },
        ]}
      >
        {value}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  head: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.sm,
    paddingRight: gutter,
    borderBottomWidth: border.hairline,
  },
  headTitle: { flex: 1, marginLeft: 6, textTransform: "capitalize" },
  headDate: { textTransform: "uppercase", letterSpacing: 0.3 },
  // FULL BLEED: the panels run edge to edge and the bands between them are the
  // page structure, so the page itself has no side padding — every inset below
  // is the panel gutter instead.
  content: { paddingTop: 0 },
  band: { height: 3 },
  panelTitle: { fontFamily: font.medium, fontSize: 20, lineHeight: 26 },

  panelHead: {
    flexDirection: "row",
    alignItems: "baseline",
    paddingHorizontal: gutter,
    paddingTop: gutter,
    paddingBottom: spacing.sm,
  },
  cardAction: { flexDirection: "row", alignItems: "center", paddingHorizontal: gutter, paddingVertical: 15 },

  // A full-bleed row inside the panel, not a dashed box: on a page built of
  // bands, a second outlined shape inside one of them competes with the band.
  emptyPick: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: gutter,
    paddingBottom: gutter,
    paddingTop: spacing.xs,
  },
  emptyPickIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyPickBody: { flex: 1, marginLeft: 14, gap: 2 },

  form: { paddingHorizontal: gutter, paddingTop: spacing.md, paddingBottom: 2 },
  shipToggle: { paddingHorizontal: gutter, paddingVertical: spacing.md },
  pickerWrap: { marginBottom: spacing.md },
  picker: {
    flexDirection: "row",
    alignItems: "center",
    height: 48,
    paddingHorizontal: 14,
    borderRadius: radius.sm,
    borderWidth: 1,
  },
  customerHead: { flexDirection: "row", alignItems: "center", paddingHorizontal: gutter, paddingBottom: 10 },
  customerBody: { flex: 1, marginLeft: 12, minWidth: 0, gap: 1 },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    paddingHorizontal: gutter,
    paddingBottom: spacing.md,
  },

  lineRow: { flexDirection: "row", alignItems: "center", paddingHorizontal: gutter, paddingVertical: 14 },
  lineIndex: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  lineBody: { flex: 1, marginRight: 10, gap: 2 },
  emptyLines: { alignItems: "center", paddingVertical: spacing.xl, gap: 8 },
  emptyLinesText: {},

  taxNote: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: gutter,
    paddingVertical: 10,
  },
  taxNoteText: { flex: 1 },
  receipt: { paddingHorizontal: gutter, paddingVertical: spacing.md },
  receiptRule: { marginVertical: spacing.sm },
  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 4,
  },

  discountRow: { flexDirection: "row", alignItems: "center", paddingHorizontal: gutter, paddingVertical: 12 },
  discountLabel: { flex: 1, marginLeft: 12 },
  discountInput: {
    width: 84,
    height: 44,
    borderRadius: radius.sm,
    borderWidth: 1,
    paddingHorizontal: 12,
    textAlign: "right",
    marginRight: 8,
  },

  checkRow: { paddingHorizontal: gutter, paddingBottom: spacing.sm },
  settingsWarning: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginHorizontal: gutter,
    marginBottom: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  foldHead: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: gutter,
    paddingVertical: gutter,
  },
  foldBody: { paddingHorizontal: gutter, paddingBottom: spacing.md },
  validity: { marginBottom: spacing.md },
  validityChips: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: spacing.md },

  footer: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: gutter,
    paddingTop: spacing.md,
    // The same 2dp band that separates the panels above, not a hairline: the
    // footer floats over the scrolling form, and a hairline in `divider` was too
    // faint to say where the page stops and the action bar begins.
    borderTopWidth: 2,
  },
  footerTotal: { flex: 1, gap: 2 },
  panelError: { paddingHorizontal: gutter, paddingBottom: spacing.md },
  lineProblem: { paddingLeft: gutter + 34, paddingRight: gutter, marginTop: -8, paddingBottom: 10 },
})
