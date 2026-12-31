import React from "react"
import { LayoutAnimation, ScrollView, StyleSheet, Text } from "react-native"
import { SmoothView as View, SmoothPressable as Pressable } from "@/ui/SmoothView"

import { repo } from "@/data/repo"
import { errorMessage } from "@/data/supabase"
import {
  OUTCOMES,
  TYPE_LABEL,
  QUICK_NOTES,
  TYPES,
  TYPE_OUTCOMES,
  attemptsOf,
  planLog,
  planQuoteLog,
  suggestNext,
  suggestStage,
  type FollowType,
  type OutcomeKey,
} from "@/domain/followUpLog"
import { leadCloseFor, type QuoteDoc as ThreadQuote } from "@/domain/followUpThread"
import { snoozePresets, undoPatch, type LeadDoc } from "@/domain/leads"
import { ENQUIRY_STATUS, statusMeta } from "@/domain/schema"
import { dayLabel, timeLabel, TYPE_ICON } from "@/features/leads/followUpFormat"
import { newPunchId } from "@/lib/attendance"
import { feedback } from "@/lib/feedback"
import { isReducedMotion } from "@/ui/motion"
import DateTimePickerSheet from "@/ui/DateTimePickerSheet"
import { spacing } from "@/theme/tokens"
import { font, textVariants } from "@/theme/typography"
import { Button, Chip, Icon, SegmentedControl, Sheet, TextField, useTheme, useToast } from "@/ui"

type QuoteDoc = { id: string; status?: string; activity?: unknown[]; [k: string]: unknown }

/**
 * "How did it go?": how they were reached, what happened, the next follow-up
 * (never in the past) and a note, written as the console's Log follow-up
 * dialog writes them (domain/followUpLog.ts `planLog` for a lead,
 * `planQuoteLog` for a quotation). Picking what happened proposes the next
 * step and moves the stage, as the console does; the person can change the
 * date. On a folded call the activity goes on the newest row and the stage on
 * every row.
 */
export default function CallOutcomeSheet({
  channel,
  rows,
  quotation,
  history,
  lead,
  siblings = [],
  me,
  onClose,
}: {
  /** How the sheet opens (the app returned from a call or WhatsApp), or null when closed. */
  channel: FollowType | null
  /** The lead's rows (one, or the folded call's). Empty for a quotation. */
  rows: LeadDoc[]
  /** Set to log a follow-up on a quotation instead of a lead. */
  quotation?: QuoteDoc
  /** The customer's whole thread (lead and quotations), so tries made on either count. */
  history?: unknown[]
  /** On a quotation: its lead and that lead's quotations, so a closing outcome closes the lead too. */
  lead?: LeadDoc | null
  siblings?: ThreadQuote[]
  me: string
  onClose: () => void
}) {
  const t = useTheme()
  const toast = useToast()
  const [type, setType] = React.useState<FollowType>("call")
  const [outcome, setOutcome] = React.useState<OutcomeKey | "">("")
  const [follow, setFollow] = React.useState<string | null>(null)
  const [nextType, setNextType] = React.useState<FollowType>("call")
  const [nextNote, setNextNote] = React.useState("")
  const [pickerOpen, setPickerOpen] = React.useState(false)
  // Progressive disclosure: the suggested next step and the note stay folded until asked for.
  const [editNext, setEditNext] = React.useState(false)
  const [noteOpen, setNoteOpen] = React.useState(false)
  const [note, setNote] = React.useState("")
  const [saving, setSaving] = React.useState(false)

  // A fresh form every time it opens; the presets are read off the clock then.
  const [now, setNow] = React.useState(() => Date.now())
  React.useEffect(() => {
    if (!channel) return
    setType(channel)
    setOutcome("")
    setFollow(null)
    setNextType("call")
    setNextNote("")
    setPickerOpen(false)
    setEditNext(false)
    setNoteOpen(false)
    setNote("")
    setNow(Date.now())
  }, [channel])

  const target = (quotation || rows[0]) as (LeadDoc & QuoteDoc) | undefined
  if (!target) return null
  const isQuote = !!quotation
  const current = target.status || (isQuote ? "draft" : "new")
  const attempts = attemptsOf((history ? { activity: history } : target) as never)
  const def = outcome ? OUTCOMES[outcome] : null
  const closes = !!def?.close
  const presets = snoozePresets(now)
  const followAt = follow
  const stageNow = !isQuote && outcome ? suggestStage(current, outcome) : current
  const needsNext = !!outcome && !closes && !followAt

  const pickType = (k: FollowType) => {
    feedback.select()
    smooth()
    setType(k)
    if (outcome && !TYPE_OUTCOMES[k].includes(outcome)) {
      setOutcome("")
      setFollow(null)
    }
  }

  const pickOutcome = (k: OutcomeKey) => {
    feedback.select()
    smooth()
    setOutcome(k)
    const next = suggestNext(k, attempts, now)
    setFollow(next.at)
    setNextType(next.type)
    setNextNote(next.note)
  }

  const save = async () => {
    if (!outcome || needsNext) return
    setSaving(true)
    try {
      const input = {
        type,
        outcome,
        note,
        nextAt: closes ? null : followAt,
        nextType,
        nextNote,
        by: me,
        now: Date.now(),
      }
      if (input.nextAt && new Date(input.nextAt).getTime() <= input.now) {
        throw new Error("That time has passed. Pick one in the future.")
      }
      // Planned on the record as it is now, so an entry a colleague just logged stays;
      // undo takes out only this one.
      let plan = isQuote ? planQuoteLog(target, input, newPunchId) : planLog(target, input, newPunchId)
      let was: Record<string, unknown> = target
      const log = (now: Record<string, unknown>) => {
        was = now
        plan = isQuote ? planQuoteLog(now as never, input, newPunchId) : planLog(now as never, input, newPunchId)
        return plan.patch
      }
      const withoutEntry = (now: Record<string, unknown>) => ({
        activity: ((now.activity as { id?: string }[]) || []).filter((a) => a.id !== plan.entry.id),
      })
      let undo: () => Promise<unknown>
      let closedLead = ""
      if (isQuote) {
        await repo.update("quotations", target.id, log)
        const { activity: _logged, ...fields } = plan.patch
        const before = Object.fromEntries(Object.keys(fields).map((k) => [k, was[k] ?? null]))
        // Order confirmed wins the lead; a closing No loses it when nothing else is open.
        // Best effort: the quotation is saved whatever happens to the lead.
        const leadPatch = leadCloseFor(plan.patch as never, lead as never, siblings, target.id)
        let leadBefore: Record<string, unknown> | null = null
        if (lead && leadPatch) {
          try {
            await repo.update("enquiries", lead.id, leadPatch)
            leadBefore = { ...undoPatch(lead), nextStep: lead.nextStep || "" }
            closedLead = leadPatch.status
          } catch {
            // The lead keeps its stage; the person can move it on the lead page.
          }
        }
        undo = async () => {
          await repo.update("quotations", target.id, (now) => ({ ...before, ...withoutEntry(now) }))
          if (lead && leadBefore) await repo.update("enquiries", lead.id, leadBefore)
        }
      } else {
        await repo.update("enquiries", target.id, log)
        const { activity: _activity, ...rest } = plan.patch
        const moved = "status" in rest
        const before = rows.map((r) => ({
          id: r.id,
          prev: {
            ...undoPatch(r),
            nextStep: (r as LeadDoc).nextStep || "",
          },
        }))
        // The stage (and its follow-up) reach every folded row, as the console's.
        if (moved && rows.length > 1) {
          await Promise.all(rows.slice(1).map((r) => repo.update("enquiries", r.id, rest)))
        }
        undo = () => Promise.all(before.map(({ id, prev }) => repo.update("enquiries", id, id === target.id ? (now) => ({ ...prev, ...withoutEntry(now) }) : prev)))
      }
      feedback.created()
      const { patch } = plan
      toast.show({
        message:
          patch.status === "rejected"
            ? `Logged. Quotation marked rejected${closedLead ? " and lead lost" : ""}`
            : patch.status === "accepted"
              ? `Logged. Quotation marked accepted${closedLead ? " and lead won" : ""}`
              : patch.followUpAt
                ? "Logged. Next follow-up set"
                : "Follow-up logged",
        tone: "success",
        onUndo: () =>
          void undo().then(
            () => toast.show({ message: "Put back", tone: "success" }),
            (e) => toast.show({ message: errorMessage(e, "Could not undo"), tone: "danger" }),
          ),
      })
      onClose()
    } catch (e) {
      feedback.error()
      toast.show({ message: errorMessage(e, "Could not save"), tone: "danger" })
    } finally {
      setSaving(false)
    }
  }

  const toneOf = (tone: string) =>
    tone === "success"
      ? { bg: t.successBg, fg: t.successText, dot: t.success }
      : tone === "danger"
        ? { bg: t.dangerBg, fg: t.dangerText, dot: t.danger }
        : tone === "warning"
          ? { bg: t.warningBg, fg: t.warningText, dot: t.warning }
          : { bg: t.infoBg, fg: t.infoText, dot: t.info }
  const nextTypeLabel = TYPES.find((k) => k.key === nextType)?.verb || ""
  const nextLine = followAt ? `${dayLabel(followAt, now)}, ${timeLabel(followAt)}` : ""
  const heading = [textVariants.sectionLabel, { color: t.textTertiary }]

  return (
    <Sheet visible={!!channel} onClose={onClose} title="Log follow-up">
      <View style={styles.headRow}>
        <Text style={heading}>REACHED BY</Text>
        <Text style={[styles.headValue, { color: t.text }]}>{TYPE_LABEL[type]}</Text>
      </View>
      <SegmentedControl
        iconOnly
        options={TYPES.map((k) => ({ key: k.key, label: k.label, icon: TYPE_ICON[k.key] }))}
        value={type}
        onChange={(k) => pickType(k)}
      />

      <Text style={[...heading, styles.section]}>WHAT HAPPENED</Text>
      <View style={styles.grid}>
        {TYPE_OUTCOMES[type].map((k) => {
          const on = outcome === k
          const c = toneOf(OUTCOMES[k].tone)
          return (
            <Pressable
              key={k}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => pickOutcome(k)}
              style={[styles.card, { backgroundColor: on ? c.bg : t.fieldBg }]}
            >
              <View style={[styles.dot, { backgroundColor: c.dot }]} />
              <Text style={[styles.cardLabel, { color: on ? c.fg : t.text }]} numberOfLines={2}>
                {OUTCOMES[k].label}
              </Text>
            </Pressable>
          )
        })}
      </View>
      {attempts > 0 && !outcome ? (
        <Text style={[textVariants.small, styles.hint, { color: t.textTertiary }]}>
          {`${attempts} ${attempts === 1 ? "try" : "tries"} in a row got nobody.`}
        </Text>
      ) : null}

      {outcome ? (
        <View style={[styles.next, { backgroundColor: t.surfaceInset }]}>
          {closes ? (
            <Text style={[styles.nextWhen, { color: t.text }]}>
              {isQuote
                ? def?.close === "won"
                  ? "Marks the quotation accepted"
                  : "Marks the quotation rejected"
                : def?.close === "won"
                  ? "Marks the lead won"
                  : "Closes the lead as lost"}
            </Text>
          ) : (
            <>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Change the next follow-up"
                onPress={() => (feedback.tap(), smooth(), setEditNext(!editNext))}
                style={styles.nextRow}
              >
                <Icon name="clock" size={20} color={t.primaryText} variant="Bold" />
                <View style={styles.nextText}>
                  <Text style={[styles.nextWhen, { color: followAt ? t.text : t.warningText }]}>
                    {followAt ? nextLine : "Pick when to follow up"}
                  </Text>
                  <Text style={[textVariants.small, { color: t.textSecondary }]} numberOfLines={1}>
                    {followAt ? `Next: ${nextNote || nextTypeLabel}` : "Needed before you can save"}
                  </Text>
                </View>
                <Text style={[styles.change, { color: t.primaryText }]}>{editNext ? "Done" : "Change"}</Text>
              </Pressable>
              {editNext || !followAt ? (
                <View style={styles.edit}>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={styles.rail}
                    contentContainerStyle={styles.railContent}
                  >
                    {presets.map((p) => (
                      <Chip
                        key={p.key}
                        label={p.label}
                        active={follow === p.at}
                        onPress={() => (feedback.select(), smooth(), setFollow(p.at))}
                      />
                    ))}
                  </ScrollView>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => (feedback.tap(), setPickerOpen(true))}
                    style={[styles.custom, { backgroundColor: t.surface }]}
                  >
                    <Icon name="calendar" size={18} color={t.primaryText} />
                    <Text style={[styles.change, { color: t.primaryText, flex: 1 }]}>Pick any date and time</Text>
                    <Icon name="forward" size={16} color={t.textTertiary} />
                  </Pressable>
                  <Text style={[textVariants.small, { color: t.textTertiary }]}>Next time by</Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={styles.rail}
                    contentContainerStyle={styles.railContent}
                  >
                    {TYPES.map((k) => (
                      <Chip
                        key={k.key}
                        small
                        label={k.verb}
                        active={nextType === k.key}
                        onPress={() => (feedback.select(), setNextType(k.key), setNextNote(""))}
                      />
                    ))}
                  </ScrollView>
                </View>
              ) : null}
            </>
          )}
          {!isQuote && stageNow !== current ? (
            <Text style={[textVariants.small, styles.stage, { color: t.textTertiary }]}>
              {`Moves to ${statusMeta(ENQUIRY_STATUS, stageNow).label}`}
            </Text>
          ) : null}
        </View>
      ) : null}

      {outcome ? (
        noteOpen || note ? (
          <View style={styles.noteBox}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.rail}
              contentContainerStyle={styles.railContent}
            >
              {QUICK_NOTES.map((q) => (
                <Chip
                  key={q}
                  small
                  label={q}
                  active={note.trim() === q}
                  onPress={() => (feedback.select(), setNote(note.trim() === q ? "" : q))}
                />
              ))}
            </ScrollView>
            <TextField
              label=""
              value={note}
              onChangeText={setNote}
              placeholder={type === "whatsapp" ? "What did you send?" : "What did they say?"}
              multiline
              numberOfLines={2}
            />
          </View>
        ) : (
          <Pressable
            accessibilityRole="button"
            onPress={() => (feedback.tap(), smooth(), setNoteOpen(true))}
            style={styles.addNote}
          >
            <Icon name="add" size={18} color={t.primaryText} />
            <Text style={[styles.change, { color: t.primaryText }]}>Add a note</Text>
          </Pressable>
        )
      ) : null}

      <View style={styles.save}>
        <Button
          label={!outcome ? "Pick what happened" : needsNext ? "Pick when to follow up" : "Save"}
          onPress={() => void save()}
          loading={saving}
          disabled={!outcome || needsNext}
          fullWidth
        />
      </View>
      <DateTimePickerSheet
        visible={pickerOpen}
        value={followAt}
        title="Next follow-up"
        onPick={(iso) => (smooth(), setFollow(iso))}
        onClose={() => setPickerOpen(false)}
      />
    </Sheet>
  )
}

/**
 * Eases the next layout change (a section opening or closing, a tile resizing)
 * instead of letting it jump. Skipped under reduce-motion.
 */
function smooth() {
  if (isReducedMotion()) return
  LayoutAnimation.configureNext(LayoutAnimation.create(220, LayoutAnimation.Types.easeInEaseOut, LayoutAnimation.Properties.opacity))
}

const styles = StyleSheet.create({
  headRow: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", marginBottom: spacing.sm },
  headValue: { fontFamily: font.semibold, fontSize: 15, lineHeight: 20 },
  section: { marginTop: spacing.lg, marginBottom: spacing.sm },
  hint: { marginTop: spacing.sm },
  types: { flexDirection: "row", gap: 8 },
  typeBtn: { flex: 1, height: 52, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  card: {
    width: "48.5%",
    minHeight: 50,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  cardLabel: { flex: 1, fontFamily: font.medium, fontSize: 14, lineHeight: 19 },
  next: { marginTop: spacing.lg, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 14 },
  nextRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  nextText: { flex: 1, gap: 1 },
  nextWhen: { fontFamily: font.semibold, fontSize: 17, lineHeight: 23 },
  change: { fontFamily: font.semibold, fontSize: 15, lineHeight: 20 },
  custom: { flexDirection: "row", alignItems: "center", gap: 10, height: 46, borderRadius: 14, paddingHorizontal: 14 },
  edit: { marginTop: spacing.md, gap: spacing.sm },
  stage: { marginTop: spacing.sm },
  // A single scrolling line that bleeds to the card edge instead of wrapping into a wall.
  rail: { marginHorizontal: -16, flexGrow: 0 },
  railContent: { paddingHorizontal: 16, gap: 8 },
  stepper: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  day: { flex: 1, textAlign: "center" },
  addNote: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", paddingVertical: spacing.md },
  noteBox: { marginTop: spacing.md },
  save: { marginTop: spacing.md },
})
