import { useId } from "react"

// Orty's mark, ported from the phone app (Ortex.Mobile/src/ui/OrtyDisc.tsx): a
// full disc with a blue to violet sweep, a paler band round a small hole, and a
// soft light so the edge does not look printed. The colours turn once every 8
// seconds and the band breathes a little (keyframes `orty-spin` and
// `orty-breathe` in index.css, held still under reduced motion). Flat, nothing
// is drawn outside the circle. The hole is cut out (a mask), so whatever the disc
// sits on shows through, in any state of the button.
const SWEEP = ["#2F6BFF", "#4F6DFF", "#7A5CF6", "#A65CF0"]

export default function OrtyDisc({ size = 28, className }) {
  const id = useId().replace(/:/g, "")
  return (
    <span className={className} style={{ position: "relative", display: "inline-block", width: size, height: size, flex: "none" }} aria-hidden="true">
      {/* The ring: the gradient turns, so the light runs round it. */}
      <svg className="orty-spin" width={size} height={size} viewBox="0 0 100 100" style={{ position: "absolute", inset: 0 }}>
        <defs>
          <linearGradient id={`${id}-sweep`} x1="0" y1="0" x2="1" y2="1">
            {SWEEP.map((c, i) => (
              <stop key={c} offset={i / (SWEEP.length - 1)} stopColor={c} />
            ))}
          </linearGradient>
          <radialGradient id={`${id}-soft`} cx="0.32" cy="0.28" r="0.75">
            <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.38" />
            <stop offset="0.55" stopColor="#FFFFFF" stopOpacity="0.06" />
            <stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
          </radialGradient>
          <mask id={`${id}-cut`}>
            <circle cx="50" cy="50" r="50" fill="#fff" />
            <circle cx="50" cy="50" r="17" fill="#000" />
          </mask>
        </defs>
        <g mask={`url(#${id}-cut)`}>
          <circle cx="50" cy="50" r="50" fill={`url(#${id}-sweep)`} />
          <circle cx="50" cy="50" r="50" fill={`url(#${id}-soft)`} />
        </g>
      </svg>
      {/* The band round the hole, breathing slightly. */}
      <svg className="orty-breathe" width={size} height={size} viewBox="0 0 100 100" style={{ position: "absolute", inset: 0 }}>
        <defs>
          <linearGradient id={`${id}-band`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.55" />
            <stop offset="1" stopColor="#FFFFFF" stopOpacity="0.25" />
          </linearGradient>
        </defs>
        <circle cx="50" cy="50" r="30" fill="none" stroke={`url(#${id}-band)`} strokeWidth="5" />
      </svg>
    </span>
  )
}
