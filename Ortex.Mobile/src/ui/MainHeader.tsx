import { useNavigation } from "@react-navigation/native"
import { titleCase } from "@/lib/titleCase"
import React from "react"
import { StyleSheet, Text } from "react-native"
import { SmoothView as View, SmoothPressable as Pressable } from "@/ui/SmoothView"

import NotificationPill from "@/features/notifications/NotificationPill"
import { feedback } from "@/lib/feedback"
import type { SearchScope, StackScreenProps } from "@/navigation/types"
import { useTheme } from "@/store/ThemeContext"
import { fontFamily } from "@/theme/typography"
import Icon from "@/ui/Icon"

/**
 * The header of a main tab page (Quotations, Leads, Catalogue, Customers): the
 * page name at 24 semibold in a 50 high row on the left, and on the right Search (only on a page
 * that passes `search`, and it looks through that page's data only) and the notifications bell, each on the same light round well as Home's bell. Pinned,
 * no collapsing large title and no avatar: the avatar lives on Home alone.
 * Passed to `AppScreen` as `bar`.
 *
 * With `onBack` it is a pushed page's header instead (Attendance): the back
 * arrow, then the title, and no search or bell.
 */
export default function MainHeader({
  title,
  onBack,
  right,
  search,
  rule = true,
}: {
  title: string
  onBack?: () => void
  right?: React.ReactNode
  /** The data this page's search icon looks through. No scope, no icon. */
  search?: SearchScope
  /** The 1px line under a pushed page's header. Off where a tab strip sits right below it. */
  rule?: boolean
}) {
  const t = useTheme()
  const navigation = useNavigation<StackScreenProps<"Tabs">["navigation"]>()
  return (
    <View style={[styles.row, onBack && rule && { borderBottomWidth: 1, borderBottomColor: t.border }]}>
      {onBack ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          hitSlop={8}
          onPress={onBack}
          style={({ pressed }) => [styles.back, { opacity: pressed ? 0.6 : 1 }]}
        >
          <Icon name="back" size={24} color={t.text} />
        </Pressable>
      ) : null}
      <View style={styles.titles}>
        <Text
          accessibilityRole="header"
          numberOfLines={1}
          style={[styles.title, onBack && styles.titleBack, { color: t.text }]}
        >
          {titleCase(title)}
        </Text>
      </View>
      {onBack || !search ? null : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Search ${search}`}
          hitSlop={4}
          onPress={() => {
            feedback.tap()
            navigation.navigate("Search", { scope: search })
          }}
          style={({ pressed }) => [styles.well, { backgroundColor: t.divider, opacity: pressed ? 0.7 : 1 }]}
        >
          <Icon name="search" size={20} color={t.text} variant="Linear" />
        </Pressable>
      )}
      {onBack ? right : <NotificationPill />}
    </View>
  )
}

const styles = StyleSheet.create({
  row: { height: 50, flexDirection: "row", alignItems: "center", gap: 8, paddingLeft: 16, paddingRight: 12 },
  // A pushed page's title, beside the back arrow: 18 semibold.
  titleBack: { fontSize: 18, lineHeight: 24 },
  // A bare back arrow, no circle; its glyph starts on the 16 line.
  back: { width: 32, height: 40, alignItems: "flex-start", justifyContent: "center" },
  titles: { flex: 1, minWidth: 0 },
  title: { fontFamily: fontFamily.semibold, fontSize: 24, lineHeight: 30 },
  well: { width: 40, height: 40, borderRadius: 999, alignItems: "center", justifyContent: "center" },
})
