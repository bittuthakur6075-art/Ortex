// Repository over the Supabase tables.
//
// PORT OF Ortex.Admin/src/data/store/apiStore.js, narrowed to what this app
// reads and writes. Every collection is a table of
// { id, doc jsonb, created_at, updated_at } rows; this module maps rows <-> the
// flat records the screens use: { ...doc, id, createdAt, updatedAt }.
// Cross-references between records live inside `doc` and point at other rows'
// ids, exactly as they do in the console.

import { companyForCreate, type Company } from "@/domain/modules"
import { mergeSettings, settingsFor, type Settings } from "@/domain/settings"
import { cacheEra, cachedAt, readCache, writeCache } from "@/data/cache"
import { supabase } from "@/data/supabase"

const SETTINGS_ROW_ID = true // single-row settings table (id boolean primary key)

export type Collection = "products" | "categories" | "customers" | "enquiries" | "quotations" | "work" | "payments"

type Row = {
  id: string
  /** Admin migration 0075: enquiries, customers, quotations and payments (and the console's leads, invoices). */
  company_id?: string
  doc: Record<string, unknown>
  created_at?: string
  updated_at?: string
  created_by?: string | null
  updated_by?: string | null
}

// One entry in a record's change history (migration 0023).
export type HistoryEntry = {
  id: number
  collection: string
  recordId: string
  action: "insert" | "update" | "delete"
  actor: string | null
  at: string
  changes: Record<string, { from?: unknown; to?: unknown }>
  label: string
}

export type StaffMember = { name: string; avatarUrl: string; role: string }
export type StaffDirectory = Record<string, StaffMember>

// row {id, doc, created_at, updated_at, created_by, updated_by} -> flat record.
// The two actor uuids are server-owned: a trigger stamps them from auth.uid()
// on every write, so the phone reports the same author the console does without
// either client sending anything.
function fromRow<T>(row: Row | null): T | null {
  if (!row) return null
  const { id, doc, created_at, updated_at, created_by, updated_by, company_id } = row
  return {
    ...doc,
    id,
    ...(company_id ? { companyId: company_id } : {}),
    createdAt: created_at,
    updatedAt: updated_at,
    createdBy: created_by ?? null,
    updatedBy: updated_by ?? null,
  } as T
}

// flat app record -> the JSONB `doc` payload (strip server-managed columns).
// The actor columns are stripped for the same reason as the timestamps: only
// the trigger's value is trustworthy, and a client echo would bury a stale copy
// inside the doc where it would outlive the truth.
function toDoc(data: Record<string, unknown> | undefined | null): Record<string, unknown> {
  const {
    id,
    createdAt,
    updatedAt,
    created_at,
    updated_at,
    createdBy,
    updatedBy,
    created_by,
    updated_by,
    companyId,
    company_id,
    ...doc
  } = (data || {}) as Record<string, unknown>
  void companyId
  void company_id
  void id
  void createdAt
  void updatedAt
  void created_at
  void updated_at
  void createdBy
  void updatedBy
  void created_by
  void updated_by
  return doc
}

// A table or view that does not exist yet (42P01), or a schema cache that has
// not caught up (PGRST205). Both mean 0023 has not reached THIS project, which
// is a real state while environments are a push apart — the history reads
// degrade to empty rather than breaking the screen they decorate.
function isMissingRelation(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false
  return error.code === "42P01" || error.code === "PGRST205" || /does not exist/i.test(error.message || "")
}

// Realtime: ONE shared channel, with a listener set PER TABLE.
//
// Creating a channel per caller re-adds postgres_changes callbacks to the same
// topic and the SDK throws ("cannot add callbacks after subscribe()"), so the
// channel is shared: created on the first subscriber, torn down after the last.
//
// It used to carry a single schema-wide handler that woke every subscriber on
// every write to any table, so a colleague saving a product at a desk made the
// open enquiry page refetch enquiries, products AND quotations, each of them
// paged. Now a change to `products` reaches only the `products` listeners (and
// the few callers that asked for everything), and the collection store on top
// of this (data/collectionStore.ts) fetches each table once however many
// screens are reading it.
export type Table = Collection | "audit_log"
const REALTIME_TABLES: Table[] = ["products", "categories", "customers", "enquiries", "quotations", "work", "payments", "audit_log"]

// ONE CHANNEL PER TABLE, NOT ONE FOR ALL SEVEN. Realtime validates every
// postgres_changes binding on a channel together, and a single table that is
// not in the `supabase_realtime` publication fails the WHOLE join ("Unable to
// subscribe to changes with given parameters"), while the channel still reports
// SUBSCRIBED. `audit_log` and `work` were not in the publication, so on
// 2026-09-14 the phone was found to have never heard a single live change to
// enquiries or quotations: lists only caught up on pull-to-refresh or a return
// to the foreground, and a new lead never rang. Separate topics share the one
// socket, so this costs a join message per table, and a missing table now
// silences only itself.
const channels = new Map<Table, ReturnType<typeof supabase.channel>>()
const listeners = new Map<Table | "*", Set<() => void>>()

function emit(table: Table) {
  listeners.get(table)?.forEach((cb) => cb())
  listeners.get("*")?.forEach((cb) => cb())
}

function ensureChannel() {
  for (const table of REALTIME_TABLES) {
    const existing = channels.get(table)
    // A channel that errored or timed out (the phone slept, the socket died)
    // never rejoins on its own; drop it and build a fresh one.
    if (existing && (existing.state === "errored" || existing.state === "closed")) {
      supabase.removeChannel(existing)
      channels.delete(table)
    }
    if (channels.has(table)) continue
    channels.set(
      table,
      supabase
        .channel(`ortex-mobile-db-${table}`)
        .on("postgres_changes", { event: "*", schema: "public", table }, () => emit(table))
        .subscribe(),
    )
  }
}

function removeChannels() {
  channels.forEach((ch) => supabase.removeChannel(ch))
  channels.clear()
}

function listenerCount() {
  let n = 0
  listeners.forEach((set) => (n += set.size))
  return n
}

// The six company tables (Admin migration 0075); the phone reads four of them.
const COMPANY_TABLES = new Set<Collection>(["customers", "enquiries", "quotations", "payments"])

/** Does `name` belong to one company per row? */
export const isCompanyTable = (name: Collection) => COMPANY_TABLES.has(name)

// True once the `companies` table has been read with rows: the database has
// 0075, so a new company record must say which company it belongs to. Before
// that the phone writes exactly what it always did and the column is never sent.
let companiesOn = false

/** The company_id column for a new row of `name`, or nothing (not a company table, or no companies yet). */
function companyColumn(name: Collection, data: Record<string, unknown>): { company_id?: string } {
  if (!COMPANY_TABLES.has(name)) return {}
  const id = companyForCreate(data.companyId, companiesOn)
  return id ? { company_id: id } : {}
}

/** What `fetch` hands back: the rows plus where they came from. */
export type Fetched<T> = {
  items: T[]
  /** True when the network failed and these rows are the AsyncStorage mirror. */
  fromCache: boolean
  /** When the rows were last confirmed against the server, cached or not. */
  cachedAt: number | null
}

export const repo = {
  /**
   * Run `callback` whenever `table` changes on the server. Omit the table to hear
   * every change (a record page that shows several collections at once). The
   * return value unsubscribes.
   */
  subscribe(callback: () => void, table?: Table) {
    const key: Table | "*" = table ?? "*"
    let set = listeners.get(key)
    if (!set) {
      set = new Set()
      listeners.set(key, set)
    }
    set.add(callback)
    ensureChannel()
    return () => {
      set?.delete(callback)
      if (listenerCount() === 0) removeChannels()
    }
  },

  /**
   * Re-join the realtime channel if it has died. Called when the app returns to
   * the foreground: a socket that dropped while the phone slept stays dropped,
   * and every screen would quietly stop hearing about changes.
   */
  reconnect() {
    if (listenerCount() > 0) ensureChannel()
  },

  // PostgREST caps a single response at the project's max-rows (1000 by
  // default) and gives no signal that it truncated — a plain .select("*") on a
  // growing table silently returns "the newest 1000 rows", so anything counted
  // from the result is wrong without saying so. Page explicitly instead.
  //
  // The result is mirrored to AsyncStorage and served back when the fetch
  // throws, so a salesperson with no signal still has their catalogue and
  // contacts. `fromCache` on the result tells the screen to say so.
  async fetch<T>(name: Collection, { limit = Infinity }: { limit?: number } = {}): Promise<Fetched<T>> {
    const PAGE = 1000
    const rows: T[] = []
    // A total order (created_at, then id) so pages never overlap or skip on ties
    // such as a bulk import's shared created_at; a row inserted mid-paging shifts
    // the next page by one, and the id set drops that repeat.
    const seen = new Set<string>()
    const era = cacheEra()
    try {
      // `from` moves by what was asked for, not a whole PAGE: with a finite limit
      // a short request followed by a dropped repeat must not jump a page ahead.
      for (let from = 0, size = 0; rows.length < limit; from += size) {
        size = Math.min(PAGE, limit - rows.length)
        const { data, error } = await supabase
          .from(name)
          .select("*")
          .order("created_at", { ascending: false })
          .order("id", { ascending: true }) // the console's tie-break (Admin apiStore.js)
          .range(from, from + size - 1)
        if (error) throw error
        for (const r of data as Row[]) {
          if (seen.has(r.id)) continue
          seen.add(r.id)
          rows.push(fromRow<T>(r) as T)
        }
        if (data.length < size) break // short page => no more rows
      }
    } catch (error) {
      const cached = await readCache<T[]>(name)
      if (cached) return { items: cached, fromCache: true, cachedAt: await cachedAt(name) }
      throw error
    }
    const at = Date.now()
    void writeCache(name, rows, era)
    return { items: rows, fromCache: false, cachedAt: at }
  },

  /** `fetch` without the provenance, for callers that only want the rows. */
  async list<T>(name: Collection, options: { limit?: number } = {}): Promise<T[]> {
    return (await this.fetch<T>(name, options)).items
  },

  // One record. With no signal it falls back to the collection's cached mirror,
  // so a quotation opened from a list that itself came from the cache still
  // opens rather than reporting that it "no longer exists".
  async get<T>(name: Collection, id: string): Promise<T | null> {
    try {
      const { data, error } = await supabase.from(name).select("*").eq("id", id).maybeSingle()
      if (error) throw error
      return fromRow<T>(data as Row | null)
    } catch (error) {
      const cached = await readCache<Array<T & { id: string }>>(name)
      const hit = cached?.find((r) => r.id === id)
      if (hit) return hit
      throw error
    }
  },

  async create<T>(name: Collection, data: Record<string, unknown>): Promise<T> {
    const { data: created, error } = await supabase
      .from(name)
      .insert({ ...companyColumn(name, data), doc: toDoc(data) })
      .select("*")
      .single()
    if (error) throw error
    return fromRow<T>(created as Row) as T
  },

  // Mirrors the console apiStore.bulkCreate: an import may carry the date the
  // record really began (createdAt), which becomes the row created_at.
  async bulkCreate<T>(name: Collection, items: Record<string, unknown>[]): Promise<T[]> {
    const rows = items.map((d) => ({
      ...(d.createdAt ? { created_at: d.createdAt } : {}),
      ...companyColumn(name, d),
      doc: toDoc(d),
    }))
    const { data, error } = await supabase.from(name).insert(rows).select("*")
    if (error) throw error
    return ((data || []) as Row[]).map((r) => fromRow<T>(r) as T)
  },

  // Top-level shallow merge, matching the console's {...existing, ...patch}.
  // The company is never moved from the phone (zz_company_guard allows only the
  // Super Admin, and only an unnumbered record), so company_id is not written.
  // Written only if nobody changed the row since it was read (its updated_at still
  // matches), else read and merged again, as the console does: two people saving
  // different fields both keep their change. `patch` may be a function of the record
  // as it is now, for a list such as `activity`.
  async update<T>(
    name: Collection,
    id: string,
    patch: Record<string, unknown> | ((now: Record<string, unknown>) => Record<string, unknown>),
  ): Promise<T | null> {
    let seen: string | null = null
    for (let tries = 0; tries < 12; tries++) {
      // Several people saving one record at once: wait a moment, a different one each, and try again.
      if (tries) await new Promise((resolve) => setTimeout(resolve, Math.random() * 30 * tries))
      const existing = await this.get<Record<string, unknown>>(name, id)
      if (!existing) return null
      const stamp = typeof existing.updatedAt === "string" ? existing.updatedAt : null
      // Written nothing although nobody touched it: the database refused this person.
      if (seen !== null && stamp === seen) break
      seen = stamp
      const change = typeof patch === "function" ? patch(existing) : patch
      let write = supabase.from(name).update({ doc: { ...toDoc(existing), ...toDoc(change) } }).eq("id", id)
      if (stamp !== null) write = write.eq("updated_at", stamp)
      const { data, error } = await write.select("*")
      if (error) throw error
      if (data?.length) return fromRow<T>(data[0] as Row)
      if (stamp === null) break
      if (tries === 11) throw new Error("Several people are saving this record at the same moment. Nothing of yours was saved: press Save again.")
    }
    throw Object.assign(new Error("Cannot coerce the result to a single JSON object"), { code: "PGRST116" })
  },

  async remove(name: Collection, id: string): Promise<boolean> {
    const { error } = await supabase.from(name).delete().eq("id", id)
    if (error) throw error
    return true
  },

  // Append-only change history for one record, newest first. Mirrors
  // apiStore.history() in the console so both clients tell the same story about
  // the same row.
  async history(name: Collection, id: string, limit = 50): Promise<HistoryEntry[]> {
    const { data, error } = await supabase
      .from("audit_log")
      .select("*")
      .eq("table_name", name)
      .eq("row_id", id)
      .order("at", { ascending: false })
      .limit(limit)
    if (error) {
      if (isMissingRelation(error)) return []
      throw error
    }
    return ((data || []) as Array<Record<string, unknown>>).map((r) => ({
      id: r.id as number,
      collection: r.table_name as string,
      recordId: r.row_id as string,
      action: r.action as HistoryEntry["action"],
      actor: (r.actor as string | null) ?? null,
      at: r.at as string,
      changes: (r.changes || {}) as HistoryEntry["changes"],
      label: (r.label as string) || "",
    }))
  },

  // actor uuid -> { at, count } over the newest `window` audit rows: when each
  // colleague last changed anything, for the Team roster. A bounded window
  // rather than a GROUP BY (PostgREST has none without an RPC), so someone idle
  // for longer than it reaches reads as "no recent activity", never as a lie.
  async lastActivityByActor(window = 1000): Promise<Record<string, { at: string; count: number }>> {
    const { data, error } = await supabase
      .from("audit_log")
      .select("actor, at")
      .not("actor", "is", null)
      .order("at", { ascending: false })
      .limit(window)
    if (error) {
      if (isMissingRelation(error)) return {}
      throw error
    }
    const out: Record<string, { at: string; count: number }> = {}
    for (const r of (data || []) as Array<{ actor: string; at: string }>) {
      const hit = out[r.actor]
      if (hit) hit.count += 1
      else out[r.actor] = { at: r.at, count: 1 }
    }
    return out
  },

  // Every audited change ONE account made, newest first — history() asked the
  // other way round. Mirrors apiStore.actorHistory(). Unlike history(), an
  // absent audit_log is an error: this read IS the user page, and an empty
  // timeline would say "this person did nothing".
  async actorHistory(actorId: string, limit = 200): Promise<HistoryEntry[]> {
    if (!actorId) return []
    const { data, error } = await supabase
      .from("audit_log")
      .select("*")
      .eq("actor", actorId)
      .order("at", { ascending: false })
      .limit(limit)
    if (error) {
      if (isMissingRelation(error)) {
        throw new Error("The audit trail is not installed on this Supabase project (migration 0023). Run: supabase db push")
      }
      throw error
    }
    return ((data || []) as Array<Record<string, unknown>>).map((r) => ({
      id: r.id as number,
      collection: r.table_name as string,
      recordId: r.row_id as string,
      action: r.action as HistoryEntry["action"],
      actor: (r.actor as string | null) ?? null,
      at: r.at as string,
      changes: (r.changes || {}) as HistoryEntry["changes"],
      label: (r.label as string) || "",
    }))
  },

  // id -> person, for drawing an actor uuid as a name and a face. Reads the
  // allow-list view: `profiles` is owner-or-admin readable, so a sales user
  // querying it directly would get back only themselves.
  async staffDirectory(): Promise<StaffDirectory> {
    const { data, error } = await supabase.from("staff_directory").select("*")
    if (error) {
      if (isMissingRelation(error)) return {}
      throw error
    }
    const out: StaffDirectory = {}
    for (const p of (data || []) as Array<Record<string, unknown>>) {
      out[p.id as string] = {
        name: (p.name as string) || "",
        avatarUrl: (p.avatar_url as string) || "",
        role: (p.role as string) || "",
      }
    }
    return out
  },

  // The company's GSTIN, home state, numbering prefix, validity and terms: what
  // every quotation is priced and numbered from.
  //
  // Read through `settings_staff` (migration 0024), a view that hands any active
  // staff member the four document blocks and nothing else. The `settings` table
  // itself is admin-only (0007) AND holds integration secrets, so a sales rep
  // reading it directly got back an empty result — no error, no row — which used
  // to be merged over DEFAULT_SETTINGS and cached: their PDFs then carried the
  // placeholder GSTIN and every quotation was taxed as if the company sat in
  // Delhi. An empty read is now an ERROR, so it falls to the cache or surfaces,
  // never to the demo company.
  //
  // With a company (Admin migration 0075) that company's `companies.doc` blocks
  // are laid over it by `settingsFor`, and the result is cached per company.
  async getSettings(companyId?: string): Promise<Settings> {
    const forCompany = companiesOn && !!companyId && companyId !== "all"
    const key = forCompany ? `settings:${companyId}` : "settings"
    const era = cacheEra()
    try {
      let { data, error } = await supabase.from("settings_staff").select("doc").maybeSingle()
      if (error && isMissingRelation(error)) {
        // 0024 not pushed to this project yet: the table still works for admins.
        ;({ data, error } = await supabase.from("settings").select("doc").eq("id", SETTINGS_ROW_ID).maybeSingle())
      }
      if (error) throw error
      const doc = (data as { doc?: unknown } | null)?.doc
      if (!doc) throw new Error("Company settings are not readable by this account.")
      let settings = mergeSettings(doc)
      if (forCompany) {
        const { data: row, error: rowError } = await supabase.from("companies").select("doc").eq("id", companyId).maybeSingle()
        if (rowError) throw rowError
        if (!row) throw new Error("This company's settings are not readable by this account.")
        settings = settingsFor(doc, (row as { doc?: unknown }).doc)
      }
      void writeCache(key, settings, era)
      return settings
    } catch (error) {
      const cached = await readCache<Settings>(key)
      if (cached) return forCompany ? cached : mergeSettings(cached)
      throw error
    }
  },

  // The companies this person may read (RLS: their own, or every one for a
  // Super Admin), in the console's order. A database without 0075 answers with
  // an empty list, and the phone works as one company, as it always did.
  async listCompanies(): Promise<Company[]> {
    let list: Company[]
    const era = cacheEra()
    try {
      const { data, error } = await supabase.from("companies").select("id, name, doc, active, sort").order("sort").order("id")
      if (error) {
        if (isMissingRelation(error)) {
          companiesOn = false
          return []
        }
        throw error
      }
      list = (data || []) as Company[]
      void writeCache("companies", list, era)
    } catch (error) {
      const cached = await readCache<Company[]>("companies")
      if (!cached) throw error
      list = cached
    }
    companiesOn = list.length > 0
    return list
  },

  // Atomic server-side counter — delegates to the next_sequence() SQL function,
  // the same one the console uses, so a quotation raised on the phone can never
  // collide with one raised at a desk.
  //
  // Each company numbers its own series (Admin migration 0075). Without a
  // company, or before 0075, the one-argument form: the caller's default company.
  async nextSequence(series: string, companyId?: string): Promise<number> {
    const company = companyForCreate(companyId, companiesOn)
    const args = company ? { p_series: series, p_company: company } : { p_series: series }
    const { data, error } = await supabase.rpc("next_sequence", args)
    if (error) throw error
    return data as number
  },
}
