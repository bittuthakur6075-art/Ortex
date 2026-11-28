import { useEffect, useRef, useState } from "react"
import { motion } from "framer-motion"
import AnuAvatar from "./AnuAvatar"
import { ASSISTANT_NAME, MORPH_SPRING } from "./shared"

// Bottom-right "Talk to Expert" pill shown once the first (auto-opened) call has
// been closed. Anu's face sits in a ring that breathes, so it reads as a live
// person rather than a plain button; a single soft ring pings once when it first appears. Shares
// `layoutId="anu-morph"` with the call panel, so it expands into it and back.
// It rises above a page's sticky bar while one is showing: an element marked
// data-anu-avoid="on" (the product page's quote bar), which it covered on phones.
// Is the page behind the pill dark? Looks at what sits under its centre, the way
// the header does: an explicit data-header-tone, else the first ancestor with a
// real background colour. A photo with no such ancestor counts as light.
function useBehindDark(ref) {
  const [dark, setDark] = useState(false)
  useEffect(() => {
    const probe = () => {
      const pill = ref.current
      if (!pill) return
      const box = pill.getBoundingClientRect()
      const hits = document.elementsFromPoint(box.left + box.width / 2, box.top + box.height / 2)
      for (const el of hits) {
        if (pill.contains(el)) continue
        for (let n = el; n && n !== document.documentElement; n = n.parentElement) {
          const tone = n.dataset?.headerTone
          if (tone) return setDark(tone === "dark")
          const m = getComputedStyle(n).backgroundColor.match(/rgba?\(([^)]+)\)/)
          if (!m) continue
          const [r, g, b, a = 1] = m[1].split(/[\s,/]+/).filter(Boolean).map(Number)
          if (a > 0.5) return setDark((0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 < 0.45)
        }
      }
      setDark(false)
    }
    let frame = 0
    const schedule = () => {
      if (frame) return
      frame = requestAnimationFrame(() => { frame = 0; probe() })
    }
    probe()
    window.addEventListener("scroll", schedule, { passive: true })
    window.addEventListener("resize", schedule)
    // Pages animate in and sections load late: look again now and then.
    const timer = window.setInterval(probe, 1000)
    return () => {
      window.removeEventListener("scroll", schedule)
      window.removeEventListener("resize", schedule)
      window.clearInterval(timer)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [ref])
  return dark
}

export default function Launcher({ onOpen }) {
  const pillRef = useRef(null)
  const behindDark = useBehindDark(pillRef)
  return (
    <motion.button
      ref={pillRef}
      layoutId="anu-morph"
      data-anu-primary
      onClick={onOpen}
      aria-label={`Talk to Expert: start a voice call with ${ASSISTANT_NAME}, our AI assistant`}
      transition={MORPH_SPRING}
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.97 }}
      className={`group fixed left-1/2 -translate-x-1/2 bottom-[calc(1rem+env(safe-area-inset-bottom))] md:bottom-[50px] [:root:has([data-anu-avoid=on])_&]:bottom-[calc(6rem+env(safe-area-inset-bottom))] md:[:root:has([data-anu-avoid=on])_&]:bottom-[calc(50px+5.5rem)] transition-[bottom] duration-300 z-[80] inline-flex items-center gap-2 sm:gap-3 p-1.5 pl-2 backdrop-blur-xl backdrop-saturate-150 transition-colors duration-300 shadow-[0_8px_30px_-12px_rgba(0,0,0,0.35)] ${
        behindDark
          ? "bg-white/80 supports-[not(backdrop-filter:blur(1px))]:bg-white text-black"
          : "bg-black/75 supports-[not(backdrop-filter:blur(1px))]:bg-black text-white"
      }`}
      style={{ borderRadius: 9999 }}
    >
      <motion.span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-full ring-2 ring-primary/70"
        initial={{ opacity: 0.8, scale: 1 }}
        animate={{ opacity: 0, scale: 1.35 }}
        transition={{ duration: 1.6, ease: "easeOut", delay: 0.5, repeat: 2, repeatDelay: 2.5 }}
      />
      <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay: 0.1 } }} className="flex items-center gap-2 sm:gap-3">
        <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${behindDark ? "bg-primary/10" : "bg-white/15"} transition-transform duration-300 group-hover:scale-110`}>
          <AnuAvatar mood="idle" size={40} />
        </span>
        {/* A quiet line, then the action: hidden on the narrowest phones so the pill stays small. */}
        <span className="hidden min-[400px]:block whitespace-nowrap text-[15px] font-semibold">Need a quote?</span>
        <span className="inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-primary px-5 py-3 text-[15px] font-semibold text-white transition-colors duration-200 group-hover:bg-[#4764e4]">
          Talk to Expert
          <svg className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M14.4301 5.92993L20.5001 11.9999L14.4301 18.0699" />
            <path d="M3.5 12H20.33" />
          </svg>
        </span>
      </motion.span>
    </motion.button>
  )
}
