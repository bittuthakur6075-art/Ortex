// Repository facade.
//
// The whole app imports `repo` from here and never touches a storage
// implementation directly. `apiStore` (Supabase) is used whenever the env vars
// are configured; `localStore` (browser localStorage) is the offline fallback.
//
// Contract (all async):
//   subscribe(cb) -> unsubscribe
//   list(collection, { limit }) / count(collection) / get(collection, id)
//   create(collection, data) / bulkCreate(collection, items)
//   update(collection, id, patch) / remove(collection, id)
//     patch: the fields to change, or a function of the record as it is now that
//     returns them (for a list such as `activity`, where building on the copy on
//     screen would drop what someone else just added). A record that is gone throws.
//   getSettings(companyId?) / getGlobalSettings() / saveSettings(next) / nextSequence(series, companyId?)
//   listCompanies() / saveCompany({ id, name, doc, active, sort })
//   The six company tables (lib/roles.js COMPANY_TABLES) read companyId and
//   stamp it on create from data.companyId, else the current company (store/company.js).
//   history(collection, id, { limit }) / actorHistory(actorId, { limit }) / staffDirectory()
//   clearAll() / exportAll()

import { localStore } from "./localStore"
import { apiStore } from "./apiStore"
import { hasSupabase } from "./supabaseClient"

// Use the Supabase backend when its env vars are configured (see .env.example);
// otherwise fall back to browser localStorage so the app still runs with no
// backend. Both implement the identical async contract above.
export const repo = hasSupabase ? apiStore : localStore
