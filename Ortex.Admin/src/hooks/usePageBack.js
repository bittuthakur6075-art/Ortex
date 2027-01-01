import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react"

// A record page's own way back (it may ask about unsaved changes first), shown
// by the phone header in place of the round button inside the page.
let stack = []
const listeners = new Set()
const emit = () => listeners.forEach((fn) => fn())
const subscribe = (fn) => {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

/** Registers `run` as the page's Back while `on`. */
export function useRegisterPageBack(on, run) {
  const latest = useRef(run)
  useLayoutEffect(() => {
    latest.current = run
  })
  useLayoutEffect(() => {
    if (!on) return undefined
    const entry = { run: () => latest.current?.() }
    stack = [...stack, entry]
    emit()
    return () => {
      stack = stack.filter((e) => e !== entry)
      emit()
    }
  }, [on])
}

/** The page's Back, or null on a page that has none. */
export const usePageBack = () => useSyncExternalStore(subscribe, () => stack.at(-1) || null, () => null)

/** Keeps the chosen tab or filter of a sideways-scrolling row in view. */
export function useActiveInView(value) {
  const ref = useRef(null)
  useEffect(() => {
    const row = ref.current
    const on = row?.querySelector('[aria-selected="true"], [aria-pressed="true"], [aria-current="step"]')
    if (!on) return undefined
    const centre = () => {
      if (row.scrollWidth <= row.clientWidth) return
      const r = row.getBoundingClientRect()
      const a = on.getBoundingClientRect()
      row.scrollLeft += a.left - r.left - (r.width - a.width) / 2
    }
    centre()
    // Counts arrive after the first draw and push the chosen tab out of view.
    const watch = new ResizeObserver(centre)
    for (const el of row.children) watch.observe(el)
    return () => watch.disconnect()
  }, [value])
  return ref
}
