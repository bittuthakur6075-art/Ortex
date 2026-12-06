import { titleCase } from "@/lib/titleCase"
import React from "react"
import { Animated, StyleSheet, Text } from "react-native"
import { SmoothPressable as Pressable } from "@/ui/SmoothView"

import { useTheme } from "@/store/ThemeContext"
import type { StatusTone } from "@/theme/theme"
import { font } from "@/theme/typography"
import Icon, { type IconName } from "@/ui/Icon"
import { usePressMotion } from "@/ui/motion"

/**
 * The round-ended action under a record's name: Call, WhatsApp, Email, Quote,
 * Print, Preview. One Samsung-Contacts shape for every record page (customer
 * details and quotation details share it), so a rep's thumb learns it once.
 *
 * The same look as Home's shortcuts: a 76 by 56 stadium in primary 10% with a Bold
 * primary glyph, and the verb under it. `tone` is kept for the callers but no
 * longer changes the colour: every record action reads as one family.
 */
// Call is Google Phone blue, WhatsApp its own green, and Email the same blue, each with a white glyph; every other action is the primary tint.
const BRAND: Partial<Record<IconName, string>> = {
  call: "#1A73E8",
  whatsapp: "#25D366",
  mail: "#1A73E8",
}

export type ActionTone = StatusTone | "primary"

export default function ActionButton({
  icon,
  label,
  onPress,
  disabled,
  tone: _tone = "primary",
}: {
  icon: IconName
  label: string
  onPress: () => void
  disabled?: boolean
  tone?: ActionTone
}) {
  const t = useTheme()
  const press = usePressMotion({ scale: 0.9, dim: 0.8 })
  const brand = BRAND[icon]
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      style={[styles.root, { opacity: disabled ? 0.35 : 1 }]}
    >
      <Animated.View style={[styles.pill, { backgroundColor: brand ?? t.primary10 }, press.style]}>
        <Icon name={icon} size={24} color={brand ? "#FFFFFF" : t.primary} variant="Bold" />
      </Animated.View>
      <Text numberOfLines={1} style={[styles.label, { color: t.text }]}>
        {titleCase(label)}
      </Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  root: { alignItems: "center", width: 76 },
  pill: {
    width: 76,
    height: 56,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  label: { marginTop: 8, fontSize: 13, lineHeight: 17, fontFamily: font.medium },
})
