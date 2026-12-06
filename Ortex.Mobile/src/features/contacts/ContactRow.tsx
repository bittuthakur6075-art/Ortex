import AsyncStorage from "@react-native-async-storage/async-storage"
import React from "react"
import { Animated, PanResponder, StyleSheet, Text } from "react-native"
import { SmoothView as View, SmoothPressable as Pressable } from "@/ui/SmoothView"

import { callNumber, whatsapp } from "@/lib/contact"
import { feedback } from "@/lib/feedback"
import { useTheme } from "@/store/ThemeContext"
import { gutter, spacing } from "@/theme/tokens"
import { font } from "@/theme/typography"
import { Avatar, Icon } from "@/ui"
import { Tag } from "@/ui/OneUi"
import { useReducedMotion } from "@/ui/motion"

/**
 * One person in the directory.
 *
 * Samsung's row is deliberately bare — a face, a name, and nothing else — because
 * the list is scanned, not read. The actions live in the SWIPE: drag right to
 * call, drag left to message, which is Samsung Contacts' "swipe to call or send
 * messages" gesture. Here "message" is WhatsApp, since that is how this business
 * actually reaches a customer.
 *
 * The gesture is a PanResponder rather than a Swipeable: it must only claim
 * horizontal movement, and hand every vertical drag straight back to the list, or
 * scrolling the directory becomes a fight. `onMoveShouldSetPanResponder` is where
 * that decision lives — nothing below 10dp of travel, and only when the drag is
 * clearly sideways.
 */

export const CONTACT_ROW_HEIGHT = 68

/** How far the row must travel before the lift fires its action. */
const TRIGGER = 96
const MAX_TRAVEL = 132
/** Rows are a fixed height, so their words may grow only this far with the system font size. */
const MAX_FONT_SCALE = 1.3

// The swipe is invisible until someone tries it, so the first row that can be
// swiped nudges right and back once per install.
const HINT_KEY = "@ortex/contact-swipe-hint"
let hintClaimed = false

export type ContactRowData = {
  id: string
  name: string
  secondary?: string
  phone?: string
  favourite?: boolean
  /** A short business tag on the right, e.g. "Open quote". */
  tag?: string
  /** A quiet trailing note, e.g. when they were last in touch. */
  meta?: string
}

function ContactRow({
  contact,
  onPress,
  onLongPress,
  selecting,
  selected,
  swipeEnabled = true,
}: {
  contact: ContactRowData
  onPress: () => void
  onLongPress: () => void
  selecting: boolean
  selected: boolean
  swipeEnabled?: boolean
}) {
  const t = useTheme()
  const dx = React.useRef(new Animated.Value(0)).current
  const hasPhone = !!String(contact.phone || "").replace(/\D/g, "")
  // Refs so the responder, built once, still sees the current row state.
  const armed = React.useRef(false)
  armed.current = swipeEnabled && hasPhone && !selecting

  const reduceMotion = useReducedMotion()
  React.useEffect(() => {
    if (!armed.current || hintClaimed || reduceMotion) return
    hintClaimed = true
    void AsyncStorage.getItem(HINT_KEY)
      .then((seen) => {
        if (seen) return
        void AsyncStorage.setItem(HINT_KEY, "1")
        Animated.sequence([
          Animated.delay(700),
          Animated.timing(dx, { toValue: 48, duration: 260, useNativeDriver: true }),
          Animated.spring(dx, { toValue: 0, useNativeDriver: true, damping: 14, stiffness: 180 }),
        ]).start()
      })
      .catch(() => {})
  }, [dx, reduceMotion])

  // One tick of haptics the moment a drag passes the point where it will act.
  const past = React.useRef(false)

  const settle = React.useCallback(() => {
    Animated.spring(dx, { toValue: 0, useNativeDriver: true, damping: 22, stiffness: 260 }).start()
  }, [dx])

  const responder = React.useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) =>
          armed.current && Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.6,
        onPanResponderMove: (_e, g) => {
          const clamped = Math.max(-MAX_TRAVEL, Math.min(MAX_TRAVEL, g.dx))
          dx.setValue(clamped)
          const over = Math.abs(g.dx) > TRIGGER
          if (over !== past.current) {
            past.current = over
            if (over) feedback.select()
          }
        },
        onPanResponderRelease: (_e, g) => {
          past.current = false
          if (g.dx > TRIGGER) void callNumber(contact.phone)
          else if (g.dx < -TRIGGER) void whatsapp(contact.phone)
          settle()
        },
        onPanResponderTerminate: () => {
          past.current = false
          settle()
        },
      }),
    [contact.phone, dx, settle],
  )

  // Each rail only shows on its own side, and fades in with the travel so a
  // half-hearted drag reads as "not yet" rather than as a stuck panel.
  const callOpacity = dx.interpolate({ inputRange: [0, TRIGGER], outputRange: [0, 1], extrapolate: "clamp" })
  const chatOpacity = dx.interpolate({
    inputRange: [-TRIGGER, 0],
    outputRange: [1, 0],
    extrapolate: "clamp",
  })

  return (
    <View style={styles.clip}>
      <Animated.View style={[styles.rail, styles.railLeft, { opacity: callOpacity }]}>
        <View style={[styles.railBadge, { backgroundColor: t.primary }]}>
          <Icon name="call" size={20} color={t.textOnPrimary} variant="Bulk" />
        </View>
      </Animated.View>
      <Animated.View style={[styles.rail, styles.railRight, { opacity: chatOpacity }]}>
        <View style={[styles.railBadge, { backgroundColor: t.success }]}>
          <Icon name="whatsapp" size={20} color={t.textOnPrimary} variant="Bulk" />
        </View>
      </Animated.View>

      <Animated.View {...responder.panHandlers} style={{ transform: [{ translateX: dx }] }}>
        <Pressable
          onPress={onPress}
          onLongPress={onLongPress}
          delayLongPress={280}
          accessibilityRole="button"
          accessibilityState={selecting ? { checked: selected } : undefined}
          accessibilityLabel={[contact.name, contact.secondary, contact.tag].filter(Boolean).join(", ")}
          // The swipe's two actions, reachable without a swipe.
          accessibilityActions={
            hasPhone && !selecting
              ? [
                  { name: "call", label: "Call" },
                  { name: "whatsapp", label: "WhatsApp" },
                ]
              : undefined
          }
          onAccessibilityAction={(e) => {
            if (e.nativeEvent.actionName === "call") void callNumber(contact.phone)
            else if (e.nativeEvent.actionName === "whatsapp") void whatsapp(contact.phone)
          }}
          android_ripple={{ color: t.accentTint }}
          style={({ pressed }) => [
            styles.row,
            {
              backgroundColor: selected ? t.primary10 : t.surface,
              opacity: pressed && !selected ? 0.75 : 1,
            },
          ]}
        >
          {selecting && (
            <View style={styles.check}>
              <Icon
                name="tick"
                size={22}
                color={selected ? t.primary : t.textHint}
                variant={selected ? "Bold" : "Linear"}
              />
            </View>
          )}

          {/* The face is tinted primary10, the same as a selected row: a surface
              disc under it keeps the circle visible while selected. */}
          <View style={selected ? [styles.disc, { backgroundColor: t.surface }] : undefined}>
            <Avatar name={contact.name} size="md" />
          </View>

          <View style={styles.body}>
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={MAX_FONT_SCALE}
              style={[styles.name, { color: t.text }]}
            >
              {contact.name}
            </Text>
            {!!contact.secondary && (
              <Text
                numberOfLines={1}
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[styles.secondary, { color: t.textTertiary }]}
              >
                {contact.secondary}
              </Text>
            )}
          </View>

          {!selecting && (!!contact.tag || !!contact.meta || contact.favourite) && (
            <View style={styles.end}>
              {!!contact.meta && (
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.meta, { color: t.textTertiary }]}>
                  {contact.meta}
                </Text>
              )}
              {!!contact.tag && <Tag label={contact.tag} tone="primary" />}
              {contact.favourite && <Icon name="star" size={16} color={t.warning} variant="Bold" />}
            </View>
          )}
        </Pressable>
      </Animated.View>
    </View>
  )
}

export default React.memo(ContactRow)

const styles = StyleSheet.create({
  clip: { overflow: "hidden" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    height: CONTACT_ROW_HEIGHT,
    paddingLeft: gutter,
    // Clear of the A-Z rail on the right edge, so a trailing tag is never under a letter.
    paddingRight: gutter + 16,
  },
  disc: { borderRadius: 999 },
  check: { marginRight: spacing.sm, marginLeft: -2 },
  body: { flex: 1, minWidth: 0, marginLeft: 14 },
  end: { flexDirection: "row", alignItems: "center", gap: 8, marginLeft: spacing.sm },
  meta: { fontSize: 12, lineHeight: 16, fontFamily: font.medium },
  name: { fontSize: 17, lineHeight: 22, fontFamily: font.medium },
  secondary: { marginTop: 1, fontSize: 13, lineHeight: 17, fontFamily: font.regular },
  rail: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 22,
  },
  railLeft: { justifyContent: "flex-start" },
  railRight: { justifyContent: "flex-end" },
  railBadge: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
})
