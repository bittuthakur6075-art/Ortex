import React from "react"
import { StyleSheet, Text, View } from "react-native"

import { repo } from "@/data/repo"
import { errorMessage } from "@/data/supabase"
import { formatDate } from "@/domain/format"
import {
  OUTCOMES,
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
import { dayAt10, snoozePresets, undoPatch, type LeadDoc } from "@/domain/leads"
import { ENQUIRY_STATUS, statusMeta } from "@/domain/schema"
import { newPunchId } from "@/lib/attendance"
import { feedback } from "@/lib/feedback"
import { spacing } from "@/theme/tokens"
import { textVariants } from "@/theme/typography"
import { Button, Chip, IconButton, Sheet, TextField, useTheme, useToast } from "@/ui"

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
  me,
  onClose,
}: {
  /** How the sheet opens (the app returned from a call or WhatsApp), or null when closed. */
  channel: FollowType | null
  /** The lead's rows (one, or the folded call's). Empty for a quotation. */
  rows: LeadDoc[]
  /** Set to log a follow-up on a quotation instead of a lead. */
  quotation?: QuoteDoc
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
  const [picking, setPicking] = React.useState(false)
  const [days, setDays] = React.useState(1)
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
    setPicking(false)
    setDays(1)
    setNote("")
    setNow(Date.now())
  }, [channel])

  const target = (quotation || rows[0]) as (LeadDoc & QuoteDoc) | undefined
  if (!target) return null
  const isQuote = !!quotation
  const current = target.status || (isQuote ? "draft" : "new")
  const attempts = attemptsOf(target as never)
  const def = outcome ? OUTCOMES[outcome] : null
  const closes = !!def?.close
  const presets = snoozePresets(now)
  const followAt = picking ? dayAt10(days, now) : follow
  const stageNow = !isQuote && outcome ? suggestStage(current, outcome) : current
  const needsNext = !!outcome && !closes && !followAt

  const pickType = (k: FollowType) => {
    feedback.select()
    setType(k)
    if (outcome && !TYPE_OUTCOMES[k].includes(outcome)) {
      setOutcome("")
      setFollow(null)
    }
  }

  const pickOutcome = (k: OutcomeKey) => {
    feedback.select()
    setOutcome(k)
    const next = suggestNext(k, attempts, now)
    setFollow(next.at)
    setPicking(false)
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
      const { patch } = isQuote
        ? planQuoteLog(target, input, newPunchId)
        : planLog(target, input, newPunchId)
      let undo: () => Promise<unknown>
      if (isQuote) {
        const before = Object.fromEntries(
          Object.keys(patch).map((k) => [k, target[k] ?? (k === "activity" ? [] : null)]),
        )
        await repo.update("quotations", target.id, patch)
        undo = () => repo.update("quotations", target.id, before)
      } else {
        const { activity: _activity, ...rest } = patch
        const moved = "status" in rest
        const before = rows.map((r) => ({
          id: r.id,
          prev: {
            ...undoPatch(r),
            nextStep: (r as LeadDoc).nextStep || "",
            ...(r === target ? { activity: r.activity || [] } : {}),
          },
        }))
        await repo.update("enquiries", target.id, patch)
        // The stage (and its follow-up) reach every folded row, as the console's.
        if (moved && rows.length > 1) {
          await Promise.all(rows.slice(1).map((r) => repo.update("enquiries", r.id, rest)))
        }
        undo = () => Promise.all(before.map(({ id, prev }) => repo.update("enquiries", id, prev)))
      }
      feedback.created()
      toast.show({
        message:
          patch.status === "rejected"
            ? "Logged. Quotation marked rejected"
            : patch.status === "accepted"
              ? "Logged. Quotation marked accepted"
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

  const label = [styles.label, { color: t.textTertiary }]
  return (
    <Sheet visible={!!channel} onClose={onClose} title="How did it go?">
      <Text style={[textVariants.sectionLabel, ...label]}>HOW YOU REACHED THEM</Text>
      <View style={styles.chips}>
        {TYPES.map((k) => (
          <Chip key={k.key} label={k.label} active={type === k.key} onPress={() => pickType(k.key)} />
        ))}
      </View>

      <Text style={[textVariants.sectionLabel, ...label]}>WHAT HAPPENED</Text>
      <View style={styles.chips}>
        {TYPE_OUTCOMES[type].map((k) => (
          <Chip key={k} label={OUTCOMES[k].label} active={outcome === k} onPress={() => pickOutcome(k)} />
        ))}
      </View>
      {attempts > 0 && !outcome ? (
        <Text style={[textVariants.small, styles.hint, { color: t.textTertiary }]}>
          {`${attempts} ${attempts === 1 ? "try" : "tries"} in a row got nobody.`}
        </Text>
      ) : null}
      {!isQuote && outcome && stageNow !== current ? (
        <Text style={[textVariants.small, styles.hint, { color: t.textSecondary }]}>
          {`Moves to ${statusMeta(ENQUIRY_STATUS, stageNow).label}.`}
        </Text>
      ) : null}
      {isQuote && outcome && closes ? (
        <Text style={[textVariants.small, styles.hint, { color: t.textSecondary }]}>
          {def?.close === "won" ? "Marks the quotation accepted." : "Marks the quotation rejected."}
        </Text>
      ) : null}

      {outcome && !closes ? (
        <>
          <Text style={[textVariants.sectionLabel, ...label]}>NEXT FOLLOW-UP</Text>
          <View style={styles.chips}>
            {presets.map((p) => (
              <Chip
                key={p.key}
                label={p.label}
                active={!picking && follow === p.at}
                onPress={() => (setPicking(false), setFollow(p.at))}
              />
            ))}
            <Chip label="Pick a date" active={picking} onPress={() => setPicking(true)} />
          </View>
          {!picking && follow && !presets.some((p) => p.at === follow) ? (
            <Text style={[textVariants.small, styles.hint, { color: t.textSecondary }]}>
              {`Suggested: ${formatDate(follow)}, 10 am`}
            </Text>
          ) : null}
          {picking ? (
            <View style={styles.stepper}>
              <IconButton
                name="minus"
                onPress={() => setDays((d) => Math.max(1, d - 1))}
                disabled={days <= 1}
                accessibilityLabel="A day earlier"
              />
              <Text style={[textVariants.bodyStrong, styles.day, { color: t.text }]}>{`${formatDate(
                dayAt10(days, now),
              )}, 10 am`}</Text>
              <IconButton
                name="add"
                onPress={() => setDays((d) => Math.min(90, d + 1))}
                accessibilityLabel="A day later"
              />
            </View>
          ) : null}
          <Text style={[textVariants.sectionLabel, ...label]}>NEXT STEP</Text>
          <View style={styles.chips}>
            {TYPES.map((k) => (
              <Chip
                key={k.key}
                label={k.label}
                active={nextType === k.key}
                onPress={() => (feedback.select(), setNextType(k.key), setNextNote(""))}
              />
            ))}
          </View>
        </>
      ) : null}

      <Text style={[textVariants.sectionLabel, ...label]}>QUICK NOTES</Text>
      <View style={styles.chips}>
        {QUICK_NOTES.map((q) => (
          <Chip
            key={q}
            label={q}
            active={note.trim() === q}
            onPress={() => (feedback.select(), setNote(note.trim() === q ? "" : q))}
          />
        ))}
      </View>
      <TextField
        label="Note"
        value={note}
        onChangeText={setNote}
        placeholder={type === "whatsapp" ? "What did you send?" : "What did they say?"}
        multiline
        numberOfLines={3}
      />
      <Button
        label={!outcome ? "Pick what happened" : needsNext ? "Set the next follow-up" : "Save"}
        onPress={() => void save()}
        loading={saving}
        disabled={!outcome || needsNext}
        fullWidth
      />
    </Sheet>
  )
}

const styles = StyleSheet.create({
  label: { marginTop: spacing.sm, marginBottom: spacing.sm },
  hint: { marginBottom: spacing.sm },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: spacing.sm },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.md,
  },
  day: { flex: 1, textAlign: "center" },
})
