import React from "react"
import { Pressable, StyleSheet, Text, View } from "react-native"

import { useTheme } from "@/store/ThemeContext"
import { fontFamily } from "@/theme/typography"
import Icon, { type IconName } from "@/ui/Icon"
import Sheet from "@/ui/Sheet"

export type MenuItem = {
  key: string
  label: string
  icon?: IconName
  destructive?: boolean
  disabled?: boolean
  onPress: () => void
}

type Props = {
  visible: boolean
  onClose: () => void
  items: MenuItem[]
  /** Kept so call sites need no change; the menu is a bottom sheet now and has no anchor. */
  top?: number
  title?: string
}

/**
 * The overflow menu, drawn the Uber Eats way: a bottom sheet with a grabber and
 * big rows, a 24 icon on the left and a 17 label, no dividers. A destructive row
 * is red. Sheet owns the motion, the scrim and the safe area.
 */
export default function PopupMenu({ visible, onClose, items, title }: Props) {
  const t = useTheme()
  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      {items.map((item) => (
        <Pressable
          key={item.key}
          disabled={item.disabled}
          accessibilityRole="menuitem"
          accessibilityState={{ disabled: !!item.disabled }}
          onPress={() => {
            onClose()
            item.onPress()
          }}
          style={({ pressed }) => [
            styles.item,
            { backgroundColor: pressed ? t.surfaceInset : "transparent", opacity: item.disabled ? 0.35 : 1 },
          ]}
        >
          {item.icon && (
            <View style={styles.icon}>
              <Icon name={item.icon} size={24} color={item.destructive ? t.danger : t.text} />
            </View>
          )}
          <Text style={[styles.label, { color: item.destructive ? t.dangerText : t.text }]}>
            {item.label}
          </Text>
        </Pressable>
      ))}
    </Sheet>
  )
}

const styles = StyleSheet.create({
  item: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 56,
    marginHorizontal: -16,
    paddingHorizontal: 16,
  },
  icon: { width: 24, marginRight: 16, alignItems: "center" },
  label: { fontFamily: fontFamily.medium, fontSize: 17, lineHeight: 24 },
})
