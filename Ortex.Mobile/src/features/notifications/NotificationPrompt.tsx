import React from "react"
import { Animated, Modal, Pressable, StyleSheet, Text, View } from "react-native"

import { registerPromptHost } from "@/lib/permissionPrompt"
import { useTheme } from "@/store/ThemeContext"
import { spacing } from "@/theme/tokens"
import { font, textVariants } from "@/theme/typography"
import Button from "@/ui/Button"
import Icon, { type IconName } from "@/ui/Icon"
import { EASE, useReducedMotion } from "@/ui/motion"
import { Well } from "@/ui/OneUi"
import { SquircleBackground } from "@/ui/Squircle"

const REASONS: { icon: IconName; text: string }[] = [
  { icon: "leads", text: "New leads, the moment they land" },
  { icon: "chat", text: "Team chat messages" },
  { icon: "calendar", text: "Leave decisions and payslips" },
]

/**
 * The reason, drawn in the app's own style, before Android's bare permission
 * prompt (`askPushPermission` in lib/push.ts). Mounted once while signed in;
 * renders nothing until asked.
 */
export default function NotificationPrompt() {
  const c = useTheme()
  const reduce = useReducedMotion()
  const [open, setOpen] = React.useState(false)
  const resolveRef = React.useRef<((allow: boolean) => void) | null>(null)
  const progress = React.useRef(new Animated.Value(0)).current

  React.useEffect(() => {
    registerPromptHost((resolve) => {
      resolveRef.current?.(false)
      resolveRef.current = resolve
      setOpen(true)
    })
    return () => {
      registerPromptHost(null)
      resolveRef.current?.(false)
      resolveRef.current = null
    }
  }, [])

  React.useEffect(() => {
    if (!open) return
    progress.setValue(reduce ? 1 : 0)
    if (!reduce)
      Animated.timing(progress, { toValue: 1, duration: 320, easing: EASE, useNativeDriver: true }).start()
  }, [open, progress, reduce])

  function answer(allow: boolean) {
    setOpen(false)
    const resolve = resolveRef.current
    resolveRef.current = null
    resolve?.(allow)
  }

  if (!open) return null

  const scale = progress.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] })

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={() => answer(false)}>
      <View style={styles.root}>
        <Animated.View style={[styles.backdrop, { opacity: progress }]}>
          <Pressable style={styles.fill} onPress={() => answer(false)} accessibilityLabel="Not now" />
        </Animated.View>

        <Animated.View style={[styles.card, { opacity: progress, transform: [{ scale }] }]}>
          <SquircleBackground fill={c.surfaceRaised} radius={28} />
          <View style={styles.hero}>
            <Well icon="bell" size={64} />
          </View>
          <Text style={[styles.title, { color: c.text }]} accessibilityRole="header">
            Allow notifications
          </Text>
          <Text style={[textVariants.screenSubtitleStrong, styles.lead, { color: c.textSecondary }]}>
            Ortex rings this phone even when the app is closed.
          </Text>

          <View style={styles.reasons}>
            {REASONS.map((r) => (
              <View key={r.text} style={styles.reason}>
                <Icon name={r.icon} size={20} color={c.primary} variant="Bulk" />
                <Text style={[textVariants.body, styles.reasonText, { color: c.text }]}>{r.text}</Text>
              </View>
            ))}
          </View>

          <Button label="Allow notifications" fullWidth onPress={() => answer(true)} />
          <Button
            label="Not now"
            variant="ghost"
            fullWidth
            onPress={() => answer(false)}
            style={styles.later}
          />
        </Animated.View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 24 },
  backdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(7,20,55,0.35)",
  },
  fill: { flex: 1 },
  card: { width: "100%", padding: 24 },
  hero: { alignItems: "center", marginBottom: spacing.md },
  title: { fontSize: 24, lineHeight: 32, fontFamily: font.semibold, textAlign: "center" },
  lead: { marginTop: spacing.xs, textAlign: "center" },
  reasons: { marginTop: 20, marginBottom: 24, gap: 14 },
  reason: { flexDirection: "row", alignItems: "center", gap: 12 },
  reasonText: { flex: 1 },
  later: { marginTop: spacing.xs },
})
