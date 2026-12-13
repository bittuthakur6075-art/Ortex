import { useState, useMemo } from "react"
import { emailFormatProblem } from "../../lib/validateDocument"
import { personNameProblem } from "../../lib/fieldRules"
import { toast } from "sonner"
import { ShieldCheck } from "../../components/ui/Icons"
import { Banner, Button, Input, Select, Field, Modal } from "../../components/ui/Ui"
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

  return (
    <Modal
      open
      onClose={onClose}
      dirty={dirty}
      width="max-w-lg"
      title={isEdit ? `Edit ${user.email}` : "Add user"}
      footer={
        <div className="flex w-full justify-end gap-2">
          <Button variant="outline" size="sm" onClick={onClose}>Cancel</Button>
          <Button size="sm" onClick={save} disabled={busy}>{busy ? "Saving…" : isEdit ? "Save changes" : "Create user"}</Button>
        </div>
      }
    >
      <div className="space-y-4">
        {!isEdit && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Email" required>
              <Input type="email" value={email} maxLength={254} onChange={(e) => setEmail(e.target.value)} placeholder="Enter email address" />
            </Field>
            <Field
              label="Temporary password"
              required
              hint={notify ? "Emailed to them; they change it in Settings" : "Share securely; they can change it in Settings"}
            >
              <div className="flex gap-2">
                <Input aria-label="Temporary password" autoComplete="off" spellCheck={false} value={password} onChange={(e) => setPassword(e.target.value)} />
                <Button type="button" variant="outline" size="sm" onClick={() => setPassword(randomPassword())}>New</Button>
              </div>
            </Field>
          </div>
        )}
        {!isEdit && (
          <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border bg-muted/40 px-3 py-2.5">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 rounded border-border accent-primary"
              checked={notify}
              onChange={(e) => setNotify(e.target.checked)}
            />
            <span className="text-sm">
              <span className="font-medium text-foreground">Email them their sign-in details</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                Sends the console link, their email and this password. A password sent by email stays
                in that inbox, so the message tells them to change it, and they can sign in with a
                one-time code instead.
              </span>
            </span>
          </label>
        )}
        <Field label="Full name">
          <Input value={name} maxLength={200} onChange={(e) => setName(e.target.value)} placeholder="Enter full name" />
        </Field>
        <Field label="Role">
          <Select value={role} onChange={(e) => setRole(e.target.value)} disabled={roleLocked}>
            {roleChoices.map((r) => (
              <option key={r} value={r}>{roleLabel(r)}</option>
            ))}
          </Select>
          <p className="mt-1.5 text-xs text-muted-foreground">
            {isEdit && isOwner(user) ? "The Owner. Full access, and nobody can change this account's role or access." : ROLE_DESCRIPTION[role]}
          </p>
          {!roleLocked && isSuperAdmin(role) && (
            <Banner tone="warning" className="mt-2">
              A Super Admin can change every setting, see payroll and manage everyone except the Owner.
            </Banner>
          )}
        </Field>

        {companiesOn && (
          <div>
            <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Companies</span>
            {isSuperAdmin(role) ? (
              <p className="rounded-lg bg-primary/5 px-3 py-2.5 text-sm text-muted-foreground">A Super Admin works in every company.</p>
            ) : canSetCompanies ? (
              <div className="space-y-2">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {companyRows.map((c) => (
                    <label key={c.id} className="flex cursor-pointer items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm text-foreground hover:bg-muted/50">
                      <input type="checkbox" className="h-4 w-4 shrink-0 rounded border-border accent-primary" checked={companies.includes(c.id)} onChange={() => toggleCompany(c.id)} />
                      <span className="min-w-0 flex-1 truncate">{c.name}</span>
                      {companies[0] === c.id ? (
                        <span className="text-xs font-medium text-primary">Default</span>
                      ) : companies.includes(c.id) ? (
                        <button type="button" onClick={(e) => (e.preventDefault(), makeDefault(c.id))} className="text-xs font-medium text-primary hover:underline">
                          Make default
                        </button>
                      ) : null}
                    </label>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">Their leads, customers, quotations, invoices and payments come from these companies. The default is where their new records go.</p>
              </div>
            ) : (
              <p className="rounded-lg bg-subtle px-3 py-2.5 text-sm text-muted-foreground">
                {(user?.companies || []).map(companyName).join(", ") || "Ortex Industries"}. Only the Super Admin changes this.
              </p>
            )}
          </div>
        )}

        <div>
          <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {isAdmin(role) ? "Module access" : "Module access (role + extras)"}
          </span>
          {isAdmin(role) ? (
            <p className="flex items-center gap-2 rounded-lg bg-primary/5 px-3 py-2.5 text-sm text-muted-foreground">
              <ShieldCheck className="h-4 w-4 text-primary" />
              {isSuperAdmin(role)
                ? "A Super Admin has access to everything."
                : "Admins open every module the Super Admin has not taken off the Admin role. The Super Admin sets this, and any extra for one Admin, in Control centre, Modules & roles."}
            </p>
          ) : (
            <div className="space-y-3">
              {moduleSections.map(([section, items]) => {
                const allOn = items.every((m) => modules.includes(m.key))
                return (
                  <div key={section}>
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="text-xs font-semibold text-foreground">{section}</span>
                      <button
                        type="button"
                        onClick={() => toggleSection(items)}
                        className="text-xs font-medium text-primary hover:underline"
                      >
                        {allOn ? "Clear" : "Select all"}
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {items.map((m) => (
                        <label
                          key={m.key}
                          className="flex cursor-pointer items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm text-foreground hover:bg-muted/50"
                        >
                          <input
                            type="checkbox"
                            className="h-4 w-4 shrink-0 rounded border-border accent-primary"
                            checked={effective.includes(m.key)}
                            // Granted by the role: changed in Control centre, Modules & roles, for everyone in it.
                            disabled={roleGrants.includes(m.key) || locked(m.key)}
                            onChange={() => toggleModule(m.key)}
                          />
                          {/* The registry labels carry their section ("CRM · Pipeline"),
                              which is redundant once they sit under that heading. */}
                          {m.label.replace(/^[^·]+·\s*/, "")}
                          {locked(m.key) && !roleGrants.includes(m.key) && (
                            <span className="ml-auto text-xs text-muted-foreground">Super Admin</span>
                          )}
                        </label>
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
          {!isAdmin(role) && (
            <p className="mt-1.5 text-xs text-muted-foreground">
              Dashboard and their own attendance are always available. Locked ticks come from the {roleLabel(role)} role
              and are changed for everyone in it in Control centre, Modules &amp; roles; the others are extras for this
              person only. {effective.length ? `Can open: ${effective.map(moduleLabel).join(", ")}.` : "No other sections."}
            </p>
          )}
        </div>

        {isEdit && (
          <label className="flex items-center gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-border accent-primary"
              checked={active}
              onChange={(e) => setActive(e.target.checked)}
              disabled={activeLocked}
            />
            Account active {activeLocked
              ? <span className="text-xs text-muted-foreground">(can't disable yourself)</span>
              : <span className="text-xs text-muted-foreground">(unticking hides every module; use the row menu to block sign-in too)</span>}
          </label>
        )}
      </div>
    </Modal>
  )
}
