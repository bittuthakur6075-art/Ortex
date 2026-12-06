import React from "react"
import { StyleSheet, Text } from "react-native"
import { SmoothView as View, SmoothPressable as Pressable } from "@/ui/SmoothView"

import { formatCurrency, formatDateTime } from "@/domain/format"
import { dayMonth } from "@/domain/leads"
import { followUpDue } from "@/domain/lists"
import { ENQUIRY_STATUS, QUOTATION_STATUS, type Quotation } from "@/domain/schema"
import { feedback } from "@/lib/feedback"
import { useTheme } from "@/store/ThemeContext"
import { gutter, radius, spacing } from "@/theme/tokens"
import { font, textVariants } from "@/theme/typography"
import { Icon, OptionSheet, RowRule, StatusBadge } from "@/ui"
import ActionButton, { type ActionTone } from "@/ui/ActionButton"
import { SquircleBackground } from "@/ui/Squircle"
import type { IconName } from "@/ui/Icon"

/**
 * The parts an enquiry page and a voice-call page both need.
 *
 * Both screens answer the same three questions in the same order — is there
 * anything I should know before I ring, what did they ask for, and where is this
 * in the pipeline — so the pieces that answer them are shared rather than
 * written twice with drifting spacing.
 */

export type AdvisoryTone = "danger" | "warning" | "info" | "success"

/**
 * A sentence the person has to read before acting. Deliberately prose, not a
 * badge: "Support" on a chip tells you a rule fired, while "handle this as
 * support before any sales follow-up" tells you what to do about it, which is
 * the difference between a flag and advice.
 */
export function Advisory({
  tone,
  icon,
  children,
  flush,
}: {
  tone: AdvisoryTone
  icon: IconName
  children: string
  /** Inside a padded panel, which already carries the gutter. */
  flush?: boolean
}) {
  const t = useTheme()
  const fills: Record<AdvisoryTone, string> = {
    danger: t.dangerBg,
    warning: t.warningBg,
    info: t.iconWell,
    success: t.successBg,
  }
  // The READABLE step of each hue, not the saturated one: an advisory is a
  // sentence to be read on a tinted well, and #DFA000 on #FFF8E6 is 2.16:1.
  const inks: Record<AdvisoryTone, string> = {
    danger: t.dangerText,
    warning: t.warningText,
    info: t.primary,
    success: t.successText,
  }
  return (
    <View style={[styles.advisory, flush && styles.advisoryFlush]}>
      <SquircleBackground fill={fills[tone]} radius={radius.card} />
      <Icon name={icon} size={18} color={inks[tone]} variant="Bulk" />
      <Text style={[textVariants.small, styles.advisoryText, { color: inks[tone] }]}>{children}</Text>
    </View>
  )
}

/**
 * Where this lead is in the pipeline, as ONE dropdown pill in the status's own
 * colour with a chevron: new, contacted, qualified, quoted, won or lost. Tapping
 * it opens the list and the pick writes straight back, so moving a lead along is
 * two taps rather than a form. Ported from the console's EnquiryStatusStepper.
 */
export function StatusPill({
  status,
  onChange,
  disabled,
}: {
  status: string
  onChange: (id: string) => void
  disabled?: boolean
}) {
  const t = useTheme()
  const [open, setOpen] = React.useState(false)
  const current = ENQUIRY_STATUS.find((x) => x.id === status) ?? ENQUIRY_STATUS[0]
  const { fg, bg } = t.tones[current.tone]
  return (
    <>
      <Pressable
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={`Status: ${current.label}. Change status`}
        hitSlop={{ top: 6, bottom: 6 }}
        onPress={() => {
          feedback.tap()
          setOpen(true)
        }}
        style={({ pressed }) => [
          styles.statusPill,
          { backgroundColor: bg, opacity: pressed || disabled ? 0.7 : 1 },
        ]}
      >
        <Text style={[styles.statusLabel, { color: fg }]}>{current.label}</Text>
        <Icon name="down" size={16} color={fg} />
      </Pressable>
      <OptionSheet
        visible={open}
        title="Move this lead to"
        options={ENQUIRY_STATUS.map((x) => x.label)}
        value={current.label}
        onClose={() => setOpen(false)}
        onPick={(label) => {
          setOpen(false)
          const next = ENQUIRY_STATUS.find((x) => x.label === label)
          if (next && next.id !== status) onChange(next.id)
        }}
      />
    </>
  )
}

/**
 * The action pills, IDENTICAL to the contact card's (CustomerDetailScreen): a
 * 76×54 filled lozenge with a white Bold glyph and its verb beneath in the
 * primary ink. Same geometry, same tone vocabulary, same label weight — a rep
 * moves between an enquiry and the customer behind it constantly, and "Call"
 * should not be a different object on the two pages.
 */
export function QuickAction(props: {
  icon: IconName
  label: string
  onPress: () => void
  disabled?: boolean
  /** A console status tone, or the brand. */
  tone?: ActionTone
}) {
  // The shared record-page action (ui/ActionButton): same pill, and the
  // SATURATED fill. This used to fill with a tone's `fg`, the darkened text
  // step, which made Call and WhatsApp muddy here and on the user page.
  return <ActionButton {...props} />
}

/**
 * When the next call is due: the one fact a salesperson needs under a lead's
 * name that the list shows but the page did not. Nothing for a closed lead.
 */
export function FollowUpLine({ followUpAt, status }: { followUpAt?: string | null; status: string }) {
  const t = useTheme()
  if (status === "won" || status === "lost") return null
  const due = followUpDue({ followUpAt })
  const text =
    due === null
      ? "No follow-up set"
      : due
      ? `Follow-up overdue, ${dayMonth(followUpAt!)}`
      : `Follow-up ${dayMonth(followUpAt!)}`
  const ink = due ? t.warningText : t.textTertiary
  return (
    <View style={styles.followUp}>
      <Icon name="clock" size={16} color={ink} variant="Bold" />
      <Text style={[textVariants.smallStrong, { color: ink }]}>{text}</Text>
    </View>
  )
}

/**
 * A list of facts or rows with a 1px rule between them, inset to the text
 * (Uber Eats' detail rows). Falsy children are skipped, so callers keep their
 * conditionals.
 */
export function FactList({
  children,
  inset = 36,
  endInset = 0,
}: {
  children: React.ReactNode
  inset?: number
  /** Right margin of the rules, for a list whose rows carry their own gutter. */
  endInset?: number
}) {
  const rows = React.Children.toArray(children)
  return (
    <>
      {rows.map((row, i) => (
        <React.Fragment key={i}>
          {i > 0 && <RowRule inset={inset} endInset={endInset} />}
          {row}
        </React.Fragment>
      ))}
    </>
  )
}

/** A quotation already raised for this person: number and age, amount and status. */
export function QuoteRow({ quote, onPress }: { quote: Quotation; onPress: () => void }) {
  const t = useTheme()
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.quoteRow, { opacity: pressed ? 0.6 : 1 }]}
    >
      <View style={styles.quoteBody}>
        <Text style={[textVariants.listTitle, { color: t.text }]}>{quote.number}</Text>
        <Text style={[textVariants.small, { color: t.textTertiary }]}>{formatDateTime(quote.createdAt)}</Text>
      </View>
      <View style={styles.quoteEnd}>
        <Text style={[textVariants.listTitle, { color: t.text }]}>
          {formatCurrency(quote.totals?.grandTotal || 0)}
        </Text>
        <StatusBadge list={QUOTATION_STATUS} id={quote.status} small />
      </View>
    </Pressable>
  )
}

/** An uppercase heading over a group. */
export function GroupLabel({ children }: { children: string }) {
  const t = useTheme()
  return (
    <Text style={[textVariants.sectionLabel, styles.groupLabel, { color: t.textTertiary }]}>
      {children.toUpperCase()}
    </Text>
  )
}

/**
 * One fact. An absent value is drawn as the ASK — "Not captured" in the warning
 * ink where it matters (a delivery city you cannot quote freight without),
 * muted where it does not.
 */
export function Fact({
  icon,
  label,
  value,
  missing = "Not captured",
  important,
}: {
  icon?: IconName
  label: string
  value?: string
  missing?: string
  important?: boolean
}) {
  const t = useTheme()
  const has = Boolean(value && value.trim())
  const ink = has ? t.text : important ? t.warningText : t.textTertiary
  return (
    <View style={styles.fact}>
      {!!icon && <Icon name={icon} size={20} color={t.text} variant="Linear" />}
      <View style={styles.factBody}>
        <Text selectable={has} style={[styles.factValue, { color: ink }]}>
          {has ? value : missing}
        </Text>
        <Text style={[textVariants.small, { color: t.textTertiary }]}>{label}</Text>
      </View>
    </View>
  )
}

/**
 * What they asked for. Quantity leads each row because it is the number that
 * decides whether this is a sample or an order, and an item with no quantity is
 * called out rather than left blank — a line without one cannot be priced.
 */
export function ItemRow({
  product,
  quantity,
  note,
  last,
}: {
  product: string
  quantity?: string
  note?: string
  last?: boolean
}) {
  const t = useTheme()
  return (
    <View
      style={[
        styles.item,
        !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.divider },
      ]}
    >
      <View style={styles.itemBody}>
        <Text style={[textVariants.bodyStrong, { color: t.text, lineHeight: 20 }]}>{product}</Text>
        {!!note && (
          <Text style={[textVariants.small, { color: t.textTertiary, lineHeight: 18, marginTop: 4 }]}>
            {note}
          </Text>
        )}
      </View>
      <Text
        style={[
          textVariants.amount,
          { color: quantity ? t.text : t.warningText, fontFamily: quantity ? font.bold : font.medium },
        ]}
      >
        {quantity || "No qty"}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  advisory: {
    flexDirection: "row",
    gap: 10,
    padding: 12,
    // Loose content between panels carries the page gutter itself.
    marginHorizontal: gutter,
    marginBottom: spacing.sm,
  },
  advisoryFlush: { marginHorizontal: 0 },
  advisoryText: { flex: 1 },
  quoteRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    paddingHorizontal: gutter,
    paddingVertical: 14,
  },
  quoteBody: { flex: 1, minWidth: 0 },
  quoteEnd: { alignItems: "flex-end", gap: 4 },
  followUp: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 8 },

  statusPill: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 36,
    paddingLeft: 14,
    paddingRight: 10,
    borderRadius: radius.pill,
  },
  statusLabel: { fontFamily: font.semibold, fontSize: 14, lineHeight: 20 },

  groupLabel: { marginBottom: spacing.sm, marginLeft: spacing.xs },

  fact: { flexDirection: "row", alignItems: "center", gap: 16, paddingVertical: 12 },
  factValue: { fontFamily: font.medium, fontSize: 15, lineHeight: 22 },
  factBody: { flex: 1, minWidth: 0 },

  item: { flexDirection: "row", alignItems: "flex-start", gap: 12, paddingVertical: 12 },
  itemBody: { flex: 1, minWidth: 0 },
})
