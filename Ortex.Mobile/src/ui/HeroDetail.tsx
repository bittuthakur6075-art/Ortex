import { Image } from "expo-image"
import React from "react"
import { Animated, Dimensions, ScrollView, StyleSheet, Text } from "react-native"
import { SmoothView as View, SmoothPressable as Pressable } from "@/ui/SmoothView"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import { feedback } from "@/lib/feedback"
import { useTheme } from "@/store/ThemeContext"
import { border, gutter, radius, size as sizes, spacing } from "@/theme/tokens"
import { font, textVariants } from "@/theme/typography"
import Icon, { type IconName } from "@/ui/Icon"
import ImageViewer from "@/ui/ImageViewer"
import PopupMenu, { type MenuItem } from "@/ui/PopupMenu"

/**
 * The catalogue record page: product, category and work photo all read the same
 * way. The photo is the top of the page (tap it for full screen); a glass bar
 * rides over it with Back and an upright overflow menu, and fills in with the
 * record's name once the content reaches it. Below: a name, a line of chips, a
 * flat two-column fact grid, then the page's own panels.
 *
 * The page keeps everything that is its own (facts, panels, footer, menu items);
 * this owns the hero, the bar, the menu sheet and the viewer.
 */

/** The distance the name takes to hand over to the app bar title. */
const COLLAPSE = 180

export type Fact = { label: string; value: string; copyable?: boolean }

export default function HeroDetail({
  name,
  images,
  heroRatio = 0.75,
  emptyIcon = "image",
  emptyLabel = "No photo yet",
  onBack,
  menu,
  footer,
  children,
}: {
  /** Shown in the bar once the hero has scrolled away. */
  name: string
  images: string[]
  /** Hero height as a share of the screen width: 0.75 is a 4:3 photo, 0.5 a banner. */
  heroRatio?: number
  emptyIcon?: IconName
  emptyLabel?: string
  onBack: () => void
  /** The overflow sheet's rows. No rows, no dots. */
  menu: MenuItem[]
  /** Pinned under the page (the product's price and Add to Quote). */
  footer?: React.ReactNode
  children: React.ReactNode
}) {
  const t = useTheme()
  const insets = useSafeAreaInsets()
  const scrollY = React.useRef(new Animated.Value(0)).current
  const [page, setPage] = React.useState(0)
  const [viewer, setViewer] = React.useState(false)
  const [menuOpen, setMenuOpen] = React.useState(false)
  // The footer floats over the page, so the page reserves its measured height
  // or the last lines sit behind it with no way to scroll further.
  const [footerH, setFooterH] = React.useState(0)

  const width = Dimensions.get("window").width
  const heroHeight = Math.round(width * heroRatio)

  const barFill = scrollY.interpolate({
    inputRange: [COLLAPSE * 0.6, COLLAPSE],
    outputRange: [0, 1],
    extrapolate: "clamp",
  })
  // The photo drifts at half speed going up, and grows into an over-pull going
  // down instead of leaving a white gap above it.
  const heroShift = scrollY.interpolate({
    inputRange: [0, heroHeight],
    outputRange: [0, heroHeight * 0.5],
    extrapolate: "clamp",
  })
  const heroScale = scrollY.interpolate({
    inputRange: [-heroHeight, 0],
    outputRange: [2.2, 1],
    extrapolateRight: "clamp",
  })

  // Wrap every row so the sheet closes before the row's own action runs.
  const items = menu.map((m) => ({
    ...m,
    onPress: () => {
      setMenuOpen(false)
      m.onPress()
    },
  }))

  return (
    <View style={[styles.root, { backgroundColor: t.surface }]}>
      <Animated.ScrollView
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
          useNativeDriver: true,
        })}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingBottom: (footer ? footerH : insets.bottom) + spacing.lg }}
        keyboardShouldPersistTaps="handled"
      >
        <Animated.View
          style={[
            styles.hero,
            {
              height: heroHeight,
              backgroundColor: t.surfaceInset,
              transform: [{ translateY: heroShift }, { scale: heroScale }],
            },
          ]}
        >
          {images.length > 0 ? (
            <Pressable
              accessibilityRole="imagebutton"
              accessibilityLabel="View photo full screen"
              onPress={() => {
                feedback.tap()
                setViewer(true)
              }}
            >
              {images.length > 1 ? (
                <ScrollView
                  horizontal
                  pagingEnabled
                  showsHorizontalScrollIndicator={false}
                  onMomentumScrollEnd={(e) =>
                    setPage(Math.round(e.nativeEvent.contentOffset.x / Math.max(1, width)))
                  }
                >
                  {images.map((uri) => (
                    <Image
                      accessible={false}
                      key={uri}
                      source={{ uri }}
                      style={{ width, height: heroHeight }}
                      contentFit="cover"
                      transition={140}
                    />
                  ))}
                </ScrollView>
              ) : (
                <Image
                  accessible={false}
                  source={{ uri: images[0] }}
                  style={{ width, height: heroHeight }}
                  contentFit="cover"
                  transition={140}
                />
              )}
            </Pressable>
          ) : (
            <View style={styles.heroEmpty}>
              <Icon name={emptyIcon} size={44} color={t.textFaint} variant="Bulk" />
              <Text style={[styles.heroEmptyText, { color: t.textTertiary }]}>{emptyLabel}</Text>
            </View>
          )}

          {images.length > 1 && (
            <>
              <View style={styles.counter}>
                <Text style={styles.counterText}>
                  {page + 1}/{images.length}
                </Text>
              </View>
              <View style={styles.dots}>
                {images.map((uri, i) => (
                  <View
                    key={uri}
                    style={[
                      styles.dot,
                      {
                        backgroundColor: i === page ? "#FFFFFF" : "rgba(255,255,255,0.45)",
                        width: i === page ? 18 : 6,
                      },
                    ]}
                  />
                ))}
              </View>
            </>
          )}
        </Animated.View>

        {children}
      </Animated.ScrollView>

      {/* Glass over the photo, a bar once the content has reached it. */}
      <View
        style={[styles.bar, { paddingTop: insets.top, height: insets.top + sizes.appBar }]}
        pointerEvents="box-none"
      >
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { backgroundColor: t.surface, opacity: barFill }]}
        />
        <Animated.View
          pointerEvents="none"
          style={[styles.barRule, { backgroundColor: t.divider, opacity: barFill }]}
        />
        <GlassButton icon="back" label="Back" onPress={onBack} filled={barFill} />
        <Animated.Text
          numberOfLines={1}
          style={[styles.barTitle, textVariants.appBarTitleBack, { color: t.text, opacity: barFill }]}
        >
          {name}
        </Animated.Text>
        {items.length > 0 && (
          <GlassButton
            icon="more"
            rotate
            label="More actions"
            onPress={() => {
              feedback.tap()
              setMenuOpen(true)
            }}
            filled={barFill}
          />
        )}
      </View>

      {!!footer && (
        <View
          onLayout={(e) => setFooterH(e.nativeEvent.layout.height)}
          style={[
            styles.footer,
            {
              backgroundColor: t.surface,
              borderTopColor: t.border,
              paddingBottom: insets.bottom + spacing.sm,
            },
          ]}
        >
          {footer}
        </View>
      )}

      <PopupMenu visible={menuOpen} onClose={() => setMenuOpen(false)} items={items} />

      <ImageViewer
        visible={viewer}
        images={images}
        index={page}
        onIndexChange={setPage}
        onClose={() => setViewer(false)}
      />
    </View>
  )
}

/**
 * A bar button that reads against a photo AND against the bar it becomes: a
 * circle of the page's surface that fades out as the bar fills in behind it.
 */
function GlassButton({
  icon,
  label,
  onPress,
  filled,
  rotate = false,
}: {
  icon: IconName
  label: string
  onPress: () => void
  filled: Animated.AnimatedInterpolation<number>
  /** Turns the glyph a quarter: the overflow dots stand upright. */
  rotate?: boolean
}) {
  const t = useTheme()
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      style={({ pressed }) => [styles.glass, { opacity: pressed ? 0.6 : 1 }]}
    >
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          styles.glassFill,
          {
            backgroundColor: t.surface,
            opacity: filled.interpolate({ inputRange: [0, 1], outputRange: [0.9, 0] }),
          },
        ]}
      />
      <View style={rotate ? styles.rotated : undefined}>
        <Icon name={icon} size={22} color={t.text} />
      </View>
    </Pressable>
  )
}

/** The record's name under the photo: 20 semibold. */
export function HeroName({ children }: { children: React.ReactNode }) {
  const t = useTheme()
  return <Text style={[styles.name, { color: t.text }]}>{children}</Text>
}

/** A pill under the name. */
export function HeroChip({
  icon,
  label,
  tone = "primary",
}: {
  icon: IconName
  label: string
  tone?: "primary" | "neutral" | "success" | "warning"
}) {
  const t = useTheme()
  const bg = { primary: t.iconWell, neutral: t.surfaceInset, success: t.successBg, warning: t.warningBg }[
    tone
  ]
  const ink = {
    primary: t.primary,
    neutral: t.textSecondary,
    success: t.successText,
    warning: t.warningText,
  }[tone]
  return (
    <View style={[styles.chip, { backgroundColor: bg }]}>
      <Icon name={icon} size={13} color={ink} variant="Bulk" />
      <Text style={[styles.chipText, { color: ink }]}>{label}</Text>
    </View>
  )
}

export function HeroChips({ children }: { children: React.ReactNode }) {
  return <View style={styles.chipLine}>{children}</View>
}

/** The facts, flat and two to a line, a hairline above each pair. Long press copies a copyable one. */
export function FactGrid({ facts, onCopy }: { facts: Fact[]; onCopy?: (f: Fact) => void }) {
  const t = useTheme()
  if (!facts.length) return null
  return (
    <View style={styles.grid}>
      {facts.map((f) => {
        const copyable = !!f.copyable && !!onCopy
        return (
          <Pressable
            key={f.label}
            disabled={!copyable}
            accessibilityRole={copyable ? "button" : "text"}
            accessibilityHint={copyable ? "Long press to copy" : undefined}
            onLongPress={copyable ? () => onCopy!(f) : undefined}
            delayLongPress={320}
            style={({ pressed }) => [styles.cell, { borderTopColor: t.divider, opacity: pressed ? 0.7 : 1 }]}
          >
            <Text style={[textVariants.tileLabel, { color: t.textSecondary }]}>{f.label.toUpperCase()}</Text>
            <Text numberOfLines={2} style={[styles.cellValue, { color: t.text }]}>
              {f.value}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  rotated: { transform: [{ rotate: "90deg" }] },

  bar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    gap: 2,
  },
  barTitle: { flex: 1, marginHorizontal: 8 },
  // 1dp: a true hairline is one physical pixel and invisible in the hand.
  barRule: { position: "absolute", left: 0, right: 0, bottom: 0, height: border.hairline },
  glass: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  glassFill: { borderRadius: 20 },

  hero: { width: "100%", overflow: "hidden" },
  heroEmpty: { flex: 1, alignItems: "center", justifyContent: "center", gap: 8 },
  heroEmptyText: { fontSize: 13, fontFamily: font.medium },
  counter: {
    position: "absolute",
    right: gutter,
    bottom: 22,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  counterText: { color: "#FFFFFF", fontSize: 12, fontFamily: font.medium },
  dots: {
    position: "absolute",
    bottom: 26,
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "center",
    gap: 5,
  },
  dot: { height: 6, borderRadius: 3 },

  name: { fontSize: 20, lineHeight: 26, fontFamily: font.semibold },
  chipLine: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.pill,
  },
  chipText: { fontSize: 12.5, fontFamily: font.medium },

  grid: { flexDirection: "row", flexWrap: "wrap", columnGap: spacing.lg, marginTop: spacing.md },
  cell: {
    width: "47%",
    flexGrow: 1,
    paddingVertical: spacing.md - 2,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  cellValue: { marginTop: 2, fontSize: 16, lineHeight: 22, fontFamily: font.semibold },

  footer: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: gutter,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
})
