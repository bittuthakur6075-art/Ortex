import React from "react"
import {
  StyleSheet,
  type PressableProps,
  type StyleProp,
  type ViewProps,
  type ViewStyle,
  View,
  Pressable,
} from "react-native"

import { SquircleBackground } from "@/ui/Squircle"

/**
 * `View` and `Pressable` with Figma's 100% corner smoothing, on both platforms.
 *
 * A file that imports these under the names View and Pressable keeps writing the same
 * styles: when one has a plain rounded corner with a background or a border, the fill,
 * border and corners are drawn as a squircle behind the content instead (layout is
 * unchanged: a border stays as a transparent one, so the content sits where it did).
 * Left to the platform: pills and circles (the squircle is the same shape), views that
 * clip their children (overflow hidden), dashed or one-sided borders, and animated
 * styles.
 */

export type ViewHandle = InstanceType<typeof View>

type Spec = {
  style: ViewStyle
  fill?: string
  stroke?: string
  strokeWidth: number
  radius: number
  radii?: [number, number, number, number]
}

const PILL = 100

function specOf(input: StyleProp<ViewStyle>): Spec | null {
  const flat = StyleSheet.flatten(input) as ViewStyle | undefined
  if (!flat) return null
  const base = typeof flat.borderRadius === "number" ? flat.borderRadius : 0
  const tl = typeof flat.borderTopLeftRadius === "number" ? flat.borderTopLeftRadius : base
  const tr = typeof flat.borderTopRightRadius === "number" ? flat.borderTopRightRadius : base
  const br = typeof flat.borderBottomRightRadius === "number" ? flat.borderBottomRightRadius : base
  const bl = typeof flat.borderBottomLeftRadius === "number" ? flat.borderBottomLeftRadius : base
  const biggest = Math.max(tl, tr, br, bl)
  if (biggest <= 0 || biggest >= PILL || flat.overflow === "hidden") return null
  if (flat.borderStyle && flat.borderStyle !== "solid") return null
  // A one-sided border cannot be drawn as one outline.
  if (
    flat.borderTopWidth !== undefined ||
    flat.borderBottomWidth !== undefined ||
    flat.borderLeftWidth !== undefined ||
    flat.borderRightWidth !== undefined ||
    flat.borderStartWidth !== undefined ||
    flat.borderEndWidth !== undefined
  )
    return null
  const fill = typeof flat.backgroundColor === "string" ? flat.backgroundColor : undefined
  const strokeWidth = typeof flat.borderWidth === "number" ? flat.borderWidth : 0
  const stroke = typeof flat.borderColor === "string" && strokeWidth > 0 ? flat.borderColor : undefined
  if (!fill && !stroke) return null
  // A circle is the same shape smoothed or not: leave it to the platform (and off the SVG).
  const w = typeof flat.width === "number" ? flat.width : undefined
  const h = typeof flat.height === "number" ? flat.height : undefined
  if (w !== undefined && h !== undefined && base >= Math.min(w, h) / 2) return null
  const style: ViewStyle = { ...flat }
  delete style.backgroundColor
  delete style.borderRadius
  delete style.borderTopLeftRadius
  delete style.borderTopRightRadius
  delete style.borderBottomRightRadius
  delete style.borderBottomLeftRadius
  if (strokeWidth > 0) style.borderColor = "transparent"
  const uniform = tl === tr && tr === br && br === bl
  return { style, fill, stroke, strokeWidth, radius: biggest, radii: uniform ? undefined : [tl, tr, br, bl] }
}

function Layer({ spec }: { spec: Spec }) {
  return (
    <SquircleBackground
      fill={spec.fill}
      stroke={spec.stroke}
      strokeWidth={spec.strokeWidth}
      radius={spec.radius}
      radii={spec.radii}
    />
  )
}

export const SmoothView = React.forwardRef<ViewHandle, ViewProps>(function SmoothView(
  { style, children, ...rest },
  ref,
) {
  const spec = specOf(style)
  if (!spec) {
    return (
      <View ref={ref} style={style} {...rest}>
        {children}
      </View>
    )
  }
  return (
    <View ref={ref} style={spec.style} {...rest}>
      <Layer spec={spec} />
      {children}
    </View>
  )
})

export const SmoothPressable = React.forwardRef<ViewHandle, PressableProps>(function SmoothPressable(
  { style, children, ...rest },
  ref,
) {
  const resolve = (state: Parameters<Extract<PressableProps["style"], Function>>[0]) =>
    typeof style === "function" ? style(state) : style
  return (
    <Pressable
      ref={ref}
      {...rest}
      style={(state) => {
        const spec = specOf(resolve(state) as StyleProp<ViewStyle>)
        return spec ? spec.style : (resolve(state) as StyleProp<ViewStyle>)
      }}
    >
      {(state) => {
        const spec = specOf(resolve(state) as StyleProp<ViewStyle>)
        return (
          <>
            {spec ? <Layer spec={spec} /> : null}
            {typeof children === "function" ? children(state) : children}
          </>
        )
      }}
    </Pressable>
  )
})
