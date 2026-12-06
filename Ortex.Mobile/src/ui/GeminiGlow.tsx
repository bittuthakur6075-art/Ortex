import React from "react"
import { Animated, Easing, PixelRatio, StyleSheet, type LayoutChangeEvent, View } from "react-native"
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg"

import { useReducedMotion } from "@/ui/motion"

/** Gemini's blue, violet, rose and amber, back to blue so the ring has no seam. */
const STOPS = ["#4285F4", "#9B72CB", "#D96570", "#F5A623", "#4285F4"]
const SECONDS = 3.6

/**
 * Wraps a pill in a thin Gemini-colour border (no glow, no halo). A square
 * gradient, big enough to cover the pill whatever its turn, spins clockwise
 * behind it and is clipped to the pill, so only the `edge` ring shows. Each turn
 * eases in and out, quick through the middle and slow at the ends. The child
 * sits on top, inset by `edge`. Holds still under reduce-motion.
 */
/** Round a size to whole device pixels, so a thin edge is drawn full strength on all four sides. */
const snap = (v: number) =>
  Math.max(1 / PixelRatio.get(), Math.round(v * PixelRatio.get()) / PixelRatio.get())

export default function GeminiGlow({
  children,
  height: wanted,
  edge: wantedEdge = 1,
}: {
  children: React.ReactNode
  height: number
  edge?: number
}) {
  const height = snap(wanted)
  const edge = snap(wantedEdge)
  const [width, setWidth] = React.useState(0)
  const still = useReducedMotion()
  const turn = React.useRef(new Animated.Value(0)).current
  React.useEffect(() => {
    if (still || !width) return
    turn.setValue(0)
    const loop = Animated.loop(
      Animated.timing(turn, {
        toValue: 1,
        duration: SECONDS * 1000,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      }),
    )
    loop.start()
    return () => loop.stop()
  }, [turn, width, still])
  const radius = height / 2
  const side = Math.ceil(Math.hypot(width, height))
  const spin = turn.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] })
  const onLayout = (e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width))
  return (
    <View style={{ height }} onLayout={onLayout}>
      {width ? (
        <View
          style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: "hidden" }]}
          pointerEvents="none"
        >
          <Animated.View
            style={{
              position: "absolute",
              width: side,
              height: side,
              left: (width - side) / 2,
              top: (height - side) / 2,
              transform: [{ rotate: spin }],
            }}
          >
            <Svg width={side} height={side}>
              <Defs>
                <LinearGradient id="gemini-ring" x1="0" y1="0" x2="1" y2="0">
                  {STOPS.map((c, i) => (
                    <Stop key={i} offset={i / (STOPS.length - 1)} stopColor={c} />
                  ))}
                </LinearGradient>
              </Defs>
              <Rect x="0" y="0" width={side} height={side} fill="url(#gemini-ring)" />
            </Svg>
          </Animated.View>
        </View>
      ) : null}
      <View
        style={{
          position: "absolute",
          top: edge,
          left: edge,
          right: edge,
          bottom: edge,
          borderRadius: radius - edge,
          overflow: "hidden",
        }}
      >
        {children}
      </View>
    </View>
  )
}
