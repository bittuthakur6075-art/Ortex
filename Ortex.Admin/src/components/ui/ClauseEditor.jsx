import { useRef, useState } from "react"
import { Button } from "./Ui"
import { ArrowRight, Plus, Sparkles, Trash2 } from "./Icons"
import { cn } from "../../lib/cn"
import { clausesOf, hasClause, termsText } from "../../lib/termsClauses"

// Terms and conditions one clause at a time: a numbered row each, reorder and
// remove buttons, an "Add clause" button and one-tap suggested clauses. The
// value stays the same plain numbered text the rest of the app prints, so
// `onChange` receives `{ target: { value } }` like the kit's controls.
// "Edit as text" (the caller's `onText`) switches to the free-text editor,
// which is where "Write with AI" lives.
let seq = 0
const row = (text) => ({ id: `c${++seq}`, text })

export default function ClauseEditor({ value = "", onChange, suggestions = [], standard, onText }) {
  const [rows, setRows] = useState(() => clausesOf(value).map(row))
  const [seen, setSeen] = useState(value)
  const focus = useRef(null)
  // Text changed from outside (reset, AI, standard terms): start over from it.
  if (value !== seen) {
    setSeen(value)
    if (value !== termsText(rows.map((r) => r.text))) setRows(clausesOf(value).map(row))
  }

  const commit = (next) => {
    setRows(next)
    const text = termsText(next.map((r) => r.text))
    setSeen(text)
    onChange?.({ target: { value: text } })
  }
  const edit = (id, text) => commit(rows.map((r) => (r.id === id ? { ...r, text } : r)))
  const remove = (id) => commit(rows.filter((r) => r.id !== id))
  const move = (i, d) => {
    const next = rows.slice()
    ;[next[i], next[i + d]] = [next[i + d], next[i]]
    commit(next)
  }
  const add = (text = "") => {
    const r = row(text)
    focus.current = text ? null : r.id
    // A blank row is not text yet, so it is kept in the rows only.
    setRows([...rows, r])
    if (text) commit([...rows, r])
  }
  const drop = (id) => setRows((rs) => rs.filter((r) => r.id !== id))

  const texts = rows.map((r) => r.text)
  const open = suggestions.filter((s) => !hasClause(texts, s.text))
  const isStandard = standard && value.trim() === standard.trim()
  const ctl = "squircle grid h-8 w-8 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary disabled:pointer-events-none disabled:opacity-30"

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <span className="text-[14px] font-medium text-foreground">{rows.filter((r) => r.text.trim()).length} clauses</span>
        <span className="text-[12px] text-muted-foreground">Printed in this order at the foot of the PDF</span>
        <span className="flex-1" />
        {standard && !isStandard && (
          <button type="button" onClick={() => commit(clausesOf(standard).map(row))} className="text-[12px] font-medium text-primary hover:underline">
            Use standard terms
          </button>
        )}
        {onText && (
          <button type="button" onClick={onText} className="inline-flex items-center gap-1 text-[12px] font-medium text-primary hover:underline">
            <Sparkles className="h-3.5 w-3.5" /> Edit as text, or write with AI
          </button>
        )}
      </div>

      {rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border-strong px-4 py-8 text-center text-[14px] text-muted-foreground">No terms yet. Add a clause, or start from the standard terms.</p>
      ) : (
        <ol className="space-y-2">
          {rows.map((r, i) => (
            <li key={r.id} className="squircle flex items-start gap-3 rounded-2xl bg-background p-2.5 pl-3">
              <span className="mt-1.5 grid h-7 w-7 flex-none place-items-center rounded-full bg-primary/10 text-[12px] font-semibold text-primary-text tabular">{i + 1}</span>
              <textarea
                ref={(el) => {
                  if (el && focus.current === r.id) {
                    focus.current = null
                    el.focus()
                  }
                }}
                value={r.text}
                rows={Math.max(2, Math.ceil(r.text.length / 90))}
                maxLength={600}
                aria-label={`Clause ${i + 1}`}
                placeholder="Write the clause"
                onChange={(e) => edit(r.id, e.target.value)}
                onBlur={() => !r.text.trim() && drop(r.id)}
                className="min-w-0 flex-1 resize-none rounded-xl border border-transparent bg-card px-3 py-2 text-[14px] leading-5 text-foreground outline-none transition-colors placeholder:text-subtle-foreground focus:border-primary/50"
              />
              <span className="flex flex-none items-center">
                <button type="button" className={ctl} disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move clause ${i + 1} up`} title="Move up">
                  <ArrowRight className="h-4 w-4 -rotate-90" />
                </button>
                <button type="button" className={ctl} disabled={i === rows.length - 1} onClick={() => move(i, 1)} aria-label={`Move clause ${i + 1} down`} title="Move down">
                  <ArrowRight className="h-4 w-4 rotate-90" />
                </button>
                <button type="button" className={cn(ctl, "hover:bg-destructive/10 hover:text-destructive-text")} onClick={() => remove(r.id)} aria-label={`Remove clause ${i + 1}`} title="Remove">
                  <Trash2 className="h-4 w-4" />
                </button>
              </span>
            </li>
          ))}
        </ol>
      )}

      <div className="mt-3">
        <Button variant="outline" size="sm" onClick={() => add()}>
          <Plus className="h-4 w-4" /> Add clause
        </Button>
      </div>

      {open.length > 0 && (
        <div className="mt-4">
          <p className="mb-1.5 text-[12px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">Add a suggested clause</p>
          <div className="flex flex-wrap gap-1.5">
            {open.map((s) => (
              <button key={s.label} type="button" title={s.text} onClick={() => add(s.text)} className="rounded-full bg-background px-3 py-1 text-[12px] text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary">
                + {s.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
