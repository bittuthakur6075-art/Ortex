import React, { useEffect, useRef, useState } from "react"
import { Animated, Dimensions, Easing, Modal, ScrollView, StyleSheet, Text } from "react-native"
import { SmoothView as View, SmoothPressable as Pressable } from "@/ui/SmoothView"

import { useSafeAreaInsets } from "react-native-safe-area-context"

import { useKeyboardHeight } from "@/hooks/useKeyboard"
import { useTheme } from "@/store/ThemeContext"
import { radius, motion, spacing, gutter } from "@/theme/tokens"
import { fontFamily } from "@/theme/typography"
import { useReducedMotion } from "@/ui/motion"
import { SquircleBackground } from "@/ui/Squircle"

type Props = {
  visible: boolean
  onClose: () => void
  title?: string
  children: React.ReactNode
}

/**
 * Bottom sheet with One UI motion: the panel springs up with a touch of
 * overshoot while the scrim fades, and drops away on a shorter decelerating
 * curve. Modal's own `animationType` is disabled so we control the whole curve.
 */
export default function Sheet({ visible, onClose, title, children }: Props) {
  const t = useTheme()
  const insets = useSafeAreaInsets()
  // A Modal sits outside the activity that `adjustResize` resizes, so a sheet
  // with fields in it would keep its inputs under the keyboard. Lifting the
  // whole panel by the keyboard height is what makes them reachable, and the
  // inner ScrollView then does the rest.
  const keyboard = useKeyboardHeight()
  const progress = useRef(new Animated.Value(0)).current
  const [mounted, setMounted] = useState(visible)
  const reduce = useReducedMotion()
  // Start at full screen height: a smaller guess makes a tall sheet's first
  // open begin part-way up the screen instead of fully off it.
  const [height, setHeight] = useState(Dimensions.get("window").height)

  useEffect(() => {
    if (reduce) {
      progress.setValue(visible ? 1 : 0)
      setMounted(visible)
      return
    }
    if (visible) {
      setMounted(true)
      Animated.spring(progress, {
        toValue: 1,
        useNativeDriver: true,
        damping: 24,
        stiffness: 260,
        mass: 0.85,
      }).start()
      return
    }

    Animated.timing(progress, {
      toValue: 0,
      duration: motion.normal,
      easing: Easing.bezier(0.4, 0, 1, 1),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) setMounted(false)
    })
  }, [visible, progress, reduce])

  if (!mounted) return null

  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [height, 0],
  })

  return (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        <Animated.View style={[styles.backdrop, { opacity: progress }]}>
          <Pressable style={styles.backdropPress} onPress={onClose} />
        </Animated.View>

        <Animated.View
          onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
          style={[
            styles.sheet,
            {
              backgroundColor: "transparent",
              paddingBottom: keyboard > 0 ? keyboard + spacing.md : Math.max(insets.bottom, 26),
              transform: [{ translateY }],
            },
          ]}
        >
          {/* Top corners only — the sheet's bottom edge IS the screen edge. */}
          <SquircleBackground
            fill={t.surfaceRaised}
            radius={radius.sheet}
            corners={{ topLeft: true, topRight: true, bottomLeft: false, bottomRight: false }}
          />
          <View style={[styles.grabber, { backgroundColor: t.borderStrong }]} />
          {!!title && (
            <Text accessibilityRole="header" style={[styles.title, { color: t.text }]}>
              {title}
            </Text>
          )}
          <ScrollView bounces={false} style={styles.scroll} contentContainerStyle={styles.scrollContent}>
            {children}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: "flex-end",
  },
  backdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0,0,0,0.4)",
  },
  backdropPress: {
    flex: 1,
  },
  sheet: {
    // The silhouette SquircleBackground falls back to for the one frame before
    // it has measured itself.
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    maxHeight: "92%",
  },
  // Uber Eats' sheet: a short grey handle, then a big left-aligned title.
  grabber: {
    width: 36,
    height: 4,
    borderRadius: 999,
    alignSelf: "center",
    marginTop: 10,
  },
  title: {
    fontFamily: fontFamily.semibold,
    fontSize: 24,
    lineHeight: 30,
    paddingHorizontal: gutter,
    paddingTop: 20,
    paddingBottom: 8,
    // Title Case for every sheet, set here rather than in each call site so the
    // rule cannot drift. `capitalize` only touches the first letter of each word,
    // so an acronym a screen passes in ("GSTIN") survives intact.
    textTransform: "capitalize",
  },
  scroll: {
    flexGrow: 0,
  },
  scrollContent: {
    paddingTop: spacing.sm,
    paddingHorizontal: gutter,
  },
})
