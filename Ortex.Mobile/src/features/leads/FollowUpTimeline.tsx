import React from "react"
import { StyleSheet, Text } from "react-native"
import { SmoothView as View, SmoothPressable as Pressable } from "@/ui/SmoothView"

import { relativeTime } from "@/domain/format"
import { OUTCOMES, TYPES, TYPE_LABEL, touchesOf, type FollowType, type OutcomeKey } from "@/domain/followUpLog"
import type { ThreadNext, ThreadTouch } from "@/domain/followUpThread"
import { dayLabel, timeLabel, TYPE_ICON } from "@/features/leads/followUpFormat"
import { feedback } from "@/lib/feedback"
import { gutter, spacing } from "@/theme/tokens"
import { font, textVariants } from "@/theme/typography"
import { Icon, Panel, useTheme } from "@/ui"

type Doc = {
  activity?: { id?: string; type?: string; outcome?: string; text?: string; at?: string; by?: string; nextAt?: string; nextType?: string }[]
  followUpAt?: string | null
  nextStep?: string
  [k: string]: unknown
}

const SHOWN = 4

/** The customer's whole thread (domain/followUpThread.ts) and what else is in it. */
export type TimelineThread = { touches: ThreadTouch[]; next: ThreadNext | null; sharedWith: string }

/**
 * The follow-up history of a lead or quotation, newest first: what is due next
 * (red once it is overdue) above every call, message, meeting or visit that was
 * logged, each with what happened, the note and what was planned after it.
 * Reads the `activity` entries `domain/followUpLog.ts` writes, so the console's
 * entries and the phone's look the same. With `thread` (a lead and its
 * quotations) it shows the customer's one history and one next follow-up, each
 * entry logged elsewhere marked "on QTN-0042" or "on the lead".
 */
export default function FollowUpTimeline({ record, onLog, thread }: { record: Doc; onLog: () => void; thread?: TimelineThread | null }) {
  const t = useTheme()
  const [all, setAll] = React.useState(false)
  const touches = (thread ? [...thread.touches].reverse() : touchesOf(record as never).reverse()) as (NonNullable<Doc["activity"]>[number] & Partial<ThreadTouch>)[]
  const shown = all ? touches : touches.slice(0, SHOWN)
  const next = thread ? thread.next : null
  const due = thread ? (next ? new Date(next.at).toISOString() : "") : record.followUpAt || ""
  const step = thread ? next?.label || "" : record.nextStep || ""
  const where = (id?: string, label?: string, source?: string) => (id && id !== record.id ? (source === "lead" ? "on the lead" : `on ${label}`) : "")
  const setOn = next ? where(next.record.id, (next.record as { number?: string }).number || "the quotation", next.source) : ""
  const overdue = !!due && new Date(due).getTime() < Date.now()

  const tone = (outcome?: string) => {
    const k = OUTCOMES[(outcome || "") as OutcomeKey]?.tone
    return k === "success"
      ? { bg: t.successBg, fg: t.successText }
      : k === "danger"
        ? { bg: t.dangerBg, fg: t.dangerText }
        : k === "warning"
          ? { bg: t.warningBg, fg: t.warningText }
          : { bg: t.infoBg, fg: t.infoText }
  }

  return (
    <Panel
      title="Follow-ups"
      meta={touches.length ? String(touches.length) : undefined}
      action={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Log a follow-up"
          hitSlop={8}
          onPress={() => (feedback.tap(), onLog())}
        >
          <Text style={[styles.log, { color: t.primaryText }]}>Log</Text>
        </Pressable>
      }
    >
      {thread?.sharedWith ? (
        <Text style={[textVariants.small, styles.shared, { color: t.textTertiary }]}>{`Shared with ${thread.sharedWith}`}</Text>
      ) : null}
      {due ? (
        <View style={[styles.next, { backgroundColor: overdue ? t.dangerBg : t.primaryBg }]}>
          <Icon name="clock" size={20} color={overdue ? t.dangerText : t.primaryText} variant="Bold" />
          <View style={styles.nextText}>
            <Text style={[styles.nextWhen, { color: overdue ? t.dangerText : t.primaryText }]}>
              {`${overdue ? "Overdue · " : ""}${dayLabel(due)}, ${timeLabel(due)}`}
            </Text>
            {step || setOn ? (
              <Text style={[textVariants.small, { color: t.textSecondary }]}>{[step, setOn && `set ${setOn}`].filter(Boolean).join(" · ")}</Text>
            ) : null}
          </View>
        </View>
      ) : null}

      {touches.length === 0 ? (
        <Text style={[textVariants.small, styles.empty, { color: t.textTertiary }]}>
          {due ? "Nothing logged yet." : "No follow-ups yet. Log the first one after you reach them."}
        </Text>
      ) : (
        <View style={styles.list}>
          {shown.map((a, i) => {
            const c = tone(a.outcome)
            const o = OUTCOMES[(a.outcome || "") as OutcomeKey]
            const last = i === shown.length - 1
            const typeKey = (a.type || "call") as FollowType
            const next = a.nextAt
              ? `Next: ${dayLabel(a.nextAt)}, ${timeLabel(a.nextAt)} · ${TYPES.find((x) => x.key === a.nextType)?.verb || "Follow up"}`
              : ""
            const note = a.text && a.text !== o?.label ? a.text : ""
            return (
              <View key={a.id || `${a.at}-${i}`} style={styles.item}>
                <View style={styles.rail}>
                  <View style={[styles.dot, { backgroundColor: c.bg }]}>
                    <Icon name={TYPE_ICON[typeKey] || "call"} size={16} color={c.fg} variant="Bold" />
                  </View>
                  {!last || (!all && touches.length > SHOWN) ? (
                    <View style={[styles.line, { backgroundColor: t.divider }]} />
                  ) : null}
                </View>
                <View style={styles.body}>
                  <Text style={[styles.title, { color: t.text }]}>
                    {`${TYPE_LABEL[typeKey] || "Follow-up"}${o ? ` · ${o.label}` : ""}`}
                  </Text>
                  {note ? <Text style={[textVariants.body, { color: t.textSecondary }]}>{note}</Text> : null}
                  {next ? <Text style={[textVariants.small, { color: t.primaryText }]}>{next}</Text> : null}
                  <Text style={[textVariants.caption, { color: t.textTertiary }]}>
                    {[relativeTime(a.at), a.by, where(a.sourceId, a.sourceLabel, a.source)].filter(Boolean).join(" · ")}
                  </Text>
                </View>
              </View>
            )
          })}
        </View>
      )}

      {touches.length > SHOWN ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => (feedback.tap(), setAll(!all))}
          style={styles.more}
        >
          <Text style={[styles.log, { color: t.primaryText }]}>{all ? "Show less" : `Show all ${touches.length}`}</Text>
        </Pressable>
      ) : null}
    </Panel>
  )
}

const styles = StyleSheet.create({
  log: { fontFamily: font.semibold, fontSize: 15, lineHeight: 20 },
  next: {
    marginHorizontal: gutter,
    marginBottom: spacing.md,
    borderRadius: 16,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  nextText: { flex: 1, gap: 2 },
  nextWhen: { fontFamily: font.semibold, fontSize: 16, lineHeight: 22 },
  shared: { paddingHorizontal: gutter, paddingBottom: spacing.sm },
  empty: { paddingHorizontal: gutter, paddingBottom: spacing.md },
  list: { paddingHorizontal: gutter },
  item: { flexDirection: "row", gap: 12 },
  rail: { alignItems: "center", width: 32 },
  dot: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  line: { flex: 1, width: 2, marginVertical: 4, borderRadius: 1 },
  body: { flex: 1, gap: 2, paddingBottom: spacing.lg },
  title: { fontFamily: font.semibold, fontSize: 15, lineHeight: 21 },
  more: { paddingHorizontal: gutter, paddingBottom: spacing.md, alignSelf: "flex-start" },
})
