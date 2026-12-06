import React from "react"
import { StyleSheet, Text, View } from "react-native"

import { clockIST, dayKey, weeklyOffOf, type DayStatus } from "@/domain/attendance"
import { ActionAdvisory, DayDone } from "@/features/attendance/attendanceUi"
import { DialHeroSkeleton, WeekSkeleton } from "@/features/attendance/AttendanceSkeletons"
import CheckButton from "@/features/attendance/CheckButton"
import { weekCells } from "@/features/attendance/days"
import { dayLabel, hoursShort } from "@/features/attendance/format"
import { DayTimelineBar, LiveTimer, ShiftBar } from "@/features/attendance/LiveProgress"
import MonthAttendance from "@/features/attendance/MonthAttendance"
import {
  autoPresentClock,
  dayTimeline,
  istMs,
  istWeekday,
  progressWords,
  shiftEnded,
  shiftMinutes,
  weekColumns,
  workedMs,
  punchWindow,
  punchWindowLabel,
} from "@/features/attendance/progress"
import {
  useAttendanceNotices,
  useAttendanceToday,
  useStartClock,
  useWeekDays,
} from "@/features/attendance/useAttendance"
import WeekStatusStrip, { StatusLegend } from "@/features/attendance/WeekStatusStrip"
import { feedback } from "@/lib/feedback"
import { shiftClock } from "@/lib/attendance"
import type { StackScreenProps } from "@/navigation/types"
import { useAuth } from "@/store/AuthContext"
import { useTheme } from "@/store/ThemeContext"
import { gutter, spacing } from "@/theme/tokens"
import { font } from "@/theme/typography"
import { AppScreen, DataNotice, ListRefreshControl } from "@/ui"
import { Card, CardRow, CardRows, Tag } from "@/ui/OneUi"
import MainHeader from "@/ui/MainHeader"
import { StatRow } from "@/features/home/homeCards"
import Panel from "@/ui/Panel"

const TODAY = new Intl.DateTimeFormat("en-IN", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "Asia/Kolkata",
})

/**
 * Attendance, the page, laid out like Zoho People's attendance screen. On top,
 * today: the shift as a pill beside the state, the hours worked as a large
 * running "HH:MM:SS Hrs", one wide Check-in (green) or Check-out (red) button
 * that starts the same camera flow as ever, when you checked in or out and
 * where, and the day as a thin timeline. Then the week as a strip of status
 * coloured dates, then the month: its switcher, List / Calendar, the colour
 * legend, a row per day and the month's counts (MonthAttendance). Marking
 * attendance happens only here and on the Home card, only through the camera.
 */
export default function AttendanceScreen({ navigation }: StackScreenProps<"Attendance">) {
  const t = useTheme()
  const startClock = useStartClock()
  const { settings, settingsLoaded, punches, summary, onDutySince, loading, error, reload, now, countFrom } =
    useAttendanceToday()
  const notices = useAttendanceNotices()
  const { session } = useAuth()
  const [monthKey, setMonthKey] = React.useState(0)
  const [refreshing, setRefreshing] = React.useState(false)

  // This week: the shared hook, so Home and this page cannot disagree.
  const nextHolidayDay = notices.nextHoliday?.day
  const { rows: weekDays, reload: loadWeek } = useWeekDays()

  const today = dayKey(now)
  const shiftMin = shiftMinutes(settings, today)
  const worked = workedMs(today, punches, now, countFrom)
  const timeline = dayTimeline(today, punches, settings, now)
  const holiday = nextHolidayDay
  const liveMin = Math.round(worked.ms / 60000)
  const week = React.useMemo(
    () => weekCells(weekColumns(weekDays, liveMin, now), weekDays, holiday, weeklyOffOf(settings)),
    [weekDays, liveMin, now, holiday, settings],
  )
  const weekStatuses = React.useMemo(() => {
    const seen = new Set<DayStatus>()
    for (const c of week) {
      if (c.status) seen.add(c.status)
      if (c.planned) seen.add(c.planned)
    }
    return [...seen]
  }, [week])

  const shift =
    settings.shift?.start && settings.shift?.end
      ? `${shiftClock(settings.shift.start)} to ${shiftClock(settings.shift.end)}`
      : ""
  // "Office", not the check-in station's name, as on the Home card.
  const where = summary.field ? "Field visit" : "Office"
  const win = punchWindow(settings, now)
  const weekMin = week.reduce((sum, c) => sum + c.minutes, 0)
  const workedMin = worked.ms / 60000
  const kind = onDutySince ? "out" : "in"
  // One check-in and one check-out a day: after the check-out the day is done.
  const dayDone = !onDutySince && !!summary.lastOut

  // The weekly off, with nothing punched: status only, no shift figures (as on Home). Checking in stays open.
  const weekendOff = weeklyOffOf(settings).includes(istWeekday(today))
  const state = onDutySince
    ? { label: "Checked in", tone: "success" as const }
    : summary.lastOut
    ? { label: "Checked out", tone: "neutral" as const }
    : weekendOff
    ? { label: "Weekend Off", tone: "neutral" as const }
    : { label: "Not checked in", tone: "warning" as const }
  // Present by default (0056) with no punch: the day runs by the shift clock, as on Home.
  const auto = autoPresentClock(settings, session?.user?.id, today, holiday === today, now)
  const autoDay = !!auto && !onDutySince && !dayDone && auto.to > auto.from
  const shownMs = autoDay ? auto.ms : worked.ms
  const running = !!onDutySince || (autoDay && auto.running)
  const shiftFrom = settings.shift?.start ? istMs(today, settings.shift.start) : NaN
  const shiftTo = settings.shift?.end ? istMs(today, settings.shift.end) : NaN
  // Where now falls in the shift, the bar's tick (as on the Home card); none once the day is done.
  const elapsed = dayDone || !(shiftTo > shiftFrom) ? undefined : (now - shiftFrom) / (shiftTo - shiftFrom)
  const autoState = autoDay
    ? auto.ended
      ? { label: "Day complete", tone: "neutral" as const }
      : { label: "Present", tone: "success" as const }
    : null
  const bareOff = weekendOff && !onDutySince && !dayDone && !autoDay && !summary.firstIn
  const progress = autoDay
    ? auto.started
      ? progressWords(shownMs / 60000, shiftMin, auto.ended)
      : `Starts automatically at ${shiftClock(settings.shift!.start)}`
    : summary.firstIn
    ? progressWords(workedMin, shiftMin, !onDutySince && shiftEnded(settings, today, now))
    : `${hoursShort(shiftMin)} shift`

  return (
    <AppScreen
      title="Attendance"
      subtitle={TODAY.format(new Date(now))}
      bar={<MainHeader title="Attendance" onBack={() => navigation.goBack()} />}
      inTabs={false}
      list={{
        data: [],
        renderItem: () => null,
        refreshControl: (
          <ListRefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true)
              await Promise.all([reload(), notices.reload(), loadWeek()])
              setMonthKey((k) => k + 1)
              setRefreshing(false)
            }}
          />
        ),
      }}
    >
      <DataNotice error={error} onRetry={() => void reload()} />
      {notices.missedYesterday && (
        <ActionAdvisory
          tone="warning"
          icon="warning"
          onPress={() => {
            feedback.tap()
            // The recorded check-in goes with it, so approving the check-out
            // cannot quietly replace a late check-in with the shift start.
            navigation.navigate("AttendanceCorrection", {
              day: notices.missed!.day,
              inAt: notices.missed!.inAt,
              outAt: null,
            })
          }}
        >
          You did not clock out yesterday. Request a correction
        </ActionAdvisory>
      )}
      {loading ? (
        <>
          <DialHeroSkeleton />
          <WeekSkeleton />
        </>
      ) : (
        <>
          {/* Today: state, the running time, the shift bar, in and out, the action. */}
          <Card style={styles.section}>
            <View style={styles.head}>
              <Text style={[styles.title, { color: t.text }]}>Today</Text>
              <Tag label={(autoState || state).label} tone={(autoState || state).tone} pill />
            </View>
            <View style={styles.body}>
              {bareOff ? (
                <Text style={[styles.line, { color: t.textSecondary }]}>
                  No shift today. You can still check in.
                </Text>
              ) : (
                <>
                  <View style={styles.timeRow}>
                    <LiveTimer
                      baseMs={shownMs}
                      baseAt={now}
                      running={running}
                      style={[styles.bigTime, { color: t.text }]}
                    />
                    <Text style={[styles.of, { color: t.textTertiary }]} numberOfLines={1}>
                      {shift || (settingsLoaded ? "Shift not set" : "")}
                    </Text>
                  </View>
                  <Text style={[styles.line, { color: t.textSecondary }]} numberOfLines={1}>
                    {progress}
                  </Text>
                  <ShiftBar
                    height={6}
                    fraction={shiftMin > 0 ? shownMs / 60000 / shiftMin : 0}
                    color={running || dayDone || autoDay ? t.success : t.primary}
                    elapsed={elapsed}
                  />
                  <View style={styles.stats}>
                    <StatRow
                      items={[
                        {
                          label: "Check-in",
                          value: summary.firstIn
                            ? clockIST(summary.firstIn)
                            : autoDay && auto.started
                            ? clockIST(auto.from)
                            : "Not yet",
                        },
                        {
                          label: "Check-out",
                          value: dayDone
                            ? clockIST(summary.lastOut!)
                            : autoDay && auto.ended
                            ? clockIST(auto.to)
                            : "Not yet",
                        },
                        { label: "Where", value: summary.firstIn ? where : autoDay ? "Auto" : "Not yet" },
                      ]}
                    />
                  </View>
                </>
              )}
              {summary.firstIn ? <DayTimelineBar timeline={timeline} /> : null}
              {dayDone ? (
                <DayDone
                  inAt={summary.firstIn ? clockIST(summary.firstIn) : null}
                  outAt={clockIST(summary.lastOut!)}
                  onCorrect={() =>
                    navigation.navigate("AttendanceCorrection", {
                      day: today,
                      inAt: summary.firstIn,
                      outAt: summary.lastOut,
                    })
                  }
                />
              ) : autoDay ? null : (
                <CheckButton
                  kind={kind}
                  disabled={loading}
                  shut={punchWindowLabel(settings, now, kind)}
                  onPress={() => void startClock(navigation, kind, settings)}
                />
              )}
              <Text style={[styles.foot, { color: t.textTertiary }]} numberOfLines={1}>
                {`Check-in ${clockIST(win.open)} to ${clockIST(win.close)} · scan the office QR`}
              </Text>
            </View>
          </Card>

          <Panel title="This Week" meta={`${hoursShort(weekMin)} · ${hoursShort(shiftMin)} a day`}>
            <View style={styles.week}>
              <WeekStatusStrip cells={week} onOpen={(day) => navigation.navigate("AttendanceDay", { day })} />
              <StatusLegend statuses={weekStatuses} />
            </View>
          </Panel>

          <MonthAttendance
            now={now}
            refreshKey={monthKey}
            onOpen={(day) => navigation.navigate("AttendanceDay", { day })}
          />

          <Panel title="More">
            <CardRows>
              <CardRow
                icon="calendar"
                title="Leave"
                subtitle="Balances and requests"
                onPress={() => navigation.navigate("Leave")}
              />
              {notices.admin ? (
                <CardRow
                  icon="approvals"
                  title="Approvals"
                  subtitle={notices.pending ? "Waiting for your decision" : "Nothing waiting"}
                  trailing={
                    notices.pending ? <Tag label={String(notices.pending)} tone="warning" pill /> : undefined
                  }
                  onPress={() => navigation.navigate("AttendanceApprovals")}
                />
              ) : null}
              {notices.admin ? (
                <CardRow
                  icon="staff"
                  title="Team"
                  subtitle="Who is in today"
                  onPress={() => navigation.navigate("TeamAttendance")}
                />
              ) : null}
            </CardRows>
          </Panel>

          {notices.nextHoliday && (
            <Panel title="Next Holiday">
              <CardRow
                icon="calendar"
                title={notices.nextHoliday.name}
                subtitle={dayLabel(notices.nextHoliday.day)}
                chevron={false}
              />
            </Panel>
          )}
        </>
      )}
    </AppScreen>
  )
}

const styles = StyleSheet.create({
  section: { paddingTop: 16, paddingBottom: 16 },
  head: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: gutter, paddingBottom: 12 },
  title: { flex: 1, fontFamily: font.medium, fontSize: 20, lineHeight: 26 },
  body: { paddingHorizontal: gutter, gap: spacing.md },
  timeRow: { flexDirection: "row", alignItems: "baseline", gap: 8 },
  bigTime: {
    fontFamily: font.semibold,
    fontSize: 36,
    lineHeight: 44,
    letterSpacing: -0.5,
    fontVariant: ["lining-nums"],
  },
  of: { flex: 1, fontFamily: font.medium, fontSize: 14, lineHeight: 19 },
  line: { fontFamily: font.regular, fontSize: 15, lineHeight: 20, marginTop: -8 },
  // StatRow carries its own 16 gutter and space below.
  stats: { marginHorizontal: -gutter, marginBottom: -12 },
  foot: { fontFamily: font.regular, fontSize: 13, lineHeight: 17 },
  week: { paddingHorizontal: gutter - 8, paddingBottom: spacing.md },
})
