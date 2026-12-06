import React from "react"
import { Keyboard, SectionList, StyleSheet, Text, TextInput } from "react-native"
import { SmoothView as View, SmoothPressable as Pressable } from "@/ui/SmoothView"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import { formatCurrency, relativeTime } from "@/domain/format"
import {
  ENQUIRY_STATUS,
  PRODUCT_STATUS,
  QUOTATION_STATUS,
  type Customer,
  type Enquiry,
  type Product,
  type Quotation,
  type Row,
} from "@/domain/schema"
import { VOICE_SOURCE, voiceCallsFrom } from "@/domain/voice"
import { useCollection } from "@/hooks/useCollection"
import { ConversationAvatar } from "@/features/chat/chatUi"
import { useChatInbox, useMyId } from "@/features/chat/useChat"
import { conversationTitle, searchConversations, type Conversation } from "@/domain/chat"
import { useKeyboardHeight } from "@/hooks/useKeyboard"
import { prettyPhone } from "@/lib/contact"
import { feedback } from "@/lib/feedback"
import type { SearchScope, StackScreenProps } from "@/navigation/types"
import { useTheme } from "@/store/ThemeContext"
import { gutter, size as sizes, spacing } from "@/theme/tokens"
import { fontFamily, textVariants } from "@/theme/typography"
import { EmptyState, Icon, ListRow, RowSeparator, StatusBadge } from "@/ui"

/**
 * Search, scoped by the page that opened it.
 *
 * A page's search icon passes its `scope` (leads, quotations, customers or
 * products) and only that data is searched, with a placeholder to say so. With no
 * scope it is the one field over everything a salesperson might be holding in their head — a
 * quotation number, half a company name, the last four digits of a phone. Per-tab
 * search fields could only ever find what you were already looking at, which is
 * the wrong way round: you reach for search precisely when you do not know which
 * list the thing is in.
 *
 */

const SCOPE_LABEL: Record<SearchScope, string> = {
  leads: "leads",
  quotations: "quotations",
  customers: "customers",
  products: "products",
  chats: "chats and people",
}
const SCOPE_HINT: Record<SearchScope, string> = {
  leads: "A name, a company, what they asked for, or the last digits of a phone number.",
  quotations: "A quotation number, a company, or the last digits of a phone number.",
  customers: "A name, a company, an email, a GSTIN, or the last digits of a phone number.",
  products: "A product name, SKU, category or HSN code.",
  chats: "A colleague, a team or a group.",
}

type Hit =
  | { kind: "quotation"; doc: Quotation }
  | { kind: "enquiry"; doc: Enquiry }
  | { kind: "product"; doc: Product }
  | { kind: "customer"; doc: Customer & Row }
  | { kind: "chat"; doc: Conversation }

const matches = (needle: string, ...haystack: (string | undefined | null)[]) =>
  haystack.filter(Boolean).some((v) => String(v).toLowerCase().includes(needle))

export default function GlobalSearchScreen({ navigation, route }: StackScreenProps<"Search">) {
  const scope = route.params?.scope
  const c = useTheme()
  const insets = useSafeAreaInsets()
  const [query, setQuery] = React.useState("")
  const [focused, setFocused] = React.useState(false)
  // The keyboard covers the bottom of this list, so the empty state centres in what is left.
  const keyboard = useKeyboardHeight()
  const inputRef = React.useRef<TextInput>(null)

  const { items: quotations } = useCollection<Quotation>("quotations")
  const { items: enquiries } = useCollection<Enquiry>("enquiries")
  const { items: products } = useCollection<Product>("products")
  const { items: customers } = useCollection<Customer & Row>("customers")
  const meId = useMyId()
  const inbox = useChatInbox()

  // Open the keyboard on arrival: the screen exists to be typed into.
  React.useEffect(() => {
    const t = setTimeout(() => inputRef.current?.focus(), 250)
    return () => clearTimeout(t)
  }, [])

  // A folded voice call is opened by its call id, not by one capture's row id.
  const callOfRow = React.useMemo(() => {
    const m = new Map<string, string>()
    for (const call of voiceCallsFrom(enquiries)) for (const r of call.rows) m.set(r.id, call.id)
    return m
  }, [enquiries])

  const sections = React.useMemo(() => {
    const q = query.trim().toLowerCase()
    const cap = scope ? 40 : 8
    if (q.length < 2) return []

    // Digits-only too, so "9876" finds a number stored as "+91 98765 43210".
    const digits = q.replace(/\D/g, "")
    const phoneHit = (phone?: string) =>
      digits.length >= 3 &&
      String(phone || "")
        .replace(/\D/g, "")
        .includes(digits)

    const quoteHits: Hit[] = quotations
      .filter(
        (d) =>
          matches(q, d.number, d.customer?.name, d.customer?.company, d.customer?.gstin) ||
          phoneHit(d.customer?.phone),
      )
      .slice(0, cap)
      .map((doc) => ({ kind: "quotation", doc }))

    const enquiryHits: Hit[] = enquiries
      .filter(
        (d) =>
          matches(q, d.customer?.name, d.customer?.company, d.productInterest, d.message, d.source) ||
          phoneHit(d.customer?.phone),
      )
      .slice(0, cap)
      .map((doc) => ({ kind: "enquiry", doc }))

    const productHits: Hit[] = products
      .filter((d) => matches(q, d.name, d.sku, d.category, d.hsn, d.material))
      .slice(0, cap)
      .map((doc) => ({ kind: "product", doc }))

    const customerHits: Hit[] = customers
      .filter((d) => matches(q, d.name, d.company, d.email, d.gstin) || phoneHit(d.phone))
      .slice(0, cap)
      .map((doc) => ({ kind: "customer", doc }))

    const chatHits: Hit[] = searchConversations(inbox.list, q, meId)
      .slice(0, cap)
      .map((doc) => ({ kind: "chat", doc }))

    return [
      { scope: "chats", title: "Chats", data: chatHits },
      { scope: "quotations", title: "Quotations", data: quoteHits },
      { scope: "leads", title: "Leads", data: enquiryHits },
      { scope: "customers", title: "Customers", data: customerHits },
      { scope: "products", title: "Products", data: productHits },
    ].filter((s) => s.data.length && (!scope || s.scope === scope))
  }, [query, quotations, enquiries, products, customers, inbox.list, meId, scope])

  const total = sections.reduce((n, s) => n + s.data.length, 0)

  const open = (hit: Hit) => {
    feedback.tap()
    Keyboard.dismiss()
    switch (hit.kind) {
      case "chat":
        navigation.replace("ChatThread", { id: hit.doc.id })
        break
      case "quotation":
        navigation.replace("QuotationDetail", { id: hit.doc.id })
        break
      case "customer":
        navigation.replace("CustomerDetail", { id: hit.doc.id })
        break
      case "product":
        // A searched-for product goes STRAIGHT onto a quotation rather than to its
        // page (ProductDetail): you came here from the editor's own hunt for a line
        // item, and a detail page in the middle of that is a step, not a service.
        navigation.replace("QuotationEditor", {
          prefill: {
            lines: [
              {
                productId: hit.doc.id,
                description: hit.doc.name,
                hsn: hit.doc.hsn || "",
                quantity: hit.doc.moq || 1,
                unit: hit.doc.unit || "pcs",
                rate: hit.doc.basePrice || 0,
                discountPercent: 0,
                gstRate: hit.doc.gstRate ?? 18,
              },
            ],
          },
        })
        break
      case "enquiry": {
        const callId = callOfRow.get(hit.doc.id)
        if (callId) navigation.replace("VoiceCallDetail", { id: callId })
        else navigation.replace("EnquiryDetail", { id: hit.doc.id })
        break
      }
    }
  }

  const renderHit = (hit: Hit) => {
    switch (hit.kind) {
      case "chat":
        return (
          <ListRow
            leading={<ConversationAvatar conv={hit.doc} meId={meId} size={40} />}
            title={conversationTitle(hit.doc, meId)}
            subtitle={hit.doc.kind === "direct" ? "Direct" : hit.doc.kind === "team" ? "Team" : "Group"}
            onPress={() => open(hit)}
          />
        )
      case "quotation":
        return (
          <ListRow
            leadingIcon="quote"
            title={hit.doc.customer?.company || hit.doc.customer?.name || "No customer"}
            subtitle={hit.doc.number}
            value={formatCurrency(hit.doc.totals?.grandTotal || 0)}
            valueSub={<StatusBadge list={QUOTATION_STATUS} id={hit.doc.status} small />}
            chevron={false}
            onPress={() => open(hit)}
          />
        )
      case "enquiry":
        return (
          <ListRow
            leadingIcon={hit.doc.source === VOICE_SOURCE ? "voice" : "enquiry"}
            title={hit.doc.customer?.name || hit.doc.customer?.company || "Unnamed enquiry"}
            subtitle={[hit.doc.productInterest, relativeTime(hit.doc.createdAt)].filter(Boolean).join(" · ")}
            valueSub={<StatusBadge list={ENQUIRY_STATUS} id={hit.doc.status} small />}
            chevron={false}
            onPress={() => open(hit)}
          />
        )
      case "customer":
        return (
          <ListRow
            leadingIcon="customer"
            title={hit.doc.company || hit.doc.name || "Unnamed customer"}
            subtitle={hit.doc.phone ? prettyPhone(hit.doc.phone) : hit.doc.email}
            onPress={() => open(hit)}
          />
        )
      case "product":
        return (
          <ListRow
            leadingIcon="product"
            title={hit.doc.name}
            subtitle={[hit.doc.sku, hit.doc.category].filter(Boolean).join(" · ")}
            value={formatCurrency(hit.doc.basePrice)}
            valueSub={<StatusBadge list={PRODUCT_STATUS} id={hit.doc.status} small />}
            chevron={false}
            onPress={() => open(hit)}
          />
        )
    }
  }

  return (
    <View style={[styles.root, { backgroundColor: c.background, paddingTop: insets.top }]}>
      <View style={[styles.bar, { height: sizes.appBar }]}>
        <Pressable
          onPress={() => navigation.goBack()}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Close search"
          style={styles.backSlot}
        >
          <Icon name="back" size={24} color={c.text} />
        </Pressable>

        <View
          style={[
            styles.field,
            focused
              ? { backgroundColor: c.background, borderColor: c.primary }
              : { backgroundColor: c.surfaceInset, borderColor: c.surfaceInset },
          ]}
        >
          <Icon name="search" size={20} color={c.textTertiary} />
          <TextInput
            ref={inputRef}
            value={query}
            onChangeText={setQuery}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder={scope ? `Search ${SCOPE_LABEL[scope]}` : "Quotes, leads, products, customers"}
            placeholderTextColor={c.textTertiary}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            cursorColor={c.fieldCursor}
            selectionColor={c.fieldCursor}
            style={[textVariants.body, styles.input, { color: c.text }]}
          />
          {query.length > 0 && (
            <Pressable hitSlop={10} onPress={() => setQuery("")} accessibilityLabel="Clear search">
              <Icon name="clear" size={20} color={c.text} variant="Bold" />
            </Pressable>
          )}
        </View>
      </View>

      <SectionList
        sections={sections}
        keyExtractor={(hit) => `${hit.kind}:${hit.doc.id}`}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        stickySectionHeadersEnabled={false}
        contentContainerStyle={{ flexGrow: 1, paddingBottom: insets.bottom + spacing.xxl }}
        renderSectionHeader={({ section }) =>
          scope ? null : (
            <View style={styles.sectionHead}>
              <Text style={[styles.sectionTitle, { color: c.text }]}>{section.title}</Text>
            </View>
          )
        }
        ItemSeparatorComponent={RowSeparator}
        renderItem={({ item }) => renderHit(item)}
        ListEmptyComponent={
          <View style={{ flex: 1, justifyContent: "center", paddingBottom: keyboard }}>
            <EmptyState
              icon="search"
              title={
                query.trim().length < 2
                  ? scope
                    ? `Search ${SCOPE_LABEL[scope]}`
                    : "Search everything"
                  : `Nothing matches “${query.trim()}”`
              }
              hint={
                query.trim().length < 2
                  ? scope
                    ? SCOPE_HINT[scope]
                    : "A quotation number, a company, or the last digits of a phone number."
                  : "Try fewer characters, or a different spelling."
              }
            />
          </View>
        }
      />

      {total > 0 && (
        <View
          style={[
            styles.count,
            {
              borderTopColor: c.divider,
              backgroundColor: c.appBar,
              paddingBottom: insets.bottom + spacing.sm,
            },
          ]}
        >
          <Text style={[textVariants.caption, { color: c.textTertiary }]}>
            {total} result{total === 1 ? "" : "s"}
          </Text>
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    paddingRight: gutter,
  },
  backSlot: {
    width: sizes.touchMin,
    height: sizes.touchMin,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: gutter - 10,
  },
  field: {
    flex: 1,
    borderWidth: 1.5,
    flexDirection: "row",
    alignItems: "center",
    height: 40,
    borderRadius: 20,
    paddingHorizontal: 16,
    marginLeft: spacing.xs,
  },
  input: { flex: 1, marginLeft: spacing.sm, padding: 0 },
  sectionHead: {
    paddingHorizontal: gutter,
    paddingTop: gutter,
    paddingBottom: spacing.sm,
  },
  sectionTitle: { fontFamily: fontFamily.medium, fontSize: 20, lineHeight: 26 },
  count: {
    borderTopWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    paddingTop: spacing.sm,
  },
})
