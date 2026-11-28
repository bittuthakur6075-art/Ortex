import { motion } from "framer-motion"
import { fadeUp, EASE } from "../ui/Section"
import RollButton from "../ui/RollButton"

export default function FinalCTA() {
  return (
    <section className="section-y-cta bg-primary text-primary-foreground">
      <div className="lp-wrap">
        <motion.div
          {...fadeUp}
          transition={{ duration: 0.7, ease: EASE }}
          className="flex flex-col gap-4"
        >
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6 lg:gap-10">
            <h2 className="text-[36px] md:text-[52px] xl:text-[clamp(30px,2.6vw,52px)] xl:whitespace-nowrap font-normal leading-[1.05] tracking-tight text-primary-foreground">
              Your brand. Our floor. One order away.
            </h2>
            <div className="flex flex-col sm:flex-row gap-2 flex-none">
              <RollButton
                arrow
                to="/quote"
                className="w-full sm:w-[210px] px-6 py-3 bg-background text-foreground hover:bg-background/90 font-semibold rounded-full transition-colors duration-200 active:scale-[0.98]"
              >
                Get a Quote
              </RollButton>
              <RollButton
                arrow
                to="/contact"
                className="w-full sm:w-[210px] px-6 py-3 border-2 border-primary-foreground/40 text-primary-foreground hover:bg-primary-foreground/10 font-semibold rounded-full transition-colors duration-200 active:scale-[0.98]"
              >
                Contact Us
              </RollButton>
            </div>
          </div>
          <p className="text-[16px] font-normal text-primary-foreground/90 xl:whitespace-nowrap">
            Get a volume-tiered quote with a clear GST breakdown in minutes. Factory-direct pricing, no
            middleman markup.
          </p>
        </motion.div>
      </div>
    </section>
  )
}
