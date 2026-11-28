import { motion } from "framer-motion"
import { Link } from "react-router-dom"
import { fadeUp } from "./Section"

/**
 * The shared closing CTA used across marketing pages, matching the home
 * FinalCTA: dark primary band, equal-width pill buttons on the right, 80px
 * vertical padding. Heading and description each stay on one line from the xl
 * breakpoint up; the description runs the full width under the heading row.
 * Keeps every page's call-to-action identical.
 */
export default function PageCTA({ title, children, primary, secondary }) {
  return (
    <section className="section-y-cta bg-primary text-primary-foreground">
      <div className="lp-wrap">
        <motion.div {...fadeUp} className="flex flex-col gap-4">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6 lg:gap-10">
            <h2 className="text-[36px] md:text-[52px] xl:text-[clamp(30px,2.6vw,52px)] xl:whitespace-nowrap font-normal leading-[1.05] tracking-tight text-primary-foreground">
              {title}
            </h2>
            <div className="flex flex-col sm:flex-row gap-2 flex-none">
              <Link
                to={primary.to}
                className="w-full sm:w-[200px] px-6 py-3 bg-background text-foreground hover:bg-background/90 font-semibold rounded-full inline-flex items-center justify-center transition-all duration-200 active:scale-[0.98]"
              >
                {primary.label}
              </Link>
              {secondary && (
                <Link
                  to={secondary.to}
                  className="w-full sm:w-[200px] px-6 py-3 border-2 border-primary-foreground/40 text-primary-foreground hover:bg-primary-foreground/10 font-semibold rounded-full inline-flex items-center justify-center transition-all duration-200 active:scale-[0.98]"
                >
                  {secondary.label}
                </Link>
              )}
            </div>
          </div>
          {children && (
            <p className="text-[16px] font-normal text-primary-foreground/90 xl:whitespace-nowrap">{children}</p>
          )}
        </motion.div>
      </div>
    </section>
  )
}
