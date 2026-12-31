import { useState } from "react"
import { Avatar, Badge, Button } from "../../components/ui/Ui"
import { formatDateTime, relativeTime } from "../../lib/format"
import { ACTION_TONE, accountChanges } from "../../lib/auditWords"
import { actorOf, useRecordHistory } from "../../hooks/useRecordHistory"

const VERB = { insert: "Added", update: "Changed", delete: "Deleted" }
const FIRST = 5

// What was done TO this account: who added it, and every change to their role,
// access, companies or sign-in (migration 0099). The Activity card beside it is
// the opposite question, what this person did.
export default function AccessHistory({ userId, companyName }) {
  const { entries, directory, loading } = useRecordHistory("profiles", userId)
  const [all, setAll] = useState(false)

  if (loading) return <p className="text-[14px] text-muted-foreground">Loading history…</p>
  if (!entries.length) {
    return <p className="text-[14px] text-muted-foreground">No changes recorded yet. Changes made before this history was switched on cannot be recovered.</p>
  }

  return (
    <>
      <ul className="space-y-4">
        {(all ? entries : entries.slice(0, FIRST)).map((e) => {
          const who = actorOf(e.actor, directory, "Not recorded")
          return (
            <li key={e.id} className="text-[14px]">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <Badge tone={ACTION_TONE[e.action] || "slate"}>{VERB[e.action] || e.action}</Badge>
                <span className="text-muted-foreground">by</span>
                <Avatar name={who.name} src={who.avatarUrl} className="h-5 w-5 text-[12px]" />
                <span className={who.known ? "font-medium text-foreground" : "text-muted-foreground"}>{who.name}</span>
              </div>
              <p className="mt-0.5 text-[12px] text-subtle-foreground">{formatDateTime(e.at)} ({relativeTime(e.at)})</p>
              {accountChanges(e, companyName).map((c) => (
                <p key={c.field} className="mt-1 break-words text-muted-foreground">
                  <span className="font-medium text-foreground">{c.field}:</span> {c.text}
                </p>
              ))}
            </li>
          )
        })}
      </ul>
      {entries.length > FIRST && (
        <Button variant="ghost" size="sm" className="mt-2" onClick={() => setAll((v) => !v)}>
          {all ? "Show less" : `Show all ${entries.length} changes`}
        </Button>
      )}
    </>
  )
}
