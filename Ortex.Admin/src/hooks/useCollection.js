import { useState, useEffect, useCallback, useMemo, useRef, useSyncExternalStore } from "react"
import { toast } from "sonner"
import { repo } from "../data/store/repository"
import { onAutoRefresh } from "../data/store/autoRefresh"
import { cachedList, syncList } from "../data/store/listCache"
import { PRODUCT_CATEGORIES } from "../data/domain/schema"
import { DEFAULT_SETTINGS, settingsFor } from "../data/domain/settingsDefaults"
import { companyState, isCompanyTable } from "../data/store/company"
import { inCompanies } from "../lib/roles"
import { friendlyError } from "../lib/friendlyError"
import { mergeLists, namesToRead } from "../lib/partialLoad"

// The company scope lists show (0075): ids, or null for every row. Switching
// company filters what is already loaded; nothing is fetched again.
const useCompanyScope = () => useSyncExternalStore(companyState.subscribe, () => companyState.get().scope)

// Billing and the tab inside it both ask for invoices and payments on the same
// change: requests for one collection started within SHARE_MS share one fetch.
// Only that short window, so a load after a change never joins an older fetch.
const SHARE_MS = 50
// A hook that mounts while a list loaded this recently has nothing to fetch.
const FRESH_MS = 10000
const inflight = new Map()
function listOnce(name) {
  if (!inflight.has(name)) {
    const req = syncList(repo, name)
    inflight.set(name, req)
    const drop = () => inflight.get(name) === req && inflight.delete(name)
    setTimeout(drop, SHARE_MS)
    req.then(drop, drop)
  }
  return inflight.get(name)
}

// Store changes arrive in bursts (a payment insert fires the payment and the
// invoice its trigger updates). Wait this long after the last one, then load.
const DEBOUNCE_MS = 300

// Reload `load` on store changes, debounced. apiStore passes the changed table
// name, so only hooks holding that collection reload; localStore passes an
// Event (no name), which reloads everyone. `load(false, tables)` gets the names
// that changed since the last load, or null for all of them.
function useStoreRefresh(load, names) {
  const key = names.join(",")
  useEffect(() => {
    let timer = null
    let changed = new Set()
    const later = (table) => {
      if (typeof table !== "string") changed = null
      else if (!key.split(",").includes(table)) return
      else changed?.add(table)
      clearTimeout(timer)
      timer = setTimeout(() => {
        const tables = changed && [...changed]
        changed = new Set()
        load(false, tables)
      }, DEBOUNCE_MS)
    }
    const unsub = repo.subscribe(later)
    const unsubAuto = onAutoRefresh(() => later())
    return () => {
      clearTimeout(timer)
      unsub()
      unsubAuto()
    }
  }, [load, key])
}

// Subscribes a component to a collection and re-fetches it when that table
// changes (debounced, in this or another tab). A slower, older response never
// overwrites a newer one. Returns { items, loading, error, reload }.
export function useCollection(name) {
  const [items, setItems] = useState(() => cachedList(name)?.rows || [])
  const [loading, setLoading] = useState(() => !cachedList(name))
  const [error, setError] = useState(null)
  const mounted = useRef(true)
  const latest = useRef(0)

  // `fresh` (only from reload(), right after a write) never joins a fetch that
  // may have started before that write committed.
  const load = useCallback(async (fresh) => {
    const ticket = ++latest.current
    try {
      const rows = await (fresh === true ? syncList(repo, name) : listOnce(name))
      if (mounted.current && ticket === latest.current) {
        setItems(rows)
        setError(null)
        setLoading(false)
      }
    } catch (e) {
      // Without this, a failed fetch (network / RLS deny) left loading=true
      // forever and the list view spun with no error.
      console.error(`Failed to load collection "${name}":`, e)
      if (mounted.current && ticket === latest.current) {
        setError(e)
        setLoading(false)
      }
    }
  }, [name])

  useEffect(() => {
    mounted.current = true
    const hit = cachedList(name)
    if (!hit || Date.now() - hit.at > FRESH_MS) load()
    return () => {
      mounted.current = false
    }
  }, [load, name])
  useStoreRefresh(load, [name])

  const reload = useCallback(() => load(true), [load])
  const scope = useCompanyScope()
  const scoped = useMemo(() => (isCompanyTable(name) ? inCompanies(items, scope) : items), [items, scope, name])
  return { items: scoped, loading, error, reload }
}

// Load many collections at once (dashboard/analytics). `names` must be stable.
export function useCollections(names) {
  const key = names.join(",")
  const fromCache = () => {
    const out = {}
    for (const n of names) {
      const hit = cachedList(n)
      if (!hit) return null
      out[n] = hit.rows
    }
    return names.length ? out : null
  }
  const [data, setData] = useState(() => fromCache() || {})
  const [loading, setLoading] = useState(() => !fromCache())
  // A failed read must not look like an empty business: pages show it instead
  // of zero invoices or ₹0.
  const [error, setError] = useState(null)
  const mounted = useRef(true)
  const latest = useRef(0)
  // Tables that changed and are not on screen yet. A load that is overtaken or
  // fails leaves its names here, so the next one reads them too.
  const stale = useRef(new Set())

  // `tables`: only these changed (useStoreRefresh), so only they are read again.
  // The notification bell holds five lists on every page.
  const load = useCallback(async (fresh, tables) => {
    const ticket = ++latest.current
    const wanted = namesToRead(names, tables, cachedList, stale.current)
    try {
      const lists = await Promise.all(wanted.map((n) => (fresh === true ? syncList(repo, n) : listOnce(n))))
      if (mounted.current && ticket === latest.current) {
        setData((prev) => mergeLists(names, prev, wanted, lists, stale.current))
        setError(null)
        setLoading(false)
      }
    } catch (e) {
      console.error("Failed to load collections:", e)
      if (mounted.current && ticket === latest.current) {
        setError(e)
        setLoading(false)
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  useEffect(() => {
    mounted.current = true
    const hits = names.map(cachedList)
    // The names can change while mounted (search asks for its lists only once it is
    // open): draw what is already held, or a fresh list is neither fetched nor shown.
    const held = fromCache()
    if (held) setData(held)
    setLoading(names.length > 0 && !held)
    if (!hits.length || hits.some((h) => !h || Date.now() - h.at > FRESH_MS)) load()
    return () => {
      mounted.current = false
    }
  }, [load])
  useStoreRefresh(load, names)

  const reload = useCallback(() => load(true), [load])
  const scope = useCompanyScope()
  const scoped = useMemo(() => {
    const out = {}
    for (const [n, rows] of Object.entries(data)) out[n] = isCompanyTable(n) ? inCompanies(rows, scope) : rows
    return out
  }, [data, scope])
  return { data: scoped, loading, error, reload }
}

// Category master with a built-in fallback so category dropdowns are never
// empty before the categories collection has been seeded/created.
export function useCategories() {
  const { items } = useCollection("categories")
  if (items.length) return [...items].sort((a, b) => a.name.localeCompare(b.name))
  return PRODUCT_CATEGORIES.map((name) => ({ id: name, name, hsn: "", gstRate: 18, _fallback: true }))
}

// useSettings(companyId): that company's settings (settingsFor over the global
// row); with no id, the global settings as before. `quiet`: no message when they cannot be
// read, for a page that only borrows the company's name (Staff may not read settings).
export function useSettings(companyId, { quiet = false } = {}) {
  const [settings, setSettings] = useState(null)
  const mounted = useRef(true)

  const load = useCallback(async () => {
    try {
      const s = await repo.getSettings(companyId || undefined)
      if (mounted.current) setSettings(s)
    } catch (e) {
      // Fall back to defaults so the Settings page renders instead of hanging
      // on <PageLoader/> forever when the fetch fails.
      // Said out loud: a page drawn from the defaults shows a placeholder GSTIN.
      console.error("Failed to load settings:", e)
      if (!quiet) toast.error(`Company settings could not be loaded: ${friendlyError(e)}`, { id: "settings-load" })
      // Flagged (non-enumerable, so never saved or cloned along) for the
      // Control centre to refuse saving; settings that did load are kept.
      const fallback = Object.defineProperty(structuredClone(DEFAULT_SETTINGS), "loadFailed", { value: true })
      if (mounted.current) setSettings((prev) => (prev && !prev.loadFailed ? prev : fallback))
    }
  }, [companyId, quiet])

  useEffect(() => {
    mounted.current = true
    load()
    // Only a change to settings (or companies) itself; apiStore names the table, localStore
    // passes an Event (no name), which still reloads.
    const unsub = repo.subscribe((table) => {
      if (typeof table === "string" && table !== "settings" && table !== "companies") return
      load()
    })
    const unsubAuto = onAutoRefresh(load)
    return () => {
      mounted.current = false
      unsub()
      unsubAuto()
    }
  }, [load])

  return settings
}

// (companyId) => that company's settings, from the global settings and the
// companies already loaded (no fetch per record). A record with no company, or
// a database before 0075, gets the global settings. null until loaded. For
// lists that print or share records of several companies.
export function useSettingsFor() {
  const global = useSettings()
  const all = useSyncExternalStore(companyState.subscribe, () => companyState.get().all)
  return useMemo(() => {
    if (!global) return null
    const byId = new Map(all.map((c) => [c.id, settingsFor(global, c.doc)]))
    return (companyId) => byId.get(companyId) || global
  }, [global, all])
}

// A list's sort choice is remembered per browser under `ortex.sort.<list>`.
// Storage can be blocked or hold junk, so every read and write is guarded.
function readStored(storageKey, fallback, valid) {
  if (!storageKey) return fallback
  try {
    const raw = localStorage.getItem(`ortex.sort.${storageKey}`)
    const value = raw == null ? null : JSON.parse(raw)
    return value != null && valid(value) ? value : fallback
  } catch {
    return fallback
  }
}

function writeStored(storageKey, value) {
  if (!storageKey) return
  try {
    localStorage.setItem(`ortex.sort.${storageKey}`, JSON.stringify(value))
  } catch {
    // Private mode or a full quota: the choice just isn't remembered.
  }
}

/**
 * Column sort state { key, desc }. Clicking the sorted column flips it; a new
 * column starts ascending. With `storageKey` the choice survives a reload.
 */
export function useSorting(defaultKey, defaultDesc = false, storageKey) {
  const [sort, setSortState] = useState(() =>
    readStored(storageKey, { key: defaultKey, desc: defaultDesc }, (v) => typeof v?.key === "string" && typeof v?.desc === "boolean"),
  )
  const setSort = useCallback(
    (next) =>
      setSortState((prev) => {
        const value = typeof next === "function" ? next(prev) : next
        writeStored(storageKey, value)
        return value
      }),
    [storageKey],
  )
  const onSort = useCallback(
    (key) => setSort((prev) => (prev.key === key ? { key, desc: !prev.desc } : { key, desc: false })),
    [setSort],
  )
  return [sort, onSort, setSort]
}

/** A remembered choice from a fixed list (e.g. a list's Sort menu). */
export function useStoredChoice(storageKey, defaultValue, allowed) {
  const [value, setValue] = useState(() => readStored(storageKey, defaultValue, (v) => allowed.includes(v)))
  const set = useCallback(
    (v) => {
      writeStored(storageKey, v)
      setValue(v)
    },
    [storageKey],
  )
  return [value, set]
}

