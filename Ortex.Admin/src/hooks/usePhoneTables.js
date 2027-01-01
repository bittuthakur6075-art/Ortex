import { useEffect } from "react"
import useIsPhone from "./useIsPhone"

// A table inside `.phone-cards` is drawn as cards on a phone (index.css): each
// cell then needs its column's name, which is copied here from the head.
function label(root) {
  for (const table of root.querySelectorAll(".phone-cards table")) {
    const heads = [...table.querySelectorAll("thead tr:last-child th")].map((th) => th.querySelector(".sr-only") ? "" : th.textContent.trim())
    for (const row of table.querySelectorAll("tbody tr")) {
      let col = 0
      for (const cell of row.cells) {
        const text = cell.colSpan > 1 ? "" : heads[col] || ""
        if (cell.dataset.label !== text) cell.dataset.label = text
        // A chevron on its own says nothing on a card that is itself the button.
        cell.toggleAttribute("data-blank", col > 0 && !text && !cell.textContent.trim() && !cell.querySelector("button, a, input, img"))
        col += cell.colSpan
      }
    }
  }
}

export default function usePhoneTables(ref) {
  const phone = useIsPhone()
  useEffect(() => {
    const root = ref.current
    if (!phone || !root) return undefined
    label(root)
    let frame = 0
    const seen = new MutationObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => label(root))
    })
    seen.observe(root, { childList: true, subtree: true })
    return () => {
      cancelAnimationFrame(frame)
      seen.disconnect()
    }
  })
}
