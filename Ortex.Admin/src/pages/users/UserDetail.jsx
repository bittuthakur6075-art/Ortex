import { useCallback, useEffect, useMemo, useState } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { toast } from "sonner"
import { Avatar, Badge, Banner, Button, EmptyState, PageLoader } from "../../components/ui/Ui"
import { StatStrip } from "../../components/sales/CrmParts"
import { EditorHeader, Section } from "../../components/editors/DocumentEditorShell"
import { Clock, FileText, Pencil, ShieldCheck, Users as UsersIcon } from "../../components/ui/Icons"
import { formatDateTime, relativeTime } from "../../lib/format"
import { canManageUser, isAdmin, isSuperAdmin, moduleLabel, roleLabel, ROLE_TONE } from "../../lib/roles"
import { useProfile } from "../../hooks/useProfile"
import { ALL_MODULE_KEYS, reachableModules } from "../../data/domain/modules"
import { useModuleControls } from "../../hooks/useModuleControls"
import { useRolePermissions } from "../../hooks/useRolePermissions"
import { currentUserId } from "../../lib/auth"
import { getProfile } from "../../services/users"
import { useActorHistory } from "../../hooks/useActorHistory"
import { ACTION_TONE, ACTION_VERB, AUDIT_COLLECTIONS, changedFields, collectionLabel } from "../../lib/auditWords"
import RowActions from "./RowActions"
import { useCompany } from "../../hooks/useCompany"
import UserEditor from "./UserEditor"
import AccessHistory from "./AccessHistory"
import { actorOf, loadDirectory } from "../../hooks/useRecordHistory"
import { friendlyError } from "../../lib/friendlyError"

// One console account, end to end: who they are, what they can reach, and
// every audited thing they have done.
//
// The audit trail (migration 0023) is already keyed on the actor
// (audit_log_actor_idx), so this is the same data the per-record Activity card
// shows, asked the other way round: not "what happened to this quotation" but
// "what has this person been doing". That is the question an admin actually has
// when they open somebody's row — before changing their access, or after
// something in the data looks wrong.

function Entry({ entry, isLast }) {
  const meta = AUDIT_COLLECTIONS[entry.collection]
  const fields = changedFields(entry)
  // The label is resolved at write time and kept, so a deleted record still
  // says what it was. A row that never had one (no number, no name) is shown by
  // its collection alone rather than as a bare uuid.
  const name = entry.label || collectionLabel(entry.collection)
  const href = entry.action !== "delete" && meta?.route ? meta.route(entry.recordId) : null

  return (
    <li className="relative pl-6 pb-4 last:pb-0">
      <span className="absolute left-0 top-1.5 h-2 w-2 rounded-full bg-subtle-foreground" aria-hidden="true" />
      {!isLast && <span className="absolute bottom-0 left-[3px] top-4 w-px bg-border" aria-hidden="true" />}

      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px]">
        <Badge tone={ACTION_TONE[entry.action] || "slate"}>{ACTION_VERB[entry.action] || entry.action}</Badge>
        <span className="text-muted-foreground">{collectionLabel(entry.collection).toLowerCase()}</span>
        {href ? (
          <Link to={href} className="font-medium text-primary hover:underline">{name}</Link>
        ) : (
          <span className="font-medium text-foreground">{name}</span>
        )}
        <span className="text-subtle-foreground" title={formatDateTime(entry.at)}>
          · {formatDateTime(entry.at)} ({relativeTime(entry.at)})
        </span>
      </div>

      {fields.length > 0 && (
        <p className="mt-1 text-[14px] text-muted-foreground">
          Changed <span className="text-foreground">{fields.join(", ")}</span>
        </p>
      )}
    </li>
  )
}

const PAGE = 25

export default function UserDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const selfId = currentUserId()
  const [user, setUser] = useState(undefined) // undefined = loading, null = gone
  const [editing, setEditing] = useState(false)
  const [visible, setVisible] = useState(PAGE)
  // The companies they work in (0075), default first; "" before companies exist.
  const { all: companyRows } = useCompany()
  const companyName = (c) => companyRows.find((r) => r.id === c)?.name || c
  const companyNames = !companyRows.length || !user ? "" : isSuperAdmin(user) ? "All companies" : (user.companies || []).map(companyName).join(", ")
  const [directory, setDirectory] = useState({})
  useEffect(() => {
    loadDirectory().then(setDirectory)
  }, [])
  const { entries, loading: loadingActivity, error: activityError } = useActorHistory(id)

  const load = useCallback(async () => {
    try {
      setUser(await getProfile(id))
    } catch (e) {
      toast.error(friendlyError(e, "Could not load this user. Try again."))
      setUser(null)
    }
  }, [id])

  useEffect(() => {
    load()
  }, [load])

  const counts = useMemo(() => {
    const c = { insert: 0, update: 0, delete: 0 }
    for (const e of entries) if (c[e.action] !== undefined) c[e.action] += 1
    return c
  }, [entries])

  const viewer = useProfile()
  const { grants } = useRolePermissions()
  const { controls } = useModuleControls()

  if (user === undefined) return <PageLoader variant="detail" facts={false} tabs={false} />

  if (!user) {
    return (
      <EmptyState
        icon={UsersIcon}
        title="That account no longer exists"
        description="It was deleted, or the link is out of date."
        action={<Button onClick={() => navigate("/users")}>Back to users</Button>}
      />
    )
  }

  const modules = reachableModules(user, grants, controls)
  const everything = isSuperAdmin(user) || (isAdmin(user) && modules.length === ALL_MODULE_KEYS.length)
  const shown = entries.slice(0, visible)

  return (
    <div>
      <EditorHeader
        onBack={() => navigate("/users")}
        backLabel="Back to users"
        title={user.name || user.email}
        trail={["Users", user.name || user.email]}
        avatar={<Avatar name={user.name || user.email} src={user.avatar_url} className="h-16 w-16 text-[20px]" />}
        meta={user.email}
        badge={<Badge tone={user.active ? "emerald" : "rose"}>{user.active ? "Active" : "Deactivated"}</Badge>}
        actions={
          <div className="flex items-center gap-2">
            {canManageUser(viewer, user) && (
              <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
                <Pencil variant="Linear" className="h-4 w-4" /> Edit role &amp; access
              </Button>
            )}
            <RowActions user={user} selfId={selfId} onEdit={() => setEditing(true)} onChanged={load} />
          </div>
        }
      />

      <StatStrip
        className="mb-4"
        stats={[
          { icon: ShieldCheck, tone: "primary", label: "Role", value: roleLabel(user), sub: user.id === selfId ? "This is you" : undefined },
          { icon: FileText, tone: "success", label: "Records created", value: counts.insert },
          { icon: Pencil, tone: "info", label: "Records edited", value: counts.update },
          { icon: Clock, tone: "warning", label: "Last activity", value: entries[0] ? relativeTime(entries[0].at) : "None", sub: entries[0] ? formatDateTime(entries[0].at) : "Nothing audited yet" },
        ]}
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-1">
        <Section title="Account" description="Who this is and what they can reach.">
          <div className="flex items-center gap-3">
            <Avatar name={user.name || user.email} src={user.avatar_url} className="h-14 w-14 text-base" />
            <div className="min-w-0">
              <div className="truncate font-medium text-foreground">{user.name || "No name set"}</div>
              <div className="truncate text-[14px] text-muted-foreground">{user.email}</div>
            </div>
          </div>

          <dl className="mt-5 space-y-3 text-[14px]">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">Role</dt>
              <dd><Badge tone={ROLE_TONE[user.role] || "blue"}>{roleLabel(user)}</Badge></dd>
            </div>
            {companyNames && (
              <div className="flex items-start justify-between gap-3">
                <dt className="text-muted-foreground">Companies</dt>
                <dd className="text-right text-foreground">{companyNames}</dd>
              </div>
            )}
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">Sign-in</dt>
              <dd className="text-foreground">{user.active ? "Allowed" : "Blocked"}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">Added</dt>
              <dd className="text-foreground" title={user.created_at ? formatDateTime(user.created_at) : undefined}>
                {user.created_at ? formatDateTime(user.created_at) : "Not recorded"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">Added by</dt>
              <dd className="text-right text-foreground">{actorOf(user.created_by, directory, "Not recorded").name}</dd>
            </div>
          </dl>

          <div className="mt-5">
            <span className="text-xs font-semibold uppercase tracking-wide text-subtle-foreground">Module access</span>
            {everything ? (
              <p className="mt-2 flex items-center gap-2 rounded-lg bg-primary/5 px-3 py-2.5 text-[14px] text-muted-foreground">
                <ShieldCheck className="h-4 w-4 text-primary" />
                {isSuperAdmin(user) ? "Everything, including the Super Admin settings." : "Every module, by role."}
              </p>
            ) : modules.length === 0 ? (
              // Not the same as "no access": the Dashboard is always granted, so
              // say what they can actually see rather than leaving a blank.
              <p className="mt-2 text-[14px] text-muted-foreground">No modules granted. They see the Dashboard only.</p>
            ) : (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {modules.map((k) => (
                  <span key={k} className="rounded-btn bg-muted px-2 py-1 text-[12px] font-medium text-secondary-foreground">
                    {moduleLabel(k)}
                  </span>
                ))}
              </div>
            )}
          </div>
        </Section>

        <Section title="Access history" description="Who added this account, and each change to its role, access or sign-in.">
          {/* Not a store collection, so a save here remounts it: every write moves updated_at. */}
          <AccessHistory key={user.updated_at} userId={user.id} companyName={companyName} />
        </Section>
        </div>

        <Section
          title="Activity"
          description="Every audited create, edit and delete this account has made, newest first."
          className="lg:col-span-2"
        >
          {activityError ? (
            <Banner tone="danger">{activityError}</Banner>
          ) : loadingActivity ? (
            <p className="text-[14px] text-muted-foreground">Loading activity…</p>
          ) : entries.length === 0 ? (
            // Three different nothings, and only one of them means idle: the
            // audit trail starts at migration 0023, it deliberately skips the
            // machine-written tables (page views, event logs, WhatsApp sends),
            // and this person may simply not have edited anything yet.
            <p className="flex items-start gap-2 text-[14px] text-muted-foreground">
              <Clock className="mt-0.5 h-4 w-4 flex-none text-subtle-foreground" />
              <span>
                Nothing audited for this account. Work done before the audit trail was switched on carries no record and
                cannot be reconstructed, and the high-volume machine-written tables (website visits, event logs, message
                sends) are deliberately not audited.
              </span>
            </p>
          ) : (
            <>
              <ul className="relative">
                {shown.map((e, i) => (
                  <Entry key={e.id} entry={e} isLast={i === shown.length - 1} />
                ))}
              </ul>
              {entries.length > visible && (
                <Button variant="ghost" size="sm" className="mt-2" onClick={() => setVisible((v) => v + PAGE)}>
                  Show more ({entries.length - visible} older)
                </Button>
              )}
              {/* actorHistory caps the read, so say when the list is a window
                  rather than the whole story. */}
              {entries.length >= 200 && visible >= entries.length && (
                <p className="mt-3 text-xs text-muted-foreground">
                  Showing the most recent 200 changes.
                </p>
              )}
            </>
          )}
        </Section>
      </div>

      {editing && (
        <UserEditor
          user={user}
          selfId={selfId}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false)
            load()
          }}
        />
      )}
    </div>
  )
}
