import React from "react"
import { Dimensions, Share, StyleSheet, Text } from "react-native"
import { SmoothView as View } from "@/ui/SmoothView"

import { type Row, type Work } from "@/domain/schema"
import { useCollection } from "@/hooks/useCollection"
import { feedback } from "@/lib/feedback"
import type { StackScreenProps } from "@/navigation/types"
import { useTheme } from "@/store/ThemeContext"
import { gutter, spacing } from "@/theme/tokens"
import { textVariants } from "@/theme/typography"
import { Button, DetailSkeleton, Panel, PanelBand, RecordActivityPanel, useToast } from "@/ui"
import HeroDetail, { FactGrid, HeroChip, HeroChips, HeroName } from "@/ui/HeroDetail"

/**
 * One photo in the website's work gallery.
 *
 * The record IS the photograph, so the photograph gets the page: full-bleed at
 * the top, and a tap opens it full-screen on black, because the thing a rep
 * actually does with a work photo is hold the phone up and show it to somebody.
 * Everything else — the caption the site prints under it, the alt text a screen
 * reader will read, where it sits in the gallery — is a fact below.
 *
 * Like the category page, this exists so that LOOKING at a gallery item no
 * longer means opening its editor.
 */
export default function WorkDetailScreen({ route, navigation }: StackScreenProps<"WorkDetail">) {
  const t = useTheme()
  const { items, loading } = useCollection<Work & Row>("work")
  const toast = useToast()

  const photo = items.find((w) => w.id === route.params.id)

  const width = Dimensions.get("window").width
  const heroHeight = Math.round(width * 0.75)

  if (!photo && loading) {
    return <DetailSkeleton onBack={() => navigation.goBack()} hero={heroHeight} panels={[3, 2]} />
  }

  if (!photo) {
    return (
      <View style={[styles.root, styles.centre, { backgroundColor: t.surface }]}>
        <Text style={[textVariants.body, { color: t.textSecondary }]}>
          This photo is no longer in the gallery.
        </Text>
        <View style={{ marginTop: spacing.md }}>
          <Button label="Go back" variant="ghost" onPress={() => navigation.goBack()} />
        </View>
      </View>
    )
  }

  const caption = (photo.title || "").trim()
  const hidden = photo.active === false

  const share = async () => {
    try {
      // No storage address: the Supabase URL is an internal path, not something to send a customer.
      await Share.share({ message: [caption || "Work photo", photo.category].filter(Boolean).join("\n") })
    } catch {
      toast.show({ message: "Could not share", tone: "danger" })
    }
  }

  return (
    // Same page as a product: the photo on top (tap for full screen, the thing
    // a rep does with a work photo across a table), a glass bar with Back and
    // the upright menu, then the caption, chips and a flat fact grid.
    <HeroDetail
      name={caption || "Work photo"}
      images={photo.image ? [photo.image] : []}
      onBack={() => navigation.goBack()}
      menu={[
        {
          key: "edit",
          label: "Edit photo",
          icon: "edit",
          onPress: () => {
            feedback.tap()
            navigation.navigate("WorkEditor", { id: photo.id })
          },
        },
        ...(photo.image
          ? [{ key: "share", label: "Share photo", icon: "share" as const, onPress: () => void share() }]
          : []),
      ]}
    >
      <PanelBand />
      <Panel padded style={styles.headPanel}>
        {/* The caption is what the SITE prints under the photo, so it is the
            page's name. A missing one says so rather than leaving a gap. */}
        {caption ? (
          <HeroName>{caption}</HeroName>
        ) : (
          <Text style={[textVariants.body, { color: t.textTertiary }]}>
            No caption yet. The website shows this photo without one.
          </Text>
        )}
        <HeroChips>
          <HeroChip icon="catalogue" label={photo.category || "No category"} />
          <HeroChip
            icon={hidden ? "hidden" : "tick"}
            tone={hidden ? "warning" : "success"}
            label={hidden ? "Hidden from gallery" : "Live on the website"}
          />
        </HeroChips>
        <FactGrid facts={[{ label: "Gallery order", value: String(photo.sortOrder ?? 0) }]} />
      </Panel>

      {/* Alt text is what a screen reader says and what Google reads, and it
          runs to a sentence, so it is a paragraph rather than a grid cell. A
          blank one is worth showing as blank. */}
      <Panel title="Alt Text" padded>
        <Text style={[textVariants.body, { color: photo.alt ? t.textSecondary : t.textTertiary }]}>
          {photo.alt || "Not written yet"}
        </Text>
      </Panel>

      <RecordActivityPanel collection="work" record={photo} />
    </HeroDetail>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  centre: { alignItems: "center", justifyContent: "center", paddingHorizontal: gutter },
  // See CategoryDetailScreen: `Panel padded` carries no top padding, because it
  // assumes a titled head above it.
  headPanel: { paddingTop: gutter },
})
