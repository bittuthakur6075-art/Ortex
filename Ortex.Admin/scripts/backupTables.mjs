// What a backup must hold, and how one table is read completely.
//
// Kept apart from backup.mjs so both can be tested: `npm run test:db` compares
// BACKUP_TABLES with the tables the migrations really create (a new table that
// is not listed here fails CI), and backupTables.test.js covers the reading.

// Every table in the public schema with its primary key. The key is the page
// order: without one, Postgres may return the same row on two pages and leave
// another out.
export const BACKUP_TABLES = {
  // Sales, catalogue and money
  products: ["id"],
  categories: ["id"],
  work: ["id"],
  customers: ["id"],
  enquiries: ["id"],
  leads: ["id"],
  quotations: ["id"],
  invoices: ["id"],
  payments: ["id"],
  sequences: ["series"],
  // Company, people and access
  companies: ["id"],
  settings: ["id"],
  profiles: ["id"],
  role_permissions: ["role"],
  module_controls: ["key"],
  push_devices: ["token"],
  // Attendance and leave
  attendance_days: ["user_id", "day"],
  attendance_months: ["month"],
  attendance_overtime: ["user_id", "day"],
  attendance_people: ["user_id"],
  attendance_punches: ["id"],
  attendance_qr: ["site_id"],
  attendance_settings: ["id"],
  auto_present_spans: ["user_id", "from_day"],
  holidays: ["id"],
  leave_ledger: ["id"],
  leave_requests: ["id"],
  leave_types: ["code"],
  regularisations: ["id"],
  work_sites: ["id"],
  // Payroll
  employees: ["user_id"],
  loan_recoveries: ["id"],
  loans: ["id"],
  pay_runs: ["id"],
  payroll_audit: ["id"],
  payroll_settings: ["id"],
  payslips: ["id"],
  reimbursement_claims: ["id"],
  salary_components: ["code"],
  salary_revisions: ["id"],
  salary_templates: ["id"],
  // Chat, assistant and calls
  chat_conversations: ["id"],
  chat_members: ["conversation_id", "user_id"],
  chat_messages: ["id"],
  anu_bot_runs: ["job", "team", "day"],
  anu_bot_settings: ["id"],
  anu_knowledge: ["id"],
  anu_knowledge_version: ["id"],
  telecaller_calls: ["id"],
  telecaller_jobs: ["id"],
  // Marketing, automation, logs
  marketing: ["id"],
  automation_rules: ["id"],
  message_templates: ["id"],
  notifications: ["id"],
  whatsapp_logs: ["id"],
  ai_messages: ["id"],
  ai_usage: ["id"],
  user_activities: ["id"],
  event_logs: ["id"],
  audit_log: ["id"],
  rate_limits: ["key", "bucket"],
}

// Views: they show rows of the tables above, so there is nothing to save.
export const VIEWS = ["categories_public", "products_public", "settings_staff", "staff_directory"]

/**
 * Tables the live project has that BACKUP_TABLES does not, as { name: key }.
 * `spec` is the REST API's own description (OpenAPI), which marks a primary
 * key column with "<pk/>".
 */
export function unlistedTables(spec) {
  if (!spec?.definitions) throw new Error("the API description lists no tables")
  const out = {}
  for (const [name, def] of Object.entries(spec.definitions)) {
    if (name in BACKUP_TABLES || VIEWS.includes(name)) continue
    out[name] = Object.entries(def.properties || {})
      .filter(([, p]) => String(p.description || "").includes("<pk"))
      .map(([column]) => column)
  }
  return out
}

/**
 * Every row of one table, or an error: never a silent part of it.
 * `fetchPage(from, to)` returns { rows, total }, in primary-key order. The next
 * page starts after what really came back, because the server may cap a page
 * below what was asked for. A row deleted during the read shifts the pages, so
 * a short or repeated result is read again before it counts as a failure.
 */
export async function readTable(fetchPage, key, { pageSize = 1000, tries = 3 } = {}) {
  let problem = ""
  for (let attempt = 0; attempt < tries; attempt++) {
    const rows = []
    let expected = null
    for (;;) {
      const page = await fetchPage(rows.length, rows.length + pageSize - 1)
      if (!Number.isInteger(page.total)) throw new Error("the server gave no row count, so the read cannot be checked")
      expected ??= page.total
      rows.push(...page.rows)
      if (!page.rows.length || rows.length >= page.total) break
    }
    const distinct = key.length ? new Set(rows.map((r) => JSON.stringify(key.map((k) => r[k])))).size : rows.length
    if (rows.length >= expected && distinct === rows.length) return rows
    problem = `read ${distinct} different rows of ${expected}`
  }
  throw new Error(`${problem}, after ${tries} tries`)
}
