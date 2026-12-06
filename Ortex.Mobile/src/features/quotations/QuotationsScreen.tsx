import React from "react"
import { StyleSheet, Text } from "react-native"
import { SmoothView as View, SmoothPressable as Pressable } from "@/ui/SmoothView"

import { formatCurrency, formatNumber, shortAge } from "@/domain/format"
import {
  quoteDaysLeft,
  quoteSections,
  quoteSummary,
  statusCounts,
  isExpiring,
  type ListSection,
} from "@/domain/lists"
import { QUOTATION_STATUS, statusMeta, type Quotation } from "@/domain/schema"
import { SECTION_TITLE } from "@/features/attendance/format"
import { useCollection } from "@/hooks/useCollection"
import { feedback } from "@/lib/feedback"
import type { TabScreenProps } from "@/navigation/types"
import { useTheme } from "@/store/ThemeContext"
import MainHeader from "@/ui/MainHeader"
import { fontFamily } from "@/theme/typography"
import {
  AppScreen,
  DataNotice,
  EmptyState,
  Fab,
  ListRefreshControl,
  RowRule,
  RowSeparator,
  SkeletonList,
  Icon,
} from "@/ui"
import CountChips from "@/ui/CountChips"
import { SubHeader, Tag } from "@/ui/OneUi"
import { gutter } from "@/theme/tokens"

// The tab the app exists for, minimal and compact like Leads: the status
// pills (the open, expiring and won figures are on Home), then the
// quotes grouped by urgency (Expiring Soon, This Week, Earlier) in two-line
// rows: customer and amount; number, size and age with the status, led by the
// days left when a quote is about to lapse, which also dots the avatar. The
// grouping rules live in domain/lists.ts, shared with Home.

const compact = (n: number) => (n ? formatCurrency(n, { compact: true }) : "₹0")

function expiryWords(left: number) {
  return left === 0 ? "Expires today" : left === 1 ? "Expires tomorrow" : `Expires in ${left} days`
}

export default function QuotationsScreen({ navigation }: TabScreenProps<"Quotes">) {
  const { items, loading, refreshing, error, fromCache, cachedAt, reload } =
    useCollection<Quotation>("quotations")
  const t = useTheme()
  // The in-list chips' bottom edge: the scroll offset where the pinned copy takes over.
  const [chipsBottom, setChipsBottom] = React.useState(0)
  const [filter, setFilter] = React.useState("all")

  // The clock is read when the data changes (a pull, a realtime event), not per render.
  const [now, setNow] = React.useState(() => Date.now())
  React.useEffect(() => {
    setNow(Date.now())
  }, [items])
  const counts = React.useMemo(() => statusCounts(items), [items])
  const chips = React.useMemo(
    () => [
      { key: "all", label: "All", count: items.length },
      ...QUOTATION_STATUS.filter((s) => counts[s.id]).map((s) => ({
        key: s.id,
        label: s.label,
        count: counts[s.id],
      })),
    ],
    [items.length, counts],
  )
  const summary = React.useMemo(() => quoteSummary(items, now), [items, now])
  const sections = React.useMemo(
    () => quoteSections(filter === "all" ? items : items.filter((q) => q.status === filter), now),
    [items, filter, now],
  )

  const open = (id: string) => {
    feedback.tap()
    navigation.navigate("QuotationDetail", { id })
  }

  return (
    <AppScreen
      title="Quotations"
      stickyKey={filter}
      stickyThreshold={chipsBottom}
      stickyQuickReturn
      stickyBar={
        !loading && items.length ? <CountChips options={chips} value={filter} onChange={setFilter} /> : null
      }
      subtitle={
        loading
          ? "Loading…"
          : `${items.length} ${items.length === 1 ? "quote" : "quotes"} · ${compact(summary.openValue)} open`
      }
      bar={<MainHeader title="Quotations" search="quotations" />}
      overlay={
        <Fab
          icon="add"
          accessibilityLabel="New quotation"
          onPress={() => navigation.navigate("QuotationEditor")}
        />
      }
      sections={{
        sections: loading ? [] : sections,
        refreshControl: <ListRefreshControl refreshing={refreshing} onRefresh={reload} />,
        keyExtractor: (q: unknown) => (q as Quotation).id,
        stickySectionHeadersEnabled: false,
        renderSectionHeader: ({ section }: { section: unknown }) => {
          const s = section as ListSection<Quotation>
          return (
            <SubHeader
              flush
              titleStyle={SECTION_TITLE}
              title={s.title}
              right={
                s.key === "first" ? (
                  <Tag label={String(s.data.length)} tone="warning" dot pill />
                ) : (
                  <Text style={[styles.sectionTotal, { color: t.textSecondary }]}>
                    {sectionValue(s.data)}
                  </Text>
                )
              }
            />
          )
        },
        ItemSeparatorComponent: () => <RowRule inset={gutter} endInset={gutter} />,
        renderSectionFooter: () => <RowSeparator />,
        ListFooterComponent: <View style={styles.fabClear} />,
        ListEmptyComponent: loading ? (
          <SkeletonList count={6} leading="avatar" value />
        ) : error && !items.length ? (
          <EmptyState
            icon="warning"
            title="Could not load quotations"
            hint={error}
            actionLabel="Try again"
            onAction={() => void reload()}
          />
        ) : (
          <EmptyState
            icon="quote"
            title={filter !== "all" ? "Nothing matches" : "No quotations yet"}
            hint={
              filter !== "all"
                ? "Try another filter above."
                : "Tap New quotation to raise one, or start from a lead."
            }
          />
        ),
        renderItem: ({ item }: { item: unknown }) => {
          const q = item as Quotation
          return <QuoteRow q={q} now={now} onPress={() => open(q.id)} />
        },
      }}
    >
      <DataNotice error={error} fromCache={fromCache} cachedAt={cachedAt} onRetry={() => void reload()} />
      <View onLayout={(e) => setChipsBottom(e.nativeEvent.layout.y + e.nativeEvent.layout.height)}>
        {!loading && items.length ? <CountChips options={chips} value={filter} onChange={setFilter} /> : null}
        {!loading && sections.length ? <RowSeparator /> : null}
      </View>
    </AppScreen>
  )
}

/** Customer and amount on top; number, size and age below with the status, led by the days left when it is lapsing. */
/** What a section is worth, so a group is read as a figure and not only a count. */
function sectionValue(rows: Quotation[]): string {
  const sum = rows.reduce((n, q) => n + (Number(q.totals?.grandTotal) || 0), 0)
  return `₹${formatNumber(Math.round(sum))}`
}

/** Customers typed in capitals shout in a list: fold ALL CAPS to Title Case, leave mixed case alone. */
function readableName(raw: string): string {
  const s = raw.trim()
  if (s !== s.toUpperCase() || s.length < 4) return s
  return s.toLowerCase().replace(/(^|[s(|&/-])([a-z])/g, (_m, p: string, c: string) => p + c.toUpperCase())
}

function QuoteRow({ q, now, onPress }: { q: Quotation; now: number; onPress: () => void }) {
  const t = useTheme()
  const name = readableName(q.customer?.company || q.customer?.name || "No customer")
  const expiring = isExpiring(q, now)
  const left = quoteDaysLeft(q, now)
  // Only a sent quote has a clock on it, so that is the one line worth leading with.
  const status = statusMeta(QUOTATION_STATUS, q.status)
  const tone = t.tones[status.tone]
  const lead =
    left === null
      ? null
      : left < 0
      ? { text: "Expired", color: t.dangerText }
      : expiring
      ? { text: expiryWords(left), color: t.warningText }
      : { text: `${left} ${left === 1 ? "day" : "days"} left`, color: t.textSecondary }
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}
    >
      {/* The state's tint on a document glyph: the one cue a column of rows can be scanned by. */}
      <View style={[styles.well, { backgroundColor: tone.bg }]}>
        <Icon name="quote" size={22} color={tone.fg} variant="Bold" />
      </View>
      <View style={styles.body}>
        <View style={styles.line}>
          <Text style={[styles.title, { color: t.text }]} numberOfLines={2}>
            {name}
          </Text>
          {/* Whole rupees in the list; the paise are on the quote itself. */}
          <Text style={[styles.amount, { color: t.text }]}>{`₹${formatNumber(
            Math.round(Number(q.totals?.grandTotal) || 0),
          )}`}</Text>
        </View>
        {/* Order-history pattern: the state as a plain coloured word, then the quiet facts. */}
        <Text style={[styles.meta, { color: t.textTertiary }]} numberOfLines={1}>
          <Text style={[styles.metaStrong, { color: tone.fg }]}>{status.label}</Text>
          {lead ? <Text style={[styles.metaStrong, { color: lead.color }]}>{` · ${lead.text}`}</Text> : null}
          {` · ${q.number} · ${shortAge(q.createdAt)}`}
        </Text>
      </View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  well: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  fabClear: { height: 80 },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    paddingHorizontal: gutter,
    paddingVertical: 12,
  },
  body: { flex: 1, minWidth: 0, gap: 2 },
  line: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  title: { flex: 1, fontFamily: fontFamily.semibold, fontSize: 16, lineHeight: 22 },
  amount: { fontFamily: fontFamily.bold, fontSize: 17, lineHeight: 22, fontVariant: ["lining-nums"] },
  meta: { flex: 1, fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 17 },
  metaStrong: { fontFamily: fontFamily.medium },
  sectionTotal: { fontFamily: fontFamily.medium, fontSize: 15, lineHeight: 20, fontVariant: ["lining-nums"] },
})
