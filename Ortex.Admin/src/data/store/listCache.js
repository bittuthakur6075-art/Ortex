// The last list each collection returned, kept for the session so a page that
// opens a collection another page already loaded draws at once, and so a
// refresh downloads only what changed.
//
// Loading a collection (`syncList`):
//   * the first time, and at least every FULL_MS after: the whole table;
//   * otherwise only the rows whose updated_at moved since the newest one held
//     (minus OVERLAP_MS, for a write that committed late), merged in by id.
// Every doc table stamps updated_at on each write (migration 0001), so a refresh
// after a change, a focus or the minute timer costs a few rows instead of the
// whole table (enquiries alone are about 1.5 MB). Deletes arrive through
// `dropFromList` (realtime DELETE events and the console's own removes), and a
// row count read with every refresh catches any other row that went away.
// A store without `listSince` (the demo localStore), or a table the delta read
// fails on, always loads in full.

const FULL_MS = 10 * 60 * 1000
const OVERLAP_MS = 2 * 60 * 1000

// Only tables checked on production (2026-12-15) to stamp updated_at on every
// UPDATE (the set_updated_at BEFORE UPDATE trigger, migration 0001 and later);
// any other table always loads in full. Add a table here only after checking
// its trigger: a missed stamp would hide a change for ten minutes.
export const DELTA_TABLES = new Set([
  "enquiries", "customers", "quotations", "invoices", "payments", "leads",
  "products", "categories", "work", "telecaller_jobs", "telecaller_calls",
  "marketing", "automation_rules", "message_templates", "user_activities", "whatsapp_logs",
])

const cache = new Map()
const noDelta = new Set()
// Moves on at every sign-out, so a load that started before it is not kept after it.
let era = 0

// An error that will repeat: no such column or table, or a refused filter. A network
// drop, a timeout or an expired token is not, and must not cost the whole session
// its cheap refreshes.
const isStructural = (e) => /^42/.test(e?.code || "") || /^PGRST[12]/.test(e?.code || "") || /does not exist/i.test(e?.message || "")

export const cachedList = (name) => cache.get(name) || null
export const forgetLists = () => {
  era++
  cache.clear()
  noDelta.clear()
}

const newest = (rows) => rows.reduce((max, r) => (r.updatedAt && r.updatedAt > max ? r.updatedAt : max), "")

/** Keep a complete list (a full load). */
export function keepList(name, rows) {
  cache.set(name, { rows, at: Date.now(), fullAt: Date.now(), cursor: newest(rows) })
}

// The same order a full load returns: newest created first, then id.
function byCreated(a, b) {
  const ca = a.createdAt || ""
  const cb = b.createdAt || ""
  if (ca !== cb) return ca < cb ? 1 : -1
  return String(a.id) < String(b.id) ? -1 : String(a.id) > String(b.id) ? 1 : 0
}

/** Rows changed since the last load, merged by id. Pure: exported for tests. */
export function mergeRows(rows, changed) {
  if (!changed.length) return rows
  const byId = new Map(rows.map((r) => [r.id, r]))
  for (const r of changed) byId.set(r.id, r)
  return [...byId.values()].sort(byCreated)
}

/** Remove a deleted row from a kept list, so every page drops it at once. */
export function dropFromList(name, id) {
  const hit = cache.get(name)
  if (!hit || id == null) return
  const rows = hit.rows.filter((r) => r.id !== id)
  if (rows.length !== hit.rows.length) cache.set(name, { ...hit, rows })
}

/**
 * Load `name` through `store` (repo): in full, or only what changed.
 * Returns the complete list either way and keeps it.
 */
export async function syncList(store, name, now = Date.now()) {
  const started = era
  const hit = cache.get(name)
  const canDelta =
    DELTA_TABLES.has(name) && hit && hit.cursor && typeof store.listSince === "function" && !noDelta.has(name) && now - hit.fullAt < FULL_MS
  if (canDelta) {
    try {
      const from = new Date(hit.cursor).getTime()
      if (Number.isNaN(from)) throw new Error(`unreadable updated_at "${hit.cursor}"`)
      const since = new Date(from - OVERLAP_MS).toISOString()
      // The row count rides along (no rows sent): a row deleted or hidden from
      // this person while realtime was down makes it disagree, and then the
      // list loads in full below.
      const [changed, total] = await Promise.all([store.listSince(name, since), store.count ? store.count(name) : null])
      const latest = cache.get(name) || hit
      const rows = mergeRows(latest.rows, changed)
      if (total != null && total !== rows.length) throw Object.assign(new Error("count differs"), { recount: true })
      const cursor = [latest.cursor, newest(changed)].sort().pop()
      if (started === era) cache.set(name, { ...latest, rows, at: now, cursor })
      return rows
    } catch (e) {
      // A count that disagrees, or a dropped connection, just means this once. No
      // updated_at on this table, or a policy that refuses the filter: full loads
      // from now on.
      if (!e?.recount) {
        console.warn(`Delta load of "${name}" failed, loading in full:`, e)
        if (isStructural(e)) noDelta.add(name)
      }
    }
  }
  const rows = await store.list(name)
  if (started === era) keepList(name, rows)
  return rows
}
