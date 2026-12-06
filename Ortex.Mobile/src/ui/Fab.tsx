import React from "react"
import { StyleSheet } from "react-native"
import { SmoothView as View } from "@/ui/SmoothView"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import { useTheme } from "@/store/ThemeContext"
import { feedback } from "@/lib/feedback"
import { gutter, size, spacing } from "@/theme/tokens"
import Icon, { type IconName } from "@/ui/Icon"
import { AnimatedPressable, usePressMotion } from "@/ui/motion"

/** The floating tab capsule's height, so the FAB can clear it. */
export const TAB_BAR_HEIGHT = size.tabBar

/**
 * The One UI floating action button: a 60px accent circle in the bottom-right,
 * lifted clear of the tab bar (or, with `inTabs={false}`, the screen's bottom corner). Long-press is the speed dial — Samsung opens a
 * bottom sheet rather than radiating mini-FABs, so `onLongPress` is expected to
 * open a Sheet.
 */
export default function Fab({
  icon = "add",
  onPress,
  onLongPress,
  accessibilityLabel,
  inTabs = true,
}: {
  icon?: IconName
  /** Kept for old callers; the button is icon-only, the word is `accessibilityLabel`. */
  label?: string
  onPress: () => void
  onLongPress?: () => void
  accessibilityLabel: string
  /** False on a pushed page with no tab bar under it. */
  inTabs?: boolean
}) {
  const t = useTheme()
  const insets = useSafeAreaInsets()
  const press = usePressMotion({ scale: 0.92, dim: 0.9 })

  return (
    <AnimatedPressable
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      onPress={() => {
        feedback.tap()
        onPress()
      }}
      onLongPress={
        onLongPress
          ? () => {
              feedback.longPress()
              onLongPress()
            }
          : undefined
      }
      delayLongPress={280}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={[
        styles.fab,
        {
          backgroundColor: t.primary,
          bottom: insets.bottom + (inTabs ? TAB_BAR_HEIGHT : 0) + spacing.xl,
        },
        press.style,
      ]}
    >
      {icon === "add" ? (
        // A thick plain plus: Iconsax's Bold "Add" is a filled square.
        <View style={styles.plus}>
          <View style={[styles.bar, { backgroundColor: t.textOnPrimary }]} />
          <View style={[styles.bar, styles.barV, { backgroundColor: t.textOnPrimary }]} />
        </View>
      ) : (
        <Icon name={icon} size={28} color={t.textOnPrimary} variant="Bold" />
      )}
    </AnimatedPressable>
  )
}

const styles = StyleSheet.create({
  plus: { width: 18, height: 18, alignItems: "center", justifyContent: "center" },
  bar: { position: "absolute", width: 18, height: 3.2, borderRadius: 999 },
  barV: { transform: [{ rotate: "90deg" }] },
  fab: {
    position: "absolute",
    right: gutter,
    width: 60,
    minHeight: 60,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
})
