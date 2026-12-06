import { getSvgPath } from "figma-squircle"
import React from "react"
import { View, type StyleProp, type ViewStyle } from "react-native"
import { ClipPath, Defs, Image as SvgImage, Path, Svg } from "react-native-svg"

/**
 * A photo clipped to Figma's 100% corner smoothing. `SquircleBackground` only
 * paints behind content and cannot clip it, so a picture needs its own clip:
 * the same `figma-squircle` path, used as an SVG clipPath around the image.
 * Fixed size, because the path is built from real pixels.
 */
export default function SquircleImage({
  uri,
  size,
  radius,
  style,
}: {
  uri: string
  size: number
  radius: number
  style?: StyleProp<ViewStyle>
}) {
  const path = React.useMemo(
    () => getSvgPath({ width: size, height: size, cornerRadius: radius, cornerSmoothing: 1 }),
    [size, radius],
  )
  return (
    <View style={[{ width: size, height: size }, style]} pointerEvents="none">
      <Svg width={size} height={size}>
        <Defs>
          <ClipPath id="squircle">
            <Path d={path} />
          </ClipPath>
        </Defs>
        <SvgImage
          href={{ uri }}
          width={size}
          height={size}
          preserveAspectRatio="xMidYMid slice"
          clipPath="url(#squircle)"
        />
      </Svg>
    </View>
  )
}
