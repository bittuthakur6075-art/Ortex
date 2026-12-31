import { useEffect, useRef } from "react"
import { askConfirm } from "../components/ui/Ui"

// While `when` is true, leaving the page asks first: closing or reloading the
// tab (beforeunload) and clicking any in-app link, the sidebar included. The
// console runs on a plain BrowserRouter, which has no navigation blocker, so
// link clicks are caught in the capture phase before the router sees them.
// Browser Back and Forward are caught too: the step is undone, then asked about.

// Set just before the console itself steps back after a save or a discard.
let passNext = false
export const allowNextLeave = () => {
  passNext = true
}

const guards = new Set()
const ask = (message) => askConfirm({ title: "Leave without saving?", message, confirmLabel: "Leave", tone: "danger" })

/** For code that navigates by itself (search, the New menu): false when the person chose to stay. */
export async function mayLeave() {
  const g = [...guards].find((x) => x.active.current)
  if (!g) return true
  if (!(await ask(g.message))) return false
  g.active.current = false
  return true
}

// Back and Forward. One listener for the whole console, added when this file loads
// (main.jsx imports it first), because the router's own listener must come after it:
// once the router has drawn the other page the form is gone.
let undoing = false
export function onPop(e) {
  if (undoing) {
    undoing = false
    e.stopImmediatePropagation()
    return
  }
  const pass = passNext
  passNext = false
  const g = [...guards].find((x) => x.active.current)
  const step = g ? (e.state?.idx ?? 0) - g.at : 0
  if (pass || !step) return
  e.stopImmediatePropagation()
  undoing = true
  window.history.go(-step)
  void ask(g.message).then((ok) => {
    if (!ok) return
    g.active.current = false
    window.history.go(step)
  })
}
if (typeof window !== "undefined") window.addEventListener("popstate", onPop, true)

export default function useLeaveGuard(when, message = "Leave without saving? Your changes will be lost.") {
  const active = useRef(when)
  active.current = when
  const guard = useRef(null)

  // Where in the tab's history the form is, so a step away can be undone.
  useEffect(() => {
    if (guard.current && !undoing) guard.current.at = window.history.state?.idx ?? 0
  })

  useEffect(() => {
    const g = { active, message, at: window.history.state?.idx ?? 0 }
    guard.current = g
    guards.add(g)
    const onUnload = (e) => {
      if (!active.current) return
      e.preventDefault()
      e.returnValue = ""
    }
    const onClick = (e) => {
      if (!active.current || e.defaultPrevented || e.button !== 0) return
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return // a new tab leaves nothing behind
      const link = e.target instanceof Element ? e.target.closest("a[href]") : null
      if (!link || link.target === "_blank" || link.hasAttribute("download")) return
      const url = new URL(link.href, window.location.href)
      if (url.origin !== window.location.origin) return
      if (url.pathname === window.location.pathname && url.search === window.location.search) return
      // Hold the click and ask in the console's own dialog; on Leave, click the
      // same link again with the guard off, so the router's Link keeps its
      // state and replace.
      e.preventDefault()
      e.stopPropagation()
      void ask(message).then((ok) => {
        if (!ok) return
        active.current = false
        link.click()
      })
    }
    window.addEventListener("beforeunload", onUnload)
    document.addEventListener("click", onClick, true)
    return () => {
      guards.delete(g)
      window.removeEventListener("beforeunload", onUnload)
      document.removeEventListener("click", onClick, true)
    }
  }, [message])
}
