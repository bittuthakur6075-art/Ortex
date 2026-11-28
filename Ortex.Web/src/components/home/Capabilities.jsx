import { useEffect, useRef, useState } from "react"
import RollButton from "../ui/RollButton"
import { motion, useMotionValueEvent, useReducedMotion, useScroll } from "framer-motion"
import { capabilities } from "../../constants/home"
import { QUOTE_PATH } from "../../constants/site"
import { EASE } from "../ui/Section"

/**
 * "How we build", in the pattern of capnix.ai's "How it works": a black band
 * with the heading on the left and a short supporting line on the right, then
 * numbered steps beside one photo. On wide screens the band pins to the
 * viewport and scrolling walks through the steps: the active step lights up,
 * the others dim, and the photo crossfades to match. Below `lg`, or with
 * reduced motion, it is a plain list (every step fully lit, each with its own
 * photo on phones), so nothing is hijacked. All text is in the page either way.
 */

// One production/process photo per capability, ordered to match `capabilities`:
// in-house manufacturing, unlimited customization, factory-direct pricing,
// prepress proofing.
const rowImages = [
  "/img/build-manufacturing.avif",
  "/img/build-customization.avif",
  "/img/build-pricing.avif",
  "/img/build-proofing.avif",
]

const COUNT = capabilities.length

export default function Capabilities() {
  const sectionRef = useRef(null)
  const reduced = useReducedMotion()
  const [wide, setWide] = useState(false)
  const [active, setActive] = useState(0)
  const pinned = wide && !reduced

  // lg and up only. `wide` starts false so the prerendered HTML and the first
  // client render agree.
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)")
    const sync = () => setWide(mq.matches)
    sync()
    mq.addEventListener("change", sync)
    return () => mq.removeEventListener("change", sync)
  }, [])

  const { scrollYProgress } = useScroll({ target: sectionRef, offset: ["start start", "end end"] })
  useMotionValueEvent(scrollYProgress, "change", (v) => {
    if (!pinned) return
    setActive(Math.min(COUNT - 1, Math.max(0, Math.floor(v * COUNT))))
  })

  // Lit state: the active step while pinned, every step otherwise.
  const lit = (i) => !pinned || i === active

  return (
    <section
      ref={sectionRef}
      className="relative bg-white text-neutral-900"
      style={pinned ? { height: `${100 + (COUNT - 1) * 55}vh` } : undefined}
    >
      <div className={pinned ? "sticky top-0 h-screen flex flex-col justify-center overflow-hidden pt-[96px] pb-24" : "section-y"}>
        <div className="lp-wrap">
          <motion.div
            initial={{ opacity: 0, y: 28, filter: "blur(8px)" }}
            whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            viewport={{ once: true }}
            transition={{ duration: 0.7, ease: EASE }}
            className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between lg:gap-16"
          >
            <div>
              <span className="block text-[14px] font-semibold uppercase tracking-[0.22em] text-primary mb-3">
                How we build
              </span>
              <h2 className="text-[40px] md:text-[56px] font-normal leading-[1.05] tracking-tight text-neutral-900">
                Precision, built at scale
              </h2>
            </div>
            <p className="max-w-[28rem] text-[16px] md:text-[17px] leading-relaxed text-neutral-600">
              From first proof to final carton, your whole order stays on our own floor. One team owns the cut,
              the print, and the pack, so the finish matches exactly what you approved.
            </p>
          </motion.div>

          <div className="mt-10 lg:mt-8 grid grid-cols-1 lg:grid-cols-[1.1fr_1fr] gap-x-20 gap-y-12 items-center">
            {/* Steps */}
            <div>
              <ol className={`flex flex-col list-none ${pinned ? "gap-6" : "gap-10"}`}>
                {capabilities.map((item, i) => (
                  <li
                    key={item.title}
                    className="grid grid-cols-[3rem_1fr] sm:grid-cols-[4rem_1fr] gap-x-4"
                    onMouseEnter={!pinned ? () => setActive(i) : undefined}
                  >
                    <span
                      className={`text-[32px] sm:text-[40px] font-normal leading-none tabular-nums transition-colors duration-500 ${
                        lit(i) ? "text-primary" : "text-neutral-300"
                      }`}
                    >
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <div>
                      <h3
                        className={`text-[22px] md:text-[24px] font-medium leading-tight transition-colors duration-500 ${
                          lit(i) ? "text-neutral-900" : "text-neutral-400"
                        }`}
                      >
                        {item.title}
                      </h3>
                      {/* While pinned, only the active step shows its text, so
                          the whole band fits in one screen. */}
                      <div
                        className={
                          pinned
                            ? `grid transition-[grid-template-rows,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                                lit(i) ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
                              }`
                            : undefined
                        }
                      >
                        <p className="overflow-hidden pt-3 max-w-xl text-[15px] md:text-[16px] leading-relaxed text-neutral-600">
                          {item.description}
                        </p>
                      </div>
                      {/* Phones and tablets: each step carries its own photo. */}
                      <img
                        src={rowImages[i]}
                        alt=""
                        loading="lazy"
                        className="mt-6 aspect-[4/3] w-full object-cover lg:hidden"
                      />
                    </div>
                  </li>
                ))}
              </ol>

              <RollButton
                arrow
                to={QUOTE_PATH}
                className="mt-8 rounded-full border border-neutral-900/30 px-7 py-3.5 text-[16px] font-semibold text-neutral-900 transition-colors duration-300 hover:bg-neutral-900 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900"
              >
                Start your quote
              </RollButton>
            </div>

            {/* Desktop: one photo that crossfades to the active step. */}
            <div className="relative hidden lg:block h-[min(56vh,500px)] w-full justify-self-end overflow-hidden bg-neutral-100">
              {rowImages.map((src, i) => (
                <img
                  key={src}
                  src={src}
                  alt={capabilities[i].title}
                  loading="lazy"
                  className={`absolute inset-0 h-full w-full object-cover transition-[opacity,transform] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    i === active ? "opacity-100 scale-100" : "opacity-0 scale-[1.04]"
                  }`}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
