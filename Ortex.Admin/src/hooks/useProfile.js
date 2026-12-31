// Current user's profile (role + module access), used to gate the nav and
// routes. Reloads whenever the auth state changes, or when refreshProfile() is
// called after the user edits their own record (name, photo). In no-backend
// (localStorage) mode there are no profiles, so the single local operator is
// treated as an admin with every module. The app stays fully usable without
// Supabase.

import { useState, useEffect, useMemo } from "react"
import { reloadRolePermissions, useRolePermissions } from "./useRolePermissions"
import { reloadModuleControls, useModuleControls } from "./useModuleControls"
import { supabase, hasSupabase } from "../data/store/supabaseClient"
import { useAuth, currentUserId } from "../lib/auth"
import { ALL_MODULE_KEYS } from "../data/domain/modules"
import { isAdmin } from "../lib/roles"

const LOCAL_ADMIN = { role: "super_admin", is_owner: true, modules: ALL_MODULE_KEYS, name: "Local", email: "" }

// Every mounted useProfile() subscribes here, so one save re-reads the row for
// the whole app (header avatar, popover, /profile) instead of just the caller.
const listeners = new Set()

// One read of the profile row for every mounted useProfile() (a page mounts a
// dozen), and the last one kept per person in localStorage, so the console
// draws a returning person's pages at once while the read confirms it. The
// database still decides every read and write (RLS); this only decides what to
// draw first. Cleared on sign-out and when another person signs in (lib/auth.js).
export const PROFILE_KEY = "ortex.profile."
// Shared for SHARE_MS: mounts after that (the next page) read it again, so a
// change of role or modules shows on the next page as it always has.
const SHARE_MS = 30000
let shared = { id: null, req: null, at: 0 }

function storedProfile(id) {
  try {
    return JSON.parse(localStorage.getItem(PROFILE_KEY + id) || "null")
  } catch {
    return null
  }
}

function readProfile(id) {
  if (shared.id === id && shared.req && Date.now() - shared.at < SHARE_MS) return shared.req
  const req = supabase
    .from("profiles")
    .select("*")
    .eq("id", id)
    .maybeSingle()
    .then(({ data, error }) => {
      // A failed read (network, timeout) must not quietly turn a Super Admin
      // into a Sales user with no pages: AdminLayout shows "Could not load your
      // account" with Retry instead. Only a missing row falls back.
      if (error) {
        if (shared.req === req) shared.req = null
        return { loadError: true, role: null, modules: [] }
      }
      try {
        if (data) localStorage.setItem(PROFILE_KEY + id, JSON.stringify(data))
      } catch {
        // storage full or blocked: only the head start is lost
      }
      return data || { role: "sales", modules: [] }
    })
  shared = { id, req, at: Date.now() }
  return req
}

/** Re-read the signed-in user's profile everywhere it is rendered. */
export function refreshProfile() {
  shared = { id: null, req: null, at: 0 }
  for (const fn of listeners) fn()
}

export function useProfile() {
  const authed = useAuth()
  const [profile, setProfile] = useState(hasSupabase ? null : LOCAL_ADMIN)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    const bump = () => setTick((n) => n + 1)
    listeners.add(bump)
    return () => {
      listeners.delete(bump)
    }
  }, [])

  useEffect(() => {
    let alive = true
    async function load() {
      if (!hasSupabase) return setProfile(LOCAL_ADMIN)
      if (!authed) return setProfile(null)
      const id = currentUserId()
      if (!id) return setProfile(null)
      const kept = storedProfile(id)
      if (kept) setProfile((p) => (p && p.id === id && !p.loadError ? p : kept))
      const next = await readProfile(id)
      if (!alive) return
      // A failed re-read keeps the profile already on screen; "Could not load your
      // account" is for a person there is no profile for yet.
      setProfile((p) => (next.loadError && p && p.id === id && !p.loadError ? p : next))
    }
    load()
    return () => {
      alive = false
    }
  }, [authed, tick])

  // The role's grants (role_permissions, migration 0032), attached so
  // canAccess() can union them with this person's own extras. Read live, so a
  // Super Admin's change on Roles & permissions opens or closes pages for
  // everyone in that role without a reload. Until the table is readable,
  // roleModules stays unset and canAccess() uses DEFAULT_ROLE_MODULES.
  const { grants, ready } = useRolePermissions()
  // The Super Admin's switches on the Modules page (migration 0053), for
  // everyone Admins included, so canAccess() can honour them.
  const { controls } = useModuleControls()
  // A read made before sign-in was refused by RLS; read again as this person.
  const profileId = profile?.id
  useEffect(() => {
    if (profileId) {
      void reloadRolePermissions()
      void reloadModuleControls()
    }
  }, [profileId])
  return useMemo(() => {
    if (!profile || profile.loadError) return profile
    const withControls = { ...profile, moduleControls: controls }
    if (isAdmin(profile) || !ready) return withControls
    return { ...withControls, roleModules: grants[profile.role] || [] }
  }, [profile, grants, ready, controls])
}
