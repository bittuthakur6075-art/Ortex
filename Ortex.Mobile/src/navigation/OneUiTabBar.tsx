import type { BottomTabBarProps } from "@react-navigation/bottom-tabs"
import React from "react"
import { Animated, StyleSheet } from "react-native"
import { SmoothView as View, SmoothPressable as Pressable } from "@/ui/SmoothView"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import { useChatInbox } from "@/features/chat/useChat"
import { useTheme } from "@/store/ThemeContext"
import { useNotifications } from "@/features/notifications/useNotifications"
import { feedback } from "@/lib/feedback"
import { size } from "@/theme/tokens"
import Icon, { type IconName } from "@/ui/Icon"
import { useReducedMotion } from "@/ui/motion"

/**
 * The bottom navigation: a compact floating pill, #010101 in both themes, icons
 * only, centred above the bottom edge and hugging its icons. Each tab is a round
 * well: the selected one white with a filled blue glyph, the others a faint white
 * disc with an outline glyph. Flat, no shadow.
 *
 * The white disc is ONE shared indicator that glides between tabs on a spring
 * (One UI moves the selection rather than swapping it), and each glyph cross
 * fades from outline white to filled blue as the disc arrives under it. Both run
 * off one native-driven value, so the bar keeps 60fps while the next tab mounts. Each button keeps its name as its
 * accessibility label.
 *
 * Screens reserve `TAB_BAR_HEIGHT` (ui/Fab, = `size.tabBar`: the pill, its gap
 * and a little air) plus the safe-area inset above it, so the pill never covers
 * content.
 *
 * A screen hides the bar with `tabBarStyle: { display: "none" }` (Customers does
 * while rows are selected, so its selection bar owns the bottom edge).
 */

const PILL = "#010101"
const WELL = 48
const WELL_GAP = 8
const PILL_GAP = 12

export const TAB_BAR_HEIGHT = size.tabBar

const ICONS: Record<string, IconName> = {
  Home: "home",
  Quotes: "quotes",
  Leads: "leads",
  Contacts: "customer",
  TeamTab: "team",
  ChatTab: "chat",
}

/** The tab each notification target opens under. */
const TAB_FOR_SCREEN: Record<string, string> = {
  EnquiryDetail: "Leads",
  VoiceCallDetail: "Leads",
  QuotationDetail: "Quotes",
}

/** The unread dot on a tab glyph: springs in and out rather than blinking. */
function TabDot({ on, color, ring }: { on: boolean; color: string; ring: string }) {
  const v = React.useRef(new Animated.Value(on ? 1 : 0)).current
  React.useEffect(() => {
    Animated.spring(v, {
      toValue: on ? 1 : 0,
      stiffness: 320,
      damping: 24,
      mass: 0.6,
      useNativeDriver: true,
    }).start()
  }, [on, v])
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.tabDot,
        { backgroundColor: color, borderColor: ring, opacity: v, transform: [{ scale: v }] },
      ]}
    />
  )
}

export default function OneUiTabBar(props: BottomTabBarProps) {
  const { options } = props.descriptors[props.state.routes[props.state.index].key]
  if ((StyleSheet.flatten(options.tabBarStyle) as { display?: string } | undefined)?.display === "none")
    return null
  return <TabBar {...props} />
}

function TabBar({ state: navState, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets()
  const c = useTheme()
  const reduce = useReducedMotion()

  // Where the indicator is, in tab units: 0 under the first tab, 1.5 halfway
  // between the second and third. Everything in the bar is derived from it.
  const pos = React.useRef(new Animated.Value(navState.index)).current
  React.useEffect(() => {
    if (reduce) {
      pos.setValue(navState.index)
      return
    }
    const anim = Animated.spring(pos, {
      toValue: navState.index,
      stiffness: 260,
      damping: 26,
      mass: 0.9,
      useNativeDriver: true,
    })
    anim.start()
    return () => anim.stop()
  }, [navState.index, pos, reduce])
  const count = navState.routes.length
  const slide = pos.interpolate({
    inputRange: [0, Math.max(1, count - 1)],
    outputRange: [0, Math.max(1, count - 1) * (WELL + WELL_GAP)],
  })
  // A little squash in flight, as a drop of liquid would: the disc narrows
  // between tabs and is round again when it lands.
  const squash = pos.interpolate({
    inputRange: navState.routes.flatMap((_, i) => (i < count - 1 ? [i, i + 0.5] : [i])),
    outputRange: navState.routes.flatMap((_, i) => (i < count - 1 ? [1, 0.88] : [1])),
  })

  // Which tabs hold something unread, from the same feed the header bell reads
  // (so a tab dot and the bell dot can never disagree).
  const { unread } = useNotifications()
  const chatUnread = useChatInbox().unread
  const dotted = React.useMemo(() => {
    const out = new Set<string>(chatUnread ? ["ChatTab"] : [])
    for (const n of unread) {
      const tab = TAB_FOR_SCREEN[n.target.screen]
      if (tab) out.add(tab)
    }
    return out
  }, [unread, chatUnread])

  return (
    <View style={[styles.dock, { bottom: insets.bottom + PILL_GAP }]} pointerEvents="box-none">
      <View style={styles.bar}>
        <Animated.View
          pointerEvents="none"
          style={[styles.indicator, { transform: [{ translateX: slide }, { scaleX: squash }] }]}
        />
        {navState.routes.map((route, index) => {
          // 1 when the indicator sits under this tab, 0 a whole tab away.
          const on = pos.interpolate({
            inputRange: [index - 1, index, index + 1],
            outputRange: [0, 1, 0],
            extrapolate: "clamp",
          })
          const off = on.interpolate({ inputRange: [0, 1], outputRange: [1, 0] })
          const lift = on.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0.86, 1] })
          const focused = navState.index === index
          const { options } = descriptors[route.key]
          const label = (options.title ?? route.name) as string
          const name = ICONS[route.name] ?? "quote"
          return (
            <Pressable
              key={route.key}
              accessibilityRole="button"
              accessibilityState={focused ? { selected: true } : {}}
              accessibilityLabel={label}
              android_ripple={{ color: "rgba(255,255,255,0.18)", borderless: true, radius: 26 }}
              onPress={() => {
                const event = navigation.emit({
                  type: "tabPress",
                  target: route.key,
                  canPreventDefault: true,
                })
                if (focused || event.defaultPrevented) return
                feedback.select()
                navigation.navigate(route.name)
              }}
              style={({ pressed }) => [styles.tab, { opacity: pressed ? 0.6 : 1 }]}
            >
              <View style={styles.well}>
                <Animated.View style={[styles.glyph, { opacity: off, transform: [{ scale: lift }] }]}>
                  <Icon name={name} size={24} color="#FFFFFF" variant="Linear" />
                </Animated.View>
                <Animated.View style={[styles.glyph, { opacity: on, transform: [{ scale: lift }] }]}>
                  <Icon name={name} size={24} color={c.primary} variant="Bold" />
                </Animated.View>
                <TabDot on={dotted.has(route.name)} ring={focused ? "#FFFFFF" : PILL} color="#FF4D5E" />
              </View>
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  // The pill hugs its icons and sits in the middle of the bottom edge.
  dock: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: WELL_GAP,
    padding: WELL_GAP,
    borderRadius: 999,
    backgroundColor: PILL,
  },
  tab: { alignItems: "center", justifyContent: "center" },
  // One round well per tab: white with a blue filled glyph when selected, a faint
  // white disc with an outline glyph when not.
  well: {
    width: WELL,
    height: WELL,
    borderRadius: WELL / 2,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.05)",
  },
  glyph: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  // The one white disc, drawn under the wells and moved between them.
  indicator: {
    position: "absolute",
    left: WELL_GAP,
    top: WELL_GAP,
    width: WELL,
    height: WELL,
    borderRadius: WELL / 2,
    backgroundColor: "#FFFFFF",
  },
  tabDot: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
  },
})
