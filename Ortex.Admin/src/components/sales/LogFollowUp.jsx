import { useMemo, useState } from "react"
import { RoundButton } from "../../components/ui/Ui"
import { PhoneOutgoing, MessageCircle, Mail, Users, MapPin, Package, Calendar, CheckCircle2, AlertTriangle } from "../ui/Icons"
import { ENQUIRY_STATUS, QUOTATION_STATUS } from "../../data/domain/schema"
import { Button, Input, Modal, Textarea } from "../ui/Ui"
import DateTimePicker from "../ui/DateTimePicker"
import { Initials } from "./ListParts"
import { cn } from "../../lib/cn"
import { nextDate } from "../../lib/followUps"
import { whatsappLink } from "../../lib/quotationShare"
import { dueLabel } from "../../lib/salesWork"
import { OUTCOMES, QUICK_NOTES, TYPES, TYPE_OUTCOMES, attemptsOf, suggestNext, suggestStage, touchesOf, TYPE_LABEL } from "../../lib/followUpLog"

// Log a follow-up on a lead. Left: what you did and what happened (how, outcome,
// note). Right: what comes next (date, how, the step in words, the stage) with a
// plain summary of what Save will do. The rules are lib/followUpLog.js (tested).
// `onSave(input)` does the write (useLeadActions).
const TONE_DOT = { success: "bg-success", info: "bg-info", warning: "bg-warning", danger: "bg-destructive" }
const TYPE_ICON = { call: PhoneOutgoing, whatsapp: MessageCircle, email: Mail, meeting: Users, visit: MapPin, sample: Package }
const TYPE_TONE = { call: "bg-primary/10 text-primary", whatsapp: "bg-whatsapp/10 text-whatsapp", email: "bg-info/10 text-info-text", meeting: "bg-warning/15 text-warning-text", visit: "bg-success/12 text-success-text", sample: "bg-destructive/10 text-destructive-text" }
const GROUPS = [
  { label: "Reached them", keys: ["spoke", "interested", "callback", "replied", "sent", "needs_time"] },
  { label: "Could not reach", keys: ["no_answer", "busy"] },
  { label: "Closing", keys: ["won", "not_interested", "wrong_number"] },
]
const PRESETS = [
  { label: "Tomorrow", days: 1 },
  { label: "In 3 days", days: 3 },
  { label: "Next week", days: 7 },
  { label: "In 2 weeks", days: 14 },
]
const DURATIONS = ["Under 1 min", "1-5 min", "5-15 min", "15+ min"]
const TALKS = new Set(["call", "meeting", "visit"])
// One plain sentence under "What's next" for each outcome: what to do about it.
const HINTS = {
  spoke: "Note what they need, then set the date you promised to come back on.",
  interested: "They want a quote. Send it while they are warm, then chase in a day or two.",
  callback: "Set the time they asked for. That is the one to keep.",
  no_answer: "Try again at a different time of day. Three misses in a row switch to WhatsApp.",
  busy: "Try again later today or tomorrow, at a time people are free.",
  sent: "Give them a day or two to read it, then ask what they think.",
  replied: "They answered. Reply today while the thread is warm.",
  needs_time: "Pick a date to check back, and say what they are waiting on in the note.",
  not_interested: "This closes the lead as lost. The reason is kept.",
  wrong_number: "This closes the lead as lost. Fix the number first if you can find the right one.",
  won: "This marks the lead won and stops its follow-ups. Turn it into an order next.",
}
// A quotation's own wording where the lead's would be wrong.
const QUOTE_HINTS = {
  not_interested: "This marks the quotation rejected. The reason is kept.",
  wrong_number: "This marks the quotation rejected. Fix the number first if you can find the right one.",
  won: "This marks the quotation accepted and stops its follow-ups. Convert it to an invoice next.",
}
const QUOTE_NEXT_STEPS = ["Ask for a decision", "Send a reminder", "Revise the price", "Confirm sample", "Collect advance", "Convert to invoice"]
const NEXT_STEPS = ["Send quotation", "Send catalogue", "Confirm sample", "Ask for artwork", "Collect payment", "Confirm order"]
const NEXT_TYPES = TYPES.filter((t) => ["call", "whatsapp", "email", "visit", "meeting"].includes(t.key))

const shortDay = (iso) => new Date(iso).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })
const niceDate = (iso) => new Date(iso).toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).replace(/\b(am|pm)\b/i, (m) => m.toLowerCase())

const ago = (at) => {
  const d = Math.floor((Date.now() - new Date(at).getTime()) / 86400000)
  return d <= 0 ? "today" : d === 1 ? "yesterday" : `${d} days ago`
}

function Chip({ on, onClick, children, dot, icon: Icon, disabled, className }) {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[14px] font-medium transition-colors disabled:pointer-events-none disabled:opacity-40",
        on ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:bg-primary/10 hover:text-primary",
        className,
      )}
    >
      {dot && <span className={cn("h-1.5 w-1.5 rounded-full", on ? "bg-primary-foreground" : dot)} />}
      {Icon && <Icon className="h-4 w-4" />}
      {children}
    </button>
  )
}

const Label = ({ children, hint, step }) => (
  <div className="mb-2.5 flex items-center gap-2">
    {step && <span className="grid h-5 w-5 place-items-center rounded-full bg-primary/10 text-[12px] font-semibold text-primary">{step}</span>}
    <h3 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">{children}</h3>
    {hint && <span className="ml-auto truncate text-[12px] text-subtle-foreground">{hint}</span>}
  </div>
)

// `thread`: the customer's follow-ups across the lead and its quotations
// (lib/followUpThread.js), so the tries in a row and the recent history count
// every follow-up, wherever it was logged. Defaults to the record's own.
export default function LogFollowUp({ lead, open, onClose, onSave, initialType = "call", kind = "lead", thread = null }) {
  const isQuote = kind === "quote"
  const [type, setType] = useState(initialType)
  const [outcome, setOutcome] = useState(null)
  const [note, setNote] = useState("")
  const [nextAt, setNextAt] = useState(null)
  const [nextType, setNextType] = useState("call")
  const [nextNote, setNextNote] = useState("")
  const [stage, setStage] = useState(null)
  const [duration, setDuration] = useState("")
  const [spokeWith, setSpokeWith] = useState("")
  const [more, setMore] = useState(false)
  const [saving, setSaving] = useState(false)
  const [opened] = useState(Date.now)

  const past = useMemo(() => (thread ? { activity: thread } : lead || {}), [thread, lead])
  const attempts = useMemo(() => attemptsOf(past), [past])
  const history = useMemo(() => touchesOf(past).slice(-3).reverse(), [past])
  if (!open || !lead) return null

  const c = lead.customer || {}
  const current = lead.status || (isQuote ? "draft" : "new")
  const stageLabel = (id) => (isQuote ? QUOTATION_STATUS : ENQUIRY_STATUS).find((s) => s.id === id)?.label || id
  const chosenStage = isQuote ? (outcome ? OUTCOMES[outcome].close || current : current) : stage || suggestStage(current, outcome)
  const closing = chosenStage === "lost" || chosenStage === "won"
  const phone = String(c.phone || "").replace(/[^\d+]/g, "")
  const def = outcome ? OUTCOMES[outcome] : null

  const pickOutcome = (key) => {
    setOutcome(key)
    setStage(null)
    const s = suggestNext(key, attempts)
    setNextAt(s.at)
    setNextType(s.type)
    setNextNote(s.note)
  }
  const pickType = (key) => {
    setType(key)
    if (outcome && !TYPE_OUTCOMES[key].includes(outcome)) {
      setOutcome(null)
      setNextAt(null)
    }
  }
  const canSave = Boolean(outcome) && (closing || Boolean(nextAt)) && !saving

  const save = async () => {
    if (!canSave) return
    setSaving(true)
    try {
      await onSave({ type, outcome, note, duration, spokeWith, nextAt: closing ? null : nextAt, nextType, nextNote, stage: stage || undefined })
      onClose()
    } finally {
      setSaving(false)
    }
  }

  const later = new Date(opened)
  later.setHours(17, 0, 0, 0)
  const laterToday = later.getTime() > opened + 30 * 60000 ? later.toISOString() : null
  const nextVerb = NEXT_TYPES.find((t) => t.key === nextType)?.verb || "Follow up"
  // What Save will do, in one line the person can always see.
  const summary = !outcome
    ? ""
    : [
        `${TYPE_LABEL[type]}: ${def.label.toLowerCase()}${spokeWith.trim() ? ` with ${spokeWith.trim()}` : ""}${TALKS.has(type) && duration ? `, ${duration}` : ""}`,
        closing ? (isQuote ? (chosenStage === "won" ? "quotation accepted" : "quotation rejected") : chosenStage === "won" ? "lead marked won" : "lead closed as lost") : nextAt ? `next ${nextVerb.toLowerCase()} ${niceDate(nextAt)}` : "choose the next follow-up",
        !isQuote && chosenStage !== current && !closing ? `stage ${stageLabel(chosenStage)}` : "",
      ].filter(Boolean).join(" · ")

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Follow up"
      width="max-w-[1400px]"
      dirty={Boolean(outcome || note)}
      footer={
        <>
          {summary ? <p className="mr-auto flex min-w-0 items-center gap-2 text-[14px] text-muted-foreground"><CheckCircle2 variant="Bold" className="h-5 w-5 flex-none text-success-text" /><span className="truncate">{summary}</span></p> : <p className="mr-auto text-[14px] text-subtle-foreground">Ctrl+Enter saves</p>}
          <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button onClick={save} disabled={!canSave} title={!outcome ? "Choose what happened" : !closing && !nextAt ? "Choose the next follow-up" : ""}>
            {saving ? "Saving…" : closing ? (isQuote ? (chosenStage === "won" ? "Save and mark accepted" : "Save and mark rejected") : chosenStage === "won" ? "Save and mark won" : "Save and close lead") : "Save follow-up"}
          </Button>
        </>
      }
    >
      <div className="space-y-5" onKeyDown={(ev) => (ev.ctrlKey || ev.metaKey) && ev.key === "Enter" && (ev.preventDefault(), save())}>
        <div className="squircle flex flex-wrap items-center gap-3.5 rounded-2xl bg-background p-3.5">
          <Initials name={c.name || c.company || "Lead"} size={44} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[16px] font-semibold text-foreground">
              {c.name || c.company || c.phone || (isQuote ? "Unnamed customer" : "Unnamed lead")}
              {c.name && c.company ? <span className="font-normal text-muted-foreground"> · {c.company}</span> : null}
            </p>
            <p className="truncate text-[12px] text-muted-foreground">{[c.phone, isQuote ? [lead.number, lead.items?.[0]?.name].filter(Boolean).join(" ") : lead.productInterest, c.city].filter(Boolean).join(" · ") || "No details yet"}</p>
          </div>
          <span className="rounded-full bg-primary/10 px-3 py-1 text-[12px] font-semibold uppercase tracking-[0.04em] text-primary">{stageLabel(current)}</span>
          {phone && (
            <div className="flex gap-1.5">
              <RoundButton tone="primary" aria-label="Call now" title="Call now" onClick={() => (window.location.href = `tel:${phone}`)}>
                <PhoneOutgoing variant="Bold" className="h-[18px] w-[18px]" />
              </RoundButton>
              <RoundButton tone="whatsapp" aria-label="Open WhatsApp" title="Open WhatsApp" onClick={() => window.open(whatsappLink(c.phone, ""), "_blank", "noopener")}>
                <MessageCircle variant="Bold" className="h-[18px] w-[18px]" />
              </RoundButton>
              {c.email && (
                <RoundButton tone="info" aria-label="Send email" title="Send email" onClick={() => (window.location.href = `mailto:${c.email}`)}>
                  <Mail variant="Bold" className="h-[18px] w-[18px]" />
                </RoundButton>
              )}
            </div>
          )}
        </div>

        {attempts >= 2 && (
          <p className="squircle flex items-center gap-2 rounded-xl bg-warning/15 px-3.5 py-2.5 text-[12px] font-medium text-warning-text">
            <AlertTriangle className="h-4 w-4 flex-none" />
            {attempts} tries in a row without reaching them. Try WhatsApp, or a different time of day.
          </p>
        )}

        <div className="grid gap-6 md:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
          {/* Left: what you did and what happened */}
          <div className="min-w-0 space-y-5">
            {history.length > 0 && (
              <section>
                <Label>Earlier touches</Label>
                <ul className="space-y-1.5">
                  {history.map((h) => (
                    <li key={h.id} className="flex items-center gap-2.5 text-[14px] text-muted-foreground">
                      <span className={cn("grid h-6 w-6 flex-none place-items-center rounded-full", TYPE_TONE[h.type] || TYPE_TONE.call)}>
                        {(() => {
                          const Icon = TYPE_ICON[h.type] || PhoneOutgoing
                          return <Icon className="h-3.5 w-3.5" />
                        })()}
                      </span>
                      <span className="min-w-0 flex-1 truncate">
                        <span className="font-medium text-foreground">{TYPE_LABEL[h.type]}</span>
                        {h.sourceLabel && <span className="text-subtle-foreground"> · on {h.source === "quote" ? h.sourceLabel : "the lead"}</span>}
                        {OUTCOMES[h.outcome] ? ` · ${OUTCOMES[h.outcome].label}` : ""}
                      </span>
                      <span className="flex-none text-[12px] text-subtle-foreground">{ago(h.at)}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section>
              <Label step="1">How did you follow up?</Label>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {TYPES.map((t) => {
                  const Icon = TYPE_ICON[t.key]
                  const on = type === t.key
                  return (
                    <button
                      key={t.key}
                      type="button"
                      aria-pressed={on}
                      onClick={() => pickType(t.key)}
                      className={cn("squircle flex flex-col items-center gap-1.5 rounded-2xl px-2 py-3 text-center text-[14px] font-medium transition-colors", on ? "bg-primary text-primary-foreground" : "bg-background text-foreground hover:bg-primary/10 hover:text-primary")}
                    >
                      <span className={cn("grid h-9 w-9 flex-none place-items-center rounded-full", on ? "bg-card/20 text-primary-foreground" : TYPE_TONE[t.key])}>
                        <Icon variant="Bold" className="h-5 w-5" />
                      </span>
                      <span className="truncate">{t.label}</span>
                    </button>
                  )
                })}
              </div>
            </section>

            <section>
              <Label step="2">What happened?</Label>
              <div className="space-y-3">
                {GROUPS.map((g) => {
                  const keys = g.keys.filter((k) => TYPE_OUTCOMES[type].includes(k) && !(isQuote && k === "interested"))
                  if (!keys.length) return null
                  return (
                    <div key={g.label}>
                      <p className="mb-1.5 text-[12px] font-medium text-subtle-foreground">{g.label}</p>
                      <div className="flex flex-wrap gap-1.5">
                        {keys.map((k) => (
                          <Chip key={k} on={outcome === k} dot={TONE_DOT[OUTCOMES[k].tone]} onClick={() => pickOutcome(k)} className={outcome === k ? "" : "bg-background"}>
                            {OUTCOMES[k].label}
                          </Chip>
                        ))}
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>

            <section>
              <Label step="3" hint={`${note.length}/500`}>Note</Label>
              <Textarea rows={3} value={note} maxLength={500} onChange={(ev) => setNote(ev.target.value)} placeholder="What was said, what they need, what to remember." />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {QUICK_NOTES.map((q) => (
                  <button key={q} type="button" onClick={() => setNote((n) => (n.trim() ? `${n.trim()}. ${q}` : q))} className="rounded-full bg-background px-3 py-1 text-[12px] text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary">
                    + {q}
                  </button>
                ))}
              </div>
            </section>

            {(
              <section>
                <button type="button" aria-expanded={more} onClick={() => setMore((m) => !m)} className="text-[12px] font-medium text-primary hover:underline">
                  {more ? "Hide details" : "More details (how long, who you spoke to)"}
                </button>
                {more && (
                  <div className="mt-3 space-y-3">
                    {TALKS.has(type) && (
                      <div>
                        <p className="mb-1.5 text-[12px] font-medium text-subtle-foreground">How long</p>
                        <div className="flex flex-wrap gap-1.5">
                          {DURATIONS.map((d) => <Chip key={d} on={duration === d} onClick={() => setDuration(duration === d ? "" : d)} className={duration === d ? "" : "bg-background"}>{d}</Chip>)}
                        </div>
                      </div>
                    )}
                    <div>
                      <p className="mb-1.5 text-[12px] font-medium text-subtle-foreground">Who you spoke to</p>
                      <Input value={spokeWith} maxLength={80} onChange={(ev) => setSpokeWith(ev.target.value)} placeholder="For example Ramesh, purchase head" aria-label="Who you spoke to" />
                    </div>
                  </div>
                )}
              </section>
            )}
          </div>

          {/* Right: what is next, and what Save will do */}
          <aside className="squircle min-w-0 space-y-5 rounded-2xl bg-background p-4">
            <h3 className="flex items-center gap-2 text-[14px] font-semibold text-foreground">
              <Calendar className="h-[18px] w-[18px] text-primary" /> What's next
            </h3>

            {outcome && <p className="-mt-2 text-[14px] leading-5 text-muted-foreground">{(isQuote && QUOTE_HINTS[outcome]) || HINTS[outcome]}</p>}

            {!outcome ? (
              <p className="rounded-xl border border-dashed border-border-strong px-4 py-8 text-center text-[14px] text-muted-foreground">
                Choose what happened and the next follow-up is suggested here.
              </p>
            ) : (
              <>
                {!closing && (
                  <section>
                    <Label hint={nextAt ? dueLabel(new Date(nextAt).getTime()) : "Choose a date"}>Next follow-up</Label>
                    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                      {[laterToday && { label: "Later today", at: laterToday }, ...PRESETS.map((p) => ({ label: p.label, at: nextDate(p.days) }))].filter(Boolean).map((p) => (
                        <button
                          key={p.label}
                          type="button"
                          aria-pressed={nextAt === p.at}
                          onClick={() => setNextAt(p.at)}
                          className={cn("squircle rounded-xl px-3 py-2 text-left transition-colors", nextAt === p.at ? "bg-primary text-primary-foreground" : "bg-card text-foreground hover:bg-primary/10 hover:text-primary")}
                        >
                          <span className="block text-[14px] font-semibold leading-4">{p.label}</span>
                          <span className={cn("block text-[12px] leading-4", nextAt === p.at ? "text-primary-foreground/80" : "text-muted-foreground")}>{shortDay(p.at)}</span>
                        </button>
                      ))}
                    </div>
                    <p className="mb-1.5 mt-3 text-[12px] font-medium text-subtle-foreground">Or pick the exact day and time</p>
                    <DateTimePicker value={nextAt} min={opened} onChange={setNextAt} aria-label="Next follow-up date and time" />
                  </section>
                )}

                {!closing && (
                  <section>
                    <Label>How</Label>
                    <div className="flex flex-wrap gap-1.5">
                      {NEXT_TYPES.map((t) => <Chip key={t.key} on={nextType === t.key} icon={TYPE_ICON[t.key]} onClick={() => setNextType(t.key)}>{t.label}</Chip>)}
                    </div>
                  </section>
                )}

                {!closing && (
                  <section>
                    <Label>Next step</Label>
                    <Input value={nextNote} maxLength={120} onChange={(ev) => setNextNote(ev.target.value)} placeholder="What to do next, for example Send quotation" aria-label="What to do next" />
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {(isQuote ? QUOTE_NEXT_STEPS : NEXT_STEPS).map((q) => (
                        <button key={q} type="button" onClick={() => setNextNote(q)} className={cn("rounded-full px-3 py-1 text-[12px] transition-colors", nextNote === q ? "bg-primary/15 text-primary" : "bg-card text-muted-foreground hover:bg-primary/10 hover:text-primary")}>
                          {q}
                        </button>
                      ))}
                    </div>
                  </section>
                )}

                {!isQuote && <section>
                  <Label hint={chosenStage !== current ? `Moves from ${stageLabel(current)}` : "No change"}>Stage</Label>
                  <div className="flex flex-wrap gap-1.5">
                    {ENQUIRY_STATUS.map((s) => <Chip key={s.id} on={chosenStage === s.id} onClick={() => setStage(s.id === suggestStage(current, outcome) ? null : s.id)}>{s.label}</Chip>)}
                  </div>
                </section>}

              </>
            )}
          </aside>
        </div>
      </div>
    </Modal>
  )
}
