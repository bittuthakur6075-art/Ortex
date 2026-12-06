import React from "react"
import { Animated, Easing, StyleSheet, View } from "react-native"
import Svg, { Circle, Defs, LinearGradient, RadialGradient, Stop } from "react-native-svg"

import { useReducedMotion } from "@/ui/motion"

/**
 * Orty's mark: a full disc, after the OriginOS update disc, in blue and purple.
 * A thick ring with a blue to violet sweep, a deeper band round a small hole in
 * the middle, and a soft light that keeps the edge from looking printed. The
 * colours turn slowly (one turn every 8s) so the light travels round the ring,
 * and the band breathes a little. Flat: nothing drawn outside the circle. Under
 * reduce-motion it holds still.
 *
 * `hole` is the colour of the centre, the surface the disc sits on.
 */

const SWEEP = ["#2F6BFF", "#4F6DFF", "#7A5CF6", "#A65CF0"]

export default function OrtyDisc({ size = 40, hole = "#FFFFFF" }: { size?: number; hole?: string }) {
  const still = useReducedMotion()
  const spin = React.useRef(new Animated.Value(0)).current
  const breathe = React.useRef(new Animated.Value(0)).current
  React.useEffect(() => {
    if (still) return
    const a = Animated.loop(
      Animated.timing(spin, { toValue: 1, duration: 8000, easing: Easing.linear, useNativeDriver: true }),
    )
    const b = Animated.loop(
      Animated.sequence([
        Animated.timing(breathe, {
          toValue: 1,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(breathe, {
          toValue: 0,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    )
    a.start()
    b.start()
    return () => {
      a.stop()
      b.stop()
    }
  }, [still, spin, breathe])

  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] })
  const bandScale = breathe.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] })

  return (
    <View
      style={{ width: size, height: size }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {/* The ring: the gradient turns, so the light runs round it. */}
      <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ rotate }] }]}>
        <Svg width={size} height={size} viewBox="0 0 100 100">
          <Defs>
            <LinearGradient id="orty-sweep" x1="0" y1="0" x2="1" y2="1">
              {SWEEP.map((c, i) => (
                <Stop key={c} offset={i / (SWEEP.length - 1)} stopColor={c} />
              ))}
            </LinearGradient>
            <RadialGradient id="orty-soft" cx="0.32" cy="0.28" r="0.75">
              <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0.38" />
              <Stop offset="0.55" stopColor="#FFFFFF" stopOpacity="0.06" />
              <Stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Circle cx="50" cy="50" r="50" fill="url(#orty-sweep)" />
          <Circle cx="50" cy="50" r="50" fill="url(#orty-soft)" />
        </Svg>
      </Animated.View>

      {/* The deeper band round the hole, breathing slightly. */}
      <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ scale: bandScale }] }]}>
        <Svg width={size} height={size} viewBox="0 0 100 100">
          <Defs>
            <LinearGradient id="orty-band" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0.55" />
              <Stop offset="1" stopColor="#FFFFFF" stopOpacity="0.25" />
            </LinearGradient>
          </Defs>
          <Circle cx="50" cy="50" r="30" fill="none" stroke="url(#orty-band)" strokeWidth="5" />
        </Svg>
      </Animated.View>

      {/* The hole: still, the colour of the surface under the disc. */}
      <Svg width={size} height={size} viewBox="0 0 100 100" style={StyleSheet.absoluteFill}>
        <Circle cx="50" cy="50" r="17" fill={hole} />
      </Svg>
    </View>
  )
}
