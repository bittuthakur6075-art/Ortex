import { titleCase } from "@/lib/titleCase"
import { SquircleBackground } from "@/ui/Squircle"
import React, { useEffect, useRef, useState } from "react"
import {
  Animated,
  Easing,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native"

import { useTheme } from "@/store/ThemeContext"
import { spacing } from "@/theme/tokens"
import { font } from "@/theme/typography"
import { EASE, useReducedMotion } from "@/ui/motion"

export type DialogAction = {
  label: string
  tone?: "default" | "danger"
  onPress: () => void
}

type Props = {
  visible: boolean
  onClose: () => void
  title?: string
  message?: string
  children?: React.ReactNode
  actions: DialogAction[]
}

/**
 * Centered confirmation dialog. Usage:
 * `<Dialog visible={confirmOpen} onClose={close} title="Delete note?" message="This cannot be undone."
 *   actions={[{ label: 'Cancel', onPress: close }, { label: 'Delete', tone: 'danger', onPress: doDelete }]} />`
 */
export default function Dialog({ visible, onClose, title, message, children, actions }: Props) {
  const t = useTheme()
  const progress = useRef(new Animated.Value(0)).current
  const [mounted, setMounted] = useState(visible)
  const reduce = useReducedMotion()
  const { height } = useWindowDimensions()

  useEffect(() => {
    if (reduce) {
      // Reduce motion: appear and go, no scale or fade.
      progress.setValue(visible ? 1 : 0)
      setMounted(visible)
      return
    }
    if (visible) {
      setMounted(true)
      Animated.timing(progress, {
        toValue: 1,
        // One UI's landing: a longer arrival on the app's deceleration curve.
        duration: 320,
        easing: EASE,
        useNativeDriver: true,
      }).start()
      return
    }

    Animated.timing(progress, {
      toValue: 0,
      duration: 150,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) setMounted(false)
    })
  }, [visible, progress, reduce])

  if (!mounted) return null

  const scale = progress.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] })

  return (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        <Animated.View style={[styles.backdrop, { opacity: progress }]}>
          <Pressable style={styles.backdropPress} onPress={onClose} accessibilityLabel="Close" />
        </Animated.View>

        <Animated.View style={[styles.card, { opacity: progress, transform: [{ scale }] }]}>
          <SquircleBackground fill={t.surfaceRaised} radius={28} />
          {!!title && (
            <Text style={[styles.title, { color: t.text }]} accessibilityRole="header">
              {title}
            </Text>
          )}
          {/* The words scroll and the actions stay: a long message or a large
              font never pushes the buttons off screen. */}
          {(!!message || !!children) && (
            <ScrollView style={{ maxHeight: height * 0.55 }} bounces={false}>
              {!!message && <Text style={[styles.message, { color: t.textSecondary }]}>{message}</Text>}
              {children}
            </ScrollView>
          )}

          <View style={styles.actions}>
            {actions.map((action, index) => (
              <Pressable
                key={index}
                onPress={action.onPress}
                android_ripple={{ color: t.accentTint }}
                accessibilityRole="button"
                style={({ pressed }) => [styles.action, { opacity: pressed ? 0.6 : 1 }]}
              >
                <Text
                  style={[styles.actionLabel, { color: action.tone === "danger" ? t.dangerText : t.primary }]}
                >
                  {titleCase(action.label)}
                </Text>
              </Pressable>
            ))}
          </View>
        </Animated.View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
  },
  backdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(7,20,55,0.35)",
  },
  backdropPress: {
    flex: 1,
  },
  card: {
    width: "100%",
    padding: 22,
  },
  title: {
    fontSize: 18,
    fontFamily: font.bold,
  },
  message: {
    marginTop: spacing.sm,
    fontSize: 14,
    lineHeight: 20,
    fontFamily: font.regular,
  },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    marginTop: 20,
  },
  action: {
    minHeight: 48,
    justifyContent: "center",
    paddingHorizontal: 14,
    marginLeft: 6,
  },
  actionLabel: {
    fontSize: 14.5,
    fontFamily: font.semibold,
  },
})
