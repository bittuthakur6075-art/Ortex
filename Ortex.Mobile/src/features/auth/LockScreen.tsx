import { Image } from "expo-image"
import React from "react"
import { AccessibilityInfo, Animated, Easing, StatusBar, StyleSheet, Text } from "react-native"
import { SmoothView as View, SmoothPressable as Pressable } from "@/ui/SmoothView"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import { BRAND, ON_BRAND, ON_BRAND_SOFT } from "@/features/auth/brandField"
import type { BiometricMethod } from "@/features/auth/useAppLock"
import { useAuth } from "@/store/AuthContext"
import { motion, spacing } from "@/theme/tokens"
import { font } from "@/theme/typography"
import { Dialog, Icon } from "@/ui"
import { OrtexWordmark } from "@/ui/OrtexLogo"

/**
 * Shown instead of the app while the biometric lock is engaged.
 *
 * THE DESIGN (redesigned 2026-12-06): a lock screen is not a warning, it is a
 * doorway, and it has ONE thing to do.
 *
 *   - It says WHOSE app this is, top left: face, name, email. Ortex phones get
 *     handed around a sales floor; that glance matters.
 *   - The one action is the sensor itself: a big round fingerprint target low on
 *     the screen, where a thumb already is, with the status in one plain line
 *     under it. No pill, no second button, no badge.
 *   - There is a way out that is not the sensor ("Not you? Sign out"). A
 *     phone whose fingerprint has stopped reading would otherwise strand a rep
 *     behind their own lock; signing out and back in with the password is the
 *     honest escape, and it is confirmed because it costs a password.
 *
 * It stands on the SAME brand field as the splash, because on a cold start the
 * two are shown back to back: blue → blue reads as one arrival, blue → white as
 * a second app opening.
 *
 * A ring pulses out from the avatar while the system prompt is up, so the screen
 * behind the dialog still says "waiting on you" rather than looking frozen.
 */
export default function LockScreen({
  prompting,
  error,
  method,
  onUnlock,
}: {
  prompting: boolean
  error: string | null
  method: BiometricMethod
  onUnlock: () => void
}) {
  const { profile, signOut } = useAuth()
  const insets = useSafeAreaInsets()

  const firstName = profile?.name?.trim().split(/\s+/)[0]
  const monogram = initials(profile?.name)
  const sensor = method === "face" ? "face" : "fingerprint"

  const enter = React.useRef(new Animated.Value(0)).current
  const ring = React.useRef(new Animated.Value(0)).current
  const [reduced, setReduced] = React.useState(false)

  React.useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((r) => {
        setReduced(r)
        if (r) return enter.setValue(1)
        Animated.timing(enter, {
          toValue: 1,
          duration: motion.slow,
          easing: Easing.bezier(...motion.easeOut),
          useNativeDriver: true,
        }).start()
      })
  }, [enter])

  React.useEffect(() => {
    if (!prompting || reduced) {
      ring.stopAnimation()
      ring.setValue(0)
      return
    }
    const loop = Animated.loop(
      Animated.timing(ring, {
        toValue: 1,
        duration: 1600,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    )
    loop.start()
    return () => loop.stop()
  }, [prompting, reduced, ring])

  const status = error
    ? error
    : prompting
    ? method === "face"
      ? "Look at your phone to unlock"
      : "Touch the fingerprint sensor"
    : method === "face"
    ? "Tap to unlock with your face"
    : "Tap to unlock with your fingerprint"

  const [confirmOut, setConfirmOut] = React.useState(false)

  const rise = enter.interpolate({ inputRange: [0, 1], outputRange: [12, 0] })

  return (
    <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom + spacing.lg }]}>
      <StatusBar barStyle="light-content" backgroundColor={BRAND} />

      <View style={styles.top}>
        <OrtexWordmark height={20} color={ON_BRAND} />
      </View>

      {/* Whose phone this is, top left: the face, the name, the email. A handset
          that is passed round a sales floor says whose session it is opening. */}
      <Animated.View style={[styles.who, { opacity: enter, transform: [{ translateY: rise }] }]}>
        <View style={styles.avatar}>
          {profile?.avatar_url ? (
            <Image source={{ uri: profile.avatar_url }} style={styles.avatarImage} contentFit="cover" />
          ) : monogram ? (
            <Text style={styles.initials}>{monogram}</Text>
          ) : (
            <Icon name="lock" size={26} color={ON_BRAND} variant="Bulk" />
          )}
        </View>
        <Text style={styles.title} accessibilityRole="header">
          {firstName ? `Welcome back, ${firstName}` : "Welcome back"}
        </Text>
        {profile?.email ? (
          <Text style={styles.email} numberOfLines={1}>
            {profile.email}
          </Text>
        ) : null}
      </Animated.View>

      {/* The one action IS the sensor: a big round target low on the screen, where
          the thumb already is, with a ring that pulses while the system prompt is up. */}
      <Animated.View style={[styles.center, { opacity: enter }]}>
        <View style={styles.touchWrap}>
          <Animated.View
            pointerEvents="none"
            style={[
              styles.pulse,
              {
                opacity: ring.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] }),
                transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [1, 1.5] }) }],
              },
            ]}
          />
          <Pressable
            onPress={onUnlock}
            disabled={prompting}
            accessibilityRole="button"
            accessibilityLabel={error ? "Try again" : `Unlock with ${sensor}`}
            accessibilityState={{ disabled: prompting }}
            style={({ pressed }) => [styles.touch, { opacity: prompting ? 0.8 : pressed ? 0.85 : 1 }]}
          >
            <Icon name="fingerprint" size={56} color={BRAND} variant="Bold" />
          </Pressable>
        </View>

        <View style={styles.status} accessibilityLiveRegion="polite">
          {error ? <Icon name="warning" size={16} color={ON_BRAND} variant="Bold" /> : null}
          <Text style={styles.statusText}>{status}</Text>
        </View>
        {error ? <Text style={styles.statusHint}>Tap the fingerprint to try again</Text> : null}
      </Animated.View>

      <Animated.View style={[styles.actions, { opacity: enter }]}>
        <Pressable
          onPress={() => setConfirmOut(true)}
          accessibilityRole="button"
          hitSlop={8}
          style={({ pressed }) => [styles.secondary, { opacity: pressed ? 0.6 : 1 }]}
        >
          <Text style={styles.secondaryText}>Not you? Sign out</Text>
        </Pressable>
      </Animated.View>

      <Dialog
        visible={confirmOut}
        onClose={() => setConfirmOut(false)}
        title="Sign out?"
        message="You will need your password to sign back in."
        actions={[
          { label: "Cancel", onPress: () => setConfirmOut(false) },
          {
            label: "Sign out",
            tone: "danger",
            onPress: () => {
              setConfirmOut(false)
              void signOut()
            },
          },
        ]}
      />
    </View>
  )
}

function initials(name?: string) {
  return (name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join("")
}

const AVATAR = 64
const TOUCH = 116

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: BRAND,
    paddingHorizontal: 24,
  },
  top: {
    alignItems: "flex-start",
    paddingTop: spacing.lg,
  },
  who: {
    marginTop: spacing.xxl,
    alignItems: "flex-start",
  },
  avatar: {
    width: AVATAR,
    height: AVATAR,
    borderRadius: AVATAR / 2,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.16)",
    marginBottom: spacing.lg,
  },
  avatarImage: { width: "100%", height: "100%" },
  initials: {
    fontFamily: font.display,
    fontSize: 24,
    color: ON_BRAND,
    includeFontPadding: false,
  },
  title: {
    fontFamily: font.display,
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: -0.3,
    color: ON_BRAND,
  },
  email: {
    marginTop: spacing.xs,
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 21,
    color: ON_BRAND_SOFT,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  touchWrap: {
    width: TOUCH,
    height: TOUCH,
    marginBottom: spacing.xl,
  },
  pulse: {
    position: "absolute",
    width: TOUCH,
    height: TOUCH,
    borderRadius: TOUCH / 2,
    borderWidth: 2,
    borderColor: ON_BRAND,
  },
  touch: {
    width: TOUCH,
    height: TOUCH,
    borderRadius: TOUCH / 2,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: ON_BRAND,
  },
  status: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  statusText: {
    fontFamily: font.medium,
    fontSize: 16,
    lineHeight: 22,
    color: ON_BRAND,
    textAlign: "center",
  },
  statusHint: {
    marginTop: spacing.xs,
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    color: ON_BRAND_SOFT,
  },
  actions: {
    alignItems: "center",
  },
  secondary: {
    height: 44,
    paddingHorizontal: spacing.lg,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryText: {
    fontFamily: font.medium,
    fontSize: 14,
    color: ON_BRAND_SOFT,
  },
})
