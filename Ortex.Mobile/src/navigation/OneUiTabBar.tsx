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

/**
 * The bottom navigation: a compact floating pill, #010101 in both themes, icons
 * only, centred above the bottom edge and hugging its icons. Each tab is a round
 * well: the selected one white with a filled blue glyph, the others a faint white
 * disc with an outline glyph. Flat, no shadow. Each button keeps its name as its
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
        {navState.routes.map((route, index) => {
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
              <View
                style={[styles.well, { backgroundColor: focused ? "#FFFFFF" : "rgba(255,255,255,0.05)" }]}
              >
                <Icon
                  name={name}
                  size={24}
                  color={focused ? c.primary : "#FFFFFF"}
                  variant={focused ? "Bold" : "Linear"}
                />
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
  well: { width: WELL, height: WELL, borderRadius: WELL / 2, alignItems: "center", justifyContent: "center" },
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
