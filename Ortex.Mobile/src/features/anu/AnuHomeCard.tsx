import { useNavigation } from "@react-navigation/native"
import React from "react"
import { Animated, ScrollView, StyleSheet, Text } from "react-native"
import { SmoothView as View, SmoothPressable as Pressable } from "@/ui/SmoothView"

import { canAccess, isAdmin } from "@/domain/modules"
import { feedback } from "@/lib/feedback"
import type { StackScreenProps } from "@/navigation/types"
import { useAuth } from "@/store/AuthContext"
import { useTheme } from "@/store/ThemeContext"
import { state } from "@/theme/tokens"
import { fontFamily } from "@/theme/typography"
import Icon, { type IconName } from "@/ui/Icon"
import GeminiGlow from "@/ui/GeminiGlow"
import OrtyDisc from "@/ui/OrtyDisc"
import { useReducedMotion } from "@/ui/motion"
import { Card } from "@/ui/OneUi"

/**
 * Orty on Home: the ask bar at the top, and a "Try asking" row of question chips
 * lower down that open Orty and ask straight away. The questions are ones her
 * tools can answer for that person: sales and admins about leads, quotes and the
 * month; everyone else what she can do, plus the catalogue or customers when they
 * hold those modules. Flat, no shadow, Hinglish to match her voice.
 */

type Ask = { label: string; ask: string; icon: IconName; hint: string }

const SALES: Ask[] = [
  {
    label: "What is pending today?",
    ask: "What is pending for me today?",
    icon: "bell",
    hint: "what is pending",
  },
  {
    label: "Quotes expiring soon",
    ask: "Which quotations are about to expire?",
    icon: "quote",
    hint: "expiring quotes",
  },
  {
    label: "Sales this month",
    ask: "How are sales going this month?",
    icon: "insights",
    hint: "this month",
  },
]
// Without lead or quote access Anu can only search the catalogue and customers,
// so each of those asks shows only with its module; the help ask always does.
const HELP: Ask = {
  label: "What can Orty do?",
  ask: "What can you do for me?",
  icon: "assistant",
  hint: "what I can do",
}
const PRODUCTS: Ask = {
  label: "Lanyard rate",
  ask: "What is the rate of a satin lanyard?",
  icon: "product",
  hint: "a lanyard rate",
}
const CUSTOMERS: Ask = {
  label: "Find a customer",
  ask: "I need to find a customer",
  icon: "customer",
  hint: "a customer",
}
const ADMIN: Ask[] = [
  { label: "What is pending today?", ask: "What is pending today?", icon: "bell", hint: "what is pending" },
  {
    label: "Sales this month",
    ask: "How are sales going this month?",
    icon: "insights",
    hint: "this month",
  },
  {
    label: "Quotes expiring soon",
    ask: "Which quotations are about to expire?",
    icon: "quote",
    hint: "expiring quotes",
  },
]

/** The questions this person's Orty can answer (their role and modules decide). */
function useAsks(): Ask[] {
  const { profile } = useAuth()
  return isAdmin(profile)
    ? ADMIN
    : canAccess(profile, "quotations") || canAccess(profile, "enquiries") || canAccess(profile, "voice-leads")
    ? SALES
    : [
        HELP,
        ...(canAccess(profile, "products") ? [PRODUCTS] : []),
        ...(canAccess(profile, "customers") ? [CUSTOMERS] : []),
      ]
}

/** What the bar's hint line cycles through: what she searches, then what she answers. */
function useHints(asks: Ask[]): string[] {
  const { profile } = useAuth()
  const search =
    isAdmin(profile) || canAccess(profile, "quotations") || canAccess(profile, "enquiries")
      ? "find a lead"
      : canAccess(profile, "products") || canAccess(profile, "customers")
      ? "find a product"
      : null
  return React.useMemo(() => [...(search ? [search] : []), ...asks.map((a) => a.hint)], [search, asks])
}

/**
 * A Gemini-style ask bar for the top of Home: one rounded grey field with a
 * spark, "Ask Orty", and a mic. It is a button, not an input: it opens Orty
 * (the keyboard or the voice start there).
 */
const BAR_HEIGHT = 54

export function AskOrtyBar() {
  const t = useTheme()
  const navigation = useNavigation<StackScreenProps<"Tabs">["navigation"]>()
  const hints = useHints(useAsks())
  const still = useReducedMotion()
  const [i, setI] = React.useState(0)
  const fade = React.useRef(new Animated.Value(1)).current
  // Every 3.2s the hint fades out, swaps and fades back in. Held on the first
  // hint under reduce-motion.
  React.useEffect(() => {
    if (still || hints.length < 2) return
    const id = setInterval(() => {
      Animated.timing(fade, { toValue: 0, duration: 220, useNativeDriver: true }).start(() => {
        setI((n) => (n + 1) % hints.length)
        Animated.timing(fade, { toValue: 1, duration: 220, useNativeDriver: true }).start()
      })
    }, 3200)
    return () => clearInterval(id)
  }, [still, hints.length, fade])
  return (
    <View style={styles.barWrap}>
      <GeminiGlow height={BAR_HEIGHT}>
        <Pressable
          onPress={() => {
            feedback.tap()
            navigation.navigate("Alisha")
          }}
          accessibilityRole="button"
          accessibilityLabel="Ask Orty"
          style={({ pressed }) => [
            styles.bar,
            { backgroundColor: t.surfaceRaised, opacity: pressed ? 0.85 : 1 },
          ]}
        >
          <OrtyDisc size={40} hole={t.surfaceRaised} />
          <View style={styles.barCopy}>
            <Text style={[styles.barText, { color: t.text }]} numberOfLines={1}>
              Ask <Text style={{ color: t.primary }}>Orty</Text>
            </Text>
            <Animated.Text
              style={[styles.barText, styles.barHint, { color: t.text, opacity: fade }]}
              numberOfLines={1}
            >
              {hints[i % hints.length] ?? "anything"}
            </Animated.Text>
          </View>
          <View style={[styles.barMic, { backgroundColor: t.primary }]}>
            <Icon name="voice" size={20} color="#FFFFFF" variant="Bold" />
          </View>
        </Pressable>
      </GeminiGlow>
    </View>
  )
}

export default function AnuHomeCard() {
  const t = useTheme()
  const navigation = useNavigation<StackScreenProps<"Tabs">["navigation"]>()
  const asks = useAsks()

  const open = (ask?: string) => {
    feedback.tap()
    navigation.navigate("Alisha", ask ? { ask } : undefined)
  }

  return (
    <Card style={styles.card}>
      <Text style={[styles.heading, { color: t.text }]}>Ask Orty</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.asks}>
        {asks.map((x) => (
          <Pressable
            key={x.label}
            onPress={() => open(x.ask)}
            accessibilityRole="button"
            accessibilityLabel={`Ask Orty: ${x.label}`}
            style={({ pressed }) => [
              styles.ask,
              { backgroundColor: t.divider, opacity: pressed ? state.pressedOpacity : 1 },
            ]}
          >
            <Text style={[styles.askText, { color: t.text }]}>{x.label}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </Card>
  )
}

const styles = StyleSheet.create({
  barWrap: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 0 },
  bar: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10, paddingLeft: 6, paddingRight: 6 },
  barCopy: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 6 },
  barText: { fontFamily: fontFamily.accent, fontSize: 20, lineHeight: 26 },
  barHint: { flex: 1 },
  barMic: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  card: { paddingTop: 14, paddingBottom: 14 },
  heading: {
    fontFamily: fontFamily.medium,
    fontSize: 20,
    lineHeight: 26,
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  asks: { gap: 8, paddingHorizontal: 16 },
  ask: { borderRadius: 999, paddingHorizontal: 16, paddingVertical: 10 },
  askText: { fontFamily: fontFamily.medium, fontSize: 14, lineHeight: 19 },
})
