import React from "react"
import { AppState } from "react-native"

import { useMyId } from "@/features/chat/useChat"
import { startPresence, stopPresence } from "@/lib/presence"

/** Renders nothing: keeps this phone on the presence channel while the app is in front. */
export function PresenceTracker() {
  const meId = useMyId()
  React.useEffect(() => {
    if (!meId) return
    if (AppState.currentState === "active") startPresence(meId)
    const sub = AppState.addEventListener("change", (s) => {
      // "inactive" is iOS passing through the shade or app switcher: not a departure.
      if (s === "active") startPresence(meId)
      else if (s === "background") stopPresence()
    })
    return () => {
      sub.remove()
      stopPresence()
    }
  }, [meId])
  return null
}
