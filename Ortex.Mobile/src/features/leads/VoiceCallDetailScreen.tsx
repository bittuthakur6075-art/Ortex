import React from "react"
import { ScrollView, StyleSheet, Text } from "react-native"
import { SmoothView as View, SmoothPressable as Pressable } from "@/ui/SmoothView"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import { formatDateTime, formatNumber } from "@/domain/format"
import type { LeadDoc } from "@/domain/leads"
import { LOST_REASONS, type Enquiry, type Quotation } from "@/domain/schema"
import { buildQuotationPrefill, parseQuantity, prettyPhone, voiceCallsFrom } from "@/domain/voice"
import { useCollection } from "@/hooks/useCollection"
import { callNumber, copy, email as sendEmail, whatsapp } from "@/lib/contact"
import { feedback } from "@/lib/feedback"
import type { StackScreenProps } from "@/navigation/types"
import { useAuth } from "@/store/AuthContext"
import { useTheme } from "@/store/ThemeContext"
import { gutter, spacing } from "@/theme/tokens"
import { font, textVariants } from "@/theme/typography"
import {
  Button,
  Icon,
  OptionSheet,
  Panel,
  PanelBand,
  RecordActivityPanel,
  RowRule,
  DetailSkeleton,
  useToast,
} from "@/ui"
import MainHeader from "@/ui/MainHeader"
import {
  Advisory,
  Fact,
  FactList,
  FollowUpLine,
  ItemRow,
  QuickAction,
  QuoteRow,
  StatusPill,
} from "@/features/leads/leadUi"
import CallRecordings from "@/features/leads/CallRecordings"
import CallOutcomeSheet from "@/features/leads/CallOutcomeSheet"
import FollowUpTimeline from "@/features/leads/FollowUpTimeline"
import { useAfterContact, writeLeadStatus } from "@/features/leads/leadWrites"

/**
 * One call with Anu, the website's voice assistant.
 *
 * A "call" is not a row: Anu re-saves the lead every time the picture firms up,
 * so one conversation is several `enquiries` rows folded together by
 * `domain/voice.ts`. That fold is the whole reason this page exists — the newest
 * capture is the order as it actually stands, and the earlier ones are the
 * TIMELINE of how it got there, which is where a rep finds the thing the
 * customer said once and Anu dropped from the final summary.
 *
 * Everything Anu could not establish is stated as a gap rather than left blank:
 * no name, no delivery city, an item with no quantity. Each of those is a
 * sentence about what to ask, because the point of the page is the next phone
 * call, not the record.
 */

export default function VoiceCallDetailScreen({ route, navigation }: StackScreenProps<"VoiceCallDetail">) {
  const t = useTheme()
  const insets = useSafeAreaInsets()
  const toast = useToast()
  const { items, loading } = useCollection<Enquiry>("enquiries", { everyCompany: true })
  const { items: quotations } = useCollection<Quotation>("quotations", { everyCompany: true })
  const [saving, setSaving] = React.useState(false)
  const [lostOpen, setLostOpen] = React.useState(false)
  const { profile } = useAuth()
  const outcome = useAfterContact()

  // Refolded from the live collection rather than passed through navigation, so
  // a status write (or a capture arriving while the page is open) is reflected
  // here without a round trip through the list.
  const calls = React.useMemo(() => voiceCallsFrom(items), [items])
  const call = calls.find((c) => c.id === route.params.id)

  const related = React.useMemo(() => {
    if (!call) return []
    const digits = (call.customer.phone || "").replace(/\D/g, "").slice(-10)
    const mail = (call.customer.email || "").trim().toLowerCase()
    return quotations.filter((q) => {
      if (call.rows.some((r) => q.enquiryId === r.id)) return true
      if (mail && (q.customer?.email || "").trim().toLowerCase() === mail) return true
      if (digits && (q.customer?.phone || "").replace(/\D/g, "").slice(-10) === digits) return true
      return false
    })
  }, [quotations, call])

  if (!call && loading) {
    return <DetailSkeleton onBack={() => navigation.goBack()} panels={[4, 3, 3]} />
  }

  if (!call) {
    return (
      <View style={[styles.root, styles.centre, { backgroundColor: t.background, paddingTop: insets.top }]}>
        <Text style={{ color: t.textSecondary, fontFamily: font.medium }}>This call is no longer here.</Text>
        <View style={{ marginTop: 14 }}>
          <Button label="Go back" variant="ghost" onPress={() => navigation.goBack()} />
        </View>
      </View>
    )
  }

  const phone = call.customer.phone

  // A status change writes to EVERY row of the call, so whoever opens any single
  // capture next sees the same truth.
  // Lost asks why first, as the console does.
  const setStatus = async (status: string, lostReason?: string) => {
    if (status === "lost" && !lostReason) return setLostOpen(true)
    setLostOpen(false)
    setSaving(true)
    await writeLeadStatus(call.rows as LeadDoc[], status, toast, lostReason ? { lostReason } : {})
    setSaving(false)
  }

  const createQuotation = () => {
    feedback.tap()
    navigation.navigate("QuotationEditor", {
      prefill: { ...buildQuotationPrefill(call), companyId: call.rows[0]?.companyId },
    })
  }

  // One capture whose summary is already the one under What They Want has
  // nothing to fold, so the panel would only repeat the page.
  const showHeard = call.captures > 1 || call.rows.some((r) => !!r.summary && r.summary !== call.summary)
  const biggest = Math.max(0, ...call.itemsList.map((i) => parseQuantity(i.quantity) || 0))

  return (
    <View style={[styles.root, { backgroundColor: t.background }]}>
      <View style={{ backgroundColor: t.surface, paddingTop: insets.top }}>
        <MainHeader title="Lead Details" onBack={() => navigation.goBack()} />
      </View>

      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xl }]}>
        {/* Identity, then the pipeline — one block carrying the gutter, as on the
            quotation page. */}
        <View style={styles.pageBlock}>
          <Text style={[styles.name, { color: t.text, fontStyle: call.named ? "normal" : "italic" }]}>
            {call.name}
          </Text>
          <View style={styles.metaLine}>
            <Text style={[textVariants.caption, { color: t.textTertiary }]}>
              {formatDateTime(call.endedAt)}
              {call.callTotal > 1 ? ` · call ${call.callIndex} of ${call.callTotal}` : ""}
            </Text>
          </View>

          <FollowUpLine followUpAt={(call.rows[0] as LeadDoc | undefined)?.followUpAt} status={call.status} />
          <View style={styles.stepperWrap}>
            <StatusPill status={call.status} onChange={(s) => void setStatus(s)} disabled={saving} />
          </View>
        </View>

        {/* Everything a rep must know BEFORE the callback, in the order it would
            change what they say. Support outranks every other advisory. */}
        {call.flags.support && (
          <Advisory tone="danger" icon="warning">
            This call mentions a complaint or a cancellation. Handle it as support before any sales follow-up.
            A quotation here will read as tone deaf.
          </Advisory>
        )}
        {!call.named && (
          <Advisory tone="info" icon="customer">
            Alisha never captured a name. Open with the number and the requirement instead, and get the name
            early.
          </Advisory>
        )}
        {call.flags.urgent && (
          <Advisory tone="warning" icon="clock">
            {`They said it is urgent${
              call.timeline ? ` (${call.timeline})` : ""
            }. Ring before you quote. A fast answer is worth more than a polished one here.`}
          </Advisory>
        )}
        {call.flags.hugeQty && (
          <Advisory tone="warning" icon="warning">
            {`The quantity on this call is unusually large${
              biggest ? ` (up to ${formatNumber(biggest)})` : ""
            }. Confirm it before it is used for pricing. Spoken figures like this are often a slip of the tongue.`}
          </Advisory>
        )}
        {call.flags.incomplete && (
          <Advisory tone="warning" icon="warning">
            {call.itemsList.length
              ? "One or more items have no quantity. Confirm them before quoting. A line without a quantity cannot be priced."
              : "Alisha never captured what they want. Start the callback by establishing the item and the quantity."}
          </Advisory>
        )}
        {call.callTotal > 1 && (
          <Advisory tone="success" icon="tick">
            {`This customer has called ${call.callTotal} times. Repeat callers convert far better than first-time ones, so treat this as a warm lead.`}
          </Advisory>
        )}
        {related.length > 0 && (
          <Advisory tone="info" icon="quote">
            {`Already quoted ${related.length} time${
              related.length === 1 ? "" : "s"
            }. Check that before writing another.`}
          </Advisory>
        )}

        {/* The band above the first panel: without it the head block runs
            straight into the actions with nothing to part them, while every
            later section is parted by one. */}
        <PanelBand />
        <Panel>
          <View style={styles.quickRow}>
            <QuickAction
              icon="call"
              label="Call"
              tone="blue"
              disabled={!phone}
              onPress={() => void outcome.reach("call", () => callNumber(phone))}
            />
            <QuickAction
              icon="whatsapp"
              label="WhatsApp"
              tone="emerald"
              disabled={!phone}
              onPress={() => void outcome.reach("whatsapp", () => whatsapp(phone))}
            />
            <QuickAction
              icon="mail"
              label="Email"
              disabled={!call.customer.email}
              onPress={() => void sendEmail(call.customer.email)}
            />
            <QuickAction
              icon="callAdd"
              label="Log follow-up"
              tone="primary"
              onPress={() => outcome.setOpen("call")}
            />
          </View>
        </Panel>

        {/* The order as it stands after the last capture. */}
        <FollowUpTimeline record={call.rows[0] as never} onLog={() => outcome.setOpen("call")} />

        <Panel title="What They Want" padded>
          {call.itemsList.length ? (
            call.itemsList.map((it, i) => (
              <ItemRow
                key={`${it.product}-${i}`}
                product={it.product}
                note={it.notes}
                quantity={
                  /^\d+$/.test(it.quantity || "") ? `${formatNumber(Number(it.quantity))} pcs` : it.quantity
                }
                last={i === call.itemsList.length - 1}
              />
            ))
          ) : (
            <Text style={[textVariants.body, { color: t.textTertiary }]}>
              {call.productInterest || "Nothing specific was captured on this call."}
            </Text>
          )}
          {!!call.summary && (
            <Text selectable style={[textVariants.body, { color: t.textSecondary, marginTop: spacing.md }]}>
              {call.summary}
            </Text>
          )}
          <View style={styles.orderFacts}>
            <FactList>
              <Fact
                icon="address"
                label="Deliver to"
                value={call.customer.address}
                missing="Not captured, ask before quoting freight"
                important
              />
              <Fact icon="clock" label="Timeline" value={call.timeline} />
            </FactList>
          </View>
        </Panel>

        <Panel title="Contact" padded>
          <FactList>
            <Pressable
              accessibilityRole="button"
              onLongPress={phone ? () => void copyValue(phone, "Number") : undefined}
              delayLongPress={320}
              disabled={!phone}
            >
              <Fact icon="call" label="Phone" value={phone ? prettyPhone(phone) : ""} important />
            </Pressable>
            {!!call.customer.email && <Fact icon="mail" label="Email" value={call.customer.email} />}
            {!!call.customer.company && <Fact icon="company" label="Company" value={call.customer.company} />}
          </FactList>
        </Panel>

        {related.length > 0 && (
          <Panel title="Quotations" meta={String(related.length)}>
            <FactList inset={gutter}>
              {related.map((q) => (
                <QuoteRow
                  key={q.id}
                  quote={q}
                  onPress={() => navigation.navigate("QuotationDetail", { id: q.id })}
                />
              ))}
            </FactList>
          </Panel>
        )}

        {/* The fold, made visible. Newest first, because the last capture is how
            the call actually ended. */}
        {showHeard && (
          <Panel
            title="What Alisha Heard"
            meta={call.captures > 1 ? `${call.captures} updates` : undefined}
            padded
          >
            {call.rows.map((r, i) => (
              <View key={r.id}>
                {i > 0 && <RowRule inset={0} />}
                <View style={styles.capture}>
                  <View style={styles.captureHead}>
                    <Text style={[textVariants.small, { color: t.textTertiary }]}>
                      {formatDateTime(r.createdAt)}
                    </Text>
                    {i === 0 && call.rows.length > 1 && (
                      <View style={[styles.finalPill, { backgroundColor: t.primary10 }]}>
                        <Text style={[textVariants.captionStrong, { color: t.primary }]}>Final</Text>
                      </View>
                    )}
                  </View>
                  {/* What this capture held, so a product added or dropped between
                      captures is visible rather than implied. */}
                  {r.itemsList.length > 0 && (
                    <Text style={[textVariants.bodyStrong, { color: t.text, lineHeight: 20 }]}>
                      {r.itemsList
                        .map((it) => [it.quantity, it.product].filter(Boolean).join(" x "))
                        .join(" · ")}
                    </Text>
                  )}
                  {!!r.summary && (
                    <Text style={[textVariants.small, { color: t.textSecondary, lineHeight: 18 }]}>
                      {r.summary}
                    </Text>
                  )}
                  {!!r.timeline && (
                    <Text style={[textVariants.small, { color: t.textTertiary }]}>
                      Timeline: {r.timeline}
                    </Text>
                  )}
                </View>
              </View>
            ))}
          </Panel>
        )}

        {/* The tape, under the paraphrase. What Anu wrote down is above; this is
            what the customer actually said. */}
        <CallRecordings call={call} />

        <Panel title="Call Details" padded>
          <FactList>
            <Fact icon="clock" label="Call started" value={formatDateTime(call.startedAt)} />
            {call.endedAt !== call.startedAt && (
              <Fact icon="clock" label="Last update" value={formatDateTime(call.endedAt)} />
            )}
            {!!call.reference && <Fact icon="copy" label="Reference" value={call.reference} />}
          </FactList>
        </Panel>

        {/* A folded call is several enquiry rows sharing a phone number, and
            this is the newest capture. A status change writes to every folded
            row, so this row's history speaks for the whole call. */}
        <RecordActivityPanel collection="enquiries" record={call} />

        {/* Last, and not sticky: the page reads head, reach out, detail, then quote. */}
        <View style={styles.cta}>
          {call.flags.support ? (
            <View style={styles.supportCta}>
              <Icon name="warning" size={18} color={t.dangerText} variant="Bulk" />
              <Text style={[textVariants.small, { color: t.dangerText, flex: 1 }]}>
                Support first. Call them back before quoting.
              </Text>
            </View>
          ) : (
            <Button label="Create quotation" icon="quote" onPress={createQuotation} fullWidth />
          )}
        </View>
      </ScrollView>

      <CallOutcomeSheet
        channel={outcome.open}
        rows={call.rows as LeadDoc[]}
        me={profile?.name || ""}
        onClose={() => outcome.setOpen(null)}
      />
      <OptionSheet
        visible={lostOpen}
        title="Why was this lead lost?"
        options={LOST_REASONS}
        onClose={() => setLostOpen(false)}
        onPick={(reason) => void setStatus("lost", reason)}
      />
    </View>
  )

  async function copyValue(value: string, what: string) {
    await copy(value)
    toast.show({ message: `${what} copied`, tone: "success" })
  }
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  centre: { alignItems: "center", justifyContent: "center" },

  // Full bleed: the page is a stack of panels, each drawing its own 2dp band
  // (ui/Panel.tsx). Loose content between them carries the gutter itself.
  content: { paddingTop: 0 },
  // The head block and the advisories are loose content on a full-bleed page,
  // so each carries the gutter itself.
  // The head block carries the gutter; the pieces inside it do not repeat it.
  pageBlock: { paddingHorizontal: gutter, paddingVertical: gutter },
  name: { fontSize: 24, lineHeight: 30, fontFamily: font.semibold },
  metaLine: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: 8,
    rowGap: 6,
    marginTop: 8,
  },
  stepperWrap: { marginTop: gutter },

  // The contact card's own row metrics: 6dp between four 76dp pills, centred.
  quickRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: gutter,
    paddingTop: gutter,
    paddingBottom: gutter,
  },
  orderFacts: { marginTop: 4 },
  cta: { paddingHorizontal: gutter, paddingTop: gutter },
  supportCta: { flexDirection: "row", alignItems: "center", gap: 10 },

  capture: { paddingVertical: 12, gap: 4 },
  captureHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  finalPill: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999 },

  quoteRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: gutter,
    paddingVertical: 14,
  },
})
