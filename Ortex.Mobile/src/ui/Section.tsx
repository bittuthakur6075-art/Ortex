import React from "react"
import { titleCase } from "@/lib/titleCase"
import { StyleSheet, Text, type StyleProp, type ViewStyle } from "react-native"
import { SmoothView as View, SmoothPressable as Pressable } from "@/ui/SmoothView"

import { useTheme } from "@/store/ThemeContext"
import { gutter, radius, size, spacing, state } from "@/theme/tokens"
import { font, textVariants } from "@/theme/typography"
import Icon, { type IconName } from "@/ui/Icon"

/**
 * Section / SectionRow — the One UI grouped-list vocabulary.
 *
 * PORTED FROM C:\code\capnix\Capnix.Mobile.Partner\src\components\base\AppListRow.jsx
 * (`AppSection` + `AppListRow`), measurement for measurement:
 *
 *   · a 12/semibold uppercase title, with an optional action (an Edit button)
 *     pinned to its right
 *   · dividers INSET from the leading edge with 8 above and 8 below, so two rows
 *     sit 16 apart with the rule centred in the step
 *   · a 16 foot under the last row, so it never rides the closing edge
 *   · each row 44 tall (the touch minimum) with no vertical padding of its own
 *
 * A SECTION IS A PANEL, NOT A CARD (2026-09-06). It is full-bleed — no radius, no
 * border, no shadow — on `surface`, and what separates it from the section above
 * and below is a literal 3dp band of `surfaceInset`. That is Capnix's sheet-page
 * language: "a FLAT PANEL … separated from the panel above and below by the 2px
 * band" (AppCard). A rounded, hairline-bordered plane floating on a page of the
 * SAME colour was drawing that boundary twice, and at a glance read as a stack of
 * lozenges rather than one page of sections.
 *
 * The band is drawn by the panel itself rather than by the screen between its
 * children — a screen that maps over children to insert separators breaks the
 * moment one of them is conditional, which on these pages they routinely are.
 *
 * Consequence for callers: the PAGE must not add horizontal padding of its own.
 * A panel reaches both edges and pads its own content by `gutter`; a screen that
 * also pads inherits a double inset and the bands stop short of the screen.
 *
 * `ListItem` stays what it was — the settings row with a bare glyph. This is the
 * denser record row: a round icon well at the brand at 10%, a label/value stack,
 * and no chevron unless the row actually opens something.
 */

type SectionProps = {
  title?: string
  /** Rendered at the right of the title line — an Edit button, typically. */
  action?: React.ReactNode
  children: React.ReactNode
  style?: StyleProp<ViewStyle>
  bodyStyle?: StyleProp<ViewStyle>
  /**
   * A form, not a list: the children are labelled fields that carry their own
   * spacing, so no rule is drawn between them (a rule between two text boxes
   * reads as a stray line, not a separator).
   */
  form?: boolean
}

export function Section({ title, action, children, style, bodyStyle, form = false }: SectionProps) {
  const t = useTheme()
  // Flattened DEEP, not merely spread: a screen routinely builds its rows with a
  // `.map()`, which arrives here as ONE child holding an array — without this the
  // divider rhythm would treat the whole list as a single item and the mapped
  // rows would sit flush.
  const items = React.Children.toArray(children).flat(Infinity).filter(Boolean)

  return (
    <>
      <View style={[styles.panel, { backgroundColor: t.surface }, style]}>
        {(!!title || !!action) && (
          <View style={styles.head}>
            {title ? (
              <Text style={{ fontFamily: font.medium, fontSize: 20, lineHeight: 26, color: t.text }}>
                {titleCase(title)}
              </Text>
            ) : (
              <View />
            )}
            {action}
          </View>
        )}

        <View style={[styles.plane, bodyStyle]}>
          {items.map((child, index) => (
            // eslint-disable-next-line react/no-array-index-key -- positional separators
            <View key={index}>
              {index > 0 && !form && <View style={[styles.divider, { backgroundColor: t.divider }]} />}
              {child}
            </View>
          ))}
        </View>
      </View>
      <View style={[styles.band, { backgroundColor: t.surfaceInset }]} />
    </>
  )
}

export type SectionRowTone = "primary" | "danger" | "success" | "warning"

type SectionRowProps = {
  /** A string takes the row title face; a node renders as-is. */
  title: React.ReactNode
  subtitle?: string
  /** Lines the subtitle may take before it is cut. Default 2. */
  subtitleLines?: number
  value?: React.ReactNode
  leadingIcon?: IconName
  leadingTone?: SectionRowTone
  /** A node in place of the icon well — a colleague's face on the Team roster. */
  leading?: React.ReactNode
  trailing?: React.ReactNode
  onPress?: () => void
  /** Long press, for copy shortcuts. */
  onLongPress?: () => void
  danger?: boolean
  /** Defaults to "only when the row opens something". */
  chevron?: boolean
  accessibilityLabel?: string
  style?: StyleProp<ViewStyle>
}

export function SectionRow({
  title,
  subtitle,
  subtitleLines = 2,
  value,
  leadingIcon,
  leadingTone = "primary",
  leading,
  trailing,
  onPress,
  onLongPress,
  danger,
  chevron,
  accessibilityLabel,
  style,
}: SectionRowProps) {
  const t = useTheme()
  const showChevron = chevron ?? Boolean(onPress)

  // The well agrees with its glyph: the brand at 10% under a primary icon, the
  // tone's own wash under any other — two unrelated reds inside one 38dp circle
  // is what that rule exists to prevent.
  const wells: Record<SectionRowTone, string> = {
    primary: t.iconWell,
    danger: t.dangerBg,
    success: t.successBg,
    warning: t.warningBg,
  }
  const inks: Record<SectionRowTone, string> = {
    primary: t.primary,
    danger: t.danger,
    success: t.success,
    warning: t.warning,
  }

  const content = (
    <View style={[styles.row, style]}>
      {leading ??
        (!!leadingIcon && (
          <View style={[styles.well, { backgroundColor: wells[leadingTone] }]}>
            <Icon name={leadingIcon} size={19} variant="Bulk" color={inks[leadingTone]} />
          </View>
        ))}

      <View style={styles.body}>
        {typeof title === "string" ? (
          <Text
            numberOfLines={2}
            style={[textVariants.bodyStrong, { color: danger ? t.dangerText : t.text }]}
          >
            {titleCase(title)}
          </Text>
        ) : (
          title
        )}
        {!!subtitle && (
          <Text
            numberOfLines={subtitleLines}
            style={[textVariants.small, { color: t.textSecondary, marginTop: 2 }]}
          >
            {subtitle}
          </Text>
        )}
      </View>

      {(value != null || trailing) && (
        <View style={styles.trailing}>
          {typeof value === "string" || typeof value === "number" ? (
            <Text numberOfLines={1} style={[textVariants.amount, { color: t.text }]}>
              {value}
            </Text>
          ) : (
            value
          )}
          {trailing}
        </View>
      )}

      {showChevron && <Icon name="forward" size={18} color={t.textTertiary} />}
    </View>
  )

  if (!onPress && !onLongPress) return content

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? (typeof title === "string" ? title : undefined)}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={320}
      // Press feedback is a content fade, not a background wash — no ripple and
      // no plane change, so the group keeps reading as one surface.
      style={({ pressed }) => ({ opacity: pressed ? state.pressedOpacity : 1 })}
    >
      {content}
    </Pressable>
  )
}

/**
 * A fact as an icon-led row: a 12/semibold uppercase label over its value.
 *
 * An empty value hands the row to `onAdd` — it becomes an accent-coloured
 * "Add …" that opens the editor, because grey placeholder text pretending to be
 * data is the thing this pattern exists to remove.
 */
export function FactRow({
  icon,
  label,
  value,
  addLabel,
  onAdd,
  onEdit,
  onPress,
  onLongPress,
  placeholder = "Not on file",
  alignTop = false,
}: {
  icon: IconName
  label: string
  value?: string | null
  addLabel?: string
  onAdd?: () => void
  /**
   * Makes a row that ALREADY has a value openable too, so "add a phone number"
   * and "correct the one I typed" are the same row rather than a row and a
   * pencil somewhere else.
   */
  onEdit?: () => void
  /** Opens something from the value (call, mail). Shows a chevron. */
  onPress?: () => void
  onLongPress?: () => void
  /** Shown, muted, when there is no value. */
  placeholder?: string
  /** Icon level with the label rather than centred on a value that runs to several lines. */
  alignTop?: boolean
}) {
  const t = useTheme()

  const column = (node: React.ReactNode) => (
    <View style={{ gap: 2 }}>
      <Text style={[textVariants.tileLabel, { color: t.textSecondary }]}>{label.toUpperCase()}</Text>
      {node}
    </View>
  )

  if (!value && onAdd) {
    return (
      <SectionRow
        leadingIcon={icon}
        accessibilityLabel={addLabel}
        onPress={onAdd}
        title={column(<Text style={[textVariants.listSubtitle, { color: t.primary }]}>{addLabel}</Text>)}
      />
    )
  }

  return (
    <SectionRow
      leadingIcon={icon}
      chevron={!!(onEdit || onPress)}
      onPress={onEdit ?? onPress}
      onLongPress={onLongPress}
      style={alignTop ? styles.rowTop : undefined}
      accessibilityLabel={onEdit ? `Edit ${label.toLowerCase()}` : undefined}
      title={column(
        <Text
          selectable={!onEdit && !onPress}
          style={[textVariants.listSubtitle, { color: value ? t.textStrong : t.textTertiary }]}
        >
          {value || placeholder}
        </Text>,
      )}
    />
  )
}

const styles = StyleSheet.create({
  panel: {
    // No radius, no border: the band below is the boundary.
    overflow: "hidden",
  },
  band: { height: 3 },
  head: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    // The title sits on the panel gutter, in line with the rows it names.
    paddingHorizontal: gutter,
    paddingTop: gutter,
    marginBottom: 12,
  },
  plane: {
    paddingBottom: spacing.md,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: spacing.lg,
    // 8 each side: 16 between two rows, with the rule centred in the step.
    marginVertical: spacing.sm,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: gutter,
    // The touch minimum as the height, with no vertical padding — a single-line
    // row centres its content in 44 and the group stays dense.
    minHeight: size.touchMin,
  },
  rowTop: { alignItems: "flex-start" },
  well: {
    width: 38,
    height: 38,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    marginRight: spacing.md - 4,
  },
  body: {
    flex: 1,
    paddingRight: spacing.sm,
  },
  trailing: {
    alignItems: "flex-end",
    marginRight: spacing.sm,
  },
})
