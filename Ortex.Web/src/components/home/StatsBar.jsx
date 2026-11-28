import { useEffect, useRef, useState } from "react"
import { motion, animate, useInView, useReducedMotion } from "framer-motion"
import { stats } from "../../constants/home"
import { EASE } from "../ui/Section"

/**
 * Four proof points under the hero, set as an editorial strip: a hairline per
 * column that fills in brand blue as it scrolls into view, a large light
 * numeral that counts up, a blue unit ("%", "-day") and a quiet label.
 *
 * The prerendered HTML and the first client render show the final numbers, so
 * crawlers, no-JS visitors and the hydration all see the real values. Only a
 * column that is still below the fold on arrival resets to 0 and counts up when
 * it is scrolled to; one already on screen just stays put. Reduced motion shows
 * the numbers as they are.
 */
function Stat({ stat, index }) {
  // "100%" -> 100 + "%", "4-day" -> 4 + "-day", "1,200+" -> 1200 + "+".
  const match = stat.value.match(/^(\d[\d,]*)(.*)$/)
  const target = match ? Number(match[1].replace(/,/g, "")) : null
  const suffix = match ? match[2] : ""

  const ref = useRef(null)
  const armed = useRef(false)
  const reduced = useReducedMotion()
  const inView = useInView(ref, { once: true, margin: "0px 0px -12% 0px" })
  const [shown, setShown] = useState(target)

  useEffect(() => {
    if (target === null || reduced || !ref.current) return
    if (ref.current.getBoundingClientRect().top > window.innerHeight) {
      armed.current = true
      setShown(0)
    }
  }, [target, reduced])

  useEffect(() => {
    if (!inView || !armed.current || target === null) return
    const controls = animate(0, target, {
      duration: 1.6,
      ease: EASE,
      delay: index * 0.08,
      onUpdate: (v) => setShown(Math.round(v)),
    })
    return () => controls.stop()
  }, [inView, target, index])

  return (
    <div ref={ref} className="relative border-t border-neutral-200 pt-7 pb-2 md:pt-9">
      {/* The hairline fills with brand blue as the column arrives. */}
      <motion.span
        aria-hidden="true"
        className="absolute -top-px left-0 h-[2px] w-full origin-left bg-primary"
        initial={{ scaleX: 0 }}
        whileInView={{ scaleX: 1 }}
        viewport={{ once: true, margin: "0px 0px -12% 0px" }}
        transition={{ duration: 1.1, ease: EASE, delay: index * 0.1 }}
      />
      <p className="sr-only">
        {stat.value} {stat.label}
      </p>
      <div
        aria-hidden="true"
        className="flex items-baseline text-[48px] md:text-[64px] font-light leading-none tracking-tight text-neutral-900 tabular-nums"
      >
        <span>{target === null ? stat.value : shown}</span>
        {suffix && <span className="text-primary capitalize">{suffix}</span>}
      </div>
      <p aria-hidden="true" className="mt-5 text-[13px] font-semibold uppercase tracking-[0.18em] text-neutral-500">
        {stat.label}
      </p>
    </div>
  )
}

export default function StatsBar() {
  return (
    <section className="bg-white pt-14 pb-0 md:pt-16">
      <div className="lp-wrap">
        <div className="grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-4 lg:gap-x-10">
          {stats.map((stat, i) => (
            <Stat key={stat.label} stat={stat} index={i} />
          ))}
        </div>
      </div>
    </section>
  )
}
