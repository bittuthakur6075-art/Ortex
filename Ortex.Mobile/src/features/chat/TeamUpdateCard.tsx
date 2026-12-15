import React from "react"
import { StyleSheet, Text } from "react-native"

import {
  isQuietBlock,
  shortMoney,
  tidyCompanyName,
  updateTrend,
  type TeamUpdate,
  type TrendPoint,
  type UpdateBlock,
} from "@/domain/chat"
import { useTheme } from "@/store/ThemeContext"
import { radius, spacing } from "@/theme/tokens"
import { fontFamily, textVariants } from "@/theme/typography"
import Icon from "@/ui/Icon"
import { SmoothView as View } from "@/ui/SmoothView"

/**
 * Orty's daily team update drawn as a report: tiles for the headline numbers,
 * bars for the biggest overdue bills, a small chart of the same number across
 * the earlier updates in this thread, and one quiet line for every company with
 * nothing to report. The numbers come from the post's own text
 * (`parseTeamUpdate`), so every update already in a thread draws this way and
 * the text stays what a push preview and an older app show.
 */

export type UpdatePost = { day: string; report: TeamUpdate | null }

/** Whole rupees with Indian grouping, as the post prints them: ₹1,10,000. */
const formatINR = (n: number) => {
  const s = String(Math.round(Math.abs(n)))
  const grouped = s.length > 3 ? `${s.slice(0, -3).replace(/\B(?=(\d{2})+$)/g, ",")},${s.slice(-3)}` : s
  return `${n < 0 ? "-" : ""}₹${grouped}`
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
const shortDay = (iso: string) => {
  const [, m, d] = iso.split("-").map(Number)
  return m && d ? `${d} ${MONTHS[m - 1]}` : iso
}

export default function TeamUpdateCard({
  report,
  day,
  posts,
}: {
  report: TeamUpdate
  /** This post's day, YYYY-MM-DD, for the trend. */
  day: string
  /** Every daily update loaded in this thread. */
  posts: UpdatePost[]
}) {
  const t = useTheme()
  const busy = report.companies.filter((b) => !isQuietBlock(b))
  const quiet = report.companies.filter((b) => isQuietBlock(b))
  const many = report.companies.length > 1

  return (
    <View style={styles.root}>
      <View>
        <Text style={[textVariants.cardTitle, { color: t.text }]}>Daily update</Text>
        <Text style={[textVariants.caption, { color: t.textTertiary }]}>{report.day}</Text>
      </View>

      {busy.map((b) => (
        <CompanyReport key={b.name || "one"} block={b} titled={many} day={day} posts={posts} />
      ))}

      {quiet.length ? (
        <View style={[styles.quiet, { backgroundColor: t.successBg }]}>
          <Icon name="tick" size={16} color={t.success} variant="Bulk" />
          <Text style={[textVariants.small, styles.flex, { color: t.successText }]}>
            {many
              ? `Nothing to report for ${listNames(quiet.map((b) => tidyCompanyName(b.name)))}.`
              : "Nothing to report."}
          </Text>
        </View>
      ) : null}

      {report.approvals && report.approvals.leave + report.approvals.corrections > 0 ? (
        <View style={styles.section}>
          <SectionLabel>Waiting for approval</SectionLabel>
          <View style={styles.tiles}>
            <Tile
              label="Leave requests"
              value={String(report.approvals.leave)}
              tone={report.approvals.leave ? "warning" : undefined}
            />
            <Tile
              label="Corrections"
              value={String(report.approvals.corrections)}
              tone={report.approvals.corrections ? "warning" : undefined}
            />
          </View>
        </View>
      ) : null}

      {report.attendance ? <AttendanceBar a={report.attendance} /> : null}

      {report.holiday ? (
        <View style={[styles.quiet, { backgroundColor: t.infoBg }]}>
          <Icon name="calendar" size={16} color={t.info} variant="Bulk" />
          <Text style={[textVariants.small, styles.flex, { color: t.infoText }]}>
            {report.holiday.name} holiday on {report.holiday.on}.
          </Text>
        </View>
      ) : null}

      {report.extra.map((line) => (
        <Text key={line} style={[textVariants.small, { color: t.textSecondary }]}>
          {line}
        </Text>
      ))}
    </View>
  )
}

function listNames(names: string[]): string {
  if (names.length < 2) return names.join("")
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`
}

function CompanyReport({
  block: b,
  titled,
  day,
  posts,
}: {
  block: UpdateBlock
  titled: boolean
  day: string
  posts: UpdatePost[]
}) {
  const t = useTheme()
  const overdueTrend = React.useMemo(
    () => (b.overdue ? updateTrend(posts, day, b.name, (x) => x.overdue?.amount ?? null) : []),
    [posts, day, b.name, b.overdue],
  )
  const receivedTrend = React.useMemo(
    () => (b.received ? updateTrend(posts, day, b.name, (x) => x.received?.amount ?? null) : []),
    [posts, day, b.name, b.received],
  )
  const leadsTrend = React.useMemo(
    () =>
      b.leads ? updateTrend(posts, day, b.name, (x) => (x.leads ? x.leads.web + x.leads.anu : null)) : [],
    [posts, day, b.name, b.leads],
  )
  const maxOwed = Math.max(1, ...(b.biggest || []).map((i) => i.amount))

  return (
    <View style={[styles.company, { borderTopColor: t.divider }]}>
      {titled ? (
        <Text style={[textVariants.smallStrong, { color: t.text }]}>{tidyCompanyName(b.name)}</Text>
      ) : null}

      <View style={styles.tiles}>
        {b.overdue ? (
          <Tile
            label="Overdue"
            value={shortMoney(b.overdue.amount)}
            sub={`${b.overdue.count} ${b.overdue.count === 1 ? "invoice" : "invoices"}`}
            tone={b.overdue.count ? "danger" : undefined}
          />
        ) : null}
        {b.received ? (
          <Tile
            label="Received yesterday"
            value={shortMoney(b.received.amount)}
            sub={
              b.received.count
                ? `${b.received.count} ${b.received.count === 1 ? "payment" : "payments"}`
                : "None"
            }
            tone={b.received.count ? "success" : undefined}
          />
        ) : null}
        {b.overdue?.dueSoon ? (
          <Tile
            label="Due in 3 days"
            value={shortMoney(b.overdue.dueSoon.amount)}
            sub={`${b.overdue.dueSoon.count} ${b.overdue.dueSoon.count === 1 ? "invoice" : "invoices"}`}
            tone="warning"
          />
        ) : null}
        {b.leads ? (
          <Tile
            label="Leads yesterday"
            value={String(b.leads.web + b.leads.anu)}
            sub={`${b.leads.web} website, ${b.leads.anu} Alisha`}
          />
        ) : null}
        {b.stillNew?.count ? (
          <Tile
            label="Not contacted"
            value={String(b.stillNew.count)}
            sub={b.stillNew.waiting ? `${b.stillNew.waiting} over 2 days` : "All recent"}
            tone={b.stillNew.waiting ? "warning" : undefined}
          />
        ) : null}
        {b.quotes ? (
          <Tile label="Quotes sent" value={String(b.quotes.sent)} sub={shortMoney(b.quotes.sentAmount)} />
        ) : null}
        {b.quotes ? (
          <Tile
            label="Quotes won"
            value={String(b.quotes.won)}
            sub={shortMoney(b.quotes.wonAmount)}
            tone={b.quotes.won ? "success" : undefined}
          />
        ) : null}
        {b.pipeline ? (
          <Tile
            label="Open pipeline"
            value={shortMoney(b.pipeline.amount)}
            sub={`${b.pipeline.count} sent`}
          />
        ) : null}
      </View>

      {b.biggest?.length ? (
        <View style={styles.section}>
          <SectionLabel>Biggest overdue</SectionLabel>
          {b.biggest.map((i) => (
            <View key={i.number} style={styles.owed}>
              <View style={styles.owedHead}>
                <View style={styles.flex}>
                  <Text numberOfLines={1} style={[textVariants.smallStrong, { color: t.text }]}>
                    {i.party}
                  </Text>
                  <Text numberOfLines={1} style={[textVariants.caption, { color: t.textTertiary }]}>
                    {i.number}
                  </Text>
                </View>
                <View style={styles.owedRight}>
                  <Text style={[textVariants.smallStrong, { color: t.text }]}>{formatINR(i.amount)}</Text>
                  <Text
                    style={[
                      textVariants.caption,
                      {
                        color: i.daysLate > 30 ? t.dangerText : t.warningText,
                        fontFamily: fontFamily.semibold,
                      },
                    ]}
                  >
                    {i.daysLate} {i.daysLate === 1 ? "day" : "days"} late
                  </Text>
                </View>
              </View>
              <View style={[styles.track, { backgroundColor: t.surfaceInset }]}>
                <View
                  style={[
                    styles.fill,
                    {
                      width: `${Math.max(2, Math.round((i.amount / maxOwed) * 100))}%`,
                      backgroundColor: i.daysLate > 30 ? t.danger : t.warning,
                    },
                  ]}
                />
              </View>
            </View>
          ))}
        </View>
      ) : null}

      {b.expiring?.length ? (
        <View style={styles.section}>
          <SectionLabel>Expiring in 3 days</SectionLabel>
          {b.expiring.map((q) => (
            <View key={q.number} style={styles.owedHead}>
              <View style={styles.flex}>
                <Text numberOfLines={1} style={[textVariants.smallStrong, { color: t.text }]}>
                  {q.party}
                </Text>
                <Text numberOfLines={1} style={[textVariants.caption, { color: t.textTertiary }]}>
                  {q.number}
                </Text>
              </View>
              <View style={styles.owedRight}>
                <Text style={[textVariants.smallStrong, { color: t.text }]}>{formatINR(q.amount)}</Text>
                <Text style={[textVariants.caption, { color: t.warningText }]}>till {q.until}</Text>
              </View>
            </View>
          ))}
        </View>
      ) : null}

      <Trend label="Overdue" points={overdueTrend} money />
      <Trend label="Received" points={receivedTrend} money />
      <Trend label="Leads" points={leadsTrend} />

      {b.extra.map((line) => (
        <Text key={line} style={[textVariants.small, { color: t.textSecondary }]}>
          {line}
        </Text>
      ))}
    </View>
  )
}

function SectionLabel({ children }: { children: string }) {
  const t = useTheme()
  return <Text style={[textVariants.tileLabel, { color: t.textTertiary }]}>{children.toUpperCase()}</Text>
}

type Tone = "danger" | "success" | "warning"

function Tile({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: Tone }) {
  const t = useTheme()
  const bg = tone ? { danger: t.dangerBg, success: t.successBg, warning: t.warningBg }[tone] : t.surfaceInset
  const ink = tone ? { danger: t.dangerText, success: t.successText, warning: t.warningText }[tone] : t.text
  return (
    <View
      style={[styles.tile, { backgroundColor: bg }]}
      accessible
      accessibilityLabel={`${label}, ${value}${sub ? `, ${sub}` : ""}`}
    >
      <Text numberOfLines={1} style={[textVariants.caption, { color: tone ? ink : t.textTertiary }]}>
        {label}
      </Text>
      <Text numberOfLines={1} style={[styles.tileValue, { color: ink }]}>
        {value}
      </Text>
      {sub ? (
        <Text numberOfLines={1} style={[textVariants.caption, { color: tone ? ink : t.textSecondary }]}>
          {sub}
        </Text>
      ) : null}
    </View>
  )
}

/** Bars for the same number across the updates loaded in this thread. Drawn only with three or more, and not when every one is zero. */
function Trend({ label, points, money = false }: { label: string; points: TrendPoint[]; money?: boolean }) {
  const t = useTheme()
  if (points.length < 3 || points.every((p) => !p.value)) return null
  const max = Math.max(1, ...points.map((p) => p.value))
  const first = points[0]
  const last = points[points.length - 1]
  const show = (v: number) => (money ? shortMoney(v) : String(v))
  // Seven equal bars say nothing a sentence does not say better.
  if (points.every((p) => p.value === last.value)) {
    return (
      <Text style={[textVariants.caption, { color: t.textTertiary }]}>
        {label} has stayed at {show(last.value)} since {shortDay(first.day)}.
      </Text>
    )
  }
  return (
    <View
      style={styles.section}
      accessible
      accessibilityLabel={`${label}, last ${points.length} updates: ${points
        .map((p) => `${shortDay(p.day)} ${show(p.value)}`)
        .join(", ")}`}
    >
      <View style={styles.owedHead}>
        <SectionLabel>{`${label}, last ${points.length} updates`}</SectionLabel>
        <Text style={[textVariants.captionStrong, { color: t.text }]}>{show(last.value)}</Text>
      </View>
      <View style={styles.chart}>
        {points.map((p, i) => (
          <View key={p.day} style={styles.barSlot}>
            <View
              style={[
                styles.bar,
                {
                  height: `${Math.max(4, Math.round((p.value / max) * 100))}%`,
                  backgroundColor: t.primary,
                  opacity: i === points.length - 1 ? 1 : 0.32,
                },
              ]}
            />
          </View>
        ))}
      </View>
      <View style={styles.owedHead}>
        <Text style={[textVariants.caption, { color: t.textTertiary }]}>{shortDay(first.day)}</Text>
        <Text style={[textVariants.caption, { color: t.textTertiary }]}>{shortDay(last.day)}</Text>
      </View>
    </View>
  )
}

function AttendanceBar({ a }: { a: NonNullable<TeamUpdate["attendance"]> }) {
  const t = useTheme()
  const total = Math.max(1, a.present + a.absent)
  return (
    <View
      style={styles.section}
      accessible
      accessibilityLabel={`Attendance yesterday: ${a.present} present, ${a.absent} absent, ${a.late} late`}
    >
      <SectionLabel>
        {a.wholeCompany ? "Attendance yesterday, whole company" : "Attendance yesterday"}
      </SectionLabel>
      <View style={[styles.stack, { backgroundColor: t.surfaceInset }]}>
        {a.present ? <View style={{ flex: a.present / total, backgroundColor: t.success }} /> : null}
        {a.absent ? <View style={{ flex: a.absent / total, backgroundColor: t.danger }} /> : null}
      </View>
      <View style={styles.legend}>
        <Legend color={t.success} text={`${a.present} present`} />
        <Legend color={t.danger} text={`${a.absent} absent`} />
        <Legend color={t.warning} text={`${a.late} late`} />
      </View>
    </View>
  )
}

function Legend({ color, text }: { color: string; text: string }) {
  const t = useTheme()
  return (
    <View style={styles.legendItem}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text style={[textVariants.caption, { color: t.textSecondary }]}>{text}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  root: { gap: spacing.md, paddingBottom: 2 },
  flex: { flex: 1 },
  company: { gap: spacing.md, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.md },
  section: { gap: spacing.sm },
  tiles: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  tile: {
    flexGrow: 1,
    flexBasis: "45%",
    borderRadius: radius.card,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 1,
  },
  tileValue: { fontFamily: fontFamily.semibold, fontSize: 20, lineHeight: 26 },
  owed: { gap: 6 },
  owedHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  owedRight: { alignItems: "flex-end" },
  track: { height: 6, borderRadius: 3, overflow: "hidden" },
  fill: { height: 6, borderRadius: 3 },
  chart: { height: 56, flexDirection: "row", alignItems: "flex-end", gap: 6 },
  barSlot: { flex: 1, height: "100%", justifyContent: "flex-end" },
  bar: { borderRadius: 4, minHeight: 3 },
  stack: { height: 10, borderRadius: 5, overflow: "hidden", flexDirection: "row" },
  legend: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  quiet: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    borderRadius: radius.card,
    padding: 12,
  },
})
