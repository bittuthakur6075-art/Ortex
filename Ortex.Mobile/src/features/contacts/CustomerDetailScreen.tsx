import React from "react"
import { ScrollView, Share, StyleSheet, Text } from "react-native"
import { SmoothView as View, SmoothPressable as Pressable } from "@/ui/SmoothView"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import { formatCurrency, relativeTime } from "@/domain/format"
import { stateLabel } from "@/domain/gstStates"
import { sameCustomer } from "@/domain/quotations"
import { ENQUIRY_STATUS, QUOTATION_STATUS, sourceLabel, type Enquiry, type Quotation } from "@/domain/schema"
import { VOICE_SOURCE, voiceCallsFrom } from "@/domain/voice"
import type { CustomerRow } from "@/features/contacts/directory"
import CustomerEditSheet from "@/features/contacts/CustomerEditSheet"
import { useCollection } from "@/hooks/useCollection"
import { callNumber, copy, email as sendEmail, prettyPhone, whatsapp } from "@/lib/contact"
import { toggleFavourite, useFavourites } from "@/lib/favourites"
import { feedback } from "@/lib/feedback"
import type { StackScreenProps } from "@/navigation/types"
import { useTheme } from "@/store/ThemeContext"
import { gutter, spacing } from "@/theme/tokens"
import { fontFamily, textVariants } from "@/theme/typography"
import {
  Button,
  Icon,
  IconButton,
  Panel,
  RecordActivityPanel,
  RowRule,
  DetailSkeleton,
  StatusBadge,
  useToast,
} from "@/ui"
import { FactList } from "@/features/leads/leadUi"
import { StatRow } from "@/features/home/homeCards"
import MainHeader from "@/ui/MainHeader"
import ActionButton from "@/ui/ActionButton"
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
/** Quotations shown before "Show all": the latest few are what a call is about. */
const RECENT_QUOTES = 5

const digits = (v?: string) => String(v || "").replace(/\D/g, "")
const when = (d: { issueDate?: string; createdAt?: string }) =>
  Date.parse(d.issueDate || d.createdAt || "") || 0

export default function CustomerDetailScreen({ route, navigation }: StackScreenProps<"CustomerDetail">) {
  const t = useTheme()
  const insets = useSafeAreaInsets()
  const toast = useToast()
  const favourites = useFavourites()
  const { items: customers, loading } = useCollection<CustomerRow>("customers", { everyCompany: true })
  const { items: quotations } = useCollection<Quotation>("quotations", { everyCompany: true })
  const { items: enquiries } = useCollection<Enquiry>("enquiries", { everyCompany: true })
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
    () =>
      customer
        ? quotations
            .filter((q) => ofCompany(q) && sameCustomer(customer, q.customer))
            .sort((a, b) => when(b) - when(a))
        : [],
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
    () =>
      customer
        ? voiceCallsFrom(enquiries.filter(ofCompany)).filter((c) => sameCustomer(customer, c.customer))
        : [],
    [enquiries, customer, ofCompany],
  )

  if (!customer && loading) {
    return <DetailSkeleton onBack={() => navigation.goBack()} panels={[3, 3, 2]} />
  }

  if (!customer) {
    return (
      <View style={[styles.root, styles.centre, { backgroundColor: t.background, paddingTop: insets.top }]}>
        <Text style={{ color: t.textSecondary, fontFamily: fontFamily.medium }}>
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
  const openQuotes = theirQuotes.filter((q) => q.status === "draft" || q.status === "sent")
  const pipeline = openQuotes.reduce((sum, q) => sum + (q.totals?.grandTotal || 0), 0)
  const lastAt = Math.max(
    0,
    ...theirQuotes.map(when),
    ...theirEnquiries.map(when),
    ...theirCalls.map((c) => Date.parse(c.endedAt || c.startedAt || "") || 0),
  )
  const shownQuotes = allQuotes ? theirQuotes : theirQuotes.slice(0, RECENT_QUOTES)
  const where = [customer.city?.trim(), customer.stateCode ? stateLabel(customer.stateCode) : ""]
    .filter(Boolean)
    .join(", ")
  const edit = () => setEditing(true)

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

  const history = (
    key: string,
    i: number,
    icon: IconName,
    title: string,
    sub: string,
    onPress: () => void,
    end: React.ReactNode,
  ) => (
    <View key={key}>
      {i > 0 && <RowRule />}
      <Pressable
        accessibilityRole="button"
        onPress={onPress}
        style={({ pressed }) => [styles.historyRow, { opacity: pressed ? 0.6 : 1 }]}
      >
        <View style={[styles.well, { backgroundColor: t.primary10 }]}>
          <Icon name={icon} size={20} color={t.primary} variant="Bold" />
        </View>
        <View style={styles.flex}>
          <Text numberOfLines={1} style={[textVariants.listTitle, { color: t.text }]}>
            {title}
          </Text>
          <Text style={[textVariants.small, { color: t.textTertiary }]}>{sub}</Text>
        </View>
        {end}
      </Pressable>
    </View>
  )

  return (
    <View style={[styles.root, { backgroundColor: t.background }]}>
      <View style={{ backgroundColor: t.surface, paddingTop: insets.top }}>
        <MainHeader
          title="Customer"
          onBack={() => navigation.goBack()}
          right={
            <>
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
            </>
          }
        />
      </View>

      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xxl }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.identity}>
          <Text style={[styles.name, { color: t.text }]}>{name}</Text>
          {!!customer.company && customer.company !== name && (
            <Text style={[textVariants.body, { color: t.textSecondary }]}>{customer.company}</Text>
          )}
          {!!where && <Text style={[textVariants.small, { color: t.textTertiary }]}>{where}</Text>}
        </View>
        <PanelBandLocal />

        <Panel>
          <View style={styles.quickRow}>
            <ActionButton
              icon="call"
              label="Call"
              disabled={!hasPhone}
              onPress={() => void callNumber(customer.phone)}
            />
            <ActionButton
              icon="whatsapp"
              label="WhatsApp"
              disabled={!hasPhone}
              onPress={() => void whatsapp(customer.phone)}
            />
            <ActionButton
              icon="mail"
              label="Email"
              disabled={!customer.email}
              onPress={() => void sendEmail(customer.email)}
            />
            <ActionButton
              icon="quote"
              label="Quote"
              onPress={() => {
                feedback.tap()
                navigation.navigate("QuotationEditor", {
                  prefill: { customer, companyId: customer.companyId },
                })
              }}
            />
          </View>
        </Panel>

        <Panel title="Overview">
          <StatRow
            items={[
              {
                label: "Lifetime Value",
                value: lifetime ? formatCurrency(lifetime, { compact: true }) : "-",
              },
              {
                label: openQuotes.length === 1 ? "Open Quote" : "Open Quotes",
                value: openQuotes.length ? formatCurrency(pipeline, { compact: true }) : "-",
              },
              { label: "Last Contact", value: lastAt ? relativeTime(lastAt) : "-" },
            ]}
          />
        </Panel>

        <Panel title="Contact">
          <FactList inset={gutter + 36} endInset={gutter}>
            <InfoRow
              icon="call"
              label="Mobile"
              value={hasPhone ? prettyPhone(customer.phone) : "Add a number"}
              missing={!hasPhone}
              onPress={hasPhone ? () => void callNumber(customer.phone) : edit}
              onLongPress={hasPhone ? () => void copyValue(customer.phone || "", "Number") : undefined}
              action={
                hasPhone ? { icon: "whatsapp", onPress: () => void whatsapp(customer.phone) } : undefined
              }
            />
            <InfoRow
              icon="mail"
              label="Email"
              value={customer.email || "Add an email"}
              missing={!customer.email}
              onPress={customer.email ? () => void sendEmail(customer.email) : edit}
              onLongPress={customer.email ? () => void copyValue(customer.email || "", "Email") : undefined}
            />
            {!!customer.address && <InfoRow icon="address" label="Address" value={customer.address} />}
          </FactList>
        </Panel>

        <Panel title="Business">
          <FactList inset={gutter + 36} endInset={gutter}>
            <InfoRow
              icon="gst"
              label="GSTIN"
              value={customer.gstin || "Add a GSTIN"}
              missing={!customer.gstin}
              onPress={customer.gstin ? undefined : edit}
              onLongPress={customer.gstin ? () => void copyValue(customer.gstin || "", "GSTIN") : undefined}
            />
            <InfoRow
              icon="address"
              label="Place of Supply"
              value={customer.stateCode ? stateLabel(customer.stateCode) : "Set the state"}
              missing={!customer.stateCode}
              onPress={customer.stateCode ? undefined : edit}
            />
          </FactList>
        </Panel>

        {!!customer.notes && (
          <Panel title="Notes">
            <Text style={[textVariants.body, styles.notes, { color: t.textSecondary }]}>
              {customer.notes}
            </Text>
          </Panel>
        )}

        {theirQuotes.length > 0 && (
          <Panel title="Quotations" meta={String(theirQuotes.length)}>
            {shownQuotes.map((q, i) =>
              history(
                q.id,
                i,
                "quote",
                q.number,
                relativeTime(q.issueDate || q.createdAt),
                () => navigation.navigate("QuotationDetail", { id: q.id }),
                <View style={styles.historyEnd}>
                  <Text style={[textVariants.listTitle, { color: t.text }]}>
                    {formatCurrency(q.totals?.grandTotal || 0)}
                  </Text>
                  <StatusBadge list={QUOTATION_STATUS} id={q.status} small />
                </View>,
              ),
            )}
            {theirQuotes.length > RECENT_QUOTES && (
              <>
                <RowRule inset={gutter} />
                <Pressable
                  onPress={() => setAllQuotes(!allQuotes)}
                  accessibilityRole="button"
                  style={styles.more}
                >
                  <Text style={[textVariants.smallStrong, { color: t.primary }]}>
                    {allQuotes ? "Show fewer" : `Show all ${theirQuotes.length}`}
                  </Text>
                </Pressable>
              </>
            )}
          </Panel>
        )}

        {theirEnquiries.length > 0 && (
          <Panel title="Enquiries" meta={String(theirEnquiries.length)}>
            {theirEnquiries.map((e, i) =>
              history(
                e.id,
                i,
                "leads",
                e.productInterest || sourceLabel(e.source) || "Enquiry",
                relativeTime(e.createdAt),
                () => navigation.navigate("EnquiryDetail", { id: e.id }),
                <StatusBadge list={ENQUIRY_STATUS} id={e.status} small />,
              ),
            )}
          </Panel>
        )}

        {theirCalls.length > 0 && (
          <Panel title="Calls With Alisha" meta={String(theirCalls.length)}>
            {theirCalls.map((c, i) =>
              history(
                c.id,
                i,
                "call",
                c.productInterest || c.summary || "Voice call",
                relativeTime(c.endedAt || c.startedAt),
                () => navigation.navigate("VoiceCallDetail", { id: c.id }),
                <StatusBadge list={ENQUIRY_STATUS} id={c.status} small />,
              ),
            )}
          </Panel>
        )}

        {/* Who created this contact and who has edited it since: a changed
            GSTIN or address needs a name against it. */}
        <RecordActivityPanel collection="customers" record={customer} />
      </ScrollView>

      <CustomerEditSheet visible={editing} customer={customer} onClose={() => setEditing(false)} />
    </View>
  )
}

function PanelBandLocal() {
  const t = useTheme()
  return <View style={{ height: 3, backgroundColor: t.surfaceInset }} />
}

/**
 * A fact, and what you can do with it. The row itself performs the obvious verb
 * (ring the number, compose to the address); the trailing circle carries the
 * second one. Label over value, no glyph, the same rhythm as the lead page.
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
      style={({ pressed }) => [styles.infoRow, { opacity: pressed && onPress ? 0.6 : 1 }]}
    >
      <Icon name={icon} size={20} color={t.text} variant="Linear" />
      <View style={styles.flex}>
        <Text style={[styles.infoValue, { color: missing ? t.primary : t.text }]}>{value}</Text>
        <Text style={[textVariants.small, { color: t.textTertiary }]}>{label}</Text>
      </View>
      {action && (
        <Pressable
          onPress={action.onPress}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={`${label} on WhatsApp`}
          style={({ pressed }) => [
            styles.infoAction,
            { backgroundColor: t.primary10, opacity: pressed ? 0.6 : 1 },
          ]}
        >
          <Icon name={action.icon} size={20} color={t.primary} variant="Bold" />
        </Pressable>
      )}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  centre: { alignItems: "center", justifyContent: "center" },
  flex: { flex: 1, minWidth: 0 },
  // Every section pads 16 on all sides; the head block is one more.
  identity: { paddingHorizontal: gutter, paddingVertical: gutter, gap: 2 },
  name: { fontFamily: fontFamily.semibold, fontSize: 24, lineHeight: 30 },
  quickRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: gutter,
    paddingVertical: gutter,
  },
  notes: { paddingHorizontal: gutter, paddingBottom: gutter },
  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    paddingHorizontal: gutter,
    paddingVertical: 12,
  },
  infoValue: { fontFamily: fontFamily.medium, fontSize: 15, lineHeight: 22 },
  infoAction: { width: 40, height: 40, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  more: { paddingHorizontal: gutter, paddingVertical: 14, alignItems: "center" },
  historyRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    paddingHorizontal: gutter,
    paddingVertical: 14,
  },
  well: { width: 40, height: 40, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  historyEnd: { alignItems: "flex-end", gap: 4 },
})
