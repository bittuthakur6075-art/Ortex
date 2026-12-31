import { useFocusEffect } from "@react-navigation/native"
import React from "react"
import { StyleSheet, Text, View } from "react-native"

import { delhiWeather, type Weather } from "@/lib/weather"

import { RANGES, delta, rangeFor, type AttentionItem, type Delta, type RangeKey } from "@/domain/dashboard"
import { formatCurrency, formatNumber } from "@/domain/format"
import { canAccess } from "@/domain/modules"
import AnuHomeCard, { AskOrtyBar } from "@/features/anu/AnuHomeCard"
import AttendanceHomeCard from "@/features/attendance/AttendanceHomeCard"
import { useAttendanceNotices } from "@/features/attendance/useAttendance"
import { feedback } from "@/lib/feedback"
import { tabAllowed } from "@/navigation/tabAccess"
import type { TabScreenProps } from "@/navigation/types"
import { useTheme } from "@/store/ThemeContext"
import { gutter } from "@/theme/tokens"
import { fontFamily } from "@/theme/typography"
import AppScreen from "@/ui/AppScreen"
import DataNotice from "@/ui/DataNotice"
import ListRefreshControl from "@/ui/ListRefreshControl"
import { Card, CardRow, CardRows, SubHeader } from "@/ui/OneUi"
import ProfileAvatarButton from "@/ui/ProfileAvatarButton"
import NotificationPill from "@/features/notifications/NotificationPill"
import SegmentedControl from "@/ui/SegmentedControl"
import { SkeletonPanel } from "@/ui/Skeleton"

import {
  AgeCells,
  ApprovalsCard,
  CardHead,
  Columns,
  ComingUpCard,
  DeltaTag,
  InsetTile,
  LeaveBalanceGrid,
  NeedsYouCard,
  FollowUpsCard,
  PayCard,
  QuickActionsCard,
  RequestsCard,
  StatRow,
} from "@/features/home/homeCards"
import { HomeCardLoad } from "@/features/home/cardLoad"
import { useDashboard } from "@/features/home/useDashboard"

/**
 * HOME, the first tab: the Figma "V2 · One UI 8 · Mobile Home by role" pages,
 * card for card. One shell for everyone (greeting, Anu, search, bell, attendance
 * first); what follows is built for the job of each role:
 *
 *   · STAFF (and Accounts, whose own work the phone does not carry yet): the
 *     full attendance card, shortcuts, your requests, leave balance, pay, the
 *     next holiday. Nothing they cannot act on.
 *   · SALES: attendance collapses to one row once checked in; then what needs a
 *     call now, shortcuts, the month in one card, quotes by age.
 *   · ADMINS: approvals decided in place, the two most urgent sales items,
 *     shortcuts, the business as four widgets.
 *
 * Every figure still comes from useDashboard → domain/dashboard.ts (shared with
 * Insights), and every card is gated on its module exactly as the tabs are.
 */

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
]

const money = (n: number) => (n ? formatCurrency(n, { compact: true }) : "₹0")

function greeting(now: Date) {
  const h = now.getHours()
  return h < 12 ? "Good Morning" : h < 17 ? "Good Afternoon" : "Good Evening"
}

/** "₹1.2L more than the previous 30 days", the comparison a person reads. */
function compareWords(dl: Delta, previous: number, noun: string) {
  if (!previous && dl.diff === 0) return `Nothing quoted in this period or the ${noun}`
  if (!previous) return `Nothing quoted in the ${noun}`
  if (dl.dir === "flat") return `Same as the ${noun}`
  return `${money(Math.abs(dl.diff))} ${dl.dir === "up" ? "more" : "less"} than the ${noun}`
}

/** A running total as the step each bucket added, the last 14. */
const steps = (running: number[]) => running.map((v, i) => Math.max(0, v - (running[i - 1] ?? 0))).slice(-14)

export default function HomeScreen({ navigation }: TabScreenProps<"Home">) {
  const t = useTheme()
  const [range, setRange] = React.useState<RangeKey>("30d")
  // The control follows the thumb at once; the page recomputes on the next frame.
  const shownRange = React.useDeferredValue(range)
  const {
    d,
    month,
    attention,
    followUps,
    now,
    access,
    profile,
    loading,
    refreshing,
    error,
    fromCache,
    cachedAt,
    reload,
  } = useDashboard(shownRange)
  const notices = useAttendanceNotices()
  const r = rangeFor(shownRange)

  // Cards that read on their own (approvals, requests, leave, pay) report a
  // failure here, so the page's DataNotice says so for every role, and its
  // retry reads them again.
  const [cardErrors, setCardErrors] = React.useState<Record<string, string>>({})
  const [cardsKey, setCardsKey] = React.useState(0)
  const report = React.useCallback((card: string, err: string | null) => {
    setCardErrors((prev) => {
      if ((prev[card] ?? null) === err) return prev
      const next = { ...prev }
      if (err) next[card] = err
      else delete next[card]
      return next
    })
  }, [])
  const cardLoad = React.useMemo(() => ({ reloadKey: cardsKey, report }), [cardsKey, report])
  const pageError = error || Object.values(cardErrors)[0] || null
  const retryAll = () => {
    setCardsKey((k) => k + 1)
    return reload()
  }

  const staff = !access.leads && !access.quotes
  const admin = access.admin
  // The database's gate (Accounts hold it; an Admin can have it switched off).
  const payments = canAccess(profile, "payments")
  const today = new Date(now)
  const dateLine = `${WEEKDAYS[today.getDay()].slice(0, 3)}, ${today.getDate()} ${MONTHS[
    today.getMonth()
  ].slice(0, 3)}`

  const openRecord = (it: AttentionItem) => navigation.navigate(it.target.screen, { id: it.target.id })
  const openInsights = () => navigation.navigate("Insights", { range })

  const actions = staff
    ? [
        { icon: "calendar" as const, label: "Apply Leave", onPress: () => navigation.navigate("LeaveApply") },
        { icon: "money" as const, label: "My Pay", onPress: () => navigation.navigate("Pay") },
        { icon: "clock" as const, label: "Fix a Punch", onPress: () => navigation.navigate("Attendance") },
        // Accounts record payments; their chat is in the app bar.
        payments
          ? { icon: "wallet" as const, label: "Payments", onPress: () => navigation.navigate("Payments") }
          : {
              icon: "enquiry" as const,
              label: "Team Chat",
              // Staff have Chat as a tab: switch to it rather than stack a second copy.
              onPress: () => navigation.navigate(tabAllowed(profile, "ChatTab") ? "ChatTab" : "Chat"),
            },
      ]
    : admin
    ? [
        ...(payments
          ? [{ icon: "wallet" as const, label: "Payments", onPress: () => navigation.navigate("Payments") }]
          : []),
        {
          icon: "approvals" as const,
          label: "Approvals",
          tone: "violet" as const,
          onPress: () => navigation.navigate("AttendanceApprovals"),
        },
        { icon: "staff" as const, label: "Team", onPress: () => navigation.navigate("Team") },
        { icon: "insights" as const, label: "Insights", onPress: openInsights },
      ]
    : [
        payments && {
          icon: "wallet" as const,
          label: "Payments",
          onPress: () => navigation.navigate("Payments"),
        },
        access.customers && {
          icon: "customer" as const,
          label: "Add Customer",
          onPress: () => navigation.navigate("ContactEditor"),
        },
        access.leads && {
          icon: "leads" as const,
          label: "Leads",
          onPress: () => navigation.navigate("Leads"),
        },
        {
          icon: "enquiry" as const,
          label: "Team Chat",
          onPress: () => navigation.navigate(tabAllowed(profile, "ChatTab") ? "ChatTab" : "Chat"),
        },
      ].filter(
        (a): a is { icon: "wallet" | "customer" | "leads" | "enquiry"; label: string; onPress: () => void } =>
          Boolean(a),
      )

  return (
    <HomeCardLoad.Provider value={cardLoad}>
      <View style={{ flex: 1, backgroundColor: t.surfaceInset }}>
        <AppScreen
          title={greeting(today)}
          bar={
            <View style={styles.header}>
              <View style={styles.headerText}>
                <Text
                  accessibilityRole="header"
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.75}
                  style={[styles.headerTitle, { color: t.text }]}
                >
                  {greeting(today)}
                </Text>
                <DateWeather date={dateLine} />
              </View>
              <NotificationPill />
              <ProfileAvatarButton />
            </View>
          }
          inset
          list={{
            data: [],
            renderItem: () => null,
            refreshControl: (
              <ListRefreshControl
                refreshing={refreshing}
                onRefresh={async () => {
                  await Promise.all([retryAll(), notices.reload()])
                }}
              />
            ),
          }}
        >
          <DataNotice
            error={pageError}
            fromCache={fromCache}
            cachedAt={cachedAt}
            onRetry={() => void retryAll()}
          />

          <AskOrtyBar />

          {/* The business in numbers, first: the owner's question on opening the app. */}
          {staff || loading ? null : admin ? (
            <Card>
              {/* The calendar month so far (monthSales), named so nobody reads it as all time. */}
              <SubHeader title="Sales" note={`(${month.label})`} action="Insights" onAction={openInsights} />
              <StatRow
                items={[
                  { label: "Quoted", value: money(month.quoted) },
                  { label: "Won", value: money(month.won) },
                  { label: "Invoiced", value: money(month.invoiced) },
                ]}
              />
            </Card>
          ) : (
            <>
              {/* The month in one card: range, one number said in words, the steps
                  behind it, then four tiles. */}
              <Card style={styles.headed}>
                <CardHead
                  icon="insights"
                  tone="success"
                  title="My Month"
                  action="Insights"
                  onAction={openInsights}
                />
                <View style={styles.seg}>
                  <SegmentedControl
                    options={RANGES.map((x) => ({ key: x.key, label: x.label }))}
                    value={range}
                    onChange={(k) => {
                      feedback.select()
                      setRange(k)
                    }}
                  />
                </View>
                {access.quotes ? (
                  <>
                    <View style={styles.hero}>
                      <Text style={[styles.heroLabel, { color: t.textTertiary }]}>Quoted</Text>
                      <View style={styles.heroLine}>
                        <Text
                          style={[styles.heroValue, { color: t.text }]}
                          adjustsFontSizeToFit
                          numberOfLines={1}
                        >
                          {money(d.quoted.value)}
                        </Text>
                        <DeltaTag d={d.quoted.delta} />
                      </View>
                      <Text style={[styles.heroLabel, { color: t.textTertiary }]}>
                        {compareWords(d.quoted.delta, d.quoted.prevValue, r.noun)}
                      </Text>
                    </View>
                    <Columns values={steps(d.pace.current)} />
                  </>
                ) : null}
                <View style={styles.tiles}>
                  <View style={styles.tileRow}>
                    {access.quotes ? (
                      <InsetTile
                        label="Won"
                        value={money(d.won.value)}
                        tag={<DeltaTag d={d.won.delta} />}
                        note={`${d.won.count} quote${d.won.count === 1 ? "" : "s"}`}
                      />
                    ) : null}
                    {access.quotes ? (
                      <InsetTile
                        label="Win rate"
                        value={d.winRate.pct === null ? "–" : `${d.winRate.pct}%`}
                        tag={
                          d.winRate.pct !== null && d.winRate.prevPct !== null ? (
                            <DeltaTag points d={delta(d.winRate.pct, d.winRate.prevPct)} />
                          ) : undefined
                        }
                        note={
                          d.winRate.decided
                            ? `${d.winRate.won} of ${d.winRate.decided} decided`
                            : "None decided"
                        }
                      />
                    ) : null}
                  </View>
                  <View style={styles.tileRow}>
                    {access.leads ? (
                      <InsetTile
                        label="New leads"
                        value={formatNumber(d.leads.total)}
                        tag={<DeltaTag d={d.leads.delta} />}
                        note={d.uncontacted ? `${d.uncontacted} waiting` : "None waiting"}
                      />
                    ) : null}
                    {access.quotes ? (
                      <InsetTile
                        label="Waiting"
                        value={money(d.openValue)}
                        note={`${d.aging.reduce((s, a) => s + a.count, 0)} quotes`}
                      />
                    ) : null}
                  </View>
                </View>
              </Card>

              {access.quotes ? (
                <Card style={styles.headed}>
                  <CardHead
                    icon="quote"
                    tone="warning"
                    title="Quote Age"
                    action="All"
                    onAction={() => navigation.navigate("Quotes")}
                  />
                  <Text style={[styles.caption, { color: t.textTertiary }]}>
                    Chase the amber and red ones before they lapse
                  </Text>
                  <AgeCells cells={d.aging} />
                </Card>
              ) : null}
            </>
          )}

          {/* Attendance, collapsed to a row once in, except for Staff, whose day is the clock. */}
          <AttendanceHomeCard collapse={!staff} />

          {admin && canAccess(profile, "attendance-team") ? (
            <ApprovalsCard onAll={() => navigation.navigate("AttendanceApprovals")} />
          ) : null}

          {!staff ? (
            loading ? (
              <SkeletonPanel lines={3} />
            ) : (
              <NeedsYouCard
                items={attention}
                limit={admin ? 2 : 4}
                onOpen={openRecord}
                onAll={() => navigation.navigate("Leads")}
              />
            )
          ) : null}

          {!staff && !loading ? (
            <FollowUpsCard
              items={followUps}
              now={now}
              limit={admin ? 3 : 5}
              onOpen={(it) => navigation.navigate(it.target.screen, { id: it.target.id })}
            />
          ) : null}

          <QuickActionsCard items={actions} />

          {staff ? (
            <>
              <RequestsCard onLeave={() => navigation.navigate("Leave")} />
              <LeaveBalanceGrid onOpen={() => navigation.navigate("Leave")} />
              <PayCard onOpen={(id) => navigation.navigate("Payslip", { id })} />
              <ComingUpCard holiday={notices.nextHoliday} />
            </>
          ) : null}

          {admin ? (
            <>
              <SubHeader title="Team" />
              <Card>
                <CardRows>
                  <CardRow
                    icon="team"
                    title="Attendance"
                    subtitle="Who is in today"
                    onPress={() => navigation.navigate("TeamAttendance")}
                  />
                  <CardRow
                    icon="money"
                    tone="success"
                    title="Payslips"
                    subtitle="Salary and advances"
                    onPress={() => navigation.navigate("Pay")}
                  />
                </CardRows>
              </Card>
            </>
          ) : null}

          <AnuHomeCard />
        </AppScreen>
      </View>
    </HomeCardLoad.Provider>
  )
}

/**
 * The date line under the greeting, with Delhi's temperature after it in the same
 * type ("Sat, 5 Dec · 20°"). Nothing is shown for the temperature until the
 * weather has loaded, and a failed fetch simply leaves the date.
 */
function DateWeather({ date }: { date: string }) {
  const t = useTheme()
  const [w, setW] = React.useState<Weather | null>(null)
  useFocusEffect(
    React.useCallback(() => {
      let alive = true
      const load = () => void delhiWeather().then((x) => alive && x && setW(x))
      load()
      // Open-Meteo's "current" moves every 15 minutes; follow it while Home is open.
      const timer = setInterval(load, 10 * 60000)
      return () => {
        alive = false
        clearInterval(timer)
      }
    }, []),
  )
  return (
    <Text
      style={[styles.headerDate, { color: t.textSecondary }]}
      accessibilityLabel={w ? `${date}, Delhi, ${w.label}, ${w.temp} degrees` : date}
    >
      {date}
      {w ? (
        <>
          {" · "}
          <Text style={{ color: t.text }}>{`${w.temp}°`}</Text>
        </>
      ) : null}
    </Text>
  )
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingLeft: 16,
    paddingRight: 12,
    paddingTop: 8,
    paddingBottom: 12,
  },
  headerText: { flex: 1, minWidth: 0 },
  headerDate: { fontFamily: fontFamily.medium, fontSize: 14, lineHeight: 19, marginTop: 2 },
  headerTitle: { fontFamily: fontFamily.semibold, fontSize: 20, lineHeight: 26 },
  headed: { paddingTop: 18, paddingBottom: 4 },
  seg: { paddingHorizontal: 16, paddingBottom: 14 },
  hero: { paddingHorizontal: gutter, paddingBottom: 6, gap: 4 },
  heroLine: { flexDirection: "row", alignItems: "center", gap: 8 },
  heroLabel: { fontFamily: fontFamily.regular, fontSize: 13.5, lineHeight: 18 },
  heroValue: {
    fontFamily: fontFamily.display,
    fontSize: 38,
    lineHeight: 44,
    letterSpacing: -0.5,
    flexShrink: 1,
  },
  tiles: { paddingHorizontal: 16, paddingBottom: 12, gap: 8 },
  tileRow: { flexDirection: "row", gap: 8 },
  caption: {
    fontFamily: fontFamily.regular,
    fontSize: 13,
    lineHeight: 17,
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
})
