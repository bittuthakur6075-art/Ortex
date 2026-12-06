import { Image } from "expo-image"
import React from "react"
import { StyleSheet, Text } from "react-native"
import { SmoothView as View } from "@/ui/SmoothView"

import { type Category, type Product, type Row } from "@/domain/schema"
import { useCollection } from "@/hooks/useCollection"
import { feedback } from "@/lib/feedback"
import type { StackScreenProps } from "@/navigation/types"
import { useTheme } from "@/store/ThemeContext"
import { gutter, radius, spacing } from "@/theme/tokens"
import { textVariants } from "@/theme/typography"
import HeroDetail, { FactGrid, HeroChip, HeroChips, HeroName } from "@/ui/HeroDetail"
import {
  Button,
  DetailSkeleton,
  Icon,
  ListRow,
  Panel,
  PanelBand,
  RecordActivityPanel,
  RowRule,
  Section,
  FactRow,
  useToast,
} from "@/ui"
import { copy } from "@/lib/contact"

/**
 * One category — the shelf, not the thing on it.
 *
 * A category is read for three different reasons, and the page answers them in
 * that order: WHAT IS ON THIS SHELF (the products, because a rep standing in
 * front of a customer asks "what do we do in acrylic?"), WHAT IT COSTS TO QUOTE
 * (the HSN and GST every product on it inherits, which is the reason a wrong
 * category is a wrong tax line), and HOW IT LOOKS ON THE WEBSITE (the copy the
 * console writes and this app only reads).
 *
 * It exists because tapping a category used to open the EDITOR: the only way to
 * see what a shelf held was to open a form and risk saving it. Reading and
 * writing are now the two separate acts they are everywhere else in this app —
 * the pencil in the bar is the way in to the editor, as on the product page.
 */
export default function CategoryDetailScreen({ route, navigation }: StackScreenProps<"CategoryDetail">) {
  const t = useTheme()
  const { items, loading } = useCollection<Category & Row>("categories")
  const products = useCollection<Product & Row>("products")
  const toast = useToast()

  const category = items.find((c) => c.id === route.params.id)

  // What sits on this shelf, matched the way the console matches it: by the
  // category NAME stored on each product, not by id.
  const onShelf = React.useMemo(() => {
    if (!category) return []
    return products.items
      .filter((p) => p.category === category.name && (p.status || "active") === "active")
      .sort((a, b) => (a.name || "").localeCompare(b.name || ""))
  }, [products.items, category])

  if (!category && loading) {
    return <DetailSkeleton onBack={() => navigation.goBack()} hero={200} panels={[3, 2]} />
  }

  if (!category) {
    return (
      <View style={[styles.root, styles.centre, { backgroundColor: t.surface }]}>
        <Text style={[textVariants.body, { color: t.textSecondary }]}>
          This category is no longer in the catalogue.
        </Text>
        <View style={{ marginTop: spacing.md }}>
          <Button label="Go back" variant="ghost" onPress={() => navigation.goBack()} />
        </View>
      </View>
    )
  }

  const name = category.displayName || category.name || "Unnamed category"
  const hidden = category.active === false

  const intro = (category.intro || "").trim()
  const description = (category.description || "").trim()

  return (
    // Same page as a product: the banner on top (wider, 2:1, because it is a
    // banner across a web page), a glass bar with Back and the upright menu,
    // then the name, chips and a flat fact grid.
    <HeroDetail
      name={name}
      images={category.image ? [category.image] : []}
      heroRatio={0.5}
      emptyIcon="catalogue"
      emptyLabel="No image yet"
      onBack={() => navigation.goBack()}
      menu={[
        {
          key: "edit",
          label: "Edit category",
          icon: "edit",
          onPress: () => navigation.navigate("CategoryEditor", { id: category.id }),
        },
        {
          key: "add",
          label: "Add a product here",
          icon: "add",
          onPress: () => navigation.navigate("ProductEditor", { presetCategory: category.name }),
        },
      ]}
    >
      <PanelBand />
      <Panel padded style={styles.headPanel}>
        <HeroName>{name}</HeroName>
        <HeroChips>
          <HeroChip
            icon="product"
            label={`${onShelf.length} ${onShelf.length === 1 ? "product" : "products"}`}
          />
          {/* Off the website is worth saying at the top: the shelf still
              exists for quoting, it is just not public. */}
          <HeroChip
            icon={hidden ? "hidden" : "tick"}
            tone={hidden ? "warning" : "success"}
            label={hidden ? "Hidden from website" : "On the website"}
          />
        </HeroChips>
        {/* The tax defaults every product filed here inherits: a wrong HSN here
            is a wrong HSN on every quotation that follows. */}
        <FactGrid
          facts={[
            ...(category.hsn ? [{ label: "HSN", value: category.hsn, copyable: true }] : []),
            { label: "GST", value: `${category.gstRate ?? 0}%` },
            { label: "Website order", value: String(category.sortOrder ?? 0) },
          ]}
          onCopy={(f) => {
            void copy(f.value)
            feedback.tap()
            toast.show({ message: `${f.label} copied`, tone: "success" })
          }}
        />
      </Panel>

      {!!description && (
        <Panel title="About This Category" padded>
          <Text style={[textVariants.body, { color: t.textSecondary }]}>{description}</Text>
        </Panel>
      )}

      {onShelf.length > 0 ? (
        <Panel title="On This Shelf">
          {onShelf.map((p, i) => (
            <View key={p.id}>
              <ListRow
                leading={
                  <View style={[styles.thumb, { backgroundColor: t.surfaceInset }]}>
                    {p.images?.[0] ? (
                      <Image
                        accessible={false}
                        source={{ uri: p.images[0] }}
                        style={styles.thumbImage}
                        contentFit="cover"
                        transition={120}
                      />
                    ) : (
                      <Icon name="product" size={22} color={t.textTertiary} variant="Bulk" />
                    )}
                  </View>
                }
                titleLines={1}
                title={p.name || "Untitled product"}
                subtitle={p.moq ? `MOQ ${p.moq} ${p.unit || "pcs"}` : undefined}
                onPress={() => {
                  feedback.tap()
                  navigation.navigate("ProductDetail", { id: p.id })
                }}
              />
              {i < onShelf.length - 1 && <RowRule />}
            </View>
          ))}
          {/* No closing separator: Panel draws its own 2dp band underneath,
                and two of them stack into a 4dp rule. */}
        </Panel>
      ) : (
        <Panel title="On This Shelf" padded>
          <Text style={[textVariants.body, { color: t.textSecondary }]}>
            Nothing is filed here yet. A product picks up this category's HSN and GST the moment it is filed
            on the shelf.
          </Text>
          <View style={{ marginTop: spacing.md }}>
            <Button
              label="Add a product here"
              variant="secondary"
              onPress={() => {
                feedback.tap()
                navigation.navigate("ProductEditor", { presetCategory: category.name })
              }}
            />
          </View>
        </Panel>
      )}

      {/* Website copy is the CONSOLE's to write (CLAUDE.md: the phone leaves
            these alone), so it is shown here and nowhere editable — a rep should
            still be able to see what the site says about a range they are
            selling. Only what has actually been filled in is drawn. */}
      {(!!category.slug || !!category.seoTitle || !!category.seoDescription) && (
        <Section title="On the Website">
          <FactRow alignTop icon="catalogue" label="URL slug" value={category.slug || null} />
          <FactRow
            alignTop
            icon="catalogue"
            label="Heading"
            value={category.displayName || category.name || null}
          />
          <FactRow alignTop icon="preview" label="SEO title" value={category.seoTitle || null} />
          <FactRow alignTop icon="preview" label="SEO description" value={category.seoDescription || null} />
        </Section>
      )}

      {/* A paragraph is not a fact row, so it gets its own panel rather than a
            hand-rolled label inside a run of `FactRow`s — that broke the
            grouped-row rhythm and put a second level of section label inside a
            section. */}
      {!!intro && (
        <Panel title="Intro" padded>
          <Text style={[textVariants.body, { color: t.textSecondary }]}>{intro}</Text>
        </Panel>
      )}

      <RecordActivityPanel collection="categories" record={category} />
    </HeroDetail>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  centre: { alignItems: "center", justifyContent: "center", paddingHorizontal: gutter },
  // `Panel padded` pads its sides and its foot but NOT its head — right when a
  // panel opens with a section title, wrong for a head-less one, whose first
  // row would otherwise sit flush against the band above it.
  headPanel: { paddingTop: gutter },
  thumb: {
    width: 56,
    height: 56,
    borderRadius: radius.card,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  thumbImage: { width: "100%", height: "100%" },
})
