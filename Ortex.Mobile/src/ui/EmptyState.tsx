import React, { memo } from "react"
import { StyleSheet, Text } from "react-native"
import { SmoothView as View } from "@/ui/SmoothView"

import { useTheme } from "@/store/ThemeContext"
import { font } from "@/theme/typography"
import Button from "@/ui/Button"
import Icon, { type IconName } from "@/ui/Icon"

type Props = {
  icon: IconName
  title: string
  hint?: string
  actionLabel?: string
  onAction?: () => void
}

/**
 * Empty list placeholder, matching NotesListScreen's ListEmptyComponent.
 * Usage: `<EmptyState icon="note" title="No notes yet" hint="Tap + to create your first note." />`
 */
function EmptyState({ icon, title, hint, actionLabel, onAction }: Props) {
  const t = useTheme()

  return (
    <View style={styles.box}>
      <View style={[styles.well, { backgroundColor: t.divider }]}>
        <Icon name={icon} size={40} color={t.textTertiary} variant="Bulk" />
      </View>
      <Text style={[styles.title, { color: t.textSecondary }]}>{title}</Text>
      {!!hint && <Text style={[styles.hint, { color: t.textTertiary }]}>{hint}</Text>}
      {!!actionLabel && !!onAction && (
        <Button label={actionLabel} onPress={onAction} variant="secondary" style={styles.action} />
      )}
    </View>
  )
}

export default memo(EmptyState)

const styles = StyleSheet.create({
  box: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
    paddingVertical: 60,
  },
  // A grey round well behind a Bulk glyph.
  well: { width: 88, height: 88, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  title: {
    marginTop: 16,
    fontSize: 16,
    fontFamily: font.semibold,
    textAlign: "center",
  },
  hint: {
    marginTop: 6,
    fontSize: 13,
    lineHeight: 19,
    fontFamily: font.regular,
    textAlign: "center",
  },
  action: {
    marginTop: 18,
    // Button sets `alignSelf: "flex-start"` on itself (ui/Button.tsx), which
    // beats this box's `alignItems: "center"` — so without this the CTA sits
    // hard left under a centred title and hint, on every empty state in the app.
    alignSelf: "center",
  },
})
