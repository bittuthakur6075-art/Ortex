import { useNavigation } from "@react-navigation/native"
import React from "react"
import { Animated, StyleSheet } from "react-native"
import { SmoothPressable as Pressable } from "@/ui/SmoothView"

import { useNotifications } from "@/features/notifications/useNotifications"
import { feedback } from "@/lib/feedback"
import type { StackScreenProps } from "@/navigation/types"
import { useTheme } from "@/store/ThemeContext"
import Icon from "@/ui/Icon"
import { useReducedMotion } from "@/ui/motion"

/**
 * Home's notifications button: the outline bell on a light round well, 40 x 40
 * like the avatar beside it in the page header. A red dot on its shoulder says
 * something new is waiting (no count; a screen reader still hears the number).
 * It opens the Notifications page, from the same feed the app-bar bell reads.
 * The dot springs in when the first unread arrives and out when the last is read.
 */
export default function NotificationPill() {
  const t = useTheme()
  const navigation = useNavigation<StackScreenProps<"Tabs">["navigation"]>()
  const { unreadCount } = useNotifications()
  const unread = unreadCount > 0

  const dot = React.useRef(new Animated.Value(unread ? 1 : 0)).current
  const reduceMotion = useReducedMotion()
  React.useEffect(() => {
    if (reduceMotion) dot.setValue(unread ? 1 : 0)
    else
      Animated.spring(dot, {
        toValue: unread ? 1 : 0,
        stiffness: 320,
        damping: 24,
        mass: 0.6,
        useNativeDriver: true,
      }).start()
  }, [unread, dot, reduceMotion])

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={unread ? `Notifications, ${unreadCount} unread` : "Notifications"}
      hitSlop={4}
      onPress={() => {
        feedback.tap()
        navigation.navigate("Notifications")
      }}
      style={({ pressed }) => [styles.well, { backgroundColor: t.divider, opacity: pressed ? 0.7 : 1 }]}
    >
      <Icon name="bell" size={20} color={t.text} variant="Linear" />
      <Animated.View
        pointerEvents="none"
        // Ringed in the page colour so the dot reads as its own mark on the well's edge.
        style={[
          styles.dot,
          { backgroundColor: t.danger, borderColor: t.surface, opacity: dot, transform: [{ scale: dot }] },
        ]}
      />
    </Pressable>
  )
}

const styles = StyleSheet.create({
  well: { width: 40, height: 40, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  dot: { position: "absolute", top: 5, right: 5, width: 12, height: 12, borderRadius: 6, borderWidth: 2 },
})
