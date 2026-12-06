import React from "react"
import { ScrollView, StyleSheet, Text } from "react-native"
import { SmoothPressable as Pressable } from "@/ui/SmoothView"

import { feedback } from "@/lib/feedback"
import { useTheme } from "@/store/ThemeContext"
import { gutter, size } from "@/theme/tokens"
import { fontFamily } from "@/theme/typography"

/**
 * Filter chips that carry their counts ("Sent 12"), so a filter never opens
 * onto an empty list (Figma "Quotations and Leads · One UI lists"). One row that
 * scrolls sideways; the chosen chip is filled with the brand primary.
 */
export default function CountChips<K extends string>({
  options,
  value,
  onChange,
}: {
  options: { key: K; label: string; count: number }[]
  value: K
  onChange: (key: K) => void
}) {
  const t = useTheme()
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {options.map((o) => {
        const on = o.key === value
        return (
          <Pressable
            key={o.key}
            onPress={() => {
              feedback.select()
              onChange(o.key)
            }}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            // 36dp tall: the slop takes the touch to 48.
            hitSlop={{ top: (size.touchMin - 36) / 2, bottom: (size.touchMin - 36) / 2, left: 4, right: 4 }}
            accessibilityLabel={`${o.label}, ${o.count}`}
            style={[styles.chip, { backgroundColor: on ? t.primary : t.surfaceInset }]}
          >
            <Text
              maxFontSizeMultiplier={1.3}
              style={[styles.label, { color: on ? t.textOnPrimary : t.text }]}
            >
              {o.label}
            </Text>
            <Text
              maxFontSizeMultiplier={1.3}
              style={[styles.count, { color: on ? t.textOnPrimary : t.textTertiary, opacity: on ? 0.8 : 1 }]}
            >
              {o.count}
            </Text>
          </Pressable>
        )
      })}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  row: { gap: 8, paddingHorizontal: gutter, paddingBottom: 14 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 999,
    height: 36,
    paddingHorizontal: 14,
  },
  label: { fontFamily: fontFamily.semibold, fontSize: 13.5, lineHeight: 17 },
  count: { fontFamily: fontFamily.medium, fontSize: 13.5, lineHeight: 17, fontVariant: ["lining-nums"] },
})
