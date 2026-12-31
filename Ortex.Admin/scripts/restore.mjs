// Put a backup (npm run backup) into an EMPTY database, or prove that one can be.
//
//   npm run restore:check                    # newest backup, into a throwaway database in memory
//   npm run restore:check -- <file.json>
//   npm run restore -- <file.json> --db "postgres://postgres:PASSWORD@db.<new-ref>.supabase.co:5432/postgres"
//
// A real restore, step by step, is in docs/RESTORE.md. The target must already have every
// migration (npm run provision) and no business records: a database that holds invoices,
// customers or payments is refused, so this can never overwrite the live one.
//
// The rows go in exactly as saved, with triggers and foreign keys off for the load (a
// payment must not notify anyone or be numbered again), in one transaction: all or nothing.
// Every table is then read back and compared with the file, row by row.
//
// Not in a backup: passwords, two-step codes and uploaded files. The sign-in accounts are
// made again with the same ids and emails; each person sets a new password with "Forgot
// password". Photos and attachments live in Supabase Storage.
import { readFileSync, readdirSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const CHUNK = 500
// Tables a later migration removed on purpose (0093): their rows stay in the file and are reported.
const RETIRED = ["social", "social_connections"]
const q = (name) => `"${String(name).replaceAll('"', '""')}"`

/** `query(sql, params)` resolves to { rows }. Returns { tables, rows, skipped }; throws, with nothing written, on any problem. */
export async function restore(query, backup) {
  if (backup.failed?.length) throw new Error(`This backup is incomplete (${backup.failed.join(", ")}). Use another one.`)
  const names = Object.keys(backup.tables || {})
  if (!names.length) throw new Error("This file holds no tables.")

  const exists = new Set((await query("select tablename from pg_tables where schemaname = 'public'")).rows.map((r) => r.tablename))
  for (const t of ["invoices", "customers", "quotations", "payments"]) {
    if (exists.has(t) && Number((await query(`select count(*) n from public.${q(t)}`)).rows[0].n) > 0) throw new Error(`The target database already has ${t}. A restore only goes into an empty one.`)
  }
  const skipped = names.filter((t) => !exists.has(t))
  const lost = skipped.filter((t) => backup.tables[t].length && !RETIRED.includes(t))
  if (lost.length) throw new Error(`The target has no table for: ${lost.join(", ")}. Apply every migration first.`)
  const tables = names.filter((t) => exists.has(t))

  await query("begin")
  try {
    await query("set local session_replication_role = replica")
    await query("set local timezone = 'UTC'") // times read back as the backup wrote them
    for (const t of tables) await query(`delete from public.${q(t)}`) // what the migrations seeded
    const people = (backup.tables.profiles || []).map(({ id, email, name, created_at }) => ({ id, email, name, created_at }))
    await query(
      `insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
       select (p ->> 'id')::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', p ->> 'email', now(), coalesce((p ->> 'created_at')::timestamptz, now()), now(),
              '{"provider":"email","providers":["email"]}', jsonb_build_object('name', p ->> 'name')
         from jsonb_array_elements($1::jsonb) p on conflict (id) do nothing`,
      [JSON.stringify(people)],
    )
    let rows = 0
    for (const t of tables) {
      const cols = (await query("select column_name from information_schema.columns where table_schema = 'public' and table_name = $1 and is_generated = 'NEVER' order by ordinal_position", [t])).rows.map((r) => r.column_name)
      const saved = backup.tables[t]
      const unknown = Object.keys(saved[0] || {}).filter((c) => !cols.includes(c))
      const generated = unknown.length ? (await query("select column_name from information_schema.columns where table_schema = 'public' and table_name = $1 and is_generated <> 'NEVER'", [t])).rows.map((r) => r.column_name) : []
      const gone = unknown.filter((c) => !generated.includes(c))
      if (gone.length) throw new Error(`${t} has no column ${gone.join(", ")} in the target. Apply the migrations of the backup's date.`)
      // A column added after the backup keeps its default.
      const use = saved.length ? cols.filter((c) => c in saved[0]) : cols
      for (let i = 0; i < saved.length; i += CHUNK) {
        await query(
          `insert into public.${q(t)} (${use.map(q).join(", ")}) overriding system value select ${use.map((c) => `r.${q(c)}`).join(", ")} from jsonb_populate_recordset(null::public.${q(t)}, $1::jsonb) r`,
          [JSON.stringify(saved.slice(i, i + CHUNK))],
        )
      }
      await compare(query, t, saved)
      rows += saved.length
    }
    // Counters behind serial ids continue after the highest one restored.
    await query(`do $$ declare s record; begin
      for s in select c.table_name t, c.column_name k, pg_get_serial_sequence('public.' || quote_ident(c.table_name), c.column_name) seq
                 from information_schema.columns c join pg_tables p on p.schemaname = 'public' and p.tablename = c.table_name
                where c.table_schema = 'public' and pg_get_serial_sequence('public.' || quote_ident(c.table_name), c.column_name) is not null loop
        execute format('select setval(%L, coalesce((select max(%I) from public.%I), 0) + 1, false)', s.seq, s.k, s.t);
      end loop; end $$`)
    await query("commit")
    return { tables: tables.length, rows, skipped }
  } catch (err) {
    await query("rollback").catch(() => {})
    throw err
  }
}

// Every saved row is there, with the same values, and nothing else is.
async function compare(query, table, saved) {
  const back = (await query(`select to_jsonb(t) r from public.${q(table)} t`)).rows.map((x) => (typeof x.r === "string" ? JSON.parse(x.r) : x.r))
  if (back.length !== saved.length) throw new Error(`${table}: ${saved.length} rows saved, ${back.length} restored`)
  const only = Object.keys(saved[0] || {})
  const pick = (row) => Object.fromEntries(only.map((c) => [c, row[c]]))
  const print = (row) => JSON.stringify(sorted(row))
  const left = new Map()
  for (const row of back) left.set(print(pick(row)), (left.get(print(pick(row))) || 0) + 1)
  for (const row of saved) {
    const k = print(row)
    if (!left.get(k)) throw new Error(`${table}: a row came back different (${JSON.stringify(row.id ?? row.key ?? Object.values(row)[0])})`)
    left.set(k, left.get(k) - 1)
  }
}
const sorted = (v) => (Array.isArray(v) ? v.map(sorted) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v)

export const newestBackup = (dir) => {
  const files = readdirSync(dir).filter((f) => /^ortex-\d{4}-.*\.json$/.test(f)).sort()
  return files.length ? resolve(dir, files.at(-1)) : null
}

async function main() {
  const args = process.argv.slice(2)
  const at = args.indexOf("--db")
  const db = at > -1 ? args[at + 1] : null
  const check = args.includes("--check")
  const named = args.find((a, i) => !a.startsWith("--") && (at < 0 || i !== at + 1))
  if (!check && !db) throw new Error('Say where to restore: --db "postgres://…" (see docs/RESTORE.md), or run npm run restore:check.')
  if (!check && !named) throw new Error("Name the backup file to restore.")
  const file = named ? resolve(named) : newestBackup(resolve(root, "backups"))
  if (!file) throw new Error("There is no backup in backups/.")
  const backup = JSON.parse(readFileSync(file, "utf8"))
  console.log(`${check ? "Checking" : "Restoring"} ${file}\n  taken ${backup.takenAt}, project ${backup.project}`)

  let query, close
  if (check) {
    const { buildDb } = await import("../supabase/qa/db.mjs")
    const { db: mem, failed } = await buildDb()
    if (failed.length) throw new Error(`The test database did not build: ${failed[0].file}: ${failed[0].error}`)
    query = (sql, params) => mem.query(sql, params)
    close = () => mem.close()
  } else {
    if (backup.project && db.includes(backup.project)) throw new Error("That is the project this backup was taken from. Restore into a new project.")
    const { default: pg } = await import("pg")
    const client = new pg.Client({ connectionString: db, ssl: /localhost|127\.0\.0\.1/.test(db) ? false : { rejectUnauthorized: false } })
    await client.connect()
    query = (sql, params) => client.query(sql, params)
    close = () => client.end()
  }
  try {
    const r = await restore(query, backup)
    console.log(`\n✔ ${r.rows} rows in ${r.tables} tables ${check ? "can be restored" : "restored"}, every row compared with the file.${r.skipped.length ? `\n  Left out, retired tables: ${r.skipped.map((t) => `${t} (${backup.tables[t].length} rows)`).join(", ")}` : ""}`)
  } finally {
    await close()
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(`\n✖ ${err.message}\n`)
    process.exit(1)
  })
}
