import React from "react"
import { StyleSheet, Text } from "react-native"
import { SmoothView as View, SmoothPressable as Pressable } from "@/ui/SmoothView"

import { formatNumber, shortAge } from "@/domain/format"
import type { LeadDoc } from "@/domain/leads"
import {
  callCallFirst,
  callFirstLabel,
  callSections,
  enquiryCallFirst,
  enquirySections,
  statusCounts,
  type ListSection,
} from "@/domain/lists"
import { canAccess } from "@/domain/modules"
import { parseQuoteRfq, rfqArtwork, rfqUnits } from "@/domain/quoteRfq"
import { ENQUIRY_STATUS, sourceLabel, statusMeta, type Enquiry, type Quotation } from "@/domain/schema"
import { VOICE_SOURCE, voiceCallsFrom, type VoiceCall } from "@/domain/voice"
import EnquiryImportSheet from "@/features/leads/EnquiryImportSheet"
import { followUpThread, isOpenQuote, linkQuotes, quoteStatus } from "@/domain/followUpThread"
import { useCollection } from "@/hooks/useCollection"
import { feedback } from "@/lib/feedback"
import type { TabScreenProps } from "@/navigation/types"
import { useAuth } from "@/store/AuthContext"
import { SECTION_TITLE } from "@/features/attendance/format"
import { useTheme } from "@/store/ThemeContext"
import { gutter } from "@/theme/tokens"
import { fontFamily } from "@/theme/typography"
import MainHeader from "@/ui/MainHeader"
import {
  AppScreen,
  DataNotice,
  EmptyState,
  Icon,
  type IconName,
  ListRefreshControl,
  RowRule,
  RowSeparator,
  SkeletonList,
} from "@/ui"
import CountChips from "@/ui/CountChips"
import { SubHeader, Tag, useOneTone, type OneTone } from "@/ui/OneUi"

// Enquiries and voice calls read the SAME `enquiries` collection: a voice lead
// is a row tagged with VOICE_SOURCE, folded per conversation. The list (Figma
// "Quotations and Leads · One UI lists") opens on who to ring first: enquiries
// still new, due follow-ups and urgent or complaint calls, then today, then the
// rest. Minimal and compact: one row of filter pills, as the console's views
// (All, each status, then Anu calls) in place of a switch, then two-line rows (what they asked for and its status; who, when and from
// where), the person's face with a dot when the lead is overdue, urgent or a
// complaint. A Call First row carries a Call button; won and lost close the list. The grouping rules are
// domain/lists.ts.

/** "all", "anu" (Anu's calls), or an enquiry status id. */
type Filter = string
type Row = Enquiry | VoiceCall

const isCall = (r: Row): r is VoiceCall => "endedAt" in r
const stampOf = (r: Row) => Date.parse(String(isCall(r) ? r.endedAt : r.createdAt)) || 0

/** Enquiries and calls in one list: the same three sections, newest first inside each. */
function mergeSections(a: ListSection<Row>[], b: ListSection<Row>[]): ListSection<Row>[] {
  const order: ListSection<Row>["key"][] = ["first", "recent", "earlier", "closed"]
  return order
    .map((key) => {
      const parts = [...a, ...b].filter((x) => x.key === key)
      if (!parts.length) return null
      const data = parts.flatMap((x) => x.data).sort((x, y) => stampOf(y) - stampOf(x))
      return { key, title: parts[0].title, data }
    })
    .filter(Boolean) as ListSection<Row>[]
}

export default function LeadsScreen({ navigation }: TabScreenProps<"Leads">) {
  const t = useTheme()
  const { profile } = useAuth()
  const { items, loading, refreshing, error, fromCache, cachedAt, reload } =
    useCollection<Enquiry>("enquiries")

  const canEnquiries = canAccess(profile, "enquiries")
  const canVoice = canAccess(profile, "voice-leads")
  const [importing, setImporting] = React.useState(false)
  // The in-list chips' bottom edge: the scroll offset where the pinned copy takes over.
  const [chipsBottom, setChipsBottom] = React.useState(0)
  const [filter, setFilter] = React.useState<Filter>("all")
  const enquiries = React.useMemo(
    () => (canEnquiries ? items.filter((e) => e.source !== VOICE_SOURCE) : []),
    [items, canEnquiries],
  )
  const calls = React.useMemo(() => (canVoice ? voiceCallsFrom(items) : []), [items, canVoice])

  // The clock is read when the data changes (a pull, a realtime event), not per render.
  const [now, setNow] = React.useState(() => Date.now())
  React.useEffect(() => {
    setNow(Date.now())
  }, [items])

  // A lead with an open quotation follows the customer's thread: its next
  // follow-up may be set on the quotation (domain/followUpThread.ts). Only a
  // CHASE moves it, as in the console's queue: a date a person set, or a sent
  // quotation waiting on the customer. A draft to send or an acceptance to
  // bill is quotation work, not a call, so it never lifts the lead into Call
  // First (on live data it would have added 30 rows). Only the sorting and the
  // row label read this date; writes use the lead itself.
  const canQuotes = canAccess(profile, "quotations")
  const { items: quotations } = useCollection<Quotation>("quotations")
  const threadDue = React.useMemo(() => {
    const due = new Map<string, string>()
    if (!canQuotes) return due
    // Every row, Alisha's calls included, as the lead and quotation pages and the
    // console link them, so a quotation lands on the same lead everywhere.
    const { quotesOf } = linkQuotes(items as never[], quotations as never[])
    for (const e of enquiries) {
      const mine = quotesOf.get(e.id) || []
      if (!mine.some((q) => isOpenQuote(q as never, now))) continue
      const next = followUpThread({ lead: e as never, quotes: mine }, now).next
      if (!next || next.record.id === e.id) continue
      const chase = next.record.followUpAt || quoteStatus(next.record as never, now) === "sent"
      if (chase) due.set(e.id, new Date(next.at).toISOString())
    }
    return due
  }, [items, enquiries, quotations, canQuotes, now])
  const withThread = React.useCallback(
    <T extends { id: string; followUpAt?: string | null }>(e: T): T => (threadDue.has(e.id) ? { ...e, followUpAt: threadDue.get(e.id) } : e),
    [threadDue],
  )


  const sections = React.useMemo((): ListSection<Row>[] => {
    const keep = <T extends Row>(list: T[]) =>
      filter === "all" || filter === "anu" ? list : list.filter((r) => (r.status || "new") === filter)
    const own = new Map(enquiries.map((x) => [x.id, x]))
    const e =
      filter === "anu"
        ? []
        : (enquirySections(keep(enquiries).map(withThread), now).map((sec) => ({
            ...sec,
            data: sec.data.map((x) => own.get(x.id) || x),
          })) as ListSection<Row>[])
    const c = callSections(keep(calls), now) as ListSection<Row>[]
    return filter === "anu" ? c : mergeSections(e, c)
  }, [filter, enquiries, calls, now, withThread])

  const rows: Row[] = [...enquiries, ...calls]
  const counts = statusCounts(rows as { status?: string }[], "new")
  const chips = [
    { key: "all", label: "All", count: rows.length },
    ...ENQUIRY_STATUS.filter((st) => counts[st.id]).map((st) => ({
      key: st.id,
      label: st.label,
      count: counts[st.id],
    })),
    ...(canVoice && calls.length ? [{ key: "anu", label: "Alisha Calls", count: calls.length }] : []),
  ]
  // The chip in use can vanish (its last lead moved on): fall back to All.
  const filterGone = !loading && !chips.some((c) => c.key === filter)
  React.useEffect(() => {
    if (filterGone) setFilter("all")
  }, [filterGone])
  const newToday = rows.filter((r) => (r.status || "new") === "new" && now - stampOf(r) < 86400000).length
  const waiting =
    enquiries.filter((e) => enquiryCallFirst(e, now)).length +
    calls.filter((c) => callCallFirst(c, now)).length

  return (
    <View style={{ flex: 1, backgroundColor: t.background }}>
      <AppScreen
        title="Leads"
        stickyKey={filter}
        stickyThreshold={chipsBottom}
        stickyQuickReturn
        stickyBar={
          !loading && rows.length ? <CountChips options={chips} value={filter} onChange={setFilter} /> : null
        }
        subtitle={loading ? "Loading…" : `${newToday} new today · ${waiting} to call first`}
        bar={<MainHeader title="Leads" search="leads" />}
        sections={{
          sections: loading ? [] : sections,
          refreshControl: <ListRefreshControl refreshing={refreshing} onRefresh={reload} />,
          keyExtractor: (x: unknown) => (x as Row).id,
          stickySectionHeadersEnabled: false,
          renderSectionHeader: ({ section }: { section: unknown }) => {
            const s = section as ListSection<Row>
            return (
              <SubHeader
                flush
                titleStyle={SECTION_TITLE}
                title={s.title}
                right={
                  s.key === "first" ? <Tag label={String(s.data.length)} tone="danger" dot pill /> : undefined
                }
              />
            )
          },
          ItemSeparatorComponent: () => <RowRule endInset={gutter} />,
          renderSectionFooter: () => <RowSeparator />,
          ListEmptyComponent: loading ? (
            <SkeletonList count={6} leading="avatar" />
          ) : error && !items.length ? (
            <EmptyState
              icon="warning"
              title="Could not load leads"
              hint={error}
              actionLabel="Try again"
              onAction={() => void reload()}
            />
          ) : (
            <EmptyState
              icon={filter === "anu" ? "voice" : "enquiry"}
              title={filter === "all" ? "No leads yet" : "Nothing here"}
              hint={
                filter === "all"
                  ? "Website forms, the quote calculator and Alisha's calls land here."
                  : "Try another filter above."
              }
            />
          ),
          renderItem: ({ item, section }: { item: unknown; section: unknown }) => {
            const s = section as ListSection<Row>
            const r = item as Row
            return isCall(r) ? (
              <CallRow
                call={r}
                first={s.key === "first"}
                now={now}
                onPress={() => {
                  feedback.tap()
                  navigation.navigate("VoiceCallDetail", { id: r.id })
                }}
              />
            ) : (
              <EnquiryRow
                e={r}
                first={s.key === "first"}
                now={now}
                dueAt={threadDue.get(r.id)}
                onPress={() => {
                  feedback.tap()
                  navigation.navigate("EnquiryDetail", { id: r.id })
                }}
              />
            )
          },
        }}
      >
        <DataNotice error={error} fromCache={fromCache} cachedAt={cachedAt} onRetry={() => void reload()} />
        <View onLayout={(e) => setChipsBottom(e.nativeEvent.layout.y + e.nativeEvent.layout.height)}>
          {!loading && rows.length ? (
            <CountChips options={chips} value={filter} onChange={setFilter} />
          ) : null}
          {!loading && sections.length ? <RowSeparator /> : null}
        </View>
      </AppScreen>
      <EnquiryImportSheet
        visible={importing}
        onClose={() => setImporting(false)}
        existing={items}
        onImported={() => void reload()}
      />
    </View>
  )
}

/** What they asked for, the size of it where the website sent one. */
function enquiryWhat(e: Enquiry): string {
  const rfq = parseQuoteRfq(e)
  if (rfq?.items.length) {
    const head = rfq.items[0].name || "Quote request"
    const more = rfq.items.length > 1 ? `, ${rfq.items.length} items` : ""
    return `${head}${more} · ${formatNumber(rfqUnits(rfq.items))} pcs`
  }
  const what = e.productInterest || "Enquiry"
  return e.quantity ? `${what} · ${e.quantity} pcs` : what
}

/** Where an enquiry came from, as the glyph and the short word the row shows. */
function enquirySource(e: Enquiry, quoteBuilder: boolean): { icon: IconName; label: string } {
  if (quoteBuilder) return { icon: "calculator", label: "Builder" }
  if (e.imported) return { icon: "upload", label: "Excel" }
  if (e.source === "Website contact form") return { icon: "website", label: "Form" }
  return { icon: "enquiry", label: sourceLabel(e.source) || "Enquiry" }
}

function EnquiryRow({
  e,
  first,
  now,
  dueAt,
  onPress,
}: {
  e: Enquiry
  first: boolean
  now: number
  /** The customer's shared next follow-up when it differs from the lead's own. */
  dueAt?: string
  onPress: () => void
}) {
  const rfq = parseQuoteRfq(e)
  const artwork = rfqArtwork(e)
  const name = e.customer?.name || e.customer?.company || "Unnamed"
  const src = enquirySource(e, !!rfq)
  const who = e.customer?.name && e.customer?.company ? `${name}, ${e.customer.company}` : name
  return (
    <LeadRow
      what={enquiryWhat(e)}
      meta={[src.label, who, shortAge(e.createdAt)]}
      flag={
        artwork?.failed
          ? { label: "Artwork failed", tone: "danger" }
          : first
          ? { label: callFirstLabel(e.status, e.createdAt, dueAt ? { followUpAt: dueAt } : (e as LeadDoc), now), tone: "warning" }
          : null
      }
      statusId={e.status || "new"}
      icon={src.icon}
      onPress={onPress}
    />
  )
}

function CallRow({
  call,
  first,
  now,
  onPress,
}: {
  call: VoiceCall
  first: boolean
  now: number
  onPress: () => void
}) {
  const what = call.itemsList.length
    ? call.itemsList
        .map((i) => [i.product, i.quantity && `${i.quantity} pcs`].filter(Boolean).join(" · "))
        .join(", ")
    : call.productInterest || "Nothing captured"
  return (
    <LeadRow
      what={what}
      meta={[
        call.callTotal > 1 ? `Voice ${call.callIndex} of ${call.callTotal}` : "Voice",
        call.name || "Caller",
        shortAge(call.endedAt),
      ]}
      flag={
        call.flags.support
          ? { label: "Support", tone: "danger" }
          : call.flags.urgent
          ? { label: "Urgent", tone: "warning" }
          : first
          ? {
              label: callFirstLabel(call.status, call.endedAt, (call.rows[0] || {}) as LeadDoc, now),
              tone: "warning",
            }
          : null
      }
      statusId={call.status}
      icon="voice"
      onPress={onPress}
    />
  )
}

/** Two lines: what and its status; who, when and from where, led by a flag word when there is one. */
function LeadRow({
  what,
  meta,
  flag,
  statusId,
  icon,
  onPress,
}: {
  what: string
  meta: (string | null | undefined)[]
  flag: { label: string; tone: OneTone } | null
  statusId: string
  icon: IconName
  onPress: () => void
}) {
  const t = useTheme()
  const tint = useOneTone()
  const status = statusMeta(ENQUIRY_STATUS, statusId)
  const tone = t.tones[status.tone]
  // "New" flagged as "New" says it twice.
  const shownFlag = flag && flag.label.toLowerCase() !== status.label.toLowerCase() ? flag : null
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}
    >
      {/* The state's tint on a glyph for the kind of lead: scanned before it is read. */}
      <View style={[styles.well, { backgroundColor: tone.bg }]}>
        <Icon name={icon} size={22} color={tone.fg} variant="Bold" />
      </View>
      <View style={styles.body}>
        <Text style={[styles.what, { color: t.text }]} numberOfLines={2}>
          {what}
        </Text>
        <Text style={[styles.meta, { color: t.textTertiary }]} numberOfLines={2}>
          <Text style={[styles.strong, { color: tone.fg }]}>{status.label}</Text>
          {shownFlag ? (
            <Text style={[styles.strong, { color: tint(shownFlag.tone).fg }]}>{` · ${shownFlag.label}`}</Text>
          ) : null}
          {` · ${meta.filter(Boolean).join(" · ").replace(/ ago$/, "")}`}
        </Text>
      </View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    paddingHorizontal: gutter,
    paddingVertical: 12,
  },
  well: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  body: { flex: 1, minWidth: 0, gap: 2 },
  what: { fontFamily: fontFamily.semibold, fontSize: 16, lineHeight: 22 },
  strong: { fontFamily: fontFamily.medium },
  callBtn: { alignSelf: "center" },
  meta: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 17 },
})
