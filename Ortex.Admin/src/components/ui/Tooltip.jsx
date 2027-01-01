import { useEffect, useId, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { cn } from "../../lib/cn"

/** A hover and focus tooltip drawn in a portal, so a table's scroll area never clips it.
 *  `content` is any node; it sits above the trigger, or below when there is no room. */
export default function Tooltip({ content, children, className }) {
  const ref = useRef(null)
  const id = useId()
  const [pos, setPos] = useState(null)

  const show = () => {
    const r = ref.current?.getBoundingClientRect()
    if (!r) return
    const below = r.top < 190
    setPos({ x: r.left + r.width / 2, y: below ? r.bottom + 8 : r.top - 8, below })
  }
  const hide = () => setPos(null)

  return (
    <span ref={ref} className={cn("inline-flex", className)} onMouseEnter={show} onMouseLeave={hide} onFocus={show} onBlur={hide} aria-describedby={pos ? id : undefined}>
      {children}
      {pos &&
        createPortal(
          <div
            id={id}
            role="tooltip"
            style={{ left: pos.x, top: pos.y, transform: `translate(-50%, ${pos.below ? "0" : "-100%"})` }}
            className="pointer-events-none fixed z-[100] w-max max-w-[260px] rounded-xl bg-card p-3 text-[14px] leading-5 text-foreground shadow-menu animate-fade-in"
          >
            {content}
          </div>,
          document.body,
        )}
    </span>
  )
}

/** One tooltip for every element that carries a `title`, mounted once in the layout.
 *  The native title (slow, unstyled, no keyboard) is lifted off while the tip shows and put back after,
 *  so every icon button, chip and truncated name across the console gets the same tooltip. */
export function GlobalTooltips() {
  const [tip, setTip] = useState(null)
  const held = useRef(null)

  useEffect(() => {
    const restore = () => {
      if (held.current) {
        if (!held.current.viaLabel) held.current.el.setAttribute("title", held.current.text)
        held.current = null
      }
      setTip(null)
    }
    const open = (e) => {
      // A tap is not a hover: on a phone the label would stay up after it.
      if (window.matchMedia?.("(hover: none)").matches) return
      const t = e.target instanceof Element ? e.target : null
      // A title, else the label of an icon-only button or link (no visible text of its own).
      let el = t?.closest("[title]") || null
      let viaLabel = false
      if (!el) {
        const c = t?.closest("button[aria-label], a[aria-label]")
        if (c && !c.textContent.trim() && !c.closest("[role=tooltip]")) { el = c; viaLabel = true }
      }
      if (!el || held.current?.el === el) return
      const text = viaLabel ? el.getAttribute("aria-label") : el.getAttribute("title")
      if (!text || !text.trim()) return
      restore()
      if (!viaLabel) el.removeAttribute("title")
      held.current = { el, text, viaLabel }
      const r = el.getBoundingClientRect()
      const below = r.top < 56
      setTip({ text, x: r.left + r.width / 2, y: below ? r.bottom + 8 : r.top - 8, below })
    }
    const close = (e) => {
      if (held.current && (!(e.relatedTarget instanceof Node) || !held.current.el.contains(e.relatedTarget))) restore()
    }
    document.addEventListener("mouseover", open)
    document.addEventListener("focusin", open)
    document.addEventListener("mouseout", close)
    document.addEventListener("focusout", close)
    document.addEventListener("scroll", restore, true)
    document.addEventListener("pointerdown", restore, true)
    return () => {
      restore()
      document.removeEventListener("mouseover", open)
      document.removeEventListener("focusin", open)
      document.removeEventListener("mouseout", close)
      document.removeEventListener("focusout", close)
      document.removeEventListener("scroll", restore, true)
      document.removeEventListener("pointerdown", restore, true)
    }
  }, [])

  if (!tip) return null
  return createPortal(
    <div
      role="tooltip"
      style={{ left: Math.min(Math.max(tip.x, 120), window.innerWidth - 120), top: tip.y, transform: `translate(-50%, ${tip.below ? "0" : "-100%"})` }}
      className="pointer-events-none fixed z-[100] w-max max-w-[240px] rounded-lg bg-foreground px-2.5 py-1.5 text-[12px] font-medium leading-4 text-background animate-fade-in"
    >
      {tip.text}
    </div>,
    document.body,
  )
}
