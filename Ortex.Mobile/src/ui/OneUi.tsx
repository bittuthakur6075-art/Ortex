import React from "react"
import { titleCase } from "@/lib/titleCase"
import { StyleSheet, Text, type StyleProp, type TextStyle, type ViewStyle } from "react-native"
import { SmoothView as View, SmoothPressable as Pressable } from "@/ui/SmoothView"

import { feedback } from "@/lib/feedback"
import { useTheme } from "@/store/ThemeContext"
import { fontFamily } from "@/theme/typography"
import Icon, { type IconName } from "@/ui/Icon"

/**
 * The One UI card vocabulary of the Figma redesign ("Mobile Home v3 · by role",
 * V2/V3 boards, Chat, Attendance and Profile screens), measured off the frames:
 *
 *   · the page is the grey canvas (AppScreen `inset`), and content sits in white
 *     cards 12 from the screen edge, radius 20, 12 apart;
 *   · a section is named by an UPPERCASE grey label ABOVE its card, 28 in;
 *   · a row is 13 top and bottom, 16 in, a 38 round tinted well with its Bulk
 *     glyph, 14 to a 16 title over a 13.5 subtitle; rows part on a 1px rule
 *     indented to the text (16 + 38 + 14 = 68).
 *
 * Flat, as every surface in the app: no shadow (owner's rule).
 *
 * UBER LAYOUT, which replaces the grey canvas and floating cards described above:
 * the page is white; a card is a full-bleed white section closed by an 8dp
 * light-grey band; a section is named by a 20 semibold heading in the text colour;
 * a row is 16 in, a 40 round grey well, 16 to a 16 title over a 14 subtitle. A
 * `tone` card is the one inset tile (radius 12), for a nudge or a warning.
 */

export const ONE_UI = { inset: 16, radius: 12, gap: 12, rowX: 16, well: 40 } as const

export type OneTone = "primary" | "success" | "warning" | "danger" | "neutral" | "violet"

export function useOneTone() {
  const t = useTheme()
  return (tone: OneTone): { bg: string; fg: string; solid: string } =>
    ({
      primary: { bg: t.primary10, fg: t.primary, solid: t.primary },
      success: { bg: t.successBg, fg: t.successText, solid: t.success },
      warning: { bg: t.warningBg, fg: t.warningText, solid: t.warning },
      danger: { bg: t.dangerBg, fg: t.dangerText, solid: t.danger },
      neutral: { bg: t.surfaceInset, fg: t.textTertiary, solid: t.textFaint },
      violet: { bg: t.tones.violet.bg, fg: t.tones.violet.fg, solid: t.tones.violet.fg },
    }[tone])
}

/** A full-bleed white section closed by the 3dp grey band; a `tone` card is an inset tinted tile. */
export function Card({
  children,
  style,
  tone,
  padded,
}: {
  children: React.ReactNode
  style?: StyleProp<ViewStyle>
  /** A tinted card (the phone-number nudge, a settings warning). */
  tone?: OneTone
  /** 16 around the content, for a card that is not a list of rows. */
  padded?: boolean
}) {
  const t = useTheme()
  const tint = useOneTone()
  return (
    <View
      style={[
        tone
          ? [styles.tile, { backgroundColor: tint(tone).bg }]
          : [styles.card, { backgroundColor: t.surfaceRaised, borderBottomColor: t.surfaceInset }],
        padded && styles.padded,
        style,
      ]}
    >
      {children}
    </View>
  )
}

/** The 20 semibold heading above a card, with an optional link on the right. */
export function SubHeader({
  title,
  action,
  onAction,
  right,
  flush,
  titleStyle,
  note,
}: {
  title: string
  /** A muted aside after the title, printed as written: "(30 days)". */
  note?: string
  action?: string
  onAction?: () => void
  /** A count or tag on the right ("• 3"). */
  right?: React.ReactNode
  /** On an edge-to-edge page: the label sits on the 20 page gutter, not over a card. */
  flush?: boolean
  /** Overrides the title type on a page that sets its own (Attendance: 14 / 500). */
  titleStyle?: StyleProp<TextStyle>
}) {
  const t = useTheme()
  return (
    <View style={[styles.sub, flush && styles.subFlush]}>
      <Text accessibilityRole="header" style={[styles.subText, { color: t.text }, titleStyle]}>
        {titleCase(title)}
        {note ? <Text style={[styles.subNote, { color: t.textTertiary }]}> {note}</Text> : null}
      </Text>
      {action && onAction ? (
        <Pressable
          onPress={() => {
            feedback.tap()
            onAction()
          }}
          accessibilityRole="button"
          accessibilityLabel={`${action}, ${title}`}
          // An 18dp line of text: the slop makes it a 48dp touch.
          hitSlop={{ top: 15, bottom: 15, left: 12, right: 12 }}
          style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
        >
          <Text style={[styles.subAction, { color: t.primary }]}>{action}</Text>
        </Pressable>
      ) : null}
      {right}
    </View>
  )
}

/** A 40 round well with its Bulk glyph: grey for the brand tone (Uber's icon well), tinted for status tones. */
export function Well({
  icon,
  tone = "primary",
  size = ONE_UI.well,
}: {
  icon: IconName
  tone?: OneTone
  size?: number
}) {
  const t = useTheme()
  const tint = useOneTone()(tone)
  // One look everywhere, as on Home's shortcuts: primary 10% well, bold primary
  // glyph. Only warning and danger keep their own tint, because they mean something.
  const alert = tone === "warning" || tone === "danger"
  const bg = alert ? tint.bg : t.primary10
  // A glyph takes the bare tone, not the darker *Text one (theme.ts: text on a
  // tinted well uses *Text, a glyph uses the bare name): the amber reads as amber,
  // not the muddy brown it is as words.
  const fg = alert ? tint.solid : t.primary
  return (
    <View style={[styles.well, { width: size, height: size, borderRadius: size / 2, backgroundColor: bg }]}>
      <Icon name={icon} size={Math.round(size / 2)} color={fg} variant="Bold" />
    </View>
  )
}

/** A small rounded tag: "On", "New", "Pending". */
export function Tag({
  label,
  tone = "neutral",
  dot,
  icon,
  pill,
}: {
  label: string
  tone?: OneTone
  dot?: boolean
  /** A status pill: 12 uppercase words, fully rounded. */
  pill?: boolean
  /** A small Iconsax glyph before the words (a rise or fall arrow). */
  icon?: IconName
}) {
  const tint = useOneTone()(tone)
  return (
    <View style={[styles.tag, pill && styles.tagPill, { backgroundColor: tint.bg }]}>
      {dot ? <View style={[styles.tagDot, { backgroundColor: tint.solid }]} /> : null}
      {icon ? <Icon name={icon} size={12} color={tint.fg} /> : null}
      <Text
        maxFontSizeMultiplier={1.3}
        style={[styles.tagText, pill && styles.tagTextPill, { color: tint.fg }]}
      >
        {pill ? label.toUpperCase() : label}
      </Text>
    </View>
  )
}

/** One row of a card. */
export function CardRow({
  icon,
  tone = "primary",
  leading,
  title,
  meta,
  subtitle,
  subtitleTone,
  trailing,
  chevron,
  danger,
  onPress,
  accessibilityLabel,
}: {
  icon?: IconName
  tone?: OneTone
  /** In place of the well: an avatar, Anu's face. */
  leading?: React.ReactNode
  title: string
  /** What the row is about, between the title and the subtitle (a product and its quantity). */
  meta?: string
  subtitle?: string
  /** A subtitle that is a warning ("Phone number missing"). */
  subtitleTone?: OneTone
  trailing?: React.ReactNode
  chevron?: boolean
  danger?: boolean
  onPress?: () => void
  accessibilityLabel?: string
}) {
  const t = useTheme()
  const tint = useOneTone()
  const showChevron = chevron ?? Boolean(onPress)
  const body = (
    // Three lines (title, what it is about, detail): the icon sits level with the
    // TITLE, not floating at the middle of the block. One or two lines stay centred.
    <View style={[styles.row, meta ? styles.rowTop : null]}>
      {leading ?? (icon ? <Well icon={icon} tone={tone} /> : null)}
      <View style={styles.rowBody}>
        <Text numberOfLines={1} style={[styles.rowTitle, { color: danger ? t.dangerText : t.text }]}>
          {title}
        </Text>
        {meta ? (
          <Text
            numberOfLines={1}
            style={[styles.rowSub, { color: t.textSecondary, fontFamily: fontFamily.medium }]}
          >
            {meta}
          </Text>
        ) : null}
        {subtitle ? (
          <Text
            numberOfLines={1}
            style={[
              styles.rowSub,
              subtitleTone
                ? { color: tint(subtitleTone).fg, fontFamily: fontFamily.medium }
                : { color: t.textTertiary },
            ]}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>
      {meta && (trailing || showChevron) ? (
        // Level with the middle of the block, not dragged up to the title.
        <View style={styles.rowEnd}>
          {trailing}
          {showChevron ? <Icon name="forward" size={18} color={t.textHint} /> : null}
        </View>
      ) : (
        <>
          {trailing}
          {showChevron ? <Icon name="forward" size={18} color={t.textHint} /> : null}
        </>
      )}
    </View>
  )
  if (!onPress) return body
  return (
    <Pressable
      onPress={() => {
        feedback.tap()
        onPress()
      }}
      accessibilityRole="button"
      accessibilityLabel={
        accessibilityLabel ?? [title, subtitle, tagLabel(trailing)].filter(Boolean).join(", ")
      }
      style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
    >
      {body}
    </Pressable>
  )
}

/** The words of a `Tag` passed as a row's trailing, so a screen reader hears it too. */
function tagLabel(node: React.ReactNode): string | undefined {
  return React.isValidElement<{ label?: string }>(node) && node.type === Tag ? node.props.label : undefined
}

/** The 1px rule between two rows, indented to the text. */
export function CardDivider({ inset = ONE_UI.rowX + ONE_UI.well + 16 }: { inset?: number }) {
  const t = useTheme()
  return <View style={[styles.divider, { marginLeft: inset, backgroundColor: t.border }]} />
}

/** Rows with a rule between each, the way the cards list them. */
export function CardRows({ children }: { children: React.ReactNode }) {
  const items = React.Children.toArray(children).filter(Boolean)
  return (
    <>
      {items.map((child, i) => (
        <React.Fragment key={i}>
          {i > 0 ? <CardDivider /> : null}
          {child}
        </React.Fragment>
      ))}
    </>
  )
}

const styles = StyleSheet.create({
  subNote: { fontFamily: fontFamily.regular, fontSize: 15 },
  card: {
    paddingVertical: 6,
    borderBottomWidth: 3,
  },
  tile: {
    marginHorizontal: ONE_UI.inset,
    marginTop: 8,
    marginBottom: ONE_UI.gap,
    paddingVertical: 6,
    borderRadius: ONE_UI.radius,
  },
  padded: { padding: 16 },
  sub: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 20,
    paddingBottom: 8,
  },
  subFlush: { paddingHorizontal: 16, paddingTop: 20, paddingBottom: 8 },
  subText: { flex: 1, fontFamily: fontFamily.medium, fontSize: 20, lineHeight: 26 },
  subAction: { fontFamily: fontFamily.semibold, fontSize: 14, lineHeight: 18 },
  well: { alignItems: "center", justifyContent: "center" },
  tag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  tagPill: { borderRadius: 999 },
  tagTextPill: { fontSize: 12, lineHeight: 16, letterSpacing: 0.4 },
  tagDot: { width: 7, height: 7, borderRadius: 4 },
  tagText: { fontFamily: fontFamily.semibold, fontSize: 12.5, lineHeight: 16 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    paddingHorizontal: ONE_UI.rowX,
    paddingVertical: 14,
  },
  rowTop: { alignItems: "flex-start" },
  rowEnd: { alignSelf: "center", flexDirection: "row", alignItems: "center", gap: 8 },
  rowBody: { flex: 1, minWidth: 0, gap: 2 },
  rowTitle: { fontFamily: fontFamily.medium, fontSize: 16, lineHeight: 21 },
  rowSub: { fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 19 },
  divider: { height: StyleSheet.hairlineWidth },
})

/**
 * Panel's props on a card: the drop-in the attendance pages use, so a block that
 * was a full-bleed panel becomes a Figma card without being rewritten. The title
 * is the card's own heading (17 semibold), as in "This week" and the month card.
 */
export function CardPanel({
  title,
  meta,
  action,
  padded,
  children,
  style,
}: {
  title?: string
  meta?: string
  action?: React.ReactNode
  padded?: boolean
  children?: React.ReactNode
  style?: StyleProp<ViewStyle>
}) {
  const t = useTheme()
  return (
    <Card style={[panelStyles.card, style]}>
      {title || action ? (
        <View style={panelStyles.head}>
          {title ? <Text style={[panelStyles.title, { color: t.text }]}>{titleCase(title)}</Text> : null}
          {meta ? <Text style={[panelStyles.meta, { color: t.textTertiary }]}>{meta}</Text> : null}
          <View style={panelStyles.flex} />
          {action}
        </View>
      ) : null}
      <View style={padded ? panelStyles.padded : undefined}>{children}</View>
    </Card>
  )
}

const panelStyles = StyleSheet.create({
  card: { paddingTop: 20, paddingBottom: 20 },
  head: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, marginBottom: 12 },
  title: { fontFamily: fontFamily.medium, fontSize: 20, lineHeight: 26 },
  meta: { fontFamily: fontFamily.regular, fontSize: 13.5, lineHeight: 18 },
  flex: { flex: 1 },
  padded: { paddingHorizontal: 16 },
})
