import { useSyncExternalStore } from "react"

// The phone layout starts below Tailwind's `sm` (640px), the same line the
// phone cards and `max-sm:` classes use.
const QUERY = "(max-width: 639px)"
const media = () => (typeof window === "undefined" ? null : window.matchMedia?.(QUERY))

export const isPhone = () => Boolean(media()?.matches)

const subscribe = (fn) => {
  const m = media()
  m?.addEventListener("change", fn)
  return () => m?.removeEventListener("change", fn)
}

/** True on a phone-width window, and live when it is turned or resized. */
export default function useIsPhone() {
  return useSyncExternalStore(subscribe, isPhone, () => false)
}
