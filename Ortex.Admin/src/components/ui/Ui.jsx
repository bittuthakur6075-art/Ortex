import { Children, Fragment, cloneElement, isValidElement, useCallback, useId, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { X, Cross, ArrowUpDown, ArrowDownLeft, Tick, Loader2, Search, Download, Pencil, BackArrow } from "./Icons"
import { Link, useNavigate } from "react-router-dom"
import useIsPhone from "../../hooks/useIsPhone"
import useBackClose from "../../hooks/useBackClose"
import { useActiveInView, useRegisterPageBack } from "../../hooks/usePageBack"
import { cn } from "../../lib/cn"
import { statusMeta } from "../../data/domain/schema"
import { initials, formatCurrency } from "../../lib/format"
// A deliberate cycle: AiWriter uses Button/Modal from this file, and Textarea
// renders AiWriter. Both only touch each other at render time, never while the
// modules are being evaluated, so the import order cannot break it.
import AiWriter from "./AiWriter"

// The kit follows Metronic 9 Demo 1 (tokens in src/index.css): white surfaces,
// zinc neutrals, blue-500 primary, 34px controls with 6px corners, 12px cards
// with a hairline and a 1px/2px 5% shadow, 13–14px UI text in the system sans.

// ---- Button ----------------------------------------------------------------

const BTN_VARIANTS = {
  primary: "bg-primary text-primary-foreground hover:bg-primary-hover active:bg-primary-pressed",
  accent: "bg-primary text-primary-foreground hover:bg-primary-hover active:bg-primary-pressed",
  secondary: "bg-primary/10 text-primary-text hover:bg-primary/15 active:bg-primary/20",
  primaryTonal: "bg-primary/15 text-primary-text hover:bg-primary/20 active:bg-primary/25",
  outline: "border border-input bg-card text-foreground shadow-sm hover:bg-accent",
  ghost: "text-foreground hover:bg-accent",
  subtle: "bg-accent text-foreground hover:bg-border-strong/60",
  danger: "bg-destructive-strong text-white hover:bg-destructive-text",
  dangerGhost: "text-destructive-text hover:bg-destructive/10",
  dangerTonal: "bg-destructive/10 text-destructive-text hover:bg-destructive/15 active:bg-destructive/20",
  success: "bg-success-text text-white hover:opacity-90",
  dark: "bg-primary text-primary-foreground hover:bg-primary-hover active:bg-primary-pressed", // kept for old callers: the same brand blue
  // a hairline button on the navy kiosk
  onDark: "border border-primary-foreground/25 text-primary-foreground hover:bg-primary-foreground/10",
}

// Three sizes, and only three. Height, text size, weight and radius are fixed
// per size, pass `size`, never override them from a page:
//   sm  30px · 12px/500 · r12 · pad 7/14
//   md  40px · 14px/600 · r16 · pad 10/20   (default)
//   lg  50px · 16px/600 · r20 · pad 13/26
// Padding follows one rule: vertical = (height - line-height) / 2, horizontal =
// exactly 2x that. So the padding alone already adds up to the stated height
// (7+16+7 = 30, 10+20+10 = 40, 13+24+13 = 50) and h-[] only pins it against a
// taller child.
// Every button also carries `squircle` (corner-shape: squircle), so the corners
// curve continuously rather than as plain circular arcs.
const BTN_SIZES = {
  sm: "h-[30px] px-[14px] py-[7px] gap-1.5 text-xs font-medium rounded-btn-sm",
  md: "h-10 px-[20px] py-[10px] gap-2 text-sm font-semibold rounded-btn-md",
  lg: "h-[50px] px-[26px] py-[13px] gap-2.5 text-base font-semibold rounded-btn-lg",
}

// Icon-only buttons keep the same heights and radii, trading padding for a
// square footprint. Set `icon` on Button instead of reaching for a 4th size.
const BTN_ICON_SIZES = {
  sm: "h-[30px] w-[30px] gap-0 text-xs font-medium rounded-btn-sm",
  md: "h-10 w-10 gap-0 text-sm font-semibold rounded-btn-md",
  lg: "h-[50px] w-[50px] gap-0 text-base font-semibold rounded-btn-lg",
}

function btnSize(size, icon) {
  const scale = icon ? BTN_ICON_SIZES : BTN_SIZES
  return scale[size] || scale.md
}

export function Button({ variant = "primary", size = "md", icon = false, squircle = true, className, children, ...props }) {
  if (import.meta.env.DEV) {
    if (!BTN_SIZES[size]) console.error(`Button: unknown size "${size}". Use sm, md or lg.`)
    if (icon && !props["aria-label"] && !props["aria-labelledby"] && !props.title) console.error("Button: an icon-only button needs an aria-label or title.")
  }
  return (
    <button
      className={cn(
        squircle && "squircle",
        "inline-flex items-center justify-center whitespace-nowrap transition-[color,background-color,border-color,box-shadow] duration-150",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-50",
        BTN_VARIANTS[variant],
        btnSize(size, icon),
        className,
      )}
      {...props}
    >
      {children}
    </button>
  )
}

// Icon-only action: a 45px white disc that tints brand on hover. The glyph uses
// the Bold variant so a wordless control still reads as actionable.
export function IconButton({ icon: Icon, label, className, children, ...props }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        "grid h-[45px] w-[45px] flex-none place-items-center rounded-full bg-card text-muted-foreground transition-colors hover:text-primary disabled:pointer-events-none disabled:opacity-50",
        className,
      )}
      {...props}
    >
      {Icon ? <Icon variant="Bold" className="h-5 w-5" /> : children}
    </button>
  )
}

// ---- Card ------------------------------------------------------------------

// rounded-xl · border · shadow-xs, as Metronic's `card`.
export function Card({ className, children, ...props }) {
  return (
    <div className={cn("card squircle flex flex-col rounded-card bg-card text-card-foreground shadow-card", className)} {...props}>
      {children}
    </div>
  )
}

// Card header: an even 20px of padding on all four sides, so the gap above and
// below the action button matches the gap between it and the card's edge;
// bottom hairline; 18px semibold tight-tracked title.
export function CardHeader({ title, description, action, className }) {
  return (
    <div className={cn("card-head flex flex-wrap items-center justify-between gap-2.5 border-b border-border p-5 max-sm:px-4 max-sm:py-3.5", className)}>
      <div className="min-w-0">
        <h2 className="text-[16px] font-semibold leading-5 tracking-tight text-foreground sm:text-lg sm:leading-none">{title}</h2>
        {description && <p className="mt-1.5 text-[14px] leading-4 text-muted-foreground">{description}</p>}
      </div>
      {action && <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2.5 max-sm:has-[[data-wide]]:w-full">{action}</div>}
    </div>
  )
}

// Metronic `card-footer`: centered link or actions above a top hairline.
export function CardFooter({ className, children }) {
  return <div className={cn("flex items-center justify-center gap-2.5 border-t border-border px-5 py-3.5", className)}>{children}</div>
}

// ---- Badges ----------------------------------------------------------------

// The one small label of the console: a tinted round pill, 20px tall, 12px. `tone` takes a
// colour or a meaning (warning, success, danger...), so a status list and a page read the
// same; any other prop (title, aria-label) lands on the element.
const TONE = {
  blue: "bg-primary/10 text-primary-text",
  amber: "bg-warning/12 text-warning-text",
  violet: "bg-info/10 text-info-text",
  emerald: "bg-success/12 text-success-text",
  rose: "bg-destructive/10 text-destructive-text",
  slate: "bg-secondary text-secondary-foreground",
  card: "bg-card text-muted-foreground",
  outline: "border border-border bg-card text-muted-foreground",
  plain: "",
}
Object.assign(TONE, { cyan: TONE.blue, primary: TONE.blue, info: TONE.violet, warning: TONE.amber, orange: TONE.amber, ok: TONE.emerald, success: TONE.emerald, danger: TONE.rose, destructive: TONE.rose, muted: TONE.slate })

export function Badge({ tone = "slate", className, children, ...props }) {
  return (
    <span {...props} className={cn("inline-flex h-5 max-w-full flex-none items-center gap-1 truncate whitespace-nowrap rounded-full px-2 text-[12px] font-medium leading-none", TONE[tone] ?? TONE.slate, className)}>
      {children}
    </span>
  )
}

// Status pills read as a fixed vocabulary rather than prose: 22px tall, fully
// rounded, 12px uppercase. The tone colour carries the meaning, so there is no
// leading dot.
export function StatusBadge({ list, status, className }) {
  const meta = statusMeta(list, status)
  return (
    <Badge tone={meta.tone} className={cn("h-[22px] rounded-full px-2 text-xs uppercase tracking-wide", className)}>
      {meta.label}
    </Badge>
  )
}

// Delta chip: positive / negative / neutral.
export function Delta({ value, suffix = "%", className }) {
  if (value == null || Number.isNaN(value)) return null
  const up = value > 0
  const flat = value === 0
  return (
    <span
      className={cn(
        "inline-flex items-center rounded px-1.5 py-0.5 text-[12px] font-medium tabular",
        flat ? "bg-secondary text-secondary-foreground" : up ? "bg-success/12 text-success-text" : "bg-destructive/10 text-destructive-text",
        className,
      )}
    >
      {flat ? "" : up ? "▲ " : "▼ "}
      {Math.abs(value)}
      {suffix}
    </span>
  )
}

// ---- Avatar ----------------------------------------------------------------

// `src` is the uploaded profile photo (profiles.avatar_url); without one the
// circle falls back to the person's initials.
// Initials on a tinted disc when there is no photo. `tone`: primary (default),
// success, kiosk (light disc on the navy kiosk), kioskIn / kioskOut (scan list).
const AVATAR_TONE = {
  primary: "bg-primary/10 text-primary-text",
  success: "bg-success/12 text-success-text",
  kiosk: "bg-primary-foreground text-success-text",
  kioskIn: "bg-success text-primary-foreground",
  kioskOut: "bg-primary-foreground/15",
}
export function Avatar({ name, src, tone = "primary", className }) {
  if (src) {
    return (
      <img
        src={src}
        alt={name || "Profile photo"}
        loading="lazy"
        className={cn("inline-block h-9 w-9 flex-none rounded-full bg-muted object-cover", className)}
      />
    )
  }
  return (
    <span
      className={cn(
        "inline-flex h-9 w-9 flex-none items-center justify-center rounded-full text-xs font-semibold",
        AVATAR_TONE[tone] || AVATAR_TONE.primary,
        className,
      )}
    >
      {initials(name)}
    </span>
  )
}

// ---- Money -----------------------------------------------------------------

export function Money({ value, className, compact = false }) {
  return <span className={cn("tabular", className)}>{formatCurrency(value, { compact })}</span>
}

// ---- Form controls ---------------------------------------------------------

// Metronic input: 34px, 6px corner, zinc-200 border, xs shadow, 13px; focus =
// ring-2 in the muted ring colour.
// 45px tall, 16px squircle corners, the same shape language as the cards.
const CONTROL =
  "w-full h-[45px] rounded-[16px] squircle border border-input bg-field px-3.5 text-[14px] leading-normal text-foreground shadow-sm transition-[border-color,box-shadow] duration-[120ms] placeholder:text-subtle-foreground hover:not-focus:not-disabled:border-border-strong focus:border-ring focus:ring-2 focus:ring-ring/30 focus:outline-none read-only:bg-subtle read-only:text-muted-foreground read-only:shadow-none disabled:cursor-not-allowed disabled:bg-muted disabled:text-subtle-foreground disabled:shadow-none aria-invalid:border-destructive aria-invalid:ring-destructive/20"

// The keyboard a phone opens follows the field: digits for a phone number or an
// amount, an @ keyboard with no auto-capital for an email. A page can override any of it.
const KEYBOARD = {
  tel: { inputMode: "tel", autoComplete: "tel-national" },
  email: { inputMode: "email", autoComplete: "email", autoCapitalize: "none", spellCheck: false },
  number: { inputMode: "decimal" },
  url: { inputMode: "url", autoCapitalize: "none", spellCheck: false },
}

export function Input({ className, type, ...props }) {
  return <input type={type} className={cn(CONTROL, className)} {...(KEYBOARD[type] || null)} {...props} />
}

// `ai={{ purpose, context, format, maxChars }}` adds a "Write with AI" trigger in
// the control's bottom-right corner (components/ui/AiWriter.jsx). Without `ai` the
// textarea renders exactly as before. Applying a suggestion calls the caller's own
// onChange with `{ target: { value } }`, so no call site needs a new handler.
export function Textarea({ className, ai, ...props }) {
  if (!ai) return <textarea className={cn(CONTROL, "h-auto min-h-[100px] resize-y py-2", className)} {...props} />
  // `onApplied(value)` is for a field that persists on blur: applying a suggestion
  // happens in a modal, after the textarea has already blurred with the old text,
  // so such a caller saves the new value here or loses it.
  const { purpose, context, format, maxChars, label, onApplied } = ai
  return (
    <div className="relative">
      <textarea className={cn(CONTROL, "h-auto min-h-[100px] resize-y py-2 pb-11", className)} {...props} />
      {!props.disabled && !props.readOnly && (
        <div className="absolute bottom-2.5 right-2.5">
          <AiWriter
            value={props.value}
            purpose={purpose}
            context={context}
            format={format}
            maxChars={maxChars}
            label={label}
            onApply={(value) => {
              props.onChange?.({ target: { value } })
              onApplied?.(value)
            }}
          />
        </div>
      )}
    </div>
  )
}

// Select is a listbox of our own rather than a native <select>, because the
// browser draws the native popup with OS chrome, a blue highlight bar and
// square corners that belong to no design system. The API is unchanged: pass
// <option> children and a value/onChange pair, and onChange receives an event
// shaped like the native one, so existing call sites need no edits.
//
// The menu renders in a portal and is positioned against the trigger's viewport
// rect. Absolute positioning would be simpler, but several Selects live inside
// scroll containers (the line-items grid, drawers) that would clip the popup.
// `searchable` adds a type-to-filter box at the top of the list; an <option>
// may carry `data-search` with extra words to match (a SKU, a category).
// `onCreate(text)` makes the search box an entry field as well: what was typed
// and matches nothing can be taken as it stands. The phone app's item picker has
// always worked this way, and without it a name that is not in the list gets
// typed once to search, found missing, then typed again somewhere else.
// `createLabel(text)` words that row.
// `valueLabel` is what the closed control reads when nothing in the list is
// selected: a name that was typed rather than picked. Without it a custom entry
// leaves the control saying "Custom item…" while the name sits in the field
// beside it, and the control looks like it never took the entry.
export function Select({ className, children, value, onChange, disabled, placeholder, searchable = false, searchPlaceholder = "Search", onCreate, createLabel, valueLabel, ...props }) {
  const all = useMemo(() => collectOptions(children), [children])
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [highlight, setHighlight] = useState(-1)
  const triggerRef = useRef(null)
  const menuRef = useRef(null)
  const [rect, setRect] = useState(null)
  const phone = useIsPhone()
  useBackClose(open, () => setOpen(false))

  const q = searchable ? query.trim().toLowerCase() : ""
  const options = useMemo(() => (q ? all.filter((o) => `${o.label} ${o.search}`.toLowerCase().includes(q)) : all), [all, q])
  const selected = all.find((o) => String(o.value) === String(value ?? "")) || null
  const selectedIndex = options.findIndex((o) => String(o.value) === String(value ?? ""))

  const measure = useCallback(() => {
    const el = triggerRef.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const below = window.innerHeight - r.bottom
    // Flip above when the space underneath can't hold a usable list.
    const flip = below < 200 && r.top > below
    const width = searchable ? Math.max(r.width, 300) : r.width
    setRect({ left: Math.min(r.left, window.innerWidth - width - 8), width, top: r.bottom + 4, bottom: window.innerHeight - r.top + 4, flip })
  }, [searchable])

  useEffect(() => {
    if (!open) setQuery("")
  }, [open])

  useLayoutEffect(() => {
    if (!open) return
    measure()
    const onMove = () => measure()
    window.addEventListener("scroll", onMove, true)
    window.addEventListener("resize", onMove)
    return () => {
      window.removeEventListener("scroll", onMove, true)
      window.removeEventListener("resize", onMove)
    }
  }, [open, measure])

  useEffect(() => {
    if (!open) return
    const onDown = (ev) => {
      if (triggerRef.current?.contains(ev.target) || menuRef.current?.contains(ev.target)) return
      setOpen(false)
    }
    document.addEventListener("mousedown", onDown)
    return () => document.removeEventListener("mousedown", onDown)
  }, [open])

  const commit = (opt) => {
    setOpen(false)
    triggerRef.current?.focus()
    if (!opt || opt.disabled || String(opt.value) === String(value ?? "")) return
    onChange?.({ target: { value: opt.value } })
  }

  const step = (dir) => {
    if (!options.length) return
    let i = highlight < 0 ? selectedIndex : highlight
    for (let n = 0; n < options.length; n++) {
      i = (i + dir + options.length) % options.length
      if (!options[i].disabled) break
    }
    setHighlight(i)
  }

  const onKeyDown = (ev) => {
    if (disabled) return
    if (!open && ["Enter", " ", "ArrowDown", "ArrowUp"].includes(ev.key)) {
      ev.preventDefault()
      setHighlight(selectedIndex)
      setOpen(true)
      return
    }
    if (!open) return
    if (ev.key === "Escape") { ev.preventDefault(); setOpen(false); triggerRef.current?.focus() }
    else if (ev.key === "ArrowDown") { ev.preventDefault(); step(1) }
    else if (ev.key === "ArrowUp") { ev.preventDefault(); step(-1) }
    else if (ev.key === "Home") { ev.preventDefault(); setHighlight(options.findIndex((o) => !o.disabled)) }
    else if (ev.key === "Enter" || (ev.key === " " && !searchable)) {
      ev.preventDefault()
      // Type a name nothing matches and press Enter: that takes the name,
      // rather than doing nothing at all.
      const hit = options[highlight] ?? (q ? options[0] : selected)
      if (!hit && canCreate) create()
      else commit(hit)
    }
    else if (ev.key === "Tab") setOpen(false)
  }

  const label = selected ? selected.label : valueLabel || placeholder || ""

  // Offered only once something is typed, and never when the list already holds
  // that exact name: two rows carrying the same word, one of which quietly drops
  // the catalogue link, is a trap rather than a shortcut.
  const typed = query.trim()
  const canCreate = Boolean(onCreate && searchable && typed && !all.some((o) => o.label.trim().toLowerCase() === typed.toLowerCase()))
  const create = () => {
    setOpen(false)
    triggerRef.current?.focus()
    onCreate(typed)
  }

  return (
    <>
      <button
        type="button"
        ref={triggerRef}
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        disabled={disabled}
        onClick={() => { if (!disabled) { setHighlight(selectedIndex); setOpen((o) => !o) } }}
        onKeyDown={onKeyDown}
        className={cn(CONTROL, "flex cursor-pointer items-center justify-between gap-2 pr-3 text-left", open && "border-ring ring-2 ring-ring/30", className)}
        {...props}
      >
        <span className={cn("truncate", !selected && !valueLabel && "text-subtle-foreground")}>{label}</span>
        <ArrowDownLeft variant="Linear" className={cn("h-4 w-4 flex-none text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>

      {open && rect && createPortal(
        <>
        {phone && <SheetScrim className="z-[60]" />}
        <div
          ref={menuRef}
          role="listbox"
          style={phone ? undefined : {
            left: rect.left,
            width: rect.width,
            ...(rect.flip ? { bottom: rect.bottom } : { top: rect.top }),
          }}
          className={cn(
            "fixed z-[60] overflow-y-auto bg-card py-2 shadow-menu scroll-thin",
            // On a phone the list is a sheet; one with a search box is tall, so the box stays above the keyboard.
            phone ? cn(SHEET, searchable ? "top-[10dvh]" : "max-h-[75dvh]") : cn("squircle rounded-2xl animate-pop-in", searchable ? "max-h-80" : "max-h-64"),
          )}
        >
          {/* On a phone the list covers its field, so it says which one it is for. */}
          {phone && !searchable && <p aria-hidden="true" className="px-5 pb-2 pt-3 text-[16px] font-semibold text-foreground empty:hidden">{(triggerRef.current?.labels?.[0]?.textContent || props["aria-label"] || "").replace("*", "").trim()}</p>}
          {phone && <SheetGrip />}
          {searchable && (
            <div className="sticky top-0 z-10 -mt-2 mb-1 max-sm:pt-5 border-b border-border bg-card px-3 py-2">
              <label className="flex h-9 items-center gap-2 rounded-[10px] bg-muted px-2.5 max-sm:h-11 max-sm:rounded-xl">
                <Search variant="Linear" className="h-4 w-4 flex-none text-subtle-foreground" />
                <input
                  autoFocus
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  name="select_search_query"
                  data-1p-ignore="true"
                  data-lpignore="true"
                  value={query}
                  onChange={(ev) => {
                    setQuery(ev.target.value)
                    setHighlight(0)
                  }}
                  onKeyDown={onKeyDown}
                  placeholder={searchPlaceholder}
                  aria-label={searchPlaceholder}
                  className="min-w-0 flex-1 bg-transparent text-[14px] text-foreground outline-none placeholder:text-subtle-foreground"
                />
                {query && <span className="flex-none text-[12px] text-muted-foreground tabular">{options.length}</span>}
              </label>
            </div>
          )}
          {canCreate && (
            <button
              type="button"
              onClick={create}
              className="mb-1 flex w-full items-center gap-2 rounded-none px-5 py-2.5 text-left text-[14px] font-medium text-primary-text transition-colors hover:bg-primary/5"
            >
              <Pencil variant="Linear" className="h-4 w-4 flex-none" />
              <span className="truncate">{createLabel ? createLabel(typed) : `Use "${typed}"`}</span>
            </button>
          )}
          {options.length === 0 && !canCreate && <p className="px-5 py-2 text-[14px] text-muted-foreground">{q ? `Nothing matches "${query.trim()}"` : "No options"}</p>}
          {options.map((o, i) => {
            const isSelected = String(o.value) === String(value ?? "")
            return (
              <button
                key={`${o.value}-${i}`}
                type="button"
                role="option"
                aria-selected={isSelected}
                disabled={o.disabled}
                onMouseEnter={() => setHighlight(i)}
                onClick={() => commit(o)}
                className={cn(
                  "flex min-h-11 w-full items-center justify-between gap-2 rounded-none px-5 py-2.5 text-left text-[14px] transition-colors max-sm:min-h-12 max-sm:text-[16px] disabled:cursor-not-allowed disabled:opacity-40",
                  isSelected ? "bg-primary/10 font-medium text-primary-text" : "text-foreground",
                  highlight === i && !o.disabled && !isSelected && "bg-border",
                )}
              >
                <span className="truncate">{o.label}</span>
                {isSelected && <Tick variant="Bold" className="h-5 w-5 flex-none" />}
              </button>
            )
          })}
        </div>
        </>,
        document.body,
      )}
    </>
  )
}

// Flatten <option> children (including those inside arrays and fragments) into
// { value, label, disabled }. Anything that isn't an <option> is ignored.
function collectOptions(children, out = []) {
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return
    if (child.type === "option") {
      out.push({
        value: child.props.value ?? "",
        label: childText(child.props.children),
        search: child.props["data-search"] || "",
        disabled: Boolean(child.props.disabled),
      })
    } else if (child.props?.children) {
      collectOptions(child.props.children, out)
    }
  })
  return out
}

function childText(node) {
  if (node == null || node === false) return ""
  if (Array.isArray(node)) return node.map(childText).join("")
  if (isValidElement(node)) return childText(node.props.children)
  return String(node)
}

// A single element child is wired to the label, hint and error: it gets an id
// (its own wins), aria-describedby for the message and aria-invalid on error.
// Anything else (text, several children, a fragment) renders untouched.
// `warning` is said in amber where the hint goes; an error outranks it. Other
// props (data-path, ...) land on the wrapper.
export function Field({ label, hint, error, warning, required, className, children, ...rest }) {
  const id = useId()
  const only = isValidElement(children) && children.type !== Fragment ? children : null
  const controlId = only?.props.id || `${id}-control`
  const msgId = `${id}-msg`
  const message = error || warning || hint
  const describedBy = [only?.props["aria-describedby"], message && msgId].filter(Boolean).join(" ")
  const control = only
    ? cloneElement(only, { id: controlId, "aria-describedby": describedBy || undefined, ...(error ? { "aria-invalid": true } : null) })
    : children
  return (
    <div className={className} {...rest}>
      {label && (
        <label htmlFor={only ? controlId : undefined} className="mb-1.5 block text-sm font-normal text-foreground">
          {label} {required && <span className="text-destructive-text">*</span>}
        </label>
      )}
      {control}
      {message && (
        <p id={msgId} className={cn("mt-1 text-xs", error ? "text-destructive-text" : warning ? "text-warning-text" : "text-subtle-foreground")}>
          {message}
        </p>
      )}
    </div>
  )
}

// Search input with a leading icon; used by list-page toolbars.
//
// The clear cross is ours, not the browser's: Chrome's native search-cancel
// button is hidden in index.css and replaced with the Iconsax bulk cross, which
// matches the rest of the icon set and can carry a hover colour. It only
// appears once there is something to clear. Callers already pass value +
// onChange, so clearing synthesises the same event rather than needing a new
// prop, `onClear` is there for the odd caller that needs to do more.
export function SearchInput({ className, inputClassName, onClear, ...props }) {
  const hasValue = String(props.value ?? "").length > 0
  const clear = () => {
    if (onClear) return onClear()
    props.onChange?.({ target: { value: "" } })
  }
  return (
    <div className={cn("group relative", className)}>
      <span className="pointer-events-none absolute left-4 top-1/2 grid -translate-y-1/2 place-items-center text-muted-foreground transition-colors group-focus-within:text-primary">
        <Search variant="Linear" className="h-[18px] w-[18px]" />
      </span>
      <Input
        type="search"
        className={cn(
          "h-[45px] rounded-full border-border pl-11 text-sm shadow-none",
          "placeholder:text-sm placeholder:font-medium placeholder:text-muted-foreground",
          "focus:border-border focus:ring-0",
          hasValue && "pr-11",
          inputClassName,
        )}
        {...props}
      />
      {hasValue && (
        <button
          type="button"
          onClick={clear}
          aria-label="Clear search"
          className="absolute right-3 top-1/2 grid -translate-y-1/2 place-items-center text-muted-foreground transition-colors hover:text-danger-hover"
        >
          <X className="h-[18px] w-[18px]" />
        </button>
      )}
    </div>
  )
}

// List-page toolbars sit beside a 45px squircle search pill, so their controls
// match it rather than the three standard button sizes: same height, same 18px
// squircle corner. Kept here as named components because pages must never
// hand-roll a height or radius (see CLAUDE.md).
const TOOLBAR_SHAPE = "h-[45px] rounded-[18px] squircle"

export function ToolbarButton({ variant = "outline", className, children, ...props }) {
  return (
    <Button variant={variant} className={cn(TOOLBAR_SHAPE, "flex-none px-5 text-sm font-medium", className)} {...props}>
      {children}
    </Button>
  )
}

// Export control shared by every list page: a square white button carrying the
// 20px bold download icon, no label. The fill stays white on hover, only the
// icon changes, muted to primary, the same way a sidebar nav icon behaves. One
// component so the list toolbars can't drift apart.
export function ExportButton({ label = "Export CSV", className, ...props }) {
  return (
    <Button
      variant="outline"
      aria-label={label}
      title={label}
      icon
      className={cn("group flex-none bg-card hover:bg-card", TOOLBAR_SHAPE, "w-[45px] p-0", className)}
      {...props}
    >
      <Download variant="Bold" className="h-5 w-5 text-muted-foreground transition-colors group-hover:text-primary" />
    </Button>
  )
}

// ---- EmptyState ------------------------------------------------------------

// `dashed`: drawn as a dashed area inside a card (an empty item list), not a card of its own.
export function EmptyState({ icon: Icon, title, description, action, dashed = false, className }) {
  return (
    <div className={cn("flex flex-col items-center justify-center rounded-card px-6 py-14 text-center", dashed ? "squircle border border-dashed border-border-strong bg-subtle/25 py-10" : "bg-card", className)}>
      {Icon && (
        <span className="mb-3.5 inline-flex h-11 w-11 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground">
          <Icon className="h-5 w-5" />
        </span>
      )}
      <h2 className="text-[16px] font-semibold leading-5 text-foreground">{title}</h2>
      {description && <p className="mt-1.5 max-w-sm text-[14px] text-muted-foreground">{description}</p>}
      {action && <div className="mt-4 w-full">{action}</div>}
    </div>
  )
}

export function Spinner({ className }) {
  return <Loader2 className={cn("h-5 w-5 animate-spin text-muted-foreground", className)} />
}

// A grey block that pulses while real content loads. Sized by the caller to
// match what it stands in for, so nothing jumps when the data arrives.
export function Skeleton({ className, style, soft }) {
  return <span aria-hidden="true" className={cn("skeleton block rounded-md", soft && "skeleton-soft", className)} style={style} />
}

// Rows that look like a list's rows (an avatar, two lines, a few figures), 56px
// tall like the V2 lists, so the page does not change height when they load.
// The `ks-fade-in` delay keeps a fast load from flashing grey at all.
export function TableSkeleton({ rows = 6, className }) {
  const widths = [64, 48, 72, 56, 60, 44, 68, 52]
  return (
    <div role="status" aria-busy="true" aria-live="polite" className={cn("loader-delay w-full animate-fade-in", className)}>
      <span className="sr-only">Loading</span>
      <div className="flex h-10 items-center gap-6 bg-list-head px-4">
        {[96, 128, 80, 72, 88].map((w, i) => <Skeleton soft key={i} className={cn("h-2.5", i > 1 && "hidden md:block")} style={{ width: w }} />)}
      </div>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex h-[68px] items-center gap-4 border-t border-list-line px-4">
          <div className="w-40 flex-none space-y-2">
            <Skeleton className="h-3.5" style={{ width: `${widths[i % widths.length] + 20}%` }} />
            <Skeleton soft className="h-3 w-20" />
          </div>
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <Skeleton className="h-9 w-9 flex-none !rounded-full" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-3.5" style={{ width: `${widths[(i + 2) % widths.length]}%` }} />
              <Skeleton soft className="h-3" style={{ width: `${Math.max(24, widths[(i + 3) % widths.length] - 20)}%` }} />
            </div>
          </div>
          <Skeleton className="hidden h-3.5 w-24 flex-none md:block" />
          <Skeleton className="hidden h-6 w-24 flex-none !rounded-full md:block" />
          <div className="hidden flex-none gap-2 sm:flex">
            <Skeleton className="h-9 w-9 !rounded-full" /><Skeleton className="h-9 w-9 !rounded-full" />
          </div>
        </div>
      ))}
    </div>
  )
}

/** The stat strip as it will look: one white card of figures with a disc, a label, a number and a note. */
export function StatStripSkeleton({ count = 4, className }) {
  return (
    <div className={cn("@container", className)}>
    <div className="swipe-row squircle rounded-card bg-card max-sm:rounded-none max-sm:bg-transparent sm:flex">
      {Array.from({ length: count }, (_, i) => (
        <Fragment key={i}>
          {i > 0 && <span aria-hidden="true" className="hidden h-8 w-px flex-none self-center bg-line sm:block" />}
          <div className="flex flex-1 items-center gap-3.5 max-sm:min-w-[132px] max-sm:rounded-2xl max-sm:bg-card max-sm:px-3.5 max-sm:py-3 sm:min-w-0 sm:px-5 sm:py-3.5">
            <Skeleton className={cn("h-10 w-10 flex-none !rounded-full max-sm:hidden", count > 4 ? "@max-[1100px]:hidden" : "@max-[880px]:hidden")} />
            <div className="min-w-0 flex-1 space-y-1.5">
              <Skeleton soft className="h-3 w-24 max-w-full" />
              <Skeleton className="h-6 w-20 max-w-full" />
              <Skeleton soft className="h-3 w-28 max-w-full" />
            </div>
          </div>
        </Fragment>
      ))}
    </div>
    </div>
  )
}

/** A page title with its subtitle and the buttons on the right. */
export function PageHeadSkeleton() {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div className="space-y-2.5">
        <Skeleton className="h-7 w-44" />
        <Skeleton soft className="h-3.5 w-72 max-w-full" />
      </div>
      <div className="flex gap-2.5"><Skeleton className="h-10 w-28 !rounded-xl" /><Skeleton className="h-10 w-36 !rounded-xl" /></div>
    </div>
  )
}

/**
 * The page-level loader, shaped like what it stands in for and invisible for the
 * first 150ms so a quick load shows no flicker.
 * - default ("card"): list rows on a white card, for a table or panel that loads inside a page.
 * - "page": a whole list page (title, figures, filters, table), the route fallback.
 * - "detail": a record page (breadcrumb, header band, optional fact tiles and
 *   tab band, two columns of cards). `facts={false}` / `tabs={false}` drop those.
 * - "form": a settings or profile page (header, stacked cards of fields).
 * - "board": the pipeline board (header, columns of cards).
 */
export function PageLoader({ variant = "card", facts = true, tabs = true }) {
  // A record page (lead, quotation, invoice, customer, user): the same shape as
  // EditorHeader, a full-width header band with the avatar, title, buttons and
  // optional fact tiles, an optional tab band, then the body and its side rail.
  if (variant === "detail") {
    return (
      <div role="status" aria-busy="true" aria-live="polite" className="loader-delay animate-fade-in">
        <span className="sr-only">Loading</span>
        <div className="-mx-4 -mt-4 sm:-mx-6 sm:-mt-5 flex items-center gap-2 bg-card px-4 py-3 max-sm:hidden sm:px-6">
          <Skeleton className="h-8 w-8 !rounded-full" /><Skeleton soft className="h-3 w-24" />
        </div>
        <div className="-mx-4 bg-card px-4 pb-4 pt-2 max-sm:-mt-4 sm:-mx-6 sm:px-6">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-4">
            <Skeleton className="h-16 w-16 flex-none !rounded-full" />
            <div className="min-w-0 flex-1 space-y-2.5"><Skeleton className="h-7 w-56 max-w-full" /><Skeleton soft className="h-3.5 w-80 max-w-full" /></div>
            <div className="flex gap-2"><Skeleton className="h-10 w-10 !rounded-full" /><Skeleton className="h-10 w-10 !rounded-full" /><Skeleton className="hidden h-10 w-28 !rounded-xl sm:block" /></div>
          </div>
          {facts && (
            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 4 }, (_, i) => (
                <div key={i} className="squircle flex items-center gap-3 rounded-[30px] bg-background px-4 py-3">
                  <Skeleton className="h-10 w-10 flex-none !rounded-full" />
                  <div className="flex-1 space-y-1.5"><Skeleton soft className="h-3 w-16" /><Skeleton className="h-4 w-24" /></div>
                </div>
              ))}
            </div>
          )}
        </div>
        {tabs && (
          <div className="-mx-4 flex items-center gap-6 border-y border-border bg-card px-4 sm:-mx-6 sm:px-6">
            {[72, 88, 64, 80].map((w, i) => <div key={i} className="flex h-12 items-center"><Skeleton className="h-3.5" style={{ width: w }} /></div>)}
          </div>
        )}
        <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
          <div className="squircle space-y-4 rounded-card bg-card p-5">
            <Skeleton className="h-5 w-40" />
            <div className="grid gap-4 sm:grid-cols-2">{Array.from({ length: 6 }, (_, i) => <div key={i} className="space-y-2"><Skeleton soft className="h-3 w-20" /><Skeleton className="h-[45px] w-full !rounded-2xl" /></div>)}</div>
          </div>
          <div className="squircle space-y-4 rounded-card bg-card p-5">
            <Skeleton className="h-5 w-32" />
            {Array.from({ length: 4 }, (_, i) => <div key={i} className="flex items-center gap-3"><Skeleton className="h-10 w-10 flex-none !rounded-full" /><div className="flex-1 space-y-2"><Skeleton className="h-3.5 w-3/4" /><Skeleton soft className="h-3 w-1/2" /></div></div>)}
          </div>
        </div>
      </div>
    )
  }
  // A settings or profile page: a header, then stacked cards of labelled fields.
  if (variant === "form") {
    return (
      <div role="status" aria-busy="true" aria-live="polite" className="loader-delay animate-fade-in space-y-4">
        <span className="sr-only">Loading</span>
        <PageHeadSkeleton />
        {[4, 6].map((n, k) => (
          <div key={k} className="squircle space-y-4 rounded-card bg-card p-5">
            <div className="space-y-2"><Skeleton className="h-5 w-44" /><Skeleton soft className="h-3.5 w-72 max-w-full" /></div>
            <div className="grid gap-4 sm:grid-cols-2">{Array.from({ length: n }, (_, i) => <div key={i} className="space-y-2"><Skeleton soft className="h-3 w-24" /><Skeleton className="h-[45px] w-full !rounded-2xl" /></div>)}</div>
          </div>
        ))}
      </div>
    )
  }
  // The pipeline board: a header, then a row of status columns holding cards.
  if (variant === "board") {
    return (
      <div role="status" aria-busy="true" aria-live="polite" className="loader-delay animate-fade-in space-y-4">
        <span className="sr-only">Loading</span>
        <PageHeadSkeleton />
        <div className="flex gap-3 overflow-hidden">
          {[3, 2, 3, 1, 2].map((n, c) => (
            <div key={c} className="squircle w-[272px] flex-none space-y-3 rounded-card bg-card p-3">
              <div className="flex items-center justify-between px-1"><Skeleton className="h-4 w-24" /><Skeleton soft className="h-4 w-6" /></div>
              {Array.from({ length: n }, (_, i) => (
                <div key={i} className="squircle space-y-2.5 rounded-2xl bg-background p-3.5">
                  <Skeleton className="h-3.5 w-3/4" /><Skeleton soft className="h-3 w-1/2" /><div className="flex justify-between pt-1"><Skeleton soft className="h-3 w-16" /><Skeleton className="h-6 w-6 !rounded-full" /></div>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    )
  }
  if (variant === "page") {
    return (
      <div role="status" aria-busy="true" aria-live="polite" className="loader-delay animate-fade-in space-y-4">
        <span className="sr-only">Loading</span>
        <PageHeadSkeleton />
        <StatStripSkeleton />
        <div className="flex gap-2">{[64, 96, 80, 88, 72].map((w, i) => <Skeleton key={i} className="h-10 !rounded-full" style={{ width: w }} />)}</div>
        <div className="squircle overflow-hidden rounded-card bg-card">
          <TableSkeleton rows={6} />
        </div>
      </div>
    )
  }
  // On its own it sits on a card; inside a card it blends in.
  return (
    <div className="squircle overflow-hidden rounded-card bg-card">
      <TableSkeleton rows={5} />
    </div>
  )
}

// ---- Tables ----------------------------------------------------------------

// Card-wrapped, horizontally scrollable data table. Pair with `mt-head` /
// `mt-body` (index.css) for the Metronic grid look.
export function TableWrap({ className, children }) {
  return (
    <Card className={cn("overflow-hidden", className)}>
      <div className="relative overflow-x-auto">{children}</div>
    </Card>
  )
}

// Sortable header cell for `mt-head` tables: 14px regular with a sort glyph.
export function SortTh({ children, sortKey, sort, onSort, className, align = "left" }) {
  const active = sort?.key === sortKey
  return (
    <th aria-sort={active ? (sort.desc ? "descending" : "ascending") : "none"} className={cn(align === "right" && "text-right", className)}>
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={cn("inline-flex items-center gap-1.5 transition-colors hover:text-foreground", active ? "text-foreground" : "text-muted-foreground")}
      >
        {children}
        <ArrowUpDown variant="Linear" className={cn("h-3.5 w-3.5", active ? "opacity-100" : "opacity-50")} />
      </button>
    </th>
  )
}

// Metronic table footer: rows-per-page left, "1 - 5 of 15" + pager right.
// `onPageSize` makes rows-per-page a real choice; without it the size is just stated.
// ---- Overlays: Drawer + Modal ----------------------------------------------

// One stack for every open overlay (Drawer, Modal, the command palette, the
// phone nav), so Escape closes only the one on top and Tab never wanders
// behind it.
const overlayStack = []
const FOCUSABLE = "a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex=\"-1\"])"

// Makes the element behind the returned ref a modal dialog while `open`: focus
// moves into it (unless something inside already took it, an autoFocus field),
// Tab cycles inside it, Escape calls `onEscape` when it is the topmost overlay,
// and focus goes back to whatever opened it on close. The caller adds
// role="dialog", aria-modal and a label to the element itself.
export function useDialog(open, onEscape) {
  const ref = useRef(null)
  const escape = useRef(onEscape)
  useLayoutEffect(() => {
    escape.current = onEscape
  })
  useEffect(() => {
    if (!open) return undefined
    const token = {}
    overlayStack.push(token)
    const opener = document.activeElement
    const panel = ref.current
    if (panel && !panel.contains(document.activeElement)) panel.focus({ preventScroll: true })
    const onKey = (e) => {
      if (overlayStack[overlayStack.length - 1] !== token || !ref.current) return
      // A control inside that handled the key itself (a Select closing its
      // list) has already called preventDefault: leave the dialog open.
      if (e.key === "Escape" && !e.defaultPrevented) {
        e.stopPropagation()
        escape.current?.()
      } else if (e.key === "Tab") {
        const items = [...ref.current.querySelectorAll(FOCUSABLE)].filter((el) => el.getClientRects().length > 0)
        if (!items.length) {
          e.preventDefault()
          return
        }
        const first = items[0]
        const last = items[items.length - 1]
        const at = document.activeElement
        if (!ref.current.contains(at)) {
          e.preventDefault()
          ;(e.shiftKey ? last : first).focus()
        } else if (e.shiftKey && (at === first || at === ref.current)) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && at === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("keydown", onKey)
      overlayStack.splice(overlayStack.indexOf(token), 1)
      if (opener && opener !== document.body && document.contains(opener)) opener.focus?.({ preventScroll: true })
    }
  }, [open])
  return ref
}

// `dirty` overlays ask before throwing work away from Escape, the scrim or the
// close button. Saving goes through the caller, never through this.
/** A bottom sheet's own look, for the lists and menus that become one on a phone. */
export const SHEET = "inset-x-0 bottom-0 overscroll-contain rounded-t-[20px] pb-[max(0.75rem,env(safe-area-inset-bottom))] animate-sheet-in"

/** The dimmed page behind a menu or list drawn as a sheet; the menu's own outside-tap rule closes it. */
export const SheetScrim = ({ className }) => <div aria-hidden="true" className={cn("fixed inset-0 bg-black/50 animate-fade-in", className)} />

/** The small bar at the top of a sheet. */
export const SheetGrip = () => <span aria-hidden="true" className="pointer-events-none absolute left-1/2 top-2 z-20 h-1 w-9 -translate-x-1/2 rounded-full bg-border-strong sm:hidden" />

// Pulling a sheet down by its title bar closes it, as on any phone app.
function useSwipeClose(panelRef, onClose) {
  const from = useRef(null)
  const move = (y) => {
    if (panelRef.current) panelRef.current.style.translate = y ? `0 ${y}px` : ""
  }
  const end = (e) => {
    if (from.current == null) return
    const y = e.changedTouches[0].clientY - from.current
    from.current = null
    move(0)
    if (e.type === "touchend" && y > 90) onClose()
  }
  return {
    onTouchStart: (e) => {
      from.current = e.touches.length === 1 && window.innerWidth < 640 ? e.touches[0].clientY : null
    },
    onTouchMove: (e) => from.current != null && move(Math.max(0, e.touches[0].clientY - from.current)),
    onTouchEnd: end,
    onTouchCancel: end,
  }
}

async function confirmDiscard(dirty) {
  return !dirty || askConfirm({ title: "Discard your changes?", message: "What you typed here is not saved.", confirmLabel: "Discard", tone: "danger" })
}

export function CloseButton({ onClick, className, label = "Close" }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={cn(
        "grid h-8 w-8 flex-none place-items-center rounded-full bg-background text-foreground transition-colors hover:bg-primary/10 hover:text-primary",
        className,
      )}
    >
      <Cross className="h-[18px] w-[18px]" />
    </button>
  )
}

// Dimmed scrim shared by every overlay (Drawer, Modal, palette, phone nav).
export function Scrim({ onClick, leaving }) {
  return <div className={cn("absolute inset-0 bg-black/50", leaving ? "animate-fade-out" : "animate-fade-in")} onClick={onClick} />
}

// Matches --animate-drawer-out, so the panel is gone before it unmounts.
const DRAWER_OUT_MS = 200

// `bodyClassName` overrides the scrolling area's padding. A full-bleed drawer
// wants "p-0": with the default p-5 a sticky child positioned at top-0 sticks to
// the padding edge, leaving a 20px strip above it where the list scrolls through.
//
// Closing slides the panel back out before `onClose` runs. `footer` may be a
// function of that animated close, `(close) => ...`, and `close(then)` runs
// `then` instead of `onClose` once the panel is out (a save that calls onDone).
export function Drawer({ open, onClose, title, subtitle, children, footer, width = "max-w-lg", bodyClassName, dirty = false }) {
  const [leaving, setLeaving] = useState(false)
  const titleId = useId()
  const close = useCallback(
    (then) => {
      setLeaving(true)
      setTimeout(() => {
        setLeaving(false)
        ;(typeof then === "function" ? then : onClose)?.()
      }, DRAWER_OUT_MS)
    },
    [onClose],
  )
  const ask = async () => {
    if (!leaving && (await confirmDiscard(dirty))) close()
  }
  const panelRef = useDialog(open, ask)
  useBackClose(open, ask)
  if (!open) return null
  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-end">
      <Scrim onClick={ask} leaving={leaving} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        tabIndex={-1}
        className={cn("relative flex h-full w-full flex-col border-l border-border bg-card shadow-xl outline-none", leaving ? "animate-drawer-out" : "animate-drawer-in", width)}
      >
        <div className="flex min-h-14 items-start justify-between gap-3 border-b border-border px-5 py-3.5 max-sm:px-4">
          <div className="min-w-0">
            {typeof title === "string" ? <h2 id={titleId} className="truncate text-base font-semibold tracking-tight text-foreground">{title}</h2> : <div id={titleId}>{title}</div>}
            {subtitle && <p className="mt-0.5 text-[14px] text-muted-foreground">{subtitle}</p>}
          </div>
          <CloseButton onClick={ask} />
        </div>
        <div className={cn("scroll-thin flex-1 overflow-y-auto p-5", !bodyClassName && "max-sm:px-4", bodyClassName)}>{children}</div>
        {footer && <div className="drawer-footer border-t border-border px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] max-sm:px-4">{typeof footer === "function" ? footer(close) : footer}</div>}
      </div>
    </div>,
    document.body,
  )
}

// `layer`: the stacking class; the confirm host sits above every overlay.
// `placement` "top" sits under the header (the search palette); `bare` drops the
// padded body so the content draws edge to edge; `label` names a dialog with no title.
export function Modal({ open, onClose, title, label, children, footer, width = "max-w-lg", dirty = false, layer = "z-50", placement = "center", bare = false, back = true }) {
  const titleId = useId()
  const ask = async () => {
    if (await confirmDiscard(dirty)) onClose?.()
  }
  const panelRef = useDialog(open, ask)
  // A confirmation is answered, not stepped out of: it often decides where Back goes.
  useBackClose(open && back, ask)
  const swipe = useSwipeClose(panelRef, ask)
  const sheet = placement !== "top"
  if (!open) return null
  return createPortal(
    <div className={cn("fixed inset-0 flex justify-center", sheet ? "items-end sm:items-center sm:p-5" : "items-start px-3 pt-3 sm:px-4 sm:pt-[12vh]", layer)}>
      <Scrim onClick={ask} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-label={title ? undefined : label}
        tabIndex={-1}
        className={cn(
          "relative flex max-h-[calc(100dvh-40px)] w-full flex-col overflow-hidden rounded-card border border-border bg-card shadow-overlay-lg outline-none animate-pop-in",
          // On a phone a dialog is a sheet: full width, from the bottom edge, pulled down to close.
          sheet && "max-sm:max-w-none max-sm:rounded-b-none max-sm:rounded-t-[20px] max-sm:border-0 max-sm:pb-[env(safe-area-inset-bottom)] max-sm:transition-[translate] max-sm:animate-sheet-in",
          placement === "top" && "max-h-[calc(88dvh-20px)]",
          width,
          sheet && "max-sm:max-w-none",
        )}
      >
        {sheet && title && <SheetGrip />}
        {title && (
          <div {...(sheet ? swipe : null)} className="flex min-h-14 items-center justify-between gap-3 border-b border-border px-5 py-3 max-sm:touch-none max-sm:pt-5">
            <h2 id={titleId} className="text-base font-semibold tracking-tight text-foreground">{title}</h2>
            <CloseButton onClick={ask} />
          </div>
        )}
        {bare ? children : <div className="scroll-thin flex-1 overflow-y-auto px-5 pb-5 pt-4">{children}</div>}
        {footer && <div className="flex justify-end gap-2.5 border-t border-border px-5 py-3.5 max-sm:flex-col-reverse max-sm:[&>*]:w-full">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}

// ---- Filter chips / segmented control --------------------------------------

// Metronic filter toggle: an outline button that fills blue when active.
// `size`: "lg" (default, 38px in a ChipGroup), "md" 36px, "sm" 28px 12px text.
// `variant`: "soft" (default, a tint when on), "solid" (blue when on, on a white
// card), "quiet" (page-colour off, a tint when on: quick suggestions).
const CHIP_SIZE = { lg: "h-[38px] px-4 text-sm", md: "h-9 px-3.5 text-[14px]", sm: "h-7 px-3 text-[12px]" }
const CHIP_LOOK = {
  soft: ["bg-primary/10 text-primary-text", "text-secondary-foreground hover:bg-muted"],
  solid: ["bg-primary text-primary-foreground", "bg-card text-muted-foreground hover:bg-primary/10 hover:text-primary"],
  quiet: ["bg-primary/15 text-primary-text", "bg-background text-muted-foreground hover:bg-primary/10 hover:text-primary"],
}
export function Chip({ active, onClick, size = "lg", variant = "soft", children, className, ...props }) {
  const look = CHIP_LOOK[variant] ?? CHIP_LOOK.soft
  return (
    <button
      type="button"
      aria-pressed={active === undefined ? undefined : Boolean(active)}
      onClick={onClick}
      {...props}
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-40",
        CHIP_SIZE[size] ?? CHIP_SIZE.lg,
        active ? look[0] : look[1],
        className,
      )}
    >
      {children}
    </button>
  )
}

// Track for a row of Chips: one white 45px pill holding the 40px options.
export function ChipGroup({ className, children, ref, ...props }) {
  return <div ref={ref} {...props} className={cn("no-scrollbar inline-flex h-[45px] max-w-full items-center gap-1 overflow-x-auto rounded-full bg-card px-[5px] [&>*]:flex-none", className)}>{children}</div>
}

// Segmented control (Metronic tab-toggle): options in one bordered pill.
// `variant` "track": white options sliding in a grey track (the lead page's
// feed filter, the send screen's channel), `fill` stretches them to the width.
export function Segmented({ items, value, onChange, size = "sm", variant = "outline", fill = false, className }) {
  const track = variant === "track"
  return (
    <div
      role="group"
      className={cn(
        track ? "squircle inline-flex items-center gap-0.5 rounded-[10px] bg-muted p-0.5" : "inline-flex items-center gap-0.5 rounded-btn border border-input bg-card p-0.5 shadow-sm",
        "no-scrollbar max-w-full overflow-x-auto",
        fill && "flex w-full",
        className,
      )}
    >
      {items.map((it) => {
        const active = it.value === value
        return (
          <button
            key={it.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(it.value)}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 whitespace-nowrap font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
              track ? "rounded-lg" : "rounded-[4px]",
              size === "sm" ? "h-7 px-2.5 text-[12px]" : track ? "h-9 px-3 text-[14px]" : "h-[30px] px-3 text-[14px]",
              fill && "flex-1",
              active ? (track ? "bg-card font-semibold text-foreground" : "bg-accent text-foreground") : "text-muted-foreground hover:text-foreground",
            )}
          >
            {it.icon && <it.icon className={cn(size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4", it.iconClassName)} />}
            {it.label}
            {it.count != null && (
              <span className={cn("rounded px-1 text-[12px] font-semibold tabular", active ? "bg-card text-foreground" : "bg-accent text-muted-foreground")}>{it.count}</span>
            )}
          </button>
        )
      })}
    </div>
  )
}

// ---- Tabs ------------------------------------------------------------------

// Metronic tabs: 14px medium, blue text + 2px blue underline when active.
// `variant`: "hub" (default) blue when active; "record" the tabs inside a
// record page (taller, ink when active, a quiet count); "compact" a small row
// inside a card (the lead page's composer).
export function Tabs({ items, value, onChange, variant = "hub", className }) {
  const row = useActiveInView(value)
  if (variant !== "hub") {
    const record = variant === "record"
    return (
      <div ref={row} role="tablist" className={cn("no-scrollbar flex items-center overflow-x-auto [&>*]:flex-none", record ? "gap-6" : "gap-4", className)}>
        {items.map((it) => {
          const active = it.value === value
          return (
            <button
              key={it.value}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(it.value)}
              className={cn(
                "-mb-px flex items-center gap-2 whitespace-nowrap border-b-2 font-medium transition-colors duration-[120ms]",
                record ? "h-12 text-[14px]" : "h-9 text-xs",
                active ? cn("border-primary", record ? "text-foreground" : "text-primary") : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {it.label}
              {it.count > 0 && <CountBadge tone="quiet">{it.count}</CountBadge>}
            </button>
          )
        })}
      </div>
    )
  }
  return (
    <div ref={row} role="tablist" className={cn("no-scrollbar flex items-center gap-6 overflow-x-auto border-b border-border [&>*]:flex-none", className)}>
      {items.map((it) => {
        const active = it.value === value
        return (
          <button
            key={it.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(it.value)}
            className={cn(
              "relative inline-flex h-11 items-center gap-2 whitespace-nowrap border-b-2 text-sm font-medium transition-colors duration-[120ms]",
              active ? "border-primary text-primary" : "border-transparent text-foreground hover:text-primary",
            )}
          >
            {it.icon && <it.icon className={cn("h-4 w-4 flex-none", active ? "text-primary" : "text-muted-foreground")} />}
            {it.label}
            {it.count != null && (
              <span className={cn("rounded-full px-1.5 py-px text-[12px] font-medium tabular", active ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground")}>{it.count}</span>
            )}
          </button>
        )
      })}
    </div>
  )
}

// On/off switch for a setting that saves as one flag.
export function Switch({ checked, onChange, label, disabled }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative h-6 w-10 flex-none rounded-full transition-colors after:absolute after:-inset-2.5 disabled:cursor-not-allowed disabled:opacity-50",
        checked ? "bg-primary" : "bg-subtle-foreground/40",
      )}
    >
      <span className={cn("absolute left-0 top-0.5 h-5 w-5 rounded-full bg-card transition-transform", checked ? "translate-x-[18px]" : "translate-x-0.5")} />
    </button>
  )
}

// Pill tabs: the list-page chip rail used as a tab switch. One white 45px
// track holding 38px options, the active one tinted blue. Use it where a tab
// row sits on the canvas rather than over a table; `Tabs` (underline) stays
// the hub-level switch.
export function PillTabs({ items, value, onChange, className }) {
  const row = useActiveInView(value)
  return (
    <ChipGroup ref={row} role="tablist" className={cn("min-w-0 self-start sm:max-2xl:[&>button]:px-3", className)}>
      {items.map((it) => {
        const active = it.value === value
        return (
          <Chip key={it.value} active={active} role="tab" aria-selected={active} aria-pressed={undefined} onClick={() => onChange(it.value)}>
            {it.icon && <it.icon className={cn("h-4 w-4 flex-none", active ? "text-primary" : "text-muted-foreground")} />}
            {it.label}
            {it.count != null && <span className={cn("tabular", active ? "text-primary-text" : "text-muted-foreground")}>({it.count})</span>}
          </Chip>
        )
      })}
    </ChipGroup>
  )
}

// ---- Banner ----------------------------------------------------------------

const BANNER = {
  info: "border-primary/25 bg-primary/8 text-primary-text",
  brand: "border-primary/25 bg-primary/8 text-primary-text",
  warning: "border-warning/40 bg-warning/10 text-warning-text",
  danger: "border-destructive/30 bg-destructive/8 text-destructive-text",
  success: "border-success/30 bg-success/8 text-success-text",
}

/** A tinted message across a page or a form. `icon` leads it, `action` ends it; danger and warning are announced. */
export function Banner({ tone = "info", icon: Icon, action, className, children }) {
  return (
    <div role={tone === "danger" ? "alert" : tone === "warning" ? "status" : undefined} className={cn("flex items-center gap-2.5 rounded-lg border px-3.5 py-2.5 text-[14px] font-medium", BANNER[tone] || BANNER.info, className)}>
      {Icon && <Icon className="h-4 w-4 flex-none self-start mt-0.5" />}
      {Icon || action ? <div className="min-w-0 flex-1">{children}</div> : children}
      {action}
    </div>
  )
}

// ---- Misc ------------------------------------------------------------------

// `tone`: "box" (default, a white key with a hairline), "pill" (round, no line:
// the header search), "tag" (grey, capitals: a menu's hotkey), "dark" (on the
// navy kiosk), "plain" (the character alone, as in a search field's "/").
const KBD_TONE = {
  box: "kbd",
  pill: "kbd rounded-full border-0 px-2",
  tag: "kbd border-0 bg-secondary font-semibold uppercase text-subtle-foreground",
  dark: "kbd border-0 bg-primary-foreground/15 text-primary-foreground",
  plain: "text-[14px] text-subtle-foreground",
}
// A finger has no keys: key hints are not drawn on a touch screen.
export function Kbd({ tone = "box", children, className }) {
  return <kbd className={cn("pointer-coarse:hidden", KBD_TONE[tone] ?? KBD_TONE.box, className)}>{children}</kbd>
}

// Key/value property row for detail panels: label column like Metronic forms.
export function PropertyRow({ label, children, className }) {
  return (
    <div className={cn("flex items-start gap-3 py-2 text-sm", className)}>
      <span className="w-40 flex-none text-secondary-foreground">{label}</span>
      <span className="min-w-0 flex-1 text-foreground">{children ?? <span className="text-subtle-foreground">-</span>}</span>
    </div>
  )
}

/** The round back button every detail page opens with (the lead page's). One shape:
 *  32px grey disc, a linear arrow, primary tint on hover. `to` renders a link. `page` marks the
 *  page's own way back: on a phone the header draws it instead. */
export function BackButton({ label = "Back", onClick, to, page = false, className }) {
  const navigate = useNavigate()
  useRegisterPageBack(page, () => (to ? navigate(to) : onClick?.()))
  const cls = cn(page && "max-sm:hidden", "grid h-8 w-8 flex-none place-items-center rounded-full bg-border text-foreground transition-colors hover:bg-primary/10 hover:text-primary", className)
  const icon = <BackArrow variant="Linear" className="h-4 w-4" />
  return to ? (
    <Link to={to} aria-label={label} title={label} className={cls}>{icon}</Link>
  ) : (
    <button type="button" onClick={onClick} aria-label={label} title={label} className={cls}>{icon}</button>
  )
}

export const ROUND_TONE = {
  primary: "bg-primary/10 text-primary-text hover:bg-primary/20",
  whatsapp: "bg-whatsapp/10 text-whatsapp hover:bg-whatsapp/20",
  info: "bg-info/10 text-info-text hover:bg-info/20",
  success: "bg-success/12 text-success-text hover:bg-success/20",
  destructive: "bg-destructive/10 text-destructive-text hover:bg-destructive/20",
  neutral: "bg-border text-foreground hover:bg-primary/10 hover:text-primary",
  // no fill until hovered: header actions (Team chat's back, mute, info)
  ghost: "text-muted-foreground hover:bg-accent hover:text-foreground",
  // the page-colour disc of the header and popovers (close, menu, refresh)
  plain: "bg-background text-foreground hover:bg-primary/10 hover:text-primary",
  // a white disc with a hairline, on a tinted card
  card: "border border-line bg-card text-muted-foreground hover:text-primary",
  // the one filled action of a bar (send, change photo)
  solid: "bg-primary text-primary-foreground hover:bg-primary-hover disabled:bg-muted disabled:text-subtle-foreground disabled:opacity-100",
  dangerSolid: "bg-destructive text-destructive-foreground hover:bg-destructive/90",
  // quiet until hovered, then red: remove a row
  dangerGhost: "text-muted-foreground hover:bg-destructive/10 hover:text-destructive-text",
  // quiet until hovered, then blue: a card's small quick actions
  quiet: "text-muted-foreground hover:bg-primary/10 hover:text-primary",
}
export const ROUND_SIZE = { mini: "h-7 w-7", sm: "h-8 w-8", md: "h-9 w-9", lg: "h-10 w-10", xl: "h-11 w-11", field: "h-[45px] w-[45px]" }

/** The round icon action every list row and card uses (call, WhatsApp, preview, edit, delete...).
 *  `tone` picks the tint; the icon goes in as children (Bold, 18px). Its `aria-label` doubles as the tooltip. */
export function RoundButton({ tone = "primary", size = "md", className, children, ...props }) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        "grid flex-none place-items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-40",
        ROUND_SIZE[size] || ROUND_SIZE.md,
        ROUND_TONE[tone] || ROUND_TONE.primary,
        className,
      )}
    >
      {children}
    </button>
  )
}

// ---- Bare fields ---------------------------------------------------------------
// A field with no box of its own, for a control that draws the box around it
// (the Orty box, the palette, a composer, a search row). Same props as <input>.
const BARE = "min-w-0 bg-transparent text-[14px] text-foreground outline-none placeholder:text-subtle-foreground disabled:opacity-60"
export function BareInput({ className, ...props }) {
  return <input {...props} className={cn(BARE, "flex-1", className)} />
}
export function BareTextarea({ className, ...props }) {
  return <textarea {...props} className={cn(BARE, "flex-1 resize-none", className)} />
}
/** A native <select> laid invisibly over a label that shows the choice (the list Sort and Group menus). */
export function OverlaySelect({ className, children, ...props }) {
  return (
    <select {...props} className={cn("absolute inset-0 cursor-pointer opacity-0", className)}>
      {children}
    </select>
  )
}
/** A native <select> that reads as words in a line (the gate card's station). */
export function BareSelect({ className, children, ...props }) {
  return (
    <select {...props} className={cn("cursor-pointer appearance-none bg-transparent pr-4 outline-none focus-visible:underline", className)}>
      {children}
    </select>
  )
}
/** A small boxed number inside a line of figures (a discount %). */
export function MiniInput({ className, ...props }) {
  return (
    <input
      {...props}
      className={cn(
        "h-6 w-12 rounded-md border border-line bg-card px-1.5 text-right text-xs text-foreground outline-none focus:border-primary aria-invalid:border-destructive",
        className,
      )}
    />
  )
}
/** The round message box of a chat: grows with its text up to 10 lines. */
export function ChatInput({ className, ...props }) {
  return (
    <textarea
      rows={1}
      {...props}
      className={cn(
        "squircle scroll-thin max-h-40 min-h-[45px] flex-1 resize-none rounded-[22px] border border-input bg-field px-4 py-[11px] text-sm leading-[22px] text-foreground placeholder:text-subtle-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/30 disabled:opacity-60",
        className,
      )}
    />
  )
}

// ---- Text buttons, menu rows, pressable rows and images ------------------------
// Every clickable thing that is not a Button, RoundButton, Chip or tab is one of
// these. Pages pass layout only (margins, flex, width), never colour or size.

const LINK_TONE = {
  primary: "text-primary",
  muted: "text-muted-foreground hover:text-foreground",
  danger: "text-destructive-text",
  // the colour of the text around it (a name in a bubble, a toast)
  inherit: "",
}
const LINK_SIZE = { sm: "text-[12px]", md: "text-[14px]", inherit: "" }

/** Words that act: "Show all", "Undo", "Resend code". `underline` "hover" (default), "always" or "none". */
export function LinkButton({ tone = "primary", size = "inherit", strong = false, underline = "hover", className, children, ...props }) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        "inline-flex items-center gap-1 text-left underline-offset-2 transition-colors focus-visible:underline focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50",
        strong ? "font-semibold" : "font-medium",
        LINK_SIZE[size] ?? "",
        LINK_TONE[tone] ?? LINK_TONE.primary,
        underline === "always" ? "underline hover:no-underline" : underline === "hover" ? "hover:underline" : "",
        className,
      )}
    >
      {children}
    </button>
  )
}

const MINI_TONE = {
  // a tinted word-button inside a row: "+ Add", "Save to catalogue", "Change"
  primary: "text-primary-text hover:bg-primary/10",
  // a hairline tag-button: "+ tag", "Use template"
  outline: "border border-line text-muted-foreground hover:border-primary/40 hover:text-primary",
  // over a photo
  overlay: "bg-background/90 text-foreground hover:bg-background",
  overlayPrimary: "bg-background/90 text-primary hover:bg-background",
}

/** A small 12px word-button that sits inside a row, a field or a photo. */
export function MiniButton({ tone = "primary", className, children, ...props }) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        "inline-flex flex-none items-center gap-1 rounded-md px-1.5 py-0.5 text-[12px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-50",
        MINI_TONE[tone] ?? MINI_TONE.primary,
        className,
      )}
    >
      {children}
    </button>
  )
}

/** The icon inside the right end of a field: show password, clear. Put it in a `relative` wrapper. */
export function InsetButton({ className, children, ...props }) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        "absolute right-3 top-1/2 grid -translate-y-1/2 place-items-center text-muted-foreground transition-colors hover:text-foreground focus-visible:text-foreground focus-visible:outline-none",
        className,
      )}
    >
      {children}
    </button>
  )
}

const MENU_ITEM = {
  // a small popover menu: the account menu, a row's More menu
  compact: "gap-2.5 rounded-lg px-2 py-1.5 text-sm text-secondary-foreground hover:bg-accent",
  // a full-width sheet menu: the New menu, ActionMenu
  sheet: "min-h-11 gap-3 px-5 py-2.5 text-[14px] font-medium text-foreground hover:bg-border",
  // a result in a picker or search list; `active` is the keyboard cursor
  option: "gap-3 rounded-md px-3 py-2 text-[14px] text-foreground hover:bg-muted",
  // a section in a side list (Control centre)
  nav: "squircle h-10 gap-2.5 rounded-[10px] px-2.5 text-[14px] font-medium text-muted-foreground hover:bg-card/70",
}
const MENU_ACTIVE = { compact: "bg-accent", sheet: "bg-primary/10 font-semibold text-primary-text", option: "bg-muted", nav: "bg-card font-semibold text-foreground hover:bg-card" }

/** One row of a menu or list of choices. `as` renders a link (NavLink) in its place. */
export function MenuItem({ as: As = "button", variant = "compact", active = false, danger = false, className, children, ...props }) {
  return (
    <As
      {...(As === "button" ? { type: "button" } : {})}
      {...props}
      className={cn(
        "flex w-full items-center text-left transition-colors focus-visible:bg-accent focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40",
        MENU_ITEM[variant] ?? MENU_ITEM.compact,
        active && MENU_ACTIVE[variant],
        danger && "text-destructive-text hover:bg-destructive/10",
        className,
      )}
    >
      {children}
    </As>
  )
}

const ROW_LOOK = {
  // no look of its own: the row's content is the look (a header, a name)
  plain: "",
  // a list row that tints when hovered
  list: "hover:bg-subtle",
  // a white card with a hairline that tints blue when hovered (suggestions, choices)
  card: "squircle rounded-2xl border border-border bg-card hover:border-primary/30 hover:bg-primary/5",
  // a white card with no line (summary tiles)
  tile: "squircle rounded-card bg-card hover:bg-subtle",
  // a hairline box that reads as a field (the preview's owner and stage pickers)
  field: "squircle rounded-[10px] border border-line hover:border-primary/40",
  // a round step of a chain (lead, quotation, invoice)
  pill: "rounded-full hover:bg-border",
  // a blue note across a panel ("3 unread, show")
  notice: "rounded-xl bg-primary/8 text-primary-text hover:bg-primary/12",
  // a strip tinted by its state, passed as a class (a pipeline card's next step)
  strip: "squircle rounded-lg hover:brightness-95",
  // a grey well (the account box at the foot of the sidebar, a file in a chat)
  well: "squircle rounded-xl bg-subtle hover:bg-accent",
}

/** A whole row or card that opens something. Lay out its content inside; `selected` marks the open one. */
export function RowButton({ look = "plain", selected = false, className, children, ...props }) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        "block w-full min-w-0 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-60",
        ROW_LOOK[look] ?? "",
        selected && "bg-primary/10 hover:bg-primary/10",
        className,
      )}
    >
      {children}
    </button>
  )
}

/** A photo that opens bigger (`zoom`) or picks itself (`selected` in a strip of thumbnails). */
export function ImageButton({ zoom = true, selected, className, children, ...props }) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        "squircle relative block overflow-hidden rounded-[16px] bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
        zoom && "cursor-zoom-in",
        selected !== undefined && cn("rounded-[10px] border", selected ? "border-primary ring-2 ring-primary/25" : "border-border hover:border-border-strong"),
        className,
      )}
    >
      {children}
    </button>
  )
}

/** The 44px round-ended controls of the header bar: search, New, company, Ask Orty.
 *  `tone` "plain" (page colour, blue when hovered or `active`) or "primary" (filled). Pass padding for the shape. */
export function HeaderPill({ tone = "plain", active = false, className, children, ...props }) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        "flex h-11 items-center rounded-full text-[14px] leading-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
        tone === "primary"
          ? "bg-primary font-semibold text-primary-foreground hover:bg-primary-hover"
          : active
            ? "bg-primary/10 font-medium text-primary-text"
            : "bg-background font-medium text-foreground hover:bg-primary/10 hover:text-primary",
        className,
      )}
    >
      {children}
    </button>
  )
}

/** A tall action with an icon, its name and its key: Call C, WhatsApp W, Email E.
 *  `href` makes it a link (`external` opens a new tab); `tone` "green" tints the icon WhatsApp green. */
export function ActionTile({ icon: Icon, label, k, href, external, onClick, primary, tone, disabled }) {
  const cls = cn(
    "squircle flex h-[72px] flex-col items-center justify-center gap-0.5 rounded-xl border text-[14px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
    primary ? "border-primary bg-primary text-primary-foreground hover:bg-primary-hover" : "border-line bg-card text-foreground hover:border-primary/40",
    (disabled || (!href && !onClick)) && "pointer-events-none opacity-40",
  )
  const body = (
    <>
      <Icon className={cn("mb-0.5 h-[18px] w-[18px]", primary ? "" : tone === "green" ? "text-whatsapp" : "text-muted-foreground")} />
      {label}
      <span className={cn("text-[12px] font-normal", primary ? "text-primary-foreground/70" : "text-muted-foreground")}>{k}</span>
    </>
  )
  if (href) {
    return (
      <a href={href} className={cls} target={external ? "_blank" : undefined} rel={external ? "noopener noreferrer" : undefined}>
        {body}
      </a>
    )
  }
  return (
    <button type="button" className={cls} onClick={onClick}>
      {body}
    </button>
  )
}

const DAY_SIZE = {
  // one letter in the attendance register grid
  dot: "grid h-8 w-8 place-items-center rounded text-[12px] font-semibold hover:opacity-80",
  // a day of the month in My attendance
  tile: "flex h-14 flex-col items-center justify-center gap-0.5 rounded-lg text-[14px] hover:opacity-80",
  // a day of the follow-up calendar, holding its items
  cell: "flex min-h-[64px] flex-col items-stretch gap-1 border-b border-r border-line p-1.5 text-left hover:bg-subtle sm:min-h-[92px] sm:p-2",
}

/** One day in a calendar or register. `tone` is the day's status colour (a class from its
 *  status map); `today` rings it, `selected` marks the open one, `outside` dims a day of another month. */
export function DayCell({ size = "tile", tone, today = false, selected = false, outside = false, className, children, ...props }) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        "relative transition-[opacity,background-color] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 disabled:pointer-events-none",
        DAY_SIZE[size] ?? DAY_SIZE.tile,
        tone,
        today && "ring-2 ring-primary",
        outside && (size === "cell" ? "bg-background/60 text-subtle-foreground" : "invisible"),
        selected && "bg-primary/5 ring-2 ring-inset ring-primary/40",
        className,
      )}
    >
      {children}
    </button>
  )
}

/** A choice drawn as a filled tile (date presets, follow-up types); blue when `on`. */
export function OptionTile({ on = false, className, children, ...props }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      {...props}
      className={cn(
        "squircle rounded-xl px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-40",
        on ? "bg-primary text-primary-foreground" : "bg-card text-foreground hover:bg-primary/10 hover:text-primary",
        className,
      )}
    >
      {children}
    </button>
  )
}

// ---- Choices: checkbox, radio, choice card -----------------------------------
// The browser's own control in the brand colour. Same props as <input>
// (checked, onChange(e) with e.target.checked, disabled, aria-label...).
const CHOICE = "h-4 w-4 shrink-0 cursor-pointer accent-primary disabled:cursor-not-allowed disabled:opacity-50"

export function Checkbox({ className, ...props }) {
  return <input type="checkbox" {...props} className={cn(CHOICE, "rounded border-border", className)} />
}

/** A checkbox with its label and a line saying what it does. */
export function CheckField({ id, checked, onChange, label, hint, disabled }) {
  return (
    <label htmlFor={id} className={cn("flex cursor-pointer items-start gap-2.5 text-[14px] text-foreground", disabled && "cursor-not-allowed opacity-70")}>
      <Checkbox id={id} className="mt-0.5" checked={Boolean(checked)} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <span className="font-medium">{label}</span>
        {hint && <span className="mt-0.5 block text-xs text-muted-foreground">{hint}</span>}
      </span>
    </label>
  )
}

export function Radio({ className, ...props }) {
  return <input type="radio" {...props} className={cn(CHOICE, className)} />
}

/** A bordered option with a title and a line under it, picked by a Radio (or Checkbox). */
export function ChoiceCard({ type = "radio", label, description, checked, disabled, className, ...props }) {
  const Control = type === "checkbox" ? Checkbox : Radio
  return (
    <label
      className={cn(
        "flex cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-3 transition-colors",
        checked ? "border-primary/40 bg-primary/5" : "border-input bg-card hover:bg-subtle",
        disabled && "cursor-not-allowed opacity-70",
        className,
      )}
    >
      <Control className="mt-1" checked={checked} disabled={disabled} {...props} />
      <span className="min-w-0">
        <span className="block text-[14px] font-semibold text-foreground">{label}</span>
        {description && <span className="mt-0.5 block text-[12px] leading-4 text-muted-foreground">{description}</span>}
      </span>
    </label>
  )
}

// ---- Counts, notes, live dot ------------------------------------------------

const COUNT_TONE = {
  quiet: "bg-background text-muted-foreground",
  muted: "bg-muted text-muted-foreground",
  card: "bg-card text-foreground",
  primary: "bg-primary text-primary-foreground",
  soft: "bg-primary/10 text-primary-text",
  destructive: "bg-destructive text-destructive-foreground",
  danger: "bg-destructive/10 text-destructive-text",
}

/** A number in a small pill: tab counts, unread counts, column totals. */
export function CountBadge({ tone = "muted", size = "md", className, children, ...props }) {
  return (
    <span
      {...props}
      className={cn(
        "inline-grid flex-none place-items-center rounded-full px-1.5 text-[12px] font-semibold leading-none tabular",
        size === "sm" ? "h-4 min-w-4" : size === "lg" ? "h-6 min-w-6 px-2" : "h-5 min-w-5",
        COUNT_TONE[tone] || COUNT_TONE.muted,
        className,
      )}
    >
      {children}
    </span>
  )
}

/** A short "nothing here" line inside a card. `boxed` draws it in a dashed box. */
export function EmptyNote({ boxed = false, className, children }) {
  return (
    <p className={cn("text-[14px] text-muted-foreground", boxed && "squircle rounded-xl border border-dashed border-border-strong px-4 py-8 text-center", className)}>
      {children}
    </p>
  )
}

/** Three bouncing dots while someone (or Orty) is writing. */
export function TypingDots({ label = "Typing", className }) {
  return (
    <span role="status" aria-label={label} className={cn("flex items-center gap-1", className)}>
      {[0, 1, 2].map((i) => (
        <span key={i} className="h-2 w-2 animate-bounce rounded-full bg-primary/60 motion-reduce:animate-none" style={{ animationDelay: `${i * 150}ms` }} />
      ))}
    </span>
  )
}

/** The blinking text cursor while words are still arriving (Orty's live transcript). */
export function TypingCaret({ className }) {
  return <span aria-hidden="true" className={cn("ml-0.5 inline-block h-3.5 w-[2px] translate-y-0.5 animate-pulse bg-primary motion-reduce:animate-none", className)} />
}

/** A small dot that pulses while something is live (gate code, Orty, on duty). */
export function LiveDot({ tone = "success", pulse = true, size = "md", className }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-block flex-none rounded-full motion-reduce:animate-none",
        size === "sm" ? "h-1.5 w-1.5" : size === "lg" ? "h-2.5 w-2.5" : "h-2 w-2",
        tone === "warning" ? "bg-warning" : "bg-success",
        pulse && "animate-pulse",
        className,
      )}
    />
  )
}

// ---- Disclosure ----------------------------------------------------------------

/**
 * A section that opens and closes: `summary` is always shown, `children` when
 * open. "box" is a bordered card with a chevron (import lists, the module
 * list); "plain" is a blue text link that reveals what is under it (Show rows,
 * Show text read).
 */
export function Disclosure({ summary, variant = "box", open, className, bodyClassName, children }) {
  if (variant === "plain") {
    return (
      <details open={open} className={cn("group", className)}>
        <summary className="inline-flex cursor-pointer select-none list-none items-center gap-1 text-xs font-medium text-primary hover:underline [&::-webkit-details-marker]:hidden">
          {summary}
          <ArrowDownLeft variant="Linear" className="h-3.5 w-3.5 flex-none transition-transform group-open:rotate-180" />
        </summary>
        <div className={cn("mt-1.5", bodyClassName)}>{children}</div>
      </details>
    )
  }
  return (
    <details open={open} className={cn("group squircle overflow-hidden rounded-xl border border-line bg-card", className)}>
      <summary className="flex cursor-pointer select-none list-none items-center gap-2 px-3.5 py-2.5 text-[14px] [&::-webkit-details-marker]:hidden">
        <span className="flex min-w-0 flex-1 items-center gap-2">{summary}</span>
        <ArrowDownLeft variant="Linear" className="h-4 w-4 flex-none text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>
      <div className={cn("border-t border-line", bodyClassName)}>{children}</div>
    </details>
  )
}

// ---- Files -------------------------------------------------------------------

/**
 * The one file input. Hidden by default and opened by a button through its
 * ref, or by the DropZone or label around it (pass className="sr-only" so it
 * stays focusable). `onFiles(files[])` gets the picked files and clears the
 * input, so the same file can be picked again.
 */
export function FileInput({ ref, onFiles, onChange, className, ...props }) {
  return (
    <input
      ref={ref}
      type="file"
      {...props}
      className={className ?? "hidden"}
      onChange={(e) => {
        if (!onFiles) return onChange?.(e)
        const files = [...(e.target.files || [])]
        e.target.value = ""
        onFiles(files)
      }}
    />
  )
}

const DROP_SIZE = {
  // the import dialogs' big area
  lg: "flex-col items-center justify-center gap-3 rounded-2xl border-2 px-6 py-12 text-center",
  // a photo field's tile, or a smaller import area
  md: "min-h-[90px] flex-col items-center justify-center gap-2 rounded-xl border-2 p-4 text-center",
  // one line: an attachment, a screenshot to read
  row: "items-center gap-3 rounded-xl border p-3 text-left text-sm",
}

/**
 * Drop files here or click to choose. `title` may be a function of whether a
 * file is being dragged over. `inputRef` lets a button inside open the picker.
 */
// Does a dropped file match an accept list (".xlsx,image/*,application/pdf")?
export function fileMatches(file, accept) {
  if (!accept) return true
  const name = (file.name || "").toLowerCase()
  const type = (file.type || "").toLowerCase()
  return accept.split(",").map((a) => a.trim().toLowerCase()).filter(Boolean).some((a) =>
    a.startsWith(".") ? name.endsWith(a) : a.endsWith("/*") ? type.startsWith(a.slice(0, -1)) : type === a,
  )
}

export function DropZone({ id, onFiles, accept, multiple, disabled, icon: Icon, title, hint, size = "lg", inputRef, className, children, ...props }) {
  const [drag, setDrag] = useState(false)
  return (
    <label
      {...props}
      onDragOver={(e) => {
        e.preventDefault()
        if (!disabled) setDrag(true)
      }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => {
        e.preventDefault()
        setDrag(false)
        if (disabled) return
        const files = [...(e.dataTransfer.files || [])].filter((f) => fileMatches(f, accept))
        if (files.length) onFiles?.(multiple ? files : files.slice(0, 1))
      }}
      className={cn(
        "squircle relative flex w-full cursor-pointer overflow-hidden border-dashed transition-colors focus-within:border-primary",
        DROP_SIZE[size] || DROP_SIZE.lg,
        drag ? "border-primary bg-primary/[0.05]" : "border-line hover:border-primary/50 hover:bg-subtle",
        disabled && "pointer-events-none opacity-60",
        className,
      )}
    >
      {Icon && (
        <span className={cn("grid flex-none place-items-center bg-primary/10 text-primary-text", size === "lg" ? "h-14 w-14 rounded-2xl" : "h-10 w-10 rounded-lg")}>
          <Icon className={size === "lg" ? "h-7 w-7" : "h-5 w-5"} />
        </span>
      )}
      {(title || hint) && (
        <span className={cn("flex min-w-0 flex-col", size === "row" ? "flex-1" : "items-center gap-1")}>
          {title && <span className={cn("font-semibold text-foreground", size === "lg" ? "text-[16px]" : "text-[14px]")}>{typeof title === "function" ? title(drag) : title}</span>}
          {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
        </span>
      )}
      {children}
      <FileInput id={id} ref={inputRef} accept={accept} multiple={multiple} disabled={disabled} onFiles={onFiles} className="sr-only" />
    </label>
  )
}

// ---- Surfaces ------------------------------------------------------------------

/** One chat message's frame: blue for mine, a card for theirs; `tail` squares the corner of the last in a run. */
export function ChatBubble({ mine = false, tail = false, failed = false, className, children }) {
  return (
    <div
      className={cn(
        "relative max-w-[min(78%,560px)] rounded-2xl px-3 pb-1.5 pt-2 text-sm leading-relaxed",
        mine ? "bg-primary text-primary-foreground" : "border border-border bg-card text-foreground",
        tail && (mine ? "rounded-br-md" : "rounded-bl-md"),
        failed && "opacity-80 ring-2 ring-destructive/40",
        className,
      )}
    >
      {children}
    </div>
  )
}

/** The floating panel of a small menu that opens from a button (account menu, row menu). */
export function PopoverPanel({ className, children, ...props }) {
  return (
    <div {...props} className={cn("rounded-card border border-border bg-card p-2 shadow-overlay-lg animate-pop-in", className)}>
      {children}
    </div>
  )
}

/**
 * A full-screen layer that is a dialog: the kiosk, the send screen, the product
 * tour, the mobile menu. Focus moves in and is trapped; Escape calls onClose
 * (topmost overlay only), as Modal and Drawer do.
 */
export function Overlay({ open = true, onClose, label, modal = true, className, children }) {
  const dialogRef = useDialog(open && modal, onClose)
  useEscapeLayer(open && !modal, onClose)
  useBackClose(open, onClose)
  if (!open) return null
  return (
    <div ref={modal ? dialogRef : undefined} role="dialog" aria-modal={modal || undefined} aria-label={label} tabIndex={modal ? -1 : undefined} className={cn("fixed inset-0 outline-none", className)}>
      {children}
    </div>
  )
}

/**
 * Escape closes a non-modal layer (the lead preview) only when it is the
 * topmost overlay, without moving focus, so the page's own keys keep working.
 */
function useEscapeLayer(open, onEscape) {
  const escape = useRef(onEscape)
  useLayoutEffect(() => {
    escape.current = onEscape
  })
  useEffect(() => {
    if (!open) return undefined
    const token = {}
    overlayStack.push(token)
    const onKey = (e) => {
      if (e.key !== "Escape" || e.defaultPrevented || overlayStack[overlayStack.length - 1] !== token) return
      e.stopPropagation()
      escape.current?.()
    }
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("keydown", onKey)
      const at = overlayStack.indexOf(token)
      if (at >= 0) overlayStack.splice(at, 1)
    }
  }, [open])
}

// ---- Confirm, ask, tell: the console's only pop-ups ---------------------------
// Never window.confirm / prompt / alert: those block the page, cannot be styled
// and read differently in every browser. Each call returns a promise:
//   if (!(await askConfirm({ title, message, confirmLabel, tone: "danger" }))) return
//   const why = await askText({ title, message, label })   // null when cancelled
//   await showNotice({ title, message })
// A plain string is taken as the message. <ConfirmHost /> is mounted once in App.

const confirmHost = { push: null, seq: 0 }

function requestDialog(kind, opts) {
  const o = typeof opts === "string" ? { message: opts } : opts || {}
  return new Promise((resolve) => {
    // No host (a test rendering one component): treat as cancelled, never act.
    if (!confirmHost.push) return resolve(kind === "confirm" ? false : kind === "text" ? null : undefined)
    confirmHost.push({ id: ++confirmHost.seq, kind, ...o, resolve })
  })
}

export const askConfirm = (opts) => requestDialog("confirm", opts)
export const askText = (opts) => requestDialog("text", opts)
export const showNotice = (opts) => requestDialog("notice", opts)

export function ConfirmHost() {
  const [queue, setQueue] = useState([])
  useEffect(() => {
    confirmHost.push = (item) => setQueue((q) => [...q, item])
    return () => {
      confirmHost.push = null
    }
  }, [])
  const item = queue[0]
  if (!item) return null
  const done = (value) => {
    item.resolve(value)
    setQueue((q) => q.slice(1))
  }
  return <ConfirmDialog key={item.id} item={item} onDone={done} />
}

function ConfirmDialog({ item, onDone }) {
  const [text, setText] = useState(item.defaultValue || "")
  const cancelValue = item.kind === "confirm" ? false : item.kind === "text" ? null : undefined
  const ok = () => onDone(item.kind === "confirm" ? true : item.kind === "text" ? text : undefined)
  const danger = item.tone === "danger"
  const fallbackTitle = item.kind === "notice" ? "Please note" : item.kind === "text" ? "One more thing" : "Are you sure?"
  return (
    <Modal
      open
      layer="z-[400]"
      back={false}
      width="max-w-md"
      title={item.title || fallbackTitle}
      onClose={() => onDone(cancelValue)}
      footer={
        <>
          {item.kind !== "notice" && (
            <Button variant="outline" onClick={() => onDone(cancelValue)}>
              {item.cancelLabel || "Cancel"}
            </Button>
          )}
          <Button variant={danger ? "danger" : "primary"} onClick={ok} autoFocus={item.kind !== "text"}>
            {item.confirmLabel || (item.kind === "notice" ? "OK" : "Continue")}
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          ok()
        }}
      >
        {item.message && <p className="whitespace-pre-line text-[14px] leading-relaxed text-foreground">{item.message}</p>}
        {item.kind === "text" && (
          <Field label={item.label || "Your answer"} className={item.message ? "mt-4" : ""}>
            <Input autoFocus value={text} placeholder={item.placeholder} onChange={(e) => setText(e.target.value)} />
          </Field>
        )}
      </form>
    </Modal>
  )
}
