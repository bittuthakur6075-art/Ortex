import React from "react"
import { StyleSheet, Text, View } from "react-native"

import { formatCurrency } from "@/domain/format"
import { canAccess } from "@/domain/modules"
import { type Category, type Product, type Row, type Work } from "@/domain/schema"
import { useCollection } from "@/hooks/useCollection"
import { feedback } from "@/lib/feedback"
import type { StackScreenProps } from "@/navigation/types"
import { useAuth } from "@/store/AuthContext"
import { useTheme } from "@/store/ThemeContext"
import { gutter, radius, spacing } from "@/theme/tokens"
import { textVariants } from "@/theme/typography"
import {
  AppScreen,
  DataNotice,
  EmptyState,
  Fab,
  Icon,
  ListRefreshControl,
  ListRow,
  RowRule,
  RowSeparator,
  SegmentedControl,
  SkeletonList,
} from "@/ui"
import type { IconName } from "@/ui/Icon"
import SquircleImage from "@/ui/SquircleImage"
import { SquircleBackground } from "@/ui/Squircle"
import LineTabs from "@/ui/LineTabs"

// The catalogue you price from, and the two things behind it.
//
// Three segments over one screen, the same shape the Leads tab uses for
// enquiries and voice calls, and the same grouping the console keeps on its
// Catalog hub: PRODUCTS is what you quote, CATEGORIES is the shelf a product
// sits on (and the default HSN/GST it inherits), WORK is the photo gallery the
// website shows. They were behind an overflow menu first, which hid two whole
// collections behind a glyph; a segment says what is there.
//
// Each segment is gated on its own module, because `staff_products`,
// `staff_categories` and `staff_work` (migration 0007/0012) are three separate
// RLS policies: a rep granted only Products sees only Products, and the control
// disappears entirely rather than offering a tap the database would refuse.

const UNCATEGORISED = "Uncategorised"

type Tab = "products" | "categories" | "work"

export default function ProductsScreen({ navigation }: StackScreenProps<"Catalogue">) {
  const t = useTheme()
  const { profile } = useAuth()
  const canCategories = canAccess(profile, "categories")
  const canWork = canAccess(profile, "work")

  const products = useCollection<Product & Row>("products")
  const categories = useCollection<Category & Row>("categories")
  const work = useCollection<Work & Row>("work")

  const segments = React.useMemo(
    () =>
      [
        { key: "products" as const, label: "Products" },
        canCategories ? { key: "categories" as const, label: "Categories" } : null,
        canWork ? { key: "work" as const, label: "Our work" } : null,
      ].filter(Boolean) as { key: Tab; label: string }[],
    [canCategories, canWork],
  )
  const [tab, setTab] = React.useState<Tab>("products")
  const [segmentsBottom, setSegmentsBottom] = React.useState(0)

  // Draft and archived products never reach the phone: status is the console's
  // to manage, and a rep quoting from the field should only ever see what is
  // actually sellable. A product with no status is active, as everywhere else.
  const visibleProducts = React.useMemo(
    () => products.items.filter((p) => (p.status || "active") === "active"),
    [products.items],
  )

  const productCount = React.useCallback(
    (name: string) => products.items.filter((p) => p.category === name).length,
    [products.items],
  )

  // Both of the other two are shown in the order the WEBSITE will show them —
  // sortOrder first, then a stable tiebreak — so "what comes first" is
  // answerable here rather than after a deploy.
  const orderedCategories = React.useMemo(
    () =>
      [...categories.items].sort(
        (a, b) =>
          (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0) ||
          (a.name || "").localeCompare(b.name || ""),
      ),
    [categories.items],
  )
  const orderedWork = React.useMemo(
    () =>
      [...work.items].sort(
        (a, b) =>
          (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0) ||
          new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime(),
      ),
    [work.items],
  )

  const source = tab === "categories" ? categories : tab === "work" ? work : products
  const data: unknown[] =
    tab === "categories" ? orderedCategories : tab === "work" ? orderedWork : visibleProducts
  const loading = source.loading
  const empty = !source.items.length

  const add = () => {
    if (tab === "categories") return navigation.navigate("CategoryEditor")
    if (tab === "work") return navigation.navigate("WorkEditor")
    navigation.navigate("ProductEditor")
  }

  const addLabel = tab === "categories" ? "New category" : tab === "work" ? "Add work photo" : "New product"

  return (
    <View style={{ flex: 1, backgroundColor: t.background }}>
      {/* The segment switch follows the content up and then STAYS, as underline
          tabs pinned under the bar — the Capnix Partner app's Loans pattern. Two
          controls, one state: whichever you touch, both move.

          No longer remounted per segment (`key={tab}`), because a remount is
          a scroll back to the very top, which would throw away the pinned tabs
          the moment you used them. `stickyKey` does the job instead: switching
          while pinned lands on the threshold, so the tabs stay put and the new
          collection starts at its first row rather than at Products' offset. */}
      <AppScreen
        title="Catalogue"
        headerRule={false}
        stickyKey={tab}
        stickyThreshold={segmentsBottom}
        stickyBar={
          segments.length > 1 ? (
            <LineTabs options={segments} value={tab} onChange={setTab} style={styles.lineTabs} />
          ) : null
        }
        subtitle={
          loading
            ? "Loading…"
            : tab === "categories"
            ? `${orderedCategories.length} ${orderedCategories.length === 1 ? "category" : "categories"}`
            : tab === "work"
            ? `${orderedWork.length} ${orderedWork.length === 1 ? "photo" : "photos"}`
            : `${visibleProducts.length} ${visibleProducts.length === 1 ? "product" : "products"}`
        }
        back
        onBack={() => navigation.goBack()}
        list={{
          data: loading ? [] : data,
          refreshControl: <ListRefreshControl refreshing={source.refreshing} onRefresh={source.reload} />,
          keyExtractor: (x: unknown) => (x as Row).id,
          ItemSeparatorComponent: PhotoRule,
          ListFooterComponent: data.length ? <RowSeparator /> : null,
          // All three segments are photo-led rows, so one placeholder shape
          // serves all three.
          ListEmptyComponent: loading ? (
            <SkeletonList count={6} leading="photo" leadingSize={56} />
          ) : source.error && empty ? (
            <EmptyState
              icon="warning"
              title={`Could not load ${tab === "work" ? "the gallery" : tab}`}
              hint={source.error}
              actionLabel="Try again"
              onAction={() => void source.reload()}
            />
          ) : tab === "categories" ? (
            <EmptyState
              icon="catalogue"
              title="No categories yet"
              hint="A category is the shelf a product sits on, and the default HSN and GST it inherits."
              actionLabel="New category"
              onAction={add}
            />
          ) : tab === "work" ? (
            <EmptyState
              icon="image"
              title="No work photos yet"
              hint="Add a photo of a finished job and it appears on the website gallery."
              actionLabel="Add a photo"
              onAction={add}
            />
          ) : (
            <EmptyState
              icon="product"
              title="No products yet"
              hint="Tap + to add one here, or import the catalogue in the console."
              actionLabel="New product"
              onAction={add}
            />
          ),
          renderItem: ({ item }: { item: unknown }) => {
            if (tab === "categories") {
              const category = item as Category & Row
              const used = productCount(category.name)
              return (
                <ListRow
                  leading={<Thumb uri={category.image} fallback="catalogue" />}
                  titleLines={1}
                  title={category.name || "Unnamed"}
                  // GST and HSN are the facts you check; how many products sit on
                  // the shelf is the figure, so it takes the right-hand column.
                  subtitle={[
                    `GST ${category.gstRate ?? 0}%`,
                    category.hsn ? `HSN ${category.hsn}` : null,
                    // Off the website is worth saying in the list: the shelf
                    // still exists for quoting, it is just not public.
                    category.active === false ? "Hidden" : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  value={String(used)}
                  chevron={false}
                  // Opens the shelf to READ it. The editor is the pencil on that
                  // page, so seeing what a category holds no longer means
                  // opening a form over it.
                  onPress={() => {
                    feedback.tap()
                    navigation.navigate("CategoryDetail", { id: category.id })
                  }}
                />
              )
            }

            if (tab === "work") {
              const photo = item as Work & Row
              return (
                <ListRow
                  leading={<Thumb uri={photo.image} fallback="image" />}
                  titleLines={1}
                  title={photo.title || "Untitled"}
                  subtitle={[
                    photo.category || "No category",
                    // Same sentence the category rows use: off the website is
                    // worth saying in the list, because the row still exists.
                    photo.active === false ? "Hidden" : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  onPress={() => {
                    feedback.tap()
                    navigation.navigate("WorkDetail", { id: photo.id })
                  }}
                />
              )
            }

            const p = item as Product & Row
            const image = p.images?.[0]
            return (
              <ListRow
                leading={<Thumb uri={image} fallback="product" />}
                // One line, truncated: a product row is scanned down the photo
                // and the name column, and a wrapped name breaks that rhythm.
                titleLines={1}
                title={p.name || "Untitled product"}
                // The category is what tells three "Pen stand" rows apart, so it
                // keeps the whole line; the rate and the minimum order sit on the
                // right, where a price is read.
                subtitle={p.category || UNCATEGORISED}
                value={Number(p.basePrice) > 0 ? formatCurrency(p.basePrice) : undefined}
                valueSub={
                  p.moq ? (
                    <Text style={[textVariants.small, { color: t.textTertiary }]}>MOQ {p.moq}</Text>
                  ) : undefined
                }
                chevron={false}
                onPress={() => {
                  feedback.tap()
                  navigation.navigate("ProductDetail", { id: p.id })
                }}
              />
            )
          },
        }}
      >
        <DataNotice
          error={source.error}
          fromCache={source.fromCache}
          cachedAt={source.cachedAt}
          onRetry={() => void source.reload()}
        />
        {segments.length > 1 && (
          <View
            style={styles.segments}
            // Measured, not guessed: the handover point is wherever THIS
            // control's bottom edge lands, which moves with the subtitle and the
            // offline notice above it. y is relative to the list header, which
            // starts at content offset 0, so y + height IS the scroll offset.
            onLayout={(e) => {
              const { y, height } = e.nativeEvent.layout
              setSegmentsBottom(y + height)
            }}
          >
            <SegmentedControl options={segments} value={tab} onChange={setTab} />
          </View>
        )}
        {tab !== "work" && data.length ? <RowSeparator /> : null}
      </AppScreen>

      {/* The console remains the richer editor, but a product missing in front of
          a customer should not wait for someone to reach a desk. The FAB follows
          the segment: on Categories it adds a shelf, on Our work a photo. */}
      <Fab inTabs={false} accessibilityLabel={addLabel} onPress={add} />
    </View>
  )
}

/**
 * The leading slot every row on this screen uses.
 *
 * All three collections are things you RECOGNISE BY SIGHT — a product, the
 * shelf it sits on, a photo of a finished job — so all three lead with their
 * own picture at the same 56dp, and an icon well is only what you get when the
 * record has no image yet. Before this, categories led with a generic
 * `catalogue` glyph (every row identical) and work photos were a two-column
 * grid of white tiles on a white page, which had no edge at all.
 */
/** A hairline that starts under the name, past the 56dp photo, as the other lists' rows do. */
function PhotoRule() {
  return <RowRule inset={gutter + 56 + spacing.md} endInset={gutter} />
}

function Thumb({ uri, fallback }: { uri?: string; fallback: IconName }) {
  const t = useTheme()
  if (uri) return <SquircleImage uri={uri} size={56} radius={radius.card} />
  return (
    <View style={styles.thumb}>
      <SquircleBackground fill={t.surfaceInset} radius={radius.card} />
      <Icon name={fallback} size={24} color={t.textTertiary} variant="Bulk" />
    </View>
  )
}

const styles = StyleSheet.create({
  segments: { paddingHorizontal: gutter, marginBottom: spacing.sm },
  lineTabs: { paddingHorizontal: gutter },

  // Bigger than the 38dp icon well the other tabs use: on this tab the photo IS
  // the identifying mark, and 38 is too small to tell two lanyards apart.
  thumb: {
    width: 56,
    height: 56,
    alignItems: "center",
    justifyContent: "center",
  },
})
