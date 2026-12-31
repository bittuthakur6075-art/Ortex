import "./hooks/useLeaveGuard" // first: its Back listener must run before the router's
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import "./index.css"
import App from "./App.jsx"
import { reloadForNewBuild } from "./lib/lazyWithRetry"

// Vite reports a chunk it could not preload (usually a stale build after a
// deploy). Reload once to pick up the current build; the guard in
// reloadForNewBuild() stops a loop.
window.addEventListener("vite:preloadError", (event) => {
  if (reloadForNewBuild()) event.preventDefault()
})

// Focus rings are for the keyboard only. A mouse or touch press marks the page
// (data-pointer on <html>) and index.css hides the ring while it is set, even when
// a script moves focus afterwards (a menu opening, a drawer closing and handing
// focus back to its button). Only keys that NAVIGATE clear the mark: Tab and the
// arrows. Escape, Enter and Space do not, so closing a drawer with Escape after
// opening it with the mouse leaves no ring behind.
const root = document.documentElement
const NAVIGATE = new Set(["Tab", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown"])
window.addEventListener("pointerdown", () => root.setAttribute("data-pointer", ""), true)
window.addEventListener("keydown", (e) => NAVIGATE.has(e.key) && root.removeAttribute("data-pointer"), true)

// Scrollbars show only while their box scrolls: the box carries data-scrolling for
// a moment after each scroll event (index.css draws the thumb only then).
const hideTimers = new WeakMap()
window.addEventListener(
  "scroll",
  (e) => {
    const el = e.target === document ? document.documentElement : e.target
    if (!(el instanceof Element)) return
    el.setAttribute("data-scrolling", "")
    clearTimeout(hideTimers.get(el))
    hideTimers.set(el, setTimeout(() => el.removeAttribute("data-scrolling"), 900))
  },
  true,
)

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
