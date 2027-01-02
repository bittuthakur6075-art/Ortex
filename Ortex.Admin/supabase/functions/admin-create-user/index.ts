// Edge Function: admin-create-user
//
// Creates a new auth user (email + password + role + module access, and the
// companies they work in: `companies`, Super Admin only, default ["ortex"]). Callable
// ONLY by a signed-in admin — the caller's JWT is checked against their profile
// role before the service-role key is used to create the user. This is the only
// supported way to mint a console login; there is no public signup.
//
// Deploy:  supabase functions deploy admin-create-user
// (SUPABASE_URL / SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY are injected
//  automatically by the platform — no manual secrets needed.)

import { createClient } from "https://esm.sh/@supabase/supabase-js@2"
import { cors, json } from "../_shared/http.ts"
import { actingClient, checkCompanies, COMPANIES_SUPER_ADMIN_ONLY, nameUserLog, OWNER_ONLY, requireStaff } from "../_shared/auth.ts"
import { withinUserQuota, QUOTA_MESSAGE } from "../_shared/guard.ts"

// What a new login can be given, and by whom (migrations 0032, 0067): any
// Super Admin creates an Admin, only the Owner creates a Super Admin. Nobody is
// ever created as the Owner.
const CREATABLE = ["super_admin", "admin", "accounts", "sales", "staff"]
const ROLE_LABEL: Record<string, string> = {
  super_admin: "Super Admin",
  admin: "Admin",
  accounts: "Accounts",
  sales: "Sales Executive",
  staff: "Staff",
}
import { consoleUrl, isMailerConfigured, sendMail } from "../_shared/mailer.ts"
import { inviteEmail } from "../_shared/emails.ts"

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors })

  try {
    const url = Deno.env.get("SUPABASE_URL")!
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!

    // 1) Identify the caller and confirm they are an active admin.
    const staff = await requireStaff(req, ["admin"], "Admin access required")
    if (staff instanceof Response) return staff
    if (!(await withinUserQuota("admin-create-user", staff.userId, 15, 100))) return json({ error: QUOTA_MESSAGE }, 429)

    // 2) Validate input.
    const { email, password, name, role, modules, companies, notify = true, moduleLabels = [] } = await req.json()
    if (!email || !password) return json({ error: "Email and password are required" }, 400)
    if (String(password).length < 8) return json({ error: "Password must be at least 8 characters" }, 400)
    if (!CREATABLE.includes(role)) {
      return json({ error: "Role must be Super Admin, Admin, Accounts, Sales Executive or Staff" }, 400)
    }
    if (role === "super_admin" && !staff.isOwner) return json({ error: OWNER_ONLY }, 403)
    if (role === "admin" && staff.role !== "super_admin") {
      return json({ error: "Only the Super Admin can create an Admin" }, 403)
    }
    // 0086: payroll, leave balances and modules switched off for Admins are the
    // Super Admin's to give, by role (Accounts carries payroll) or by module.
    if (staff.role !== "super_admin") {
      const { data: refusal, error: refusalErr } = await createClient(url, service).rpc("admin_grant_refusal", {
        p_actor: staff.userId,
        p_role: role,
        p_modules: Array.isArray(modules) ? modules : [],
      })
      if (refusalErr) return json({ error: "Could not check the access you are giving. Try again." }, 500)
      if (refusal) return json({ error: refusal }, 403)
    }
    // Which companies they work in (0075): the Super Admin's choice, else Ortex. An
    // Admin outside Ortex gives their own first company, never one they cannot open.
    let companyList = ["ortex"]
    if (staff.role !== "super_admin") {
      const { data: own, error: ownErr } = await staff.db.from("profiles").select("companies").eq("id", staff.userId).maybeSingle()
      if (ownErr) return json({ error: "Could not check your companies. Try again." }, 500)
      const mine = Array.isArray(own?.companies) ? own.companies.filter((c: unknown) => typeof c === "string" && c) : []
      if (!mine.length) return json({ error: "You do not work in any company yet. Ask the Super Admin." }, 403)
      if (!mine.includes("ortex")) companyList = [mine[0]]
    }
    if (companies !== undefined) {
      if (staff.role !== "super_admin") return json({ error: COMPANIES_SUPER_ADMIN_ONLY }, 403)
      const checked = await checkCompanies(staff.db, companies)
      if (typeof checked === "string") return json({ error: checked }, 400)
      companyList = checked
    }

    // 3) Create the user with the service-role key. The signup trigger seeds a
    //    least-privileged profile (sales / no modules) — it deliberately ignores
    //    user_metadata, since that is attacker-controlled on a public signup.
    const admin = actingClient(url, service, staff.userId)
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { name: name ?? "" },
    })
    if (error) return json({ error: error.message }, 400)

    const id = data.user?.id
    if (!id) return json({ error: "User created but no id returned" }, 500)

    // 4) Grant the requested role/modules and activate the account — only
    //    reachable behind the admin check above. Service-role client bypasses
    //    RLS. Profiles are created inactive (migration 0015) so that an
    //    uninvited public signup never passes is_active_staff().
    //    The profile row is created by the on_auth_user_created trigger; select
    //    it back so a missing row (trigger absent on this environment) is an
    //    error rather than a silently inactive login.
    const { data: granted, error: grantErr } = await admin
      .from("profiles")
      .update({ role, modules: Array.isArray(modules) ? modules : [], companies: companyList, active: true, must_change_password: true, created_by: staff.userId })
      .eq("id", id)
      .select("id")
    if (grantErr || !granted?.length) {
      // Don't leave a half-provisioned login behind.
      await admin.auth.admin.deleteUser(id)
      const reason = grantErr
        ? grantErr.message
        : "profile row was not created (is the on_auth_user_created trigger installed?)"
      return json({ error: `Could not apply role: ${reason}` }, 500)
    }

    await nameUserLog(admin, id, "insert", staff.userId)

    // 5) Tell the new user they have an account, and how to get in.
    //
    //    Deliberately after the account is fully provisioned, and deliberately
    //    non-fatal: the login exists and works whether or not the mail lands.
    //    Failing the whole request over a mail error would leave the admin
    //    thinking nothing happened, and a retry would collide on the email.
    //    The response says what actually happened so the UI can be honest.
    let emailed = false
    let emailError: string | null = null
    if (notify) {
      if (!isMailerConfigured()) {
        emailError = "SMTP secrets are not set on this project (SMTP_HOST / SMTP_USER / SMTP_PASS)"
      } else {
        try {
          await sendMail({
            to: email,
            subject: "Your Ortex console account",
            html: inviteEmail({
              email,
              password,
              name,
              roleLabel: ROLE_LABEL[role] || role,
              modules: Array.isArray(moduleLabels) ? moduleLabels : [],
              url: consoleUrl(),
            }),
          })
          emailed = true
        } catch (e) {
          emailError = String((e as Error)?.message ?? e)
        }
      }
    }

    return json({ ok: true, id, companies: companyList, emailed, emailError })
  } catch (e) {
    return json({ error: String((e as Error)?.message ?? e) }, 500)
  }
})
