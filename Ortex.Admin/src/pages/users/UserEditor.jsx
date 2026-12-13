import { useState, useMemo } from "react"
import { emailFormatProblem } from "../../lib/validateDocument"
import { personNameProblem } from "../../lib/fieldRules"
import { toast } from "sonner"
import { ShieldCheck } from "../../components/ui/Icons"
import { Banner, Button, Input, Field, Drawer } from "../../components/ui/Ui"
import { cn } from "../../lib/cn"
import { updateProfile, createUser, setUserActive, setUserCompanies } from "../../services/users"
import { useCompany } from "../../hooks/useCompany"
import { ASSIGNABLE_MODULES } from "../../data/domain/modules"
import { assignableRoles, isAdmin, isOwner, isSuperAdmin, moduleLabel, ROLE_DESCRIPTION, roleLabel } from "../../lib/roles"
import { useProfile } from "../../hooks/useProfile"
import { useRolePermissions } from "../../hooks/useRolePermissions"
import { randomPassword, moduleLockedFor, roleLockedFor } from "./helpers"
import { friendlyError } from "../../lib/friendlyError"

// The create/edit dialog for a console account. Lives beside the Users page
// rather than inside it because the user detail page opens the same dialog:
// role and module access must be edited in exactly one place, or the two
// screens drift into two different ideas of what a role grants.

export default function UserEditor({ user, selfId, onClose, onSaved }) {
  const viewer = useProfile()
  const { grants } = useRolePermissions()
  const isEdit = Boolean(user)
  const isSelf = isEdit && user.id === selfId
  // Nobody changes their own role, nobody changes the Owner's (permanent), and
  // only the Owner makes or removes a Super Admin (migration 0067).
  const roleLocked = isSelf || isOwner(user) || (isEdit && isSuperAdmin(user) && !isOwner(viewer))
  // Nobody deactivates the Owner, themselves included.
  const activeLocked = isSelf || isOwner(user)
  // A role whose grants carry a Super Admin-only module (Accounts carries
  // payroll) is the Super Admin's to give; a person keeps the one they have.
  const roleChoices = roleLocked
    ? [user.role]
    : assignableRoles(viewer).filter((r) => r === user?.role || !roleLockedFor(viewer, r, grants))
  const [email, setEmail] = useState(user?.email || "")
  const [password, setPassword] = useState(isEdit ? "" : randomPassword())
  const [name, setName] = useState(user?.name || "")
  const [role, setRole] = useState(user?.role || "sales")
  // This person's EXTRA sections, on top of what their role grants (0032).
  const [modules, setModules] = useState(user?.modules || [])
  const roleGrants = isAdmin(role) ? [] : grants[role] || []
  // Minus what the Super Admin hid from this person on Modules → People (0055).
  const effective = [...new Set([...roleGrants, ...modules])].filter((k) => !(user?.modules_hidden || []).includes(k))
  // The companies this person works in (0075), their default first. Only the
  // Super Admin changes them; an Admin sees them. A Super Admin works in all.
  const { all: companyRows } = useCompany()
  const companiesOn = companyRows.length > 0
  const canSetCompanies = isSuperAdmin(viewer) && !isSuperAdmin(role)
  const [companies, setCompanies] = useState(user?.companies?.length ? user.companies : companyRows[0] ? [companyRows[0].id] : ["ortex"])
  const companiesChanged = JSON.stringify(companies) !== JSON.stringify(user?.companies || [])
  const toggleCompany = (id) => setCompanies((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]))
  const makeDefault = (id) => setCompanies((c) => [id, ...c.filter((x) => x !== id)])
  const companyName = (id) => companyRows.find((c) => c.id === id)?.name || id
  const [active, setActive] = useState(user?.active ?? true)
  const [notify, setNotify] = useState(true)
  const [busy, setBusy] = useState(false)
  // What the form held when it opened: Escape or the scrim asks before losing edits.
  const snapshot = JSON.stringify({ email, name, role, modules, companies, active })
  const [opened] = useState(snapshot)
  const dirty = snapshot !== opened

  // Payroll, leave balances and modules kept from Admins are the Super Admin's
  // to give or take (the database refuses the same).
  const locked = (key) => moduleLockedFor(viewer, key)
  const toggleModule = (key) => {
    if (locked(key)) return
    setModules((m) => (m.includes(key) ? m.filter((k) => k !== key) : [...m, key]))
  }

  // Group the checklist the way the sidebar is grouped, so granting access maps
  // onto how people actually describe the app ("give them CRM") rather than a
  // flat wall of twelve checkboxes.
  const moduleSections = useMemo(() => {
    const bySection = new Map()
    for (const m of ASSIGNABLE_MODULES) {
      if (!bySection.has(m.section)) bySection.set(m.section, [])
      bySection.get(m.section).push(m)
    }
    return [...bySection.entries()]
  }, [])

  const toggleSection = (items) => {
    const keys = items.map((m) => m.key).filter((k) => !locked(k))
    const allOn = keys.every((k) => modules.includes(k))
    setModules((m) => (allOn ? m.filter((k) => !keys.includes(k)) : [...new Set([...m, ...keys])]))
  }

  const save = async () => {
    if (!isEdit && (!email.trim() || !password)) return toast.error("Email and password are required")
    if (!isEdit && emailFormatProblem(email)) return toast.error(emailFormatProblem(email))
    if (!name.trim()) return toast.error("Enter the person's full name")
    if (personNameProblem(name)) return toast.error(personNameProblem(name))
    if (!isEdit && password.length < 8) return toast.error("Password must be at least 8 characters")
    if (isSelf && role !== user.role) return toast.error("You can't change your own role")
    if (isSelf && !active) return toast.error("You can't disable your own account")
    if (companiesOn && canSetCompanies && !companies.length) return toast.error("Tick at least one company")
    setBusy(true)
    try {
      if (isEdit) {
        // Name, role and modules are a plain profiles write. The active flag is
        // NOT: disabling an account is profiles.active *and* an auth ban, and
        // only the Edge Function can set the ban. Writing the column alone left
        // a re-enabled user reading "Active" here while every sign-in, password
        // or emailed code, was still refused by the ban nobody had lifted.
        await updateProfile(user.id, { name, role, modules })
        if (companiesOn && canSetCompanies && companiesChanged) {
          const res = await setUserCompanies(user.id, companies)
          if (res.error) {
            toast.error(res.error)
            setBusy(false)
            return
          }
        }
        if (Boolean(user.active) !== Boolean(active)) {
          const res = await setUserActive(user.id, active)
          if (res.error) {
            toast.error(res.error, { duration: res.reverted || res.notDeployed ? 15000 : 6000 })
            setBusy(false)
            return
          }
        }
        toast.success("User updated")
      } else {
        const res = await createUser({
          email: email.trim(),
          password,
          name,
          role,
          modules,
          // The Super Admin's alone; the function defaults everyone else to Ortex.
          ...(companiesOn && canSetCompanies ? { companies } : {}),
          notify,
          // Sent so the email can list access in the same words the console
          // uses, without the function needing to know the module registry.
          moduleLabels: isAdmin(role) ? ["Every module"] : effective.map(moduleLabel),
        })
        if (res.error) {
          toast.error(res.error)
          setBusy(false)
          return
        }
        if (!notify) {
          toast.success(`User ${email} created. Share the password securely.`)
        } else if (res.emailed) {
          toast.success(`User ${email} created and emailed their details`)
        } else {
          // The account exists; only the mail failed. Say so plainly, because
          // the admin is now the only route those credentials have.
          toast.warning(`User ${email} created, but the email failed. Share the password manually.`, {
            description: res.emailError || undefined,
            duration: 12000,
          })
        }
      }
      onSaved()
    } catch (e) {
      toast.error(friendlyError(e, "Save failed"))
      setBusy(false)
    }
  }

  const CHECK = "h-4 w-4 shrink-0 rounded border-border accent-primary"
  const tick = "flex cursor-pointer items-center gap-2.5 rounded-xl border border-input bg-card px-3.5 py-2.5 text-[14px] text-foreground transition-colors hover:bg-subtle has-[:checked]:border-primary/40 has-[:checked]:bg-primary/5 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-70"

  return (
    <Drawer
      open
      onClose={onClose}
      dirty={dirty}
      width="max-w-xl"
      title={isEdit ? "Edit user" : "Add user"}
      subtitle={isEdit ? user.email : "Make a login for someone in your team. It takes four short steps."}
      footer={
        <div className="flex w-full items-center justify-end gap-2.5 max-sm:flex-col-reverse max-sm:[&>*]:w-full">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={busy}>{busy ? "Saving…" : isEdit ? "Save changes" : "Create user"}</Button>
        </div>
      }
    >
      <div className="space-y-7">
        <FormBlock title="1. Who are they?">
          <Field label="Full name" required>
            <Input value={name} maxLength={200} onChange={(e) => setName(e.target.value)} placeholder="For example, Ravi Kumar" autoComplete="off" />
          </Field>
          {!isEdit && (
            <Field label="Email" required hint="They sign in with this. It cannot be changed later.">
              <Input type="email" value={email} maxLength={254} onChange={(e) => setEmail(e.target.value)} placeholder="name@company.com" />
            </Field>
          )}
        </FormBlock>

        {!isEdit && (
          <FormBlock title="2. Their first sign-in" hint="They will choose their own password the first time they sign in.">
            <Field label="Temporary password" required>
              <div className="flex gap-2">
                <Input aria-label="Temporary password" autoComplete="off" spellCheck={false} className="font-mono" value={password} onChange={(e) => setPassword(e.target.value)} />
                <Button type="button" variant="outline" onClick={() => setPassword(randomPassword())}>New</Button>
              </div>
            </Field>
            <label className={tick + " items-start"}>
              <input type="checkbox" className={CHECK + " mt-1"} checked={notify} onChange={(e) => setNotify(e.target.checked)} />
              <span>
                <span className="font-medium">Email them the login details</span>
                <span className="mt-0.5 block text-[12px] leading-4 text-muted-foreground">
                  We send the link, their email and this password. Turn it off if you would rather tell them yourself.
                </span>
              </span>
            </label>
          </FormBlock>
        )}

        <FormBlock title="3. What is their job?" hint={isEdit && isOwner(user) ? "The Owner. Full access, and nobody can change this account's role or access." : "Pick the one that fits best. It decides most of what they can see and do."}>
          <div role="radiogroup" aria-label="Role" className="grid gap-2">
            {roleChoices.map((r) => {
              const on = role === r
              return (
                <label
                  key={r}
                  className={cn(
                    "flex cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-3 transition-colors",
                    on ? "border-primary/40 bg-primary/5" : "border-input bg-card hover:bg-subtle",
                    roleLocked && "cursor-not-allowed opacity-70",
                  )}
                >
                  <input type="radio" name="role" className="mt-1 h-4 w-4 shrink-0 accent-primary" checked={on} disabled={roleLocked} onChange={() => setRole(r)} />
                  <span className="min-w-0">
                    <span className="block text-[14px] font-semibold text-foreground">{roleLabel(r)}</span>
                    <span className="mt-0.5 block text-[12px] leading-4 text-muted-foreground">{ROLE_DESCRIPTION[r]}</span>
                  </span>
                </label>
              )
            })}
          </div>
          {!roleLocked && isSuperAdmin(role) && (
            <Banner tone="warning">A Super Admin can change every setting, see salaries and manage everyone except the Owner.</Banner>
          )}
        </FormBlock>

        {companiesOn && (
          <FormBlock title="Which companies do they work for?" hint="They only see leads, customers and bills of the companies you tick. New records go to the one marked Default.">
            {isSuperAdmin(role) ? (
              <p className="rounded-xl bg-primary/5 px-3.5 py-3 text-[14px] text-muted-foreground">A Super Admin works in every company.</p>
            ) : canSetCompanies ? (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {companyRows.map((c) => (
                  <label key={c.id} className={tick}>
                    <input type="checkbox" className={CHECK} checked={companies.includes(c.id)} onChange={() => toggleCompany(c.id)} />
                    <span className="min-w-0 flex-1 truncate">{c.name}</span>
                    {companies[0] === c.id ? (
                      <span className="text-[12px] font-medium text-primary">Default</span>
                    ) : companies.includes(c.id) ? (
                      <button type="button" onClick={(e) => (e.preventDefault(), makeDefault(c.id))} className="text-[12px] font-medium text-primary hover:underline">
                        Make default
                      </button>
                    ) : null}
                  </label>
                ))}
              </div>
            ) : (
              <p className="rounded-xl bg-subtle px-3.5 py-3 text-[14px] text-muted-foreground">
                {(user?.companies || []).map(companyName).join(", ") || "Ortex Industries"}. Only the Super Admin changes this.
              </p>
            )}
          </FormBlock>
        )}

        <FormBlock
          title={isAdmin(role) ? "What they can open" : "4. Anything extra? (optional)"}
          hint={isAdmin(role) ? undefined : `A ${roleLabel(role)} can already open the greyed-out sections. Tick any more this person needs. Their dashboard and own attendance are always open.`}
        >
          {isAdmin(role) ? (
            <p className="flex items-start gap-2.5 rounded-xl bg-primary/5 px-3.5 py-3 text-[14px] text-muted-foreground">
              <ShieldCheck className="mt-0.5 h-4 w-4 flex-none text-primary" />
              {isSuperAdmin(role)
                ? "A Super Admin has access to everything."
                : "Admins open every module the Super Admin has not taken off the Admin role. The Super Admin sets this, and any extra for one Admin, in Control centre, Modules & roles."}
            </p>
          ) : (
            <details className="group rounded-xl border border-input bg-card" open={isEdit}>
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3.5 py-3 text-[14px] font-medium text-foreground">
                <span>{modules.length ? `${modules.length} extra section${modules.length === 1 ? "" : "s"} ticked` : "Show the list of sections"}</span>
                <span className="text-[12px] text-primary group-open:hidden">Show</span>
                <span className="hidden text-[12px] text-primary group-open:inline">Hide</span>
              </summary>
            <div className="space-y-4 border-t border-border p-3.5">
              {moduleSections.map(([section, items]) => {
                const allOn = items.every((m) => modules.includes(m.key))
                return (
                  <div key={section}>
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-[12px] font-semibold uppercase tracking-[0.04em] text-muted-foreground">{section}</span>
                      <button type="button" onClick={() => toggleSection(items)} className="text-[12px] font-medium text-primary hover:underline">
                        {allOn ? "Clear" : "Select all"}
                      </button>
                    </div>
                    <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
                      {items.map((m) => (
                        <label key={m.key} className={tick}>
                          <input
                            type="checkbox"
                            className={CHECK}
                            checked={effective.includes(m.key)}
                            // Granted by the role: changed in Control centre, Modules & roles, for everyone in it.
                            disabled={roleGrants.includes(m.key) || locked(m.key)}
                            onChange={() => toggleModule(m.key)}
                          />
                          {/* The registry labels carry their section ("CRM · Pipeline"), redundant under that heading. */}
                          <span className="min-w-0 flex-1 truncate">{m.label.replace(/^[^·]+·\s*/, "")}</span>
                          {locked(m.key) && !roleGrants.includes(m.key) && <span className="text-[12px] text-muted-foreground">Super Admin</span>}
                        </label>
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
            </details>
          )}
          {!isAdmin(role) && (
            <p className="text-[12px] leading-4 text-muted-foreground">
              {effective.length ? `They will be able to open: ${effective.map(moduleLabel).join(", ")}.` : "No other sections yet."}
            </p>
          )}
        </FormBlock>

        {isEdit && (
          <FormBlock title="Is the account on?">
            <label className={tick + " items-start"}>
              <input type="checkbox" className={CHECK + " mt-1"} checked={active} onChange={(e) => setActive(e.target.checked)} disabled={activeLocked} />
              <span>
                <span className="font-medium">Account is active</span>
                <span className="mt-0.5 block text-[12px] leading-4 text-muted-foreground">
                  {activeLocked ? "You can't disable this account." : "Untick to hide every section from them. To stop them signing in as well, use the row menu."}
                </span>
              </span>
            </label>
          </FormBlock>
        )}
      </div>
    </Drawer>
  )
}

// One titled block of the form: a heading, what it is for, then its fields.
function FormBlock({ title, hint, children }) {
  return (
    <section className="space-y-3">
      <div>
        <h3 className="text-[16px] font-semibold leading-5 text-foreground">{title}</h3>
        {hint && <p className="mt-0.5 text-[12px] leading-4 text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </section>
  )
}
