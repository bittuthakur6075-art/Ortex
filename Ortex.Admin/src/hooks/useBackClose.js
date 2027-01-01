import { useEffect, useLayoutEffect, useRef } from "react"
import { isPhone } from "./useIsPhone"

// On a phone, Back closes what is open on top (a sheet, a drawer, a menu)
// before it leaves the page. An open layer adds one history entry with the
// page's own router state (same idx and key) plus `overlay`, so neither the
// router nor useLeaveGuard sees a move when it goes again.
//
// The listener is added when this file loads, before useLeaveGuard's (which
// imports it through Ui.jsx) and the router's.

const layers = []
let seq = 0
let skip = 0
let leaving = false

const stateOf = () => window.history.state
const arm = (layer) => {
  const now = stateOf()
  const stale = now?.overlay && !layers.some((l) => l !== layer && l.id === now.overlay)
  const next = { ...now, overlay: layer.id, overlayDepth: (now?.overlayDepth || 0) + (stale ? 0 : 1) }
  // An entry left by a layer that has just closed is taken over, not stacked on.
  window.history[stale ? "replaceState" : "pushState"](next, "")
}
const isStale = () => Boolean(stateOf()?.overlay) && !layers.some((l) => l.id === stateOf().overlay)
const drop = () => {
  skip += 1
  window.history.back()
}

function onPop(e) {
  if (skip) {
    skip -= 1
    e.stopImmediatePropagation()
    if (isStale()) drop()
    return
  }
  if (leaving) {
    leaving = false
    return
  }
  const top = layers.at(-1)
  if (top) {
    e.stopImmediatePropagation()
    // Put the entry back first: a form with unsaved work may refuse to close.
    arm(top)
    top.close()
    return
  }
  // Landed on the entry of a menu that led somewhere else: step over it, once
  // useLeaveGuard has had its chance to undo the move.
  if (isStale()) setTimeout(() => !layers.length && !skip && isStale() && drop(), 150)
}
if (typeof window !== "undefined") window.addEventListener("popstate", onPop, true)

/** Back (phone only) calls `onClose` while `open`. */
export default function useBackClose(open, onClose) {
  const close = useRef(onClose)
  useLayoutEffect(() => {
    close.current = onClose
  })
  useEffect(() => {
    if (!open || !isPhone()) return undefined
    const layer = { id: `${Date.now()}-${++seq}`, close: () => close.current?.() }
    layers.push(layer)
    arm(layer)
    return () => {
      layers.splice(layers.indexOf(layer), 1)
      // After the click that closed it has run: if that went to another page,
      // or opened the next layer, the entry is no longer on top.
      setTimeout(() => !leaving && !skip && stateOf()?.overlay === layer.id && drop(), 0)
    }
  }, [open])
}

/** How far Back is from here to the page before, over any open layer's entry. */
export function stepsBack() {
  const depth = stateOf()?.overlayDepth || 0
  if (depth) leaving = true
  return -1 - depth
}
