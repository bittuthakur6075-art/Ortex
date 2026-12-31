// Back up the production database to a timestamped JSON file.
//
// Why this exists: the Supabase free plan has no automated backups, and this
// database holds GST invoices and payment records you are required to retain.
// This closes that gap without paying for a plan, and without needing Postgres
// client tools installed — it reads through the REST API using the service-role
// key, so it works on any machine that can run Node.
//
// Usage:
//   npm run backup                 # writes backups/ortex-YYYY-MM-DD.json
//   npm run backup -- --out D:/x   # write somewhere else (e.g. a synced drive)
//   npm run backup -- --keep 30    # then delete all but the 30 newest dumps
//
// Credentials come from .env.production:
//   VITE_SUPABASE_URL           (already there)
//   SUPABASE_SERVICE_ROLE_KEY   (add it — Dashboard → Settings → API)
//
// The service-role key bypasses row-level security, which is what lets one
// script read every table. It is NOT prefixed with VITE_, so Vite never bundles
// it into the browser build. Keep it out of git; .env* is already ignored.
//
// Scope: every table in the public schema (scripts/backupTables.mjs, checked
// against the migrations by `npm run test:db`). If any table cannot be read in
// full the run exits 1, prunes nothing and writes incomplete-latest.json, never
// an ortex-*.json. The file holds salaries, bank details and private chats:
// keep it somewhere only the owner can open. It does not capture the schema
// (that lives in supabase/migrations/), auth users, or Storage objects. To
// restore, provision a project with `npm run provision -- <ref>` and load the
// JSON back through the app or a small insert script.

import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, readdirSync, renameSync, statSync, unlinkSync, writeFileSync } from "node:fs"
import { resolve, dirname } from "node:path"
import { fileURLToPath } from "node:url"
import { createClient } from "@supabase/supabase-js"
import { BACKUP_TABLES, readTable, unlistedTables } from "./backupTables.mjs"
import { selectStale } from "./prune.mjs"

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..")

function readEnv(file) {
  const path = resolve(root, file)
  if (!existsSync(path)) return {}
  const out = {}
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/)
    if (m) out[m[1]] = m[2].trim().replace(/^["']|["']$/g, "")
  }
  return out
}

const env = { ...readEnv(".env"), ...readEnv(".env.production"), ...process.env }
const url = env.VITE_SUPABASE_URL
const key = env.SUPABASE_SERVICE_ROLE_KEY

const die = (msg) => {
  console.error(`\n✖ ${msg}\n`)
  process.exit(1)
}

if (!url) die("No VITE_SUPABASE_URL in .env.production. Nothing to back up.")
if (!key) {
  die(
    "No SUPABASE_SERVICE_ROLE_KEY found.\n\n" +
      "  Get it from the Supabase Dashboard → Settings → API → service_role,\n" +
      "  then add this line to Ortex.Admin/.env.production:\n\n" +
      "    SUPABASE_SERVICE_ROLE_KEY=eyJ...\n\n" +
      "  It is not VITE_-prefixed, so it never reaches the browser bundle.",
  )
}

// Where to write. Default is backups/ next to the app; --out overrides so the
// file can land straight on a synced or remote drive.
const outFlag = process.argv.indexOf("--out")
const outDir = outFlag > -1 ? process.argv[outFlag + 1] : resolve(root, "backups")
if (!outDir || outDir.startsWith("--")) die("--out needs a folder.")
const stamp = new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-")
const file = resolve(outDir, `ortex-${stamp}.json`)

const supabase = createClient(url, key, { auth: { persistSession: false } })

const reader = (table, key) => async (from, to) => {
  let query = supabase.from(table).select("*", { count: "exact" })
  for (const column of key) query = query.order(column)
  const { data, error, count } = await query.range(from, to)
  if (error) throw new Error(error.message || error.code || "read refused")
  return { rows: data, total: count }
}

const ref = url.replace(/^https:\/\//, "").split(".")[0]
console.log(`Backing up project "${ref}"\n`)

const takenAt = new Date().toISOString()
const failed = []
const tables = { ...BACKUP_TABLES }

// Ask the live project what it holds, so a table nobody listed is saved too.
try {
  const res = await fetch(`${url}/rest/v1/`, { headers: { apikey: key, Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(30_000) })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const extra = unlistedTables(await res.json())
  Object.assign(tables, extra)
  if (Object.keys(extra).length) console.log(`  Not in scripts/backupTables.mjs, saved anyway: ${Object.keys(extra).join(", ")}\n`)
} catch (err) {
  failed.push(`the list of live tables (${err.message})`)
}

// Four at a time: the database is about 330 ms away.
const saved = {}
const queue = Object.entries(tables)
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [table, tableKey] = next
      try {
        saved[table] = await readTable(reader(table, tableKey), tableKey)
        console.log(`  ${String(saved[table].length).padStart(6)}  ${table}`)
      } catch (err) {
        failed.push(`${table} (${err.message})`)
        console.log(`  FAILED  ${table}: ${err.message}`)
      }
    }
  }),
)

// An incomplete run never looks like a backup: it goes to one fixed name that
// --keep does not count, replaced by the next incomplete run. The file is
// written under a temporary name first, so a crash or a full disk cannot leave
// half a file under a backup's name.
mkdirSync(outDir, { recursive: true })
const target = failed.length ? resolve(outDir, "incomplete-latest.json") : file
const temp = `${target}.tmp`
const names = Object.keys(tables).filter((table) => saved[table])
const out = openSync(temp, "w")
writeFileSync(out, `{"takenAt":${JSON.stringify(takenAt)},"project":${JSON.stringify(ref)},"failed":${JSON.stringify(failed)},"tables":{`)
names.forEach((table, i) => {
  writeFileSync(out, `${i ? "," : ""}\n${JSON.stringify(table)}:[`)
  saved[table].forEach((row, j) => writeFileSync(out, `${j ? "," : ""}\n${JSON.stringify(row)}`))
  writeFileSync(out, "]")
})
writeFileSync(out, "\n}}\n")
fsyncSync(out)
closeSync(out)
renameSync(temp, target)

if (failed.length) {
  die(
    `BACKUP INCOMPLETE. Not saved:\n${failed.map((f) => `    ${f}`).join("\n")}\n\n` +
      `  What could be read is in ${target}.\n  Older backups were left alone. Fix the cause and run it again.`,
  )
}

const total = names.reduce((sum, table) => sum + saved[table].length, 0)
const mb = (statSync(target).size / 1024 / 1024).toFixed(2)
console.log(`\n✔ ${total} rows, all ${names.length} tables → ${target} (${mb} MB)`)

// Retention. A scheduled backup with no cleanup fills the disk, so --keep N prunes
// the oldest dumps once the new one is safely written. Pruning happens AFTER
// the write, never before: a failed run must not delete the history that is
// standing in for it. Which files go is decided by selectStale() in prune.mjs,
// kept separate and tested because it is the one thing here that deletes data
// unattended.
const keepFlag = process.argv.indexOf("--keep")
if (keepFlag > -1) {
  const raw = process.argv[keepFlag + 1]
  const keep = Number(raw)
  if (!Number.isInteger(keep) || keep < 1) die(`--keep needs a positive whole number, got "${raw}"`)
  const stale = selectStale(readdirSync(outDir), keep)
  for (const f of stale) unlinkSync(resolve(outDir, f))
  if (stale.length) console.log(`  Pruned ${stale.length} older backup(s), keeping the newest ${keep}.`)
}

console.log(`\nKeep a copy off this machine. Uploading it to your Hostinger storage is enough.`)
