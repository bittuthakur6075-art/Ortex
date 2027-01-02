// ApiStore, Supabase-backed implementation of the repository contract.
//
// Same async surface as localStore (see repository.js), so switching the app
// from browser storage to a real backend is a one-line change in repository.js.
// Every collection is a table of { id, doc, created_at, updated_at } rows; this
// module maps rows <-> the flat records the app uses: {...doc, id, createdAt,
// updatedAt}. Cross-references between records live inside `doc` and point at
// other rows' ids, exactly as they did in localStore.

import { supabase } from "./supabaseClient"
import { mergeSettings, settingsFor } from "../domain/settingsDefaults"
import { companyIdForCreate } from "./company"
import { dropFromList } from "./listCache"

const SETTINGS_ROW_ID = true // single-row settings table (id boolean primary key)

// row {id, doc, created_at, updated_at, created_by, updated_by} -> flat record.
// The two actor uuids are server-owned (0023 stamps them from auth.uid() in a
// trigger), so they ride alongside the timestamps and are never part of `doc`.
// How many rows each table had last time (a number per table, no data), so the
// next full load can ask for every page at once.
const SIZE_KEY = "ortex.rows."
function rememberedSize(name) {
  try {
    return Number(localStorage.getItem(SIZE_KEY + name)) || 0
  } catch {
    return 0
  }
}
function rememberSize(name, n) {
  try {
    localStorage.setItem(SIZE_KEY + name, String(n))
  } catch {
    // storage blocked: the next load takes one more trip
  }
}

function fromRow(row) {
  if (!row) return null
  const { id, doc, created_at, updated_at, created_by, updated_by, company_id } = row
  return {
    ...doc,
    id,
    // The six company tables (0075) carry company_id as a column, never in doc.
    ...(company_id !== undefined ? { companyId: company_id } : {}),
    createdAt: created_at,
    updatedAt: updated_at,
    createdBy: created_by ?? null,
    updatedBy: updated_by ?? null,
  }
}

// flat app record -> the JSONB `doc` payload (strip server-managed columns).
// createdBy/updatedBy are stripped for the same reason as the timestamps: a
// client that echoed them back would bury a stale copy inside the doc, and the
// trigger's value is the only one that is trustworthy anyway.
function toDoc(data) {
  const {
    id, createdAt, updatedAt, created_at, updated_at,
    createdBy, updatedBy, created_by, updated_by, companyId, company_id,
    ...doc
  } = data || {}
  void id; void createdAt; void updatedAt; void created_at; void updated_at
  void createdBy; void updatedBy; void created_by; void updated_by; void companyId; void company_id
  return doc
}

const isUuid = (v) => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)

// PostgREST reports an unknown table or view as 42P01 (and a stale schema cache
// as PGRST205). Both mean "migration 0023 has not been applied to THIS project"
// — a real state while production and staging are a push apart — so the audit
// reads degrade to empty instead of breaking the page they decorate.
const isMissingRelation = (error) =>
  error?.code === "42P01" || error?.code === "PGRST205" || /does not exist/i.test(error?.message || "")

// Realtime: a SINGLE shared channel over all public tables fans out to every
// subscriber. Components each call subscribe(); creating one channel per caller
// re-adds postgres_changes callbacks to the same topic and the SDK throws
// ("cannot add callbacks after subscribe()"), so we share one channel and keep
// a listener set, created on the first subscriber, torn down after the last.
let _channel = null
const _subscribers = new Set()

function _ensureChannel() {
  if (_channel) return
  _channel = supabase
    .channel("ortex-admin-db")
    .on("postgres_changes", { event: "*", schema: "public" }, (payload) => {
      // Team chat (0045) has its own channel in services/chat.js. A message or
      // a read receipt must not re-fetch every collection on the page.
      if (String(payload?.table || "").startsWith("chat_")) return
      // An incremental refresh cannot see a deleted row, so drop it here.
      if (payload?.eventType === "DELETE" && payload.old?.id) dropFromList(payload.table, payload.old.id)
      // The table name lets useCollection reload only the collections it holds.
      _subscribers.forEach((cb) => cb(payload?.table))
    })
    .subscribe()
}

// One audit_log row as the UI reads it. Shared by history() (one record) and
// actorHistory() (one person), so both feed the same renderer.
const toEntry = (r) => ({
  id: r.id,
  collection: r.table_name,
  recordId: r.row_id,
  action: r.action,
  actor: r.actor,
  at: r.at,
  changes: r.changes || {},
  label: r.label || "",
})

export const apiStore = {
  kind: "api",

  subscribe(callback) {
    _subscribers.add(callback)
    _ensureChannel()
    return () => {
      _subscribers.delete(callback)
      if (_subscribers.size === 0 && _channel) {
        supabase.removeChannel(_channel)
        _channel = null
      }
    }
  },

  // PostgREST caps a single response at the project's max-rows (1000 by
  // default) and gives no signal that it truncated, a plain .select("*") on a
  // growing table silently returns "the newest 1000 rows", so anything counted
  // from the result is wrong without saying so. Page explicitly instead.
  // `limit` bounds the walk for tables that grow without bound; omit it and
  // you really do get every row.
  async list(name, { limit = Infinity } = {}) {
    const PAGE = 1000
    const page = (from, size, count) =>
      supabase
        .from(name)
        .select("*", count ? { count: "exact" } : undefined)
        .order("created_at", { ascending: false })
        .order("id", { ascending: true }) // a total order, so pages neither skip nor repeat a row
        .range(from, from + size - 1)
    // The first page also returns the table's size. A table that had more than
    // one page last time asks for those pages at the same moment as the first
    // (the database is a long round trip away), so it loads in one trip; any
    // page the remembered size missed follows once the count is known.
    const known = Number.isFinite(limit) ? 0 : rememberedSize(name)
    const early = new Map()
    for (let from = PAGE; from < known + PAGE / 10; from += PAGE) early.set(from, Promise.resolve(page(from, PAGE))) // a query is sent only once something awaits it
    const first = await page(0, Math.min(PAGE, limit), true)
    if (first.error) throw first.error
    const rows = first.data.map(fromRow)
    const total = Math.min(first.count ?? rows.length, limit)
    if (first.count != null && !Number.isFinite(limit)) rememberSize(name, first.count)
    if (first.data.length === Math.min(PAGE, limit) && total > rows.length) {
      const starts = []
      for (let from = PAGE; from < total; from += PAGE) starts.push(from)
      const rest = await Promise.all(starts.map((from) => early.get(from) || page(from, Math.min(PAGE, total - from))))
      for (const r of rest) {
        if (r.error) throw r.error
        rows.push(...r.data.map(fromRow))
      }
    }
    // A row inserted between two page reads shifts the next page by one.
    const seen = new Set()
    return rows.filter((r) => !seen.has(r.id) && seen.add(r.id))
  },

  // Rows changed (inserted or updated) at or after `since`, for listCache's
  // incremental refresh. Throws on a table without updated_at.
  async listSince(name, since) {
    const PAGE = 1000
    const rows = []
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await supabase
        .from(name)
        .select("*")
        .gte("updated_at", since)
        .order("updated_at", { ascending: true })
        .order("id", { ascending: true })
        .range(from, from + PAGE - 1)
      if (error) throw error
      rows.push(...data.map(fromRow))
      if (data.length < PAGE) return rows
    }
  },

  // Exact row count without transferring the rows.
  async count(name) {
    const { count, error } = await supabase.from(name).select("id", { count: "exact", head: true })
    if (error) throw error
    return count ?? 0
  },

  async get(name, id) {
    const { data, error } = await supabase.from(name).select("*").eq("id", id).maybeSingle()
    if (error) throw error
    return fromRow(data)
  },

  async create(name, data) {
    const row = { doc: toDoc(data) }
    if (isUuid(data?.id)) row.id = data.id // preserve a caller-supplied uuid
    // data.companyId (an undo keeps the original) else the current company.
    const companyId = companyIdForCreate(name, data)
    if (companyId) row.company_id = companyId
    const { data: created, error } = await supabase.from(name).insert(row).select("*").single()
    if (error) throw error
    return fromRow(created)
  },

  async bulkCreate(name, items) {
    // An import may carry the date the record really began (createdAt), as localStore keeps it.
    const rows = items.map((d) => {
      const companyId = companyIdForCreate(name, d)
      return {
        ...(isUuid(d?.id) ? { id: d.id } : {}),
        ...(d?.createdAt ? { created_at: d.createdAt } : {}),
        ...(companyId ? { company_id: companyId } : {}),
        doc: toDoc(d),
      }
    })
    const { data, error } = await supabase.from(name).insert(rows).select("*")
    if (error) throw error
    return data.map(fromRow)
  },

  // Top-level shallow merge, matching localStore's {...existing, ...patch}.
  // The patch is merged into the row as it is now, and written only if nobody
  // changed the row in between (its updated_at still matches); otherwise it is read
  // and merged again, so two people saving different fields both keep their change.
  async update(name, id, patch) {
    let seen = null
    for (let tries = 0; tries < 12; tries++) {
      // Several people saving one record at once: wait a moment, a different one each, and try again.
      if (tries) await new Promise((resolve) => setTimeout(resolve, Math.random() * 30 * tries))
      const existing = await this.get(name, id)
      if (!existing) break
      // Written nothing although nobody touched it: the database refused this person.
      if (seen !== null && existing.updatedAt === seen) break
      seen = existing.updatedAt ?? null
      // Never company_id: only a create stamps it (both clients).
      let write = supabase
        .from(name)
        .update({ doc: { ...toDoc(existing), ...toDoc(typeof patch === "function" ? patch(existing) : patch) } })
        .eq("id", id)
      if (seen !== null) write = write.eq("updated_at", seen)
      const { data, error } = await write.select("*")
      if (error) throw error
      if (data?.length) return fromRow(data[0])
      if (seen === null) break
      if (tries === 11) throw new Error("Several people are saving this record at the same moment. Nothing of yours was saved: press Save again.")
    }
    // Deleted, or refused: lib/friendlyError.js says so. Never a quiet null, which
    // every caller would show as saved.
    throw Object.assign(new Error("Cannot coerce the result to a single JSON object"), { code: "PGRST116" })
  },

  async remove(name, id) {
    const { error } = await supabase.from(name).delete().eq("id", id)
    if (error) throw error
    dropFromList(name, id)
    return true
  },

  // Append-only change history for one record (0023). Oldest last, so the UI
  // reads top-down as "most recent first". Returns [] when the migration has
  // not been applied yet rather than throwing, because the audit card is an
  // enhancement on a page that must still render without it.
  async history(name, id, { limit = 50 } = {}) {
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
    return (data || []).map(toEntry)
  },

  // Everything ONE PERSON did, newest first. history() answers "what happened
  // to this record"; this answers "what has this account been doing", which is
  // the question the user detail page exists to answer. Served by 0023's
  // audit_log_actor_idx (actor, at desc), so it stays cheap as the log grows.
  async actorHistory(actorId, { limit = 200 } = {}) {
    if (!actorId) return []
    const { data, error } = await supabase
      .from("audit_log")
      .select("*")
      .eq("actor", actorId)
      .order("at", { ascending: false })
      .limit(limit)
    if (error) {
      // history() can shrug this off — it is a card on a page about something
      // else. This read IS the page, so an absent table has to be said out
      // loud: an empty timeline would read as "this person did nothing".
      if (isMissingRelation(error)) {
        throw new Error(
          "The audit trail is not installed on this Supabase project (migration 0023). Run: supabase db push",
        )
      }
      throw error
    }
    return (data || []).map(toEntry)
  },

  // id -> { name, avatarUrl, role } for every staff account, so an actor uuid
  // can be drawn as a person. Reads the allow-list view, not `profiles`, which
  // a non-admin cannot read beyond their own row.
  async staffDirectory() {
    const { data, error } = await supabase.from("staff_directory").select("*")
    if (error) {
      if (isMissingRelation(error)) return {}
      throw error
    }
    const out = {}
    for (const p of data || []) out[p.id] = { name: p.name || "", avatarUrl: p.avatar_url || "", role: p.role || "" }
    return out
  },

  // `settings` is admin-only (0050) and RLS answers a non-admin with NO row, not
  // an error. Accounts and Sales then read the `settings_staff` view (0024: the
  // company, tax, numbering and quotation blocks only), as the phone does. An
  // empty read from both is an ERROR: merged over the defaults it once printed
  // the placeholder GSTIN on real invoices.
  // With a company (0075): settingsFor(global, that company's doc), the shape
  // every document reads. Without: the global settings, as before.
  async getSettings(companyId) {
    if (!companyId) return this.getGlobalSettings()
    const [global, { data, error }] = await Promise.all([
      this.getGlobalSettings(),
      supabase.from("companies").select("doc").eq("id", companyId).maybeSingle(),
    ])
    // Before 0075 (no table) or a company this person cannot read: the global blocks.
    // Any other failure stops here: the global blocks are Ortex's, and another
    // company's document must never print Ortex's GSTIN because a read timed out.
    if (error && !isMissingRelation(error)) throw error
    if (!data) return global
    return settingsFor(global, data.doc)
  },

  async getGlobalSettings() {
    let { data, error } = await supabase.from("settings").select("doc").eq("id", SETTINGS_ROW_ID).maybeSingle()
    if (error) throw error
    if (!data?.doc) {
      ;({ data, error } = await supabase.from("settings_staff").select("doc").maybeSingle())
      if (error) throw error
    }
    if (!data?.doc) {
      // No row at all: an admin is looking at a fresh project and must be able
      // to open Settings and create it. Anyone else would print placeholders.
      const { data: admin } = await supabase.rpc("is_admin")
      if (admin === true) return mergeSettings(null)
      throw new Error("Company settings are not readable by this account.")
    }
    return mergeSettings(data.doc)
  },

  async saveSettings(next) {
    const { error } = await supabase
      .from("settings")
      .upsert({ id: SETTINGS_ROW_ID, doc: next }, { onConflict: "id" })
    if (error) throw error
    return next
  },

  // Atomic server-side counter, delegates to the next_sequence() SQL function.
  // With a company (0075): that company's own series; without, the caller's default company.
  async nextSequence(series, companyId) {
    const args = companyId ? { p_series: series, p_company: companyId } : { p_series: series }
    const { data, error } = await supabase.rpc("next_sequence", args)
    if (error) throw error
    return data
  },

  // The companies this person may read (0075), in the table's order. [] before 0075.
  async listCompanies() {
    const { data, error } = await supabase.from("companies").select("*").order("sort").order("id")
    if (error) {
      if (isMissingRelation(error)) return []
      throw error
    }
    return data || []
  },

  // Super Admin only (RLS). { id, name, doc, active, sort }.
  async saveCompany({ id, name, doc, active, sort }) {
    const { data, error } = await supabase
      .from("companies")
      .upsert({ id, name, doc: doc || {}, active: active !== false, sort: sort ?? 0 }, { onConflict: "id" })
      .select("*")
      .single()
    if (error) throw error
    return data
  },

  async clearAll() {
    // Wiping every business table is a local-demo convenience only. There is
    // one Supabase project and it is production (docs/ENVIRONMENTS.md): a
    // browser confirm() must never be all that stands between a click and the
    // company's invoices. Maintenance on the live data is SQL, by hand.
    throw new Error("Clearing all data is disabled on the live database.")
  },

  async exportAll() {
    const tables = [
      "products", "categories", "customers", "enquiries", "leads", "quotations", "invoices", "payments", "notifications",
      "user_activities", "event_logs", "whatsapp_logs", "ai_messages", "automation_rules", "message_templates",
      "telecaller_jobs", "telecaller_calls"
    ]
    const out = {}
    for (const t of tables) out[t] = await this.list(t)
    out.settings = await this.getSettings()
    out.companies = await this.listCompanies()
    return out
  },
}
