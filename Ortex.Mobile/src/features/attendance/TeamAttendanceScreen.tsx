import { useFocusEffect } from "@react-navigation/native"
import React from "react"
import { StyleSheet, Text } from "react-native"
import { SmoothView as View, SmoothPressable as Pressable } from "@/ui/SmoothView"

import { dayKey } from "@/domain/attendance"
import { ShiftBar } from "@/features/attendance/LiveProgress"
import { StatRow } from "@/features/home/homeCards"
import { shiftMinutes } from "@/features/attendance/progress"
import {
  boardCounts,
  boardRow,
  boardSections,
  type BoardRow,
  type BoardSection,
  type BoardStatus,
} from "@/features/attendance/teamBoard"

import { serverNow, teamToday, type TeamDay } from "@/lib/attendance"
import { callNumber } from "@/lib/contact"
import type { StackScreenProps } from "@/navigation/types"
import { useTheme } from "@/store/ThemeContext"
import { gutter } from "@/theme/tokens"
import { fontFamily, textVariants } from "@/theme/typography"
import {
  AppScreen,
  Avatar,
  DataNotice,
  EmptyState,
  ListRefreshControl,
  RowRule,
  RowSeparator,
  SkeletonList,
} from "@/ui"
import MainHeader from "@/ui/MainHeader"
import Icon from "@/ui/Icon"
import { Tag, useOneTone, type OneTone } from "@/ui/OneUi"
import { SquircleBackground } from "@/ui/Squircle"

const DOT: Record<BoardStatus, OneTone> = {
  working: "success",
  auto: "success",
  done: "neutral",
  notIn: "warning",
  expected: "neutral",
  leave: "violet",
  off: "neutral",
}

/** Today's live view moves on its own: a minute is fine-grained enough for check-ins. */
const REFRESH_MS = 60000

/**
 * Admins: who is in today, the phone's copy of the console's Attendance → Today.
 * Edge to edge like Home: the three counts as Home's stat row, then
 * the people in the order an admin acts on them (Not in yet, with a Call
 * button; Working now; Checked out; On leave). The status rules are pure, in
 * teamBoard.ts (tested).
 */
export default function TeamAttendanceScreen({ navigation }: StackScreenProps<"TeamAttendance">) {
  const t = useTheme()
  const [data, setData] = React.useState<TeamDay | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [refreshing, setRefreshing] = React.useState(false)
  const [now, setNow] = React.useState(() => serverNow())

  const load = React.useCallback(async () => {
    try {
      setData(await teamToday())
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load today's attendance.")
    } finally {
      setNow(serverNow())
    }
  }, [])

  useFocusEffect(
    React.useCallback(() => {
      void load()
      const timer = setInterval(() => void load(), REFRESH_MS)
      return () => clearInterval(timer)
    }, [load]),
  )

  const today = dayKey(now)
  const settings = data?.settings
  const rows = React.useMemo(
    () =>
      (data?.people ?? []).map((p) =>
        boardRow(p, {
          day: today,
          now,
          shiftStart: settings?.shift?.start,
          graceMin: settings?.graceMin,
          checkInFrom: settings?.checkInFrom,
          off: data?.off ?? null,
        }),
      ),
    [data, settings, today, now],
  )
  const counts = boardCounts(rows)
  const sections = React.useMemo(() => boardSections(rows), [rows])
  const shiftMin = settings ? shiftMinutes(settings, today) : 0

  const loading = !data && !error

  return (
    <AppScreen
      title="Team Attendance"
      bar={<MainHeader title="Team Attendance" onBack={() => navigation.goBack()} />}
      inTabs={false}
      sections={{
        sections: loading ? [] : sections,
        refreshControl: (
          <ListRefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true)
              await load()
              setRefreshing(false)
            }}
          />
        ),
        keyExtractor: (r: unknown) => (r as BoardRow).userId,
        stickySectionHeadersEnabled: false,
        renderSectionHeader: ({ section }: { section: unknown }) => {
          const s = section as BoardSection
          const overdue = s.key === "notIn" ? s.data.filter((r) => r.status === "notIn").length : 0
          return (
            <View style={[styles.head, { backgroundColor: t.surface }]}>
              <Text accessibilityRole="header" style={[styles.headTitle, { color: t.text }]}>
                {s.title}
              </Text>
              <Text style={[textVariants.caption, styles.headMeta, { color: t.textTertiary }]}>
                {s.data.length}
              </Text>
              {overdue ? (
                <View style={styles.headTag}>
                  <Tag label={`${overdue} not in`} tone="warning" dot />
                </View>
              ) : null}
            </View>
          )
        },
        ItemSeparatorComponent: () => <RowRule />,
        renderSectionFooter: () => <RowSeparator />,
        ListEmptyComponent: loading ? (
          <SkeletonList count={6} leading="avatar" />
        ) : error && !data ? (
          <EmptyState
            icon="warning"
            title="Could not load today"
            hint={error}
            actionLabel="Try again"
            onAction={() => void load()}
          />
        ) : (
          <EmptyState icon="team" title="Nobody on the team yet" hint="Active accounts appear here." />
        ),
        renderItem: ({ item }: { item: unknown }) => {
          const r = item as BoardRow
          return (
            <TeamRow
              r={r}
              shiftMin={shiftMin}
              onPress={() => navigation.navigate("UserDetail", { id: r.userId })}
            />
          )
        },
      }}
    >
      <DataNotice error={data ? error : null} onRetry={() => void load()} />
      {data ? (
        <>
          <View style={styles.stats}>
            <StatRow
              items={[
                { label: "Present", value: `${counts.present}/${counts.total - counts.leave}` },
                { label: "Not In", value: `${counts.notIn}` },
                { label: "On Leave", value: `${counts.leave}` },
              ]}
            />
          </View>
          {data.off ? (
            <View style={styles.offNote}>
              <SquircleBackground fill={t.divider} radius={14} />
              <Icon name="calendar" size={18} color={t.textSecondary} variant="Bulk" />
              <Text style={[styles.offText, { color: t.textSecondary }]}>
                {`${data.off} today. Nobody is expected, so no one is marked late or missing.`}
              </Text>
            </View>
          ) : null}
          <RowSeparator />
        </>
      ) : null}
    </AppScreen>
  )
}

/** Name and what stands out (late, to review) on top; times below; the shift bar for anyone who came in. */
function TeamRow({ r, shiftMin, onPress }: { r: BoardRow; shiftMin: number; onPress: () => void }) {
  const t = useTheme()
  const tone = useOneTone()
  const dot = tone(DOT[r.status]).solid
  const came = r.status === "working" || r.status === "done"
  const canCall = (r.status === "notIn" || r.status === "expected") && !!r.phone
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${r.name}, ${r.line}${r.lateMin ? `, late by ${r.lateMin} minutes` : ""}`}
      style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}
    >
      <View>
        <Avatar name={r.name} uri={r.avatarUrl || undefined} size="md" />
        <View style={[styles.dot, { backgroundColor: dot, borderColor: t.surface }]} />
      </View>
      <View style={styles.body}>
        <View style={styles.line}>
          <Text style={[textVariants.listTitle, styles.name, { color: t.text }]} numberOfLines={1}>
            {r.name}
          </Text>
          {r.lateMin ? <Tag label={`Late ${lateWords(r.lateMin)}`} tone="warning" /> : null}
          {r.review ? <Tag label="Review" tone="danger" /> : null}
        </View>
        <Text
          style={[
            textVariants.small,
            r.status === "notIn"
              ? { color: t.warningText, fontFamily: fontFamily.medium }
              : { color: t.textTertiary },
          ]}
          numberOfLines={1}
        >
          {r.line}
        </Text>
        {came && shiftMin > 0 ? (
          <View style={styles.bar}>
            <ShiftBar
              fraction={r.summary.workedMin / shiftMin}
              color={r.status === "working" ? t.success : t.textFaint}
              height={4}
            />
          </View>
        ) : null}
      </View>
      {canCall ? (
        <Pressable
          onPress={() => void callNumber(r.phone)}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={`Call ${r.name}`}
          style={[styles.call, { backgroundColor: t.successBg }]}
        >
          <Icon name="call" size={18} color={t.successText} variant="Bold" />
        </Pressable>
      ) : null}
    </Pressable>
  )
}

const lateWords = (min: number) => (min < 60 ? `${min}m` : `${Math.floor(min / 60)}h ${min % 60}m`)

const styles = StyleSheet.create({
  // StatRow carries its own 16 gutter and space below; this gives it the top.
  stats: { paddingTop: gutter },
  // Panel's head: a 20 medium title with its count beside it.
  head: {
    flexDirection: "row",
    alignItems: "baseline",
    paddingHorizontal: gutter,
    paddingTop: gutter,
    paddingBottom: 4,
  },
  headTitle: { fontFamily: fontFamily.medium, fontSize: 20, lineHeight: 26 },
  headMeta: { marginLeft: 8 },
  headTag: { marginLeft: "auto", alignSelf: "center" },
  offNote: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginHorizontal: gutter,
    marginBottom: 14,
    padding: 12,
  },
  offText: { flex: 1, fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    // 16 after the 40 avatar puts the name on the inset line RowRule starts at.
    gap: 16,
    paddingHorizontal: gutter,
    paddingVertical: 14,
  },
  dot: {
    position: "absolute",
    right: -1,
    bottom: -1,
    width: 13,
    height: 13,
    borderRadius: 7,
    borderWidth: 2,
  },
  body: { flex: 1, minWidth: 0, gap: 4 },
  line: { flexDirection: "row", alignItems: "center", gap: 6 },
  name: { flexShrink: 1 },
  bar: { marginTop: 4 },
  call: { width: 40, height: 40, borderRadius: 999, alignItems: "center", justifyContent: "center" },
})
