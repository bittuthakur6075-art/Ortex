/**
 * Who is online right now, over the SAME Supabase Realtime presence channel the
 * console joins ("ortex-chat-presence", keyed by user id), so a phone and a
 * browser see each other. An entry carries only a user id, never anything
 * private. The phone is "online" while the app is in front and drops off when it
 * goes to the background, as WhatsApp does.
 *
 * Presence has no history, so "last seen" is what THIS phone saw: the moment it
 * watched someone leave, or last saw them online, kept across restarts. It is a
 * good answer for people you work with daily; for someone not seen since this
 * phone was installed it says nothing rather than guess.
 */

import AsyncStorage from "@react-native-async-storage/async-storage"
import type { RealtimeChannel } from "@supabase/supabase-js"
import React from "react"

import { hasSupabase, supabase } from "@/data/supabase"

const KEY = "ortex.presence.lastSeen"

/** `ready` is false until the channel's first answer, so nobody shows "Offline" while it is still joining. */
type Snapshot = { online: Set<string>; lastSeen: Record<string, number>; ready: boolean }

let channel: RealtimeChannel | null = null
let me: string | null = null
let snapshot: Snapshot = { online: new Set(), lastSeen: {}, ready: false }
// removeChannel is async and the topic is shared with the console, so a rejoin
// must wait for the previous leave or supabase hands back the closing channel.
let leaving: Promise<unknown> = Promise.resolve()
let loaded = false
const listeners = new Set<() => void>()

function emit() {
  listeners.forEach((fn) => fn())
}

function persist() {
  AsyncStorage.setItem(KEY, JSON.stringify(snapshot.lastSeen)).catch(() => {})
}

function rebuild() {
  if (!channel) return
  const next = new Set<string>()
  for (const entries of Object.values(channel.presenceState() as Record<string, { user_id?: string }[]>)) {
    for (const e of entries) if (e.user_id) next.add(e.user_id)
  }
  const now = Date.now()
  const lastSeen = { ...snapshot.lastSeen }
  // Someone who was here a moment ago and is not now has just left.
  for (const id of snapshot.online) if (!next.has(id)) lastSeen[id] = now
  for (const id of next) lastSeen[id] = now
  snapshot = { online: next, lastSeen, ready: true }
  persist()
  emit()
}

/** Join the channel and announce this phone. Safe to call again. */
export function startPresence(userId: string) {
  if (!hasSupabase || channel || starting) return
  me = userId
  starting = true
  void leaving.then(() => {
    starting = false
    if (!channel && me === userId && wanted) join(userId)
  })
  wanted = true
}

let starting = false
let wanted = false

function join(userId: string) {
  if (!loaded) {
    loaded = true
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        if (!raw) return
        snapshot = { ...snapshot, lastSeen: { ...JSON.parse(raw), ...snapshot.lastSeen } }
        emit()
      })
      .catch(() => {})
  }
  channel = supabase.channel("ortex-chat-presence", { config: { presence: { key: userId } } })
  channel.on("presence", { event: "sync" }, rebuild).subscribe((status) => {
    if (status === "SUBSCRIBED") void channel?.track({ user_id: userId, typing: null })
  })
}

/** Leave, so others see this phone go offline. */
export function stopPresence() {
  wanted = false
  if (!channel) return
  const ch = channel
  channel = null
  leaving = supabase.removeChannel(ch).catch(() => undefined)
  if (me) snapshot.lastSeen[me] = Date.now()
  persist()
  snapshot = { online: new Set(), lastSeen: snapshot.lastSeen, ready: false }
  emit()
}

export function usePresence(): Snapshot {
  return React.useSyncExternalStore(
    (fn) => {
      listeners.add(fn)
      return () => {
        listeners.delete(fn)
      }
    },
    () => snapshot,
  )
}

/** "Online", "Last seen 5m ago", or nothing when this phone never saw them. */
export function presenceLine(
  userId: string | null | undefined,
  p: Snapshot,
  relative: (iso: string) => string,
): string {
  if (!userId || !p.ready) return ""
  if (p.online.has(userId)) return "Online"
  const at = p.lastSeen[userId]
  return at ? `Last seen ${relative(new Date(at).toISOString())}` : "Offline"
}
