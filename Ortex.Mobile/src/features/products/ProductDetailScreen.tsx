import React from "react"
import { Dimensions, Share, StyleSheet, Text } from "react-native"
import { SmoothView as View, SmoothPressable as Pressable } from "@/ui/SmoothView"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import { repo } from "@/data/repo"
import { errorMessage } from "@/data/supabase"
import { formatCurrency } from "@/domain/format"
import type { Product } from "@/domain/schema"
import { useCollection } from "@/hooks/useCollection"
import { copy } from "@/lib/contact"
import { feedback } from "@/lib/feedback"
import type { StackScreenProps } from "@/navigation/types"
import { useAuth } from "@/store/AuthContext"
import { useTheme } from "@/store/ThemeContext"
import { gutter } from "@/theme/tokens"
import { font, textVariants } from "@/theme/typography"
import { Button, Dialog, Panel, PanelBand, RecordActivityPanel, DetailSkeleton, useToast } from "@/ui"
import HeroDetail, { FactGrid, HeroChip, HeroChips, HeroName, type Fact } from "@/ui/HeroDetail"
import { isAdmin } from "@/domain/modules"

/**
 * The product page: a catalogue page, not a form.
 *
 * A rep opens a product for one of two reasons — to SHOW it to the person across
 * the table, or to put it on a quotation — and the page is built in that order.
 * The photo is the page rather than a thumbnail on it (tap it and it goes
 * full-screen, which is what actually happens across a table); the facts are a
 * scannable grid rather than a stack of prose rows; and the price sits in the
 * footer BESIDE the one action, so "what does it cost" and "put it on a quote"
 * are answered without scrolling back.
 *
 * The console remains the only place a product is edited; everything here reads.
 */

export default function ProductDetailScreen({ route, navigation }: StackScreenProps<"ProductDetail">) {
  const t = useTheme()
  const insets = useSafeAreaInsets()
  const toast = useToast()
  const { items, loading } = useCollection<Product>("products")
  // Same admin gate as the quotation page. For products it IS a UI gate only:
  // `staff_products` (0007) is `for all` under has_module_access('products'),
  // so anyone who can see this tab could delete from the database. Quotations
  // got a database-side admin rule in 0022; products have not.
  const { profile } = useAuth()
  const canDelete = isAdmin(profile)
  const [confirmDelete, setConfirmDelete] = React.useState(false)
  const [deleting, setDeleting] = React.useState(false)
  const [expanded, setExpanded] = React.useState(false)

  const product = items.find((p) => p.id === route.params.id)

  // The hero is a 4:3 window on the photo. Squarer than that and the facts are
  // pushed off the fold on a small phone; wider and a portrait product photo is
  // cropped to a strip.
  const width = Dimensions.get("window").width
  const heroHeight = Math.round(width * 0.75)

  if (!product && loading) {
    return (
      // The hero is the page's first fact here, so the placeholder reserves it
      // at the real height — otherwise the gallery drops in and shoves
      // everything down the moment the product lands.
      <DetailSkeleton onBack={() => navigation.goBack()} hero={heroHeight} panels={[3, 3]} />
    )
  }

  if (!product) {
    return (
      <View style={[styles.root, styles.centre, { backgroundColor: t.surface, paddingTop: insets.top }]}>
        <Text style={{ color: t.textSecondary, fontFamily: font.medium }}>
          This product is no longer in the catalogue.
        </Text>
        <View style={{ marginTop: 14 }}>
          <Button label="Go back" variant="ghost" onPress={() => navigation.goBack()} />
        </View>
      </View>
    )
  }

  const name = product.name || "Untitled product"
  const images = (product.images || []).filter(Boolean)
  const unit = product.unit || "pcs"
  const gstRate = product.gstRate ?? 18
  const price = product.basePrice || 0
  const withTax = Math.round(price * (1 + gstRate / 100))

  const remove = async () => {
    if (!product) return
    setDeleting(true)
    try {
      await repo.remove("products", product.id)
      feedback.created()
      toast.show({ message: `${product.name || "Product"} deleted`, tone: "success" })
      // Leave before the realtime tick lands: this screen reads the product by
      // id out of the collection, and staying would leave it on a missing row.
      navigation.goBack()
    } catch (e) {
      feedback.error()
      toast.show({ message: errorMessage(e, "Could not delete the product"), tone: "danger" })
    } finally {
      setConfirmDelete(false)
      setDeleting(false)
    }
  }

  const share = async () => {
    const body = [
      name,
      product.category,
      price ? `${formatCurrency(price)} per ${unit} + ${gstRate}% GST` : "",
      product.moq ? `MOQ ${product.moq} ${unit}` : "",
      product.description,
    ]
      .filter(Boolean)
      .join("\n")
    try {
      await Share.share({ message: body })
    } catch {
      toast.show({ message: "Could not share", tone: "danger" })
    }
  }

  const copyValue = async (value: string, what: string) => {
    await copy(value)
    feedback.tap()
    toast.show({ message: `${what} copied`, tone: "success" })
  }

  const addToQuotation = () => {
    feedback.tap()
    navigation.navigate("QuotationEditor", {
      prefill: {
        lines: [
          {
            productId: product.id,
            description: name,
            hsn: product.hsn || "",
            // A product's MOQ is the smallest quantity it can be sold in, so it
            // is the only honest starting quantity.
            quantity: product.moq || 1,
            unit,
            rate: price,
            discountPercent: 0,
            gstRate,
          },
        ],
      },
    })
  }

  // Only facts the product actually carries. A grid of "Not on file" is noise
  // dressed as data.
  const facts: Fact[] = [
    product.sku ? { label: "SKU", value: product.sku, copyable: true } : null,
    product.hsn ? { label: "HSN", value: product.hsn, copyable: true } : null,
    { label: "GST", value: `${gstRate}%` },
    { label: "Min order", value: `${product.moq || 1} ${unit}` },
    product.leadTimeDays
      ? {
          label: "Lead time",
          value: `${product.leadTimeDays} ${product.leadTimeDays === 1 ? "day" : "days"}`,
        }
      : null,
    product.material ? { label: "Material", value: product.material } : null,
  ].filter(Boolean) as Fact[]

  const description = (product.description || "").trim()
  const isLong = description.length > 220

  return (
    <>
      <HeroDetail
        name={name}
        images={images}
        onBack={() => navigation.goBack()}
        menu={[
          {
            key: "edit",
            label: "Edit product",
            icon: "edit",
            onPress: () => navigation.navigate("ProductEditor", { id: product.id }),
          },
          { key: "share", label: "Share product", icon: "share", onPress: () => void share() },
          ...(canDelete
            ? [
                {
                  key: "delete",
                  label: "Delete product",
                  icon: "trash" as const,
                  destructive: true,
                  onPress: () => setConfirmDelete(true),
                },
              ]
            : []),
        ]}
        footer={
          <>
            {/* A product with no rate used to read "₹0.00 /pcs", as if it were
                free. Most of the catalogue is priced per enquiry, so say so. */}
            {price > 0 ? (
              <View style={styles.priceBlock}>
                <Text numberOfLines={1} style={[styles.price, { color: t.text }]}>
                  {formatCurrency(price)}
                  <Text style={[styles.priceUnit, { color: t.textTertiary }]}> /{unit}</Text>
                </Text>
                <Text numberOfLines={1} style={[styles.priceNote, { color: t.textTertiary }]}>
                  {formatCurrency(withTax)} incl. {gstRate}% GST
                </Text>
              </View>
            ) : (
              <View style={styles.priceBlock}>
                <Text numberOfLines={1} style={[styles.priceNote, { color: t.textSecondary }]}>
                  Price not set
                </Text>
                <Text numberOfLines={1} style={[styles.priceNote, { color: t.textTertiary }]}>
                  Rate it on the quotation
                </Text>
              </View>
            )}
            <Button label="Add to quote" icon="quote" onPress={addToQuotation} />
          </>
        }
      >
        <PanelBand />
        <Panel padded style={styles.headPanel}>
          <HeroName>{name}</HeroName>
          <HeroChips>
            <HeroChip icon="catalogue" label={product.category || "Uncategorised"} />
          </HeroChips>
          {/* The facts, two to a line: a rep scanning for the HSN finds it by
              position rather than by reading six rows of prose. */}
          <FactGrid facts={facts} onCopy={(f) => void copyValue(f.value, f.label)} />
        </Panel>

        {!!description && (
          <Panel title="About This Product" padded>
            <View style={styles.about}>
              <Text
                numberOfLines={expanded || !isLong ? undefined : 4}
                style={[textVariants.body, { color: t.textSecondary }]}
              >
                {description}
              </Text>
              {isLong && (
                <Pressable
                  onPress={() => setExpanded((v) => !v)}
                  accessibilityRole="button"
                  accessibilityState={{ expanded }}
                  hitSlop={8}
                >
                  <Text style={[styles.more, { color: t.primary }]}>
                    {expanded ? "Show less" : "Read more"}
                  </Text>
                </Pressable>
              )}
            </View>
          </Panel>
        )}

        {/* Who added this product, and every change to its price, photos or
            website visibility since — the questions a catalogue raises the
            moment more than one person can edit it. */}
        <RecordActivityPanel collection="products" record={product} />
      </HeroDetail>

      <Dialog
        visible={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Delete this product?"
        message={`${
          product.name || "This product"
        } is removed from the catalogue for everyone, including the website. Quotations that already list it keep their lines. This cannot be undone.`}
        actions={[
          { label: "Cancel", onPress: () => setConfirmDelete(false) },
          { label: deleting ? "Deleting…" : "Delete", tone: "danger", onPress: () => void remove() },
        ]}
      />
    </>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  rotated: { transform: [{ rotate: "90deg" }] },
  centre: { alignItems: "center", justifyContent: "center" },

  headPanel: { paddingTop: gutter },
  // No extra top margin: Panel's head already sets its label 8dp above the
  // content, and 24 more made the section label look detached from the prose
  // it titles.
  about: {},
  more: { marginTop: 6, fontSize: 14, fontFamily: font.semibold },

  priceBlock: { flex: 1, minWidth: 0 },
  price: { fontSize: 22, lineHeight: 28, fontFamily: font.bold },
  priceUnit: { fontSize: 13, fontFamily: font.medium },
  priceNote: { marginTop: 1, fontSize: 12, fontFamily: font.regular },
})
