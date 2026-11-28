import React from "react"
import { Animated, Pressable, Share, StyleSheet, Text, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import { formatCurrency, relativeTime } from "@/domain/format"
import { stateLabel } from "@/domain/gstStates"
import { sameCustomer } from "@/domain/quotations"
import { ENQUIRY_STATUS, QUOTATION_STATUS, type Enquiry, type Quotation } from "@/domain/schema"
import { VOICE_SOURCE, voiceCallsFrom } from "@/domain/voice"
import type { CustomerRow } from "@/features/contacts/directory"
import CustomerEditSheet from "@/features/contacts/CustomerEditSheet"
import { useCollection } from "@/hooks/useCollection"
import { callNumber, copy, email as sendEmail, prettyPhone, whatsapp } from "@/lib/contact"
import { toggleFavourite, useFavourites } from "@/lib/favourites"
import { feedback } from "@/lib/feedback"
import type { StackScreenProps } from "@/navigation/types"
import { useTheme } from "@/store/ThemeContext"
import { border, gutter, radius, size as sizes, spacing } from "@/theme/tokens"
import { font, textVariants } from "@/theme/typography"
import { Avatar, Button, Card, Divider, Icon, IconButton, RecordActivityPanel, DetailSkeleton, StatusBadge, useToast } from "@/ui"
import ActionButton from "@/ui/ActionButton"
import CompanyChip from "@/ui/CompanyChip"
import type { IconName } from "@/ui/Icon"

/**
 * The contact card, laid out the way Samsung Contacts lays one out.
 *
 * One UI's contact page is a portrait, not a form: the face and the name own the
 * top of the screen with nothing beside them, a row of round action circles sits
 * directly under the name, and everything factual lives below in grouped cards on
 * a recessed plane. The reason it works is priority — nine times in ten you
 * opened this page to CALL someone, and the call button is the first thing your
 * thumb finds.
 *
 * Samsung's own affordances kept here: the star in the app bar (Favourites, see
 * lib/favourites), share, the tappable info rows — a phone row rings, an email
 * row composes, a long press copies — and the collapsing name, which fades into
 * the app bar as the page scrolls so you never lose track of whose record this is.
 *
 * What Samsung cannot have and this does: the business behind the person. The
 * quotation and enquiry history under the info cards is the reason a salesperson
 * opens a customer at all, and it is matched the console's way — email first,
 * then phone digits, never by name.
 */

/** The distance the name takes to hand over to the app bar title. */
const COLLAPSE = 96

/** Quotations shown before "Show all": the latest few are what a call is about. */
const RECENT_QUOTES = 5

const digits = (v?: string) => String(v || "").replace(/\D/g, "")
const when = (d: { issueDate?: string; createdAt?: string }) => Date.parse(d.issueDate || d.createdAt || "") || 0

export default function CustomerDetailScreen({ route, navigation }: StackScreenProps<"CustomerDetail">) {
  const t = useTheme()
  const insets = useSafeAreaInsets()
  const toast = useToast()
  const favourites = useFavourites()
  const { items: customers, loading } = useCollection<CustomerRow>("customers", { everyCompany: true })
  const { items: quotations } = useCollection<Quotation>("quotations", { everyCompany: true })
  const { items: enquiries } = useCollection<Enquiry>("enquiries", { everyCompany: true })
  const scrollY = React.useRef(new Animated.Value(0)).current
  const [editing, setEditing] = React.useState(false)
  const [allQuotes, setAllQuotes] = React.useState(false)

  const customer = customers.find((c) => c.id === route.params.id)
  // A customer belongs to one company (Admin migration 0076): the same person
  // with another company is another record, with its own history.
  const ofCompany = React.useCallback(
    (r: { companyId?: string }) => !customer?.companyId || r.companyId === customer.companyId,
    [customer],
  )

  // A quotation snapshots the customer rather than referencing the master row,
  // so history is matched by the console's `sameCustomer`: email first, then
  // national phone digits. Never by name. Newest first.
  const theirQuotes = React.useMemo(
    () => (customer ? quotations.filter((q) => ofCompany(q) && sameCustomer(customer, q.customer)).sort((a, b) => when(b) - when(a)) : []),
    [quotations, customer, ofCompany],
  )
  const theirEnquiries = React.useMemo(
    () =>
      customer
        ? enquiries
            .filter((e) => e.source !== VOICE_SOURCE && ofCompany(e) && sameCustomer(customer, e.customer))
            .sort((a, b) => when(b) - when(a))
        : [],
    [enquiries, customer, ofCompany],
  )
  // Voice calls are folded per conversation, as on the Leads tab, so one call
  // with three captures is one row that opens the call.
  const theirCalls = React.useMemo(
    () => (customer ? voiceCallsFrom(enquiries.filter(ofCompany)).filter((c) => sameCustomer(customer, c.customer)) : []),
    [enquiries, customer, ofCompany],
  )

  if (!customer && loading) {
    return (
      <DetailSkeleton onBack={() => navigation.goBack()} panels={[3, 3, 2]} />
    )
  }

  if (!customer) {
    return (
      <View style={[styles.root, styles.centre, { backgroundColor: t.background, paddingTop: insets.top }]}>
        <Text style={{ color: t.textSecondary, fontFamily: font.medium }}>
          This customer no longer exists.
        </Text>
        <View style={{ marginTop: 14 }}>
          <Button label="Go back" variant="ghost" onPress={() => navigation.goBack()} />
        </View>
      </View>
    )
  }

  const name = customer.name || customer.company || "Unnamed customer"
  const hasPhone = !!digits(customer.phone)
  const starred = favourites.has(customer.id)
  const won = theirQuotes.filter((q) => q.status === "accepted" || q.status === "invoiced")
  const lifetime = won.reduce((s, q) => s + (q.totals?.grandTotal || 0), 0)
  const open = theirQuotes.filter((q) => q.status === "draft" || q.status === "sent").length
  const lastAt = Math.max(
    0,
    ...theirQuotes.map(when),
    ...theirEnquiries.map(when),
    ...theirCalls.map((c) => Date.parse(c.endedAt || c.startedAt || "") || 0),
  )
  const shownQuotes = allQuotes ? theirQuotes : theirQuotes.slice(0, RECENT_QUOTES)
  const where = [customer.city?.trim(), customer.stateCode ? stateLabel(customer.stateCode) : ""].filter(Boolean).join(", ")
  const edit = () => setEditing(true)

  const barTitleOpacity = scrollY.interpolate({
    inputRange: [COLLAPSE * 0.6, COLLAPSE],
    outputRange: [0, 1],
    extrapolate: "clamp",
  })

  const share = async () => {
    const body = [
      name,
      customer.company,
      hasPhone ? prettyPhone(customer.phone) : "",
      customer.email,
      customer.gstin ? `GSTIN ${customer.gstin}` : "",
    ]
      .filter(Boolean)
      .join("\n")
    try {
      await Share.share({ message: body })
    } catch {
      toast.show({ message: "Could not share", tone: "danger" })
    }
  }

  const copyValue = async (value: string, what: string) => {
    await copy(value)
    toast.show({ message: `${what} copied`, tone: "success" })
  }

  return (
    <View style={[styles.root, { backgroundColor: t.background }]}>
      <View
        style={[
          styles.bar,
          {
            backgroundColor: t.surface,
            borderBottomColor: t.divider,
            paddingTop: insets.top,
            height: insets.top + sizes.appBar,
          },
        ]}
      >
        <IconButton name="back" onPress={() => navigation.goBack()} accessibilityLabel="Back" />
        <Animated.Text
          numberOfLines={1}
          style={[styles.barTitle, textVariants.appBarTitleBack, { color: t.text, opacity: barTitleOpacity }]}
        >
          {name}
        </Animated.Text>
        <IconButton name="edit" onPress={() => setEditing(true)} accessibilityLabel="Edit customer" />
        <IconButton
          name="star"
          variant={starred ? "Bold" : "Linear"}
          color={starred ? t.warning : t.text}
          accessibilityLabel={starred ? "Remove from favourites" : "Add to favourites"}
          onPress={() => {
            const next = toggleFavourite(customer.id)
            toast.show({
              message: next ? "Added to favourites" : "Removed from favourites",
              tone: "success",
            })
          }}
        />
        <IconButton name="share" onPress={() => void share()} accessibilityLabel="Share customer" />
      </View>

      <Animated.ScrollView
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
          useNativeDriver: true,
        })}
        scrollEventThrottle={16}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xxl }]}
        keyboardShouldPersistTaps="handled"
      >
        <Panel>
          <View style={styles.identity}>
            <Avatar name={name} size={96} />
            <Text style={[styles.name, { color: t.text }]}>{name}</Text>
            {!!customer.company && customer.company !== name && (
              <Text style={[styles.company, { color: t.textSecondary }]}>{customer.company}</Text>
            )}
            {!!where && (
              <View style={[styles.place, { backgroundColor: t.surfaceInset }]}>
                <Icon name="address" size={13} color={t.textTertiary} variant="Bulk" />
                <Text style={[styles.placeText, { color: t.textSecondary }]}>{where}</Text>
              </View>
            )}
            <CompanyChip companyId={customer.companyId} style={styles.companyChip} />
          </View>
        </Panel>

        {/* The round action circles. Samsung's are the page's whole point: one
            thumb-length from the name, and nothing between them and it. */}
        <Panel>
          <View style={styles.quickRow}>
            <ActionButton
              icon="call"
              label="Call"
              tone="blue"
              disabled={!hasPhone}
              onPress={() => void callNumber(customer.phone)}
            />
            <ActionButton
              icon="whatsapp"
              label="WhatsApp"
              tone="emerald"
              disabled={!hasPhone}
              onPress={() => void whatsapp(customer.phone)}
            />
            <ActionButton
              icon="mail"
              label="Email"
              tone="amber"
              disabled={!customer.email}
              onPress={() => void sendEmail(customer.email)}
            />
            <ActionButton
              icon="quote"
              label="Quote"
              tone="primary"
              onPress={() => {
                feedback.tap()
                navigation.navigate("QuotationEditor", { prefill: { customer, companyId: customer.companyId } })
              }}
            />
          </View>
        </Panel>

        <Panel>
          <InfoRow
            icon="call"
            label="Mobile"
            value={hasPhone ? prettyPhone(customer.phone) : "Add a number"}
            missing={!hasPhone}
            onPress={hasPhone ? () => void callNumber(customer.phone) : edit}
            onLongPress={hasPhone ? () => void copyValue(customer.phone || "", "Number") : undefined}
            action={hasPhone ? { icon: "whatsapp", onPress: () => void whatsapp(customer.phone) } : undefined}
          />
          <Divider inset={56} />
          <InfoRow
            icon="mail"
            label="Email"
            value={customer.email || "Add an email"}
            missing={!customer.email}
            onPress={customer.email ? () => void sendEmail(customer.email) : edit}
            onLongPress={customer.email ? () => void copyValue(customer.email || "", "Email") : undefined}
          />
          {!!customer.address && (
            <>
              <Divider inset={56} />
              <InfoRow icon="address" label="Address" value={customer.address} />
            </>
          )}
        </Panel>

        <Panel title="Business">
          <InfoRow
            icon="gst"
            label="GSTIN"
            value={customer.gstin || "Add a GSTIN"}
            missing={!customer.gstin}
            onPress={customer.gstin ? undefined : edit}
            onLongPress={customer.gstin ? () => void copyValue(customer.gstin || "", "GSTIN") : undefined}
          />
          <Divider inset={56} />
          <InfoRow
            icon="address"
            label="Place of supply"
            value={customer.stateCode ? stateLabel(customer.stateCode) : "Set the state"}
            missing={!customer.stateCode}
            onPress={customer.stateCode ? undefined : edit}
          />
        </Panel>

        {!!customer.notes && (
          <Panel title="Notes">
            <Text style={[styles.notes, { color: t.textSecondary }]}>{customer.notes}</Text>
          </Panel>
        )}

        <Panel>
          <View style={styles.statRow}>
            <Stat label={open === 1 ? "Open quote" : "Open quotes"} value={String(open)} />
            <Stat label={`Won, ${won.length} of ${theirQuotes.length}`} value={formatCurrency(lifetime, { compact: true })} />
            <Stat label="Last contact" value={lastAt ? relativeTime(lastAt) : "None"} />
          </View>
        </Panel>

        {theirQuotes.length > 0 && (
          <>
            <Panel title={`Quotations · ${theirQuotes.length}`}>
              {shownQuotes.map((q, i) => (
                <View key={q.id}>
                  {i > 0 && <Divider inset={68} />}
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => navigation.navigate("QuotationDetail", { id: q.id })}
                    android_ripple={{ color: t.accentTint }}
                    style={styles.historyRow}
                  >
                    <View style={[styles.historyWell, { backgroundColor: t.iconWell }]}>
                      <Icon name="quote" size={18} color={t.primary} variant="Bulk" />
                    </View>
                    <View style={styles.historyBody}>
                      <Text style={[styles.historyTitle, { color: t.text }]}>{q.number}</Text>
                      <Text style={[styles.historySub, { color: t.textTertiary }]}>
                        {relativeTime(q.issueDate || q.createdAt)}
                      </Text>
                    </View>
                    <View style={styles.historyEnd}>
                      <Text style={[styles.historyAmount, { color: t.text }]}>
                        {formatCurrency(q.totals?.grandTotal || 0)}
                      </Text>
                      <StatusBadge list={QUOTATION_STATUS} id={q.status} small />
                    </View>
                  </Pressable>
                </View>
              ))}
              {theirQuotes.length > RECENT_QUOTES && (
                <>
                  <Divider inset={20} />
                  <Pressable
                    onPress={() => setAllQuotes(!allQuotes)}
                    accessibilityRole="button"
                    android_ripple={{ color: t.accentTint }}
                    style={styles.more}
                  >
                    <Text style={[styles.moreText, { color: t.primary }]}>
                      {allQuotes ? "Show fewer" : `Show all ${theirQuotes.length}`}
                    </Text>
                  </Pressable>
                </>
              )}
            </Panel>
          </>
        )}

        {theirEnquiries.length > 0 && (
          <>
            <Panel title={`Enquiries · ${theirEnquiries.length}`}>
              {theirEnquiries.map((e, i) => (
                <View key={e.id}>
                  {i > 0 && <Divider inset={68} />}
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => navigation.navigate("EnquiryDetail", { id: e.id })}
                    android_ripple={{ color: t.accentTint }}
                    style={styles.historyRow}
                  >
                    <View style={[styles.historyWell, { backgroundColor: t.iconWell }]}>
                      <Icon name="leads" size={18} color={t.primary} variant="Bulk" />
                    </View>
                    <View style={styles.historyBody}>
                      <Text numberOfLines={1} style={[styles.historyTitle, { color: t.text }]}>
                        {e.productInterest || e.source || "Enquiry"}
                      </Text>
                      <Text style={[styles.historySub, { color: t.textTertiary }]}>
                        {relativeTime(e.createdAt)}
                      </Text>
                    </View>
                    <StatusBadge list={ENQUIRY_STATUS} id={e.status} small />
                  </Pressable>
                </View>
              ))}
            </Panel>
          </>
        )}

        {theirCalls.length > 0 && (
          <Panel title={`Calls with Alisha · ${theirCalls.length}`}>
            {theirCalls.map((c, i) => (
              <View key={c.id}>
                {i > 0 && <Divider inset={68} />}
                <Pressable
                  accessibilityRole="button"
                  onPress={() => navigation.navigate("VoiceCallDetail", { id: c.id })}
                  android_ripple={{ color: t.accentTint }}
                  style={styles.historyRow}
                >
                  <View style={[styles.historyWell, { backgroundColor: t.iconWell }]}>
                    <Icon name="call" size={18} color={t.primary} variant="Bulk" />
                  </View>
                  <View style={styles.historyBody}>
                    <Text numberOfLines={1} style={[styles.historyTitle, { color: t.text }]}>
                      {c.productInterest || c.summary || "Voice call"}
                    </Text>
                    <Text style={[styles.historySub, { color: t.textTertiary }]}>
                      {relativeTime(c.endedAt || c.startedAt)}
                    </Text>
                  </View>
                  <StatusBadge list={ENQUIRY_STATUS} id={c.status} small />
                </Pressable>
              </View>
            ))}
          </Panel>
        )}

        {/* Who created this contact and who has edited it since — a changed
            GSTIN or address needs a name against it. */}
        <RecordActivityPanel collection="customers" record={customer} />
      </Animated.ScrollView>
      <CustomerEditSheet visible={editing} customer={customer} onClose={() => setEditing(false)} />
    </View>
  )
}

/**
 * A section of the page: full-bleed on `surface`, no radius and no border, with
 * a 2dp band of `colors.border` beneath it. Capnix's panel language (see
 * ui/Section.tsx) — the SEPARATION is the boundary, so a rounded card floating on
 * a page of the same colour would draw it twice.
 */
function Panel({ title, children }: { title?: string; children: React.ReactNode }) {
  const t = useTheme()
  return (
    <>
      <View style={{ backgroundColor: t.surface }}>
        {!!title && <Text style={[styles.sectionLabel, { color: t.textTertiary }]}>{title}</Text>}
        {children}
      </View>
      <View style={[styles.band, { backgroundColor: t.border }]} />
    </>
  )
}

/**
 * A fact, and what you can do with it. The row itself performs the obvious verb
 * (ring the number, compose to the address); the trailing circle carries the
 * second one, which is how Samsung fits "call" and "message" onto one line.
 */
function InfoRow({
  icon,
  label,
  value,
  onPress,
  onLongPress,
  action,
  missing,
}: {
  icon: IconName
  label: string
  value: string
  /** The value is a prompt to fill the field in, drawn in the brand colour. */
  missing?: boolean
  onPress?: () => void
  onLongPress?: () => void
  action?: { icon: IconName; onPress: () => void }
}) {
  const t = useTheme()
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={320}
      android_ripple={onPress ? { color: t.accentTint } : undefined}
      style={({ pressed }) => [styles.infoRow, { opacity: pressed && onPress ? 0.7 : 1 }]}
    >
      <Icon name={icon} size={20} color={t.textTertiary} variant="Bulk" />
      <View style={styles.infoBody}>
        <Text style={[styles.infoLabel, { color: t.textTertiary }]}>{label}</Text>
        <Text style={[styles.infoValue, { color: missing ? t.primary : t.text }]}>{value}</Text>
      </View>
      {missing && <Icon name="add" size={18} color={t.primary} />}
      {action && (
        <Pressable
          onPress={action.onPress}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={`${label} on WhatsApp`}
          style={({ pressed }) => [
            styles.infoAction,
            { backgroundColor: t.surfaceInset, opacity: pressed ? 0.6 : 1 },
          ]}
        >
          <Icon name={action.icon} size={19} color={t.success} variant="Bulk" />
        </Pressable>
      )}
    </Pressable>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  const t = useTheme()
  return (
    <Card padding={0} squircle squircleRadius={16} style={styles.stat}>
      <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.statValue, { color: t.text }]}>{value}</Text>
      <Text numberOfLines={1} style={[styles.statLabel, { color: t.textTertiary }]}>{label}</Text>
    </Card>
  )
}


const styles = StyleSheet.create({
  notes: { fontSize: 14, lineHeight: 21, fontFamily: font.regular, paddingHorizontal: gutter, paddingBottom: spacing.md },
  root: { flex: 1 },
  centre: { alignItems: "center", justifyContent: "center" },
  // The first panel under this bar is white, so the bar needs the divider
  // hairline to have an edge at all. A bar over a grey plane draws none.
  bar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    borderBottomWidth: border.hairline,
  },
  barTitle: { flex: 1, marginHorizontal: 4 },
  // Full bleed: the page is a stack of panels separated by 2dp bands, so only
  // the panels themselves carry the gutter.
  content: { paddingTop: 0 },
  band: { height: 2 },

  companyChip: { alignSelf: "center", marginTop: spacing.sm },
  identity: {
    alignItems: "center",
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
    paddingHorizontal: gutter,
  },
  name: { marginTop: 14, fontSize: 25, lineHeight: 32, textAlign: "center", fontFamily: font.bold },
  company: { marginTop: 3, fontSize: 15, textAlign: "center", fontFamily: font.regular },
  place: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.pill,
  },
  placeText: { fontSize: 12.5, fontFamily: font.medium },

  quickRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 6,
    paddingVertical: spacing.md,
  },

  sectionLabel: {
    fontSize: 12,
    letterSpacing: 0.4,
    textTransform: "uppercase",
    paddingHorizontal: gutter,
    paddingTop: gutter,
    paddingBottom: spacing.sm,
    fontFamily: font.semibold,
  },

  infoRow: { flexDirection: "row", alignItems: "center", paddingHorizontal: gutter, paddingVertical: 14 },
  infoBody: { flex: 1, marginLeft: 16, minWidth: 0 },
  infoLabel: { fontSize: 12, fontFamily: font.semibold, textTransform: "uppercase", letterSpacing: 0.3 },
  infoValue: { marginTop: 3, fontSize: 16, lineHeight: 21, fontFamily: font.medium },
  infoAction: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: spacing.sm,
  },

  statRow: { flexDirection: "row", gap: 10, paddingHorizontal: gutter, paddingVertical: spacing.md },
  stat: { flex: 1, paddingVertical: 16, paddingHorizontal: 6, alignItems: "center" },
  statValue: { fontSize: 18, fontFamily: font.bold },
  statLabel: { marginTop: 3, fontSize: 11.5, fontFamily: font.regular },
  more: { paddingHorizontal: gutter, paddingVertical: 14, alignItems: "center" },
  moreText: { fontSize: 14, fontFamily: font.semibold },

  historyRow: { flexDirection: "row", alignItems: "center", paddingHorizontal: gutter, paddingVertical: 14 },
  historyWell: {
    width: 38,
    height: 38,
    borderRadius: 12,
    marginRight: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  historyBody: { flex: 1 },
  historyTitle: { fontSize: 14.5, fontFamily: font.semibold },
  historySub: { marginTop: 2, fontSize: 12, fontFamily: font.regular },
  historyEnd: { alignItems: "flex-end", gap: 5, marginLeft: 10 },
  historyAmount: { fontSize: 14, fontFamily: font.bold },
})
