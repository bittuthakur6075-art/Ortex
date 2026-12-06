import React from "react"
import { StyleSheet, TextInput } from "react-native"
import { SmoothView as View, SmoothPressable as Pressable } from "@/ui/SmoothView"

import { useTheme } from "@/store/ThemeContext"
import { gutter } from "@/theme/tokens"
import { font } from "@/theme/typography"
import Icon from "@/ui/Icon"

/**
 * The filled 46px search pill that sits under a ScreenHeader title. Distinct
 * from TextField on purpose: this is chrome, not a form control, so it has no
 * label, no focus ring and a fully rounded shape.
 */
export default function SearchField({
  value,
  onChangeText,
  placeholder = "Search",
}: {
  value: string
  onChangeText: (v: string) => void
  placeholder?: string
}) {
  const t = useTheme()
  const [focused, setFocused] = React.useState(false)
  return (
    // Resting: the chips' grey fill with no line; active: white with a 1.5 brand border.
    <View
      style={[
        styles.root,
        focused
          ? { backgroundColor: t.background, borderColor: t.primary }
          : { backgroundColor: t.surfaceInset, borderColor: t.surfaceInset },
      ]}
    >
      <Icon name="search" size={20} color={t.textTertiary} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder={placeholder}
        placeholderTextColor={t.textTertiary}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        style={[styles.input, { color: t.text }]}
      />
      {value.length > 0 && (
        <Pressable
          hitSlop={10}
          onPress={() => onChangeText("")}
          accessibilityRole="button"
          accessibilityLabel="Clear search"
        >
          <Icon name="clear" size={20} color={t.text} variant="Bold" />
        </Pressable>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  root: {
    borderWidth: 1.5,
    flexDirection: "row",
    alignItems: "center",
    height: 46,
    borderRadius: 23,
    paddingHorizontal: 16,
    marginHorizontal: gutter,
    marginTop: 12,
  },
  input: {
    flex: 1,
    marginLeft: 8,
    padding: 0,
    fontSize: 16,
    fontFamily: font.regular,
  },
})
