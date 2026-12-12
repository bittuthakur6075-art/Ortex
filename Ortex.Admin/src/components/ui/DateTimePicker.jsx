import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { ArrowLeft, ArrowRight, Calendar } from "./Icons"
import { cn } from "../../lib/cn"

// A date and time picker in one popover: a month grid on top, a time row below
// (quick times, hour and minute steppers, am/pm). `value` and `onChange` carry an
// ISO string; `min` is a timestamp, and nothing earlier can be picked. The browser's
// own datetime-local box is awkward to use, so the console uses this where a person
// sets "when" (the follow-up dialog).
const WEEK = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"]
const QUICK = [9, 10, 12, 14, 16, 18]

const startOfDay = (d) => {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  return x
}
const clock = (h, m = 0) => `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ":00"} ${h >= 12 ? "pm" : "am"}`
const same = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()

function formatWhen(iso) {
  if (!iso) return ""
  const d = new Date(iso)
  return `${d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" })} · ${clock(d.getHours(), d.getMinutes())}`
}

export default function DateTimePicker({ value, onChange, min = 0, placeholder = "Pick a date and time", "aria-label": ariaLabel = "Date and time", className }) {
  const btn = useRef(null)
  const pop = useRef(null)
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState(null)
  const sel = value ? new Date(value) : null
  const [mounted] = useState(Date.now)
  const [view, setView] = useState(() => startOfDay(sel || mounted))
  const today = startOfDay(mounted)

  useLayoutEffect(() => {
    if (!open || !btn.current) return
    const r = btn.current.getBoundingClientRect()
    const w = 320
    const h = pop.current?.offsetHeight || 470
    const top = r.bottom + 6 + h > window.innerHeight ? Math.max(8, r.top - 6 - h) : r.bottom + 6
    setPos({ top, left: Math.max(8, Math.min(r.left, window.innerWidth - w - 8)) })
  }, [open, view])

  useEffect(() => {
    if (!open) return
    const down = (e) => {
      if (!pop.current?.contains(e.target) && !btn.current?.contains(e.target)) setOpen(false)
    }
    const key = (e) => {
      if (e.key === "Escape") {
        e.preventDefault()
        e.stopImmediatePropagation()
        setOpen(false)
        btn.current?.focus()
      }
    }
    document.addEventListener("mousedown", down)
    window.addEventListener("keydown", key, true)
    return () => {
      document.removeEventListener("mousedown", down)
      window.removeEventListener("keydown", key, true)
    }
  }, [open])

  const base = sel || new Date(new Date(mounted).setHours(10, 0, 0, 0))
  const commit = (d) => {
    if (d.getTime() <= min) return
    onChange(d.toISOString())
  }
  const pickDay = (day) => {
    const d = new Date(day)
    d.setHours(base.getHours(), base.getMinutes(), 0, 0)
    // Keep the time when it is still in the future, else move to the next quarter hour after `min`.
    if (d.getTime() <= min) {
      const fallback = new Date(Math.max(min, mounted) + 15 * 60000)
      fallback.setMinutes(Math.ceil(fallback.getMinutes() / 15) * 15, 0, 0)
      d.setHours(fallback.getHours(), fallback.getMinutes(), 0, 0)
      if (d.getTime() <= min) return
    }
    commit(d)
  }
  const withTime = (h, m) => {
    const d = new Date(sel || base)
    d.setHours(h, m, 0, 0)
    commit(d)
  }

  const h24 = base.getHours()
  const h12 = h24 % 12 || 12
  const minute = base.getMinutes()
  const setHour12 = (n) => withTime((n % 12) + (h24 >= 12 ? 12 : 0), minute)
  const setMinute = (n) => withTime(h24, (n + 60) % 60)
  const setPeriod = (pm) => withTime((h24 % 12) + (pm ? 12 : 0), minute)

  // The month grid: Monday first, six rows.
  const first = new Date(view.getFullYear(), view.getMonth(), 1)
  const lead = (first.getDay() + 6) % 7
  const cells = Array.from({ length: 42 }, (_, i) => new Date(first.getFullYear(), first.getMonth(), 1 - lead + i))
  const earliest = startOfDay(min)
  const monthLabel = view.toLocaleDateString("en-IN", { month: "long", year: "numeric" })
  const nav = "grid h-8 w-8 place-items-center rounded-full text-foreground transition-colors hover:bg-border"
  const step = "grid h-7 w-7 place-items-center rounded-full bg-background text-[16px] font-medium leading-none text-foreground transition-colors hover:bg-primary/10 hover:text-primary"

  return (
    <>
      <button
        ref={btn}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          setView(startOfDay(sel || mounted))
          setOpen((o) => !o)
        }}
        className={cn("squircle flex h-10 w-full items-center gap-2.5 rounded-xl bg-card px-3 text-left text-[14px] transition-colors hover:bg-primary/5", open && "ring-2 ring-ring/30", className)}
      >
        <Calendar className="h-[18px] w-[18px] flex-none text-primary" />
        <span className={cn("min-w-0 flex-1 truncate", sel ? "font-medium text-foreground" : "text-subtle-foreground")}>{sel ? formatWhen(value) : placeholder}</span>
      </button>

      {open &&
        createPortal(
          <div
            ref={pop}
            role="dialog"
            aria-label={ariaLabel}
            style={{ position: "fixed", width: 320, top: pos?.top ?? -9999, left: pos?.left ?? -9999 }}
            className="squircle z-[70] rounded-2xl bg-card p-4 shadow-menu animate-pop-in"
          >
            <div className="mb-2 flex items-center justify-between">
              <button type="button" aria-label="Previous month" onClick={() => setView(new Date(view.getFullYear(), view.getMonth() - 1, 1))} className={nav}>
                <ArrowLeft variant="Bold" className="h-4 w-4" />
              </button>
              <p className="text-[14px] font-semibold text-foreground">{monthLabel}</p>
              <button type="button" aria-label="Next month" onClick={() => setView(new Date(view.getFullYear(), view.getMonth() + 1, 1))} className={nav}>
                <ArrowRight variant="Bold" className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-7 gap-y-0.5 text-center">
              {WEEK.map((w) => (
                <span key={w} className="pb-1 text-[12px] font-medium uppercase text-subtle-foreground">{w}</span>
              ))}
              {cells.map((d) => {
                const out = d.getMonth() !== view.getMonth()
                const off = d.getTime() < earliest.getTime()
                const on = sel && same(d, sel)
                return (
                  <button
                    key={d.getTime()}
                    type="button"
                    disabled={off}
                    aria-label={d.toDateString()}
                    aria-pressed={Boolean(on)}
                    onClick={() => pickDay(d)}
                    className={cn(
                      "mx-auto grid h-9 w-9 place-items-center rounded-full text-[14px] tabular transition-colors disabled:pointer-events-none disabled:opacity-30",
                      on ? "bg-primary font-semibold text-primary-foreground" : same(d, today) ? "bg-primary/10 font-semibold text-primary" : out ? "text-subtle-foreground hover:bg-border" : "text-foreground hover:bg-border",
                    )}
                  >
                    {d.getDate()}
                  </button>
                )
              })}
            </div>

            <div className="mt-3 border-t border-border pt-3">
              <p className="mb-2 text-[12px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">Time</p>
              <div className="flex flex-wrap gap-1.5">
                {QUICK.map((h) => {
                  const d = new Date(sel || base)
                  d.setHours(h, 0, 0, 0)
                  const on = Boolean(sel) && sel.getHours() === h && sel.getMinutes() === 0
                  return (
                    <button
                      key={h}
                      type="button"
                      disabled={d.getTime() <= min}
                      onClick={() => withTime(h, 0)}
                      className={cn("h-8 rounded-full px-3 text-[12px] font-medium transition-colors disabled:pointer-events-none disabled:opacity-35", on ? "bg-primary text-primary-foreground" : "bg-background text-muted-foreground hover:bg-primary/10 hover:text-primary")}
                    >
                      {clock(h)}
                    </button>
                  )
                })}
              </div>

              <div className="mt-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button type="button" aria-label="Earlier hour" onClick={() => setHour12(h12 === 1 ? 12 : h12 - 1)} className={step}>−</button>
                  <span className="w-6 text-center text-[16px] font-semibold tabular text-foreground">{h12}</span>
                  <button type="button" aria-label="Later hour" onClick={() => setHour12(h12 === 12 ? 1 : h12 + 1)} className={step}>+</button>
                </div>
                <span className="text-[16px] font-semibold text-muted-foreground">:</span>
                <div className="flex items-center gap-1.5">
                  <button type="button" aria-label="Earlier minute" onClick={() => setMinute(minute - 5)} className={step}>−</button>
                  <span className="w-6 text-center text-[16px] font-semibold tabular text-foreground">{String(minute).padStart(2, "0")}</span>
                  <button type="button" aria-label="Later minute" onClick={() => setMinute(minute + 5)} className={step}>+</button>
                </div>
                <div role="group" aria-label="am or pm" className="flex rounded-full bg-background p-0.5">
                  {[false, true].map((pm) => (
                    <button
                      key={String(pm)}
                      type="button"
                      aria-pressed={(h24 >= 12) === pm}
                      onClick={() => setPeriod(pm)}
                      className={cn("h-7 rounded-full px-3 text-[12px] font-semibold transition-colors", (h24 >= 12) === pm ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-primary")}
                    >
                      {pm ? "PM" : "AM"}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between gap-2">
              <p className="min-w-0 truncate text-[12px] text-muted-foreground">{sel ? formatWhen(value) : "Pick a day"}</p>
              <button type="button" onClick={() => setOpen(false)} className="squircle h-9 rounded-xl bg-primary px-4 text-[14px] font-semibold text-primary-foreground transition-colors hover:bg-primary-hover">
                Done
              </button>
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}
