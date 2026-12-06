import React from "react"
import { Animated, Dimensions, Pressable, StyleSheet, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import { useTheme } from "@/store/ThemeContext"
import { gutter } from "@/theme/tokens"
import Icon from "@/ui/Icon"
import MainHeader from "@/ui/MainHeader"
import { isReducedMotion } from "@/ui/motion"
import Skeleton, { SkeletonList, SkeletonPanel } from "@/ui/Skeleton"

/**
 * Pages build AFTER they arrive, not while they slide in.
 *
 * A push is One UI's 420ms parallax slide (res/anim/rns_ios_from_right_*), run
 * on the native thread. Mounting a real page in the same moment (a list of a
 * thousand leads, a quotation's tax engine, a hero gallery) keeps the JS thread
 * busy for exactly those frames, and the slide stutters or starts late. So a
 * deferred screen first draws a placeholder that costs nothing: the real header
 * (back arrow and title, so the page is never a dead end) over the skeleton of
 * its body. When native-stack reports `transitionEnd` the real page mounts and
 * fades in over 180ms. A timer stands in if the event never comes (no animation,
 * the first screen, reduce motion).
 */

type Kind = "page" | "list" | "hero" | "banner"

type Placeholder<P> = {
  kind?: Kind
  /** The page's own header title, so the header does not change when it mounts. */
  title?: string | ((params: P) => string)
}

/** The push is 420ms; this only fires when transitionEnd does not. */
const FALLBACK_MS = 650
const FADE_MS = 180

type ScreenProps = {
  navigation: {
    goBack: () => void
    addListener: (event: "transitionEnd", cb: (e: { data?: { closing?: boolean } }) => void) => () => void
  }
  route: { params?: unknown }
}

export function deferred<P extends ScreenProps>(
  Screen: React.ComponentType<P>,
  placeholder: Placeholder<NonNullable<P["route"]["params"]>> = {},
) {
  function Deferred(props: P) {
    const [ready, setReady] = React.useState(isReducedMotion)
    // The placeholder stays UNDER the arriving page until it is fully opaque, so
    // the shared header never dips while the page fades in over it.
    const [settled, setSettled] = React.useState(ready)
    const fade = React.useRef(new Animated.Value(ready ? 1 : 0)).current
    const { navigation } = props

    React.useEffect(() => {
      if (ready) return
      const done = () => setReady(true)
      const off = navigation.addListener("transitionEnd", (e) => {
        if (!e.data?.closing) done()
      })
      const timer = setTimeout(done, FALLBACK_MS)
      return () => {
        off()
        clearTimeout(timer)
      }
    }, [ready, navigation])

    React.useEffect(() => {
      if (!ready) return
      Animated.timing(fade, { toValue: 1, duration: FADE_MS, useNativeDriver: true }).start(() =>
        setSettled(true),
      )
    }, [ready, fade])

    const params = (props.route.params ?? {}) as NonNullable<P["route"]["params"]>
    const title =
      typeof placeholder.title === "function" ? placeholder.title(params) : placeholder.title ?? ""
    const stand = settled ? null : (
      <TransitionPlaceholder
        kind={placeholder.kind ?? "page"}
        title={title}
        onBack={() => navigation.goBack()}
      />
    )
    if (!ready) return stand
    return (
      <View style={styles.fill}>
        {stand && <View style={StyleSheet.absoluteFill}>{stand}</View>}
        <Animated.View style={[styles.fill, { opacity: fade }]}>
          <Screen {...props} />
        </Animated.View>
      </View>
    )
  }
  Deferred.displayName = `Deferred(${Screen.displayName || Screen.name || "Screen"})`
  return Deferred
}

function TransitionPlaceholder({ kind, title, onBack }: { kind: Kind; title: string; onBack: () => void }) {
  const t = useTheme()
  const insets = useSafeAreaInsets()

  // The catalogue record pages (ui/HeroDetail): the photo runs under the status
  // bar and Back sits on it in a glass well.
  if (kind === "hero" || kind === "banner") {
    const height = Math.round(Dimensions.get("window").width * (kind === "hero" ? 0.75 : 0.5))
    return (
      <View style={[styles.fill, { backgroundColor: t.surface }]}>
        <Skeleton height={height} radius={0} />
        <Pressable
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel="Back"
          hitSlop={8}
          style={[styles.glass, { top: insets.top + 8, backgroundColor: t.surface }]}
        >
          <Icon name="back" size={22} color={t.text} />
        </Pressable>
        <View style={styles.band} />
        <SkeletonPanel head={false} lines={3} />
        <SkeletonPanel lines={2} />
      </View>
    )
  }

  return (
    <View style={[styles.fill, { backgroundColor: t.surface, paddingTop: insets.top }]}>
      <MainHeader title={title} onBack={onBack} />
      {kind === "list" ? (
        <SkeletonList count={8} />
      ) : (
        <>
          <SkeletonPanel lines={3} />
          <SkeletonPanel lines={2} />
          <SkeletonPanel lines={3} />
        </>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  glass: {
    position: "absolute",
    left: gutter - 4,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  band: { height: 3 },
})
