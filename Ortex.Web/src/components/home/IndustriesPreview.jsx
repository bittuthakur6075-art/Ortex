import { useEffect, useRef, useState } from "react"
import { motion, useScroll, useTransform, useReducedMotion } from "framer-motion"
import { featuredIndustries } from "../../constants/home"

/**
 * "Built for your industry": a deep-blue band whose cards slide sideways as the
 * page scrolls down (a pinned, scroll-driven horizontal track, the pattern the
 * capnix.ai reference uses for its sectors). On wide screens the band sticks to
 * the viewport while the track travels; below `lg`, or when the visitor asks
 * for reduced motion, it is an ordinary swipeable row, so nothing is hijacked.
 *
 * `pinned` starts false, so the prerendered HTML and the first client render
 * agree. Every industry name is real text in the page either way.
 */
export default function IndustriesPreview() {
  const sectionRef = useRef(null)
  const trackRef = useRef(null)
  const reduced = useReducedMotion()
  const [wide, setWide] = useState(false)
  const [shift, setShift] = useState(0)
  const pinned = wide && !reduced && shift > 0

  // lg and up only.
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)")
    const sync = () => setWide(mq.matches)
    sync()
    mq.addEventListener("change", sync)
    return () => mq.removeEventListener("change", sync)
  }, [])

  // How far the track must travel: its width minus the viewport.
  useEffect(() => {
    const track = trackRef.current
    if (!track) return
    const measure = () => setShift(Math.max(0, track.scrollWidth - window.innerWidth))
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(track)
    window.addEventListener("resize", measure)
    return () => {
      ro.disconnect()
      window.removeEventListener("resize", measure)
    }
  }, [])

  const { scrollYProgress } = useScroll({ target: sectionRef, offset: ["start start", "end end"] })
  const x = useTransform(scrollYProgress, [0, 1], [0, -shift])

  return (
    <section
      ref={sectionRef}
      className="bg-[#010101] text-white"
      style={pinned ? { height: `calc(100vh + ${shift}px)` } : undefined}
    >
      <div className={pinned ? "sticky top-0 h-screen flex flex-col justify-center overflow-hidden" : "section-y-cta"}>
        <div className="lp-wrap flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <span className="block text-[14px] font-semibold tracking-[0.22em] uppercase text-white/70 mb-3">
              Industries we serve
            </span>
            <h2 className="text-[36px] md:text-[52px] font-normal leading-[1.05] tracking-tight text-white max-w-2xl">
              Built for your industry
            </h2>
          </div>
          <p className="text-[15px] md:text-[16px] leading-relaxed text-white/90 max-w-xs lg:text-right">
            Every sector buys differently. We build to the standards yours works to.
          </p>
        </div>

        <div
          className={`mt-10 ${pinned ? "" : "overflow-x-auto snap-x snap-mandatory pb-4 [scrollbar-width:none]"}`}
        >
          <motion.ul
            ref={trackRef}
            style={pinned ? { x } : undefined}
            className="flex w-max gap-3 px-5 sm:px-8 lg:px-[max(2rem,calc((100vw-1280px)/2))] list-none will-change-transform"
          >
            {featuredIndustries.map((item) => {
              const Icon = item.icon
              return (
                <li
                  key={item.title}
                  className="snap-start shrink-0 w-[280px] sm:w-[320px] lg:w-[360px] h-[400px] lg:h-[467px] rounded-none bg-white/5 p-6 lg:p-7 flex flex-col transition-colors duration-300 hover:bg-white/[0.09]"
                >
                  <Icon
                    size={78}
                    color="currentColor"
                    variant="Linear"
                    className="text-white [&_path]:[stroke-width:2px] [&_path]:[stroke-linecap:round] [&_path]:[stroke-linejoin:round] [&_path]:[vector-effect:non-scaling-stroke]"
                    aria-hidden="true"
                  />
                  <h3 className="mt-8 text-[24px] font-medium leading-tight text-white">{item.title}</h3>
                  <p className="mt-auto text-[14px] leading-relaxed text-[#b8b8b8]">{item.description}</p>
                </li>
              )
            })}
          </motion.ul>
        </div>
      </div>
    </section>
  )
}
