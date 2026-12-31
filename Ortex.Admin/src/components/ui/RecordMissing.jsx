import { useSyncExternalStore } from "react"
import { useNavigate } from "react-router-dom"
import { Search } from "./Icons"
import { Button, EmptyState } from "./Ui"
import { cachedList } from "../../data/store/listCache"
import { companyName, companyState } from "../../data/store/company"
import { listPath } from "../../lib/recordLinks"

/**
 * An address whose record is not on this screen. A record of another company the
 * person may see offers the switch; every other case (deleted, never existed, no
 * access) reads the same, so an address cannot be used to find out what exists.
 */
export default function RecordMissing({ kind, noun, table, id, error, onRetry }) {
  const navigate = useNavigate()
  useSyncExternalStore(companyState.subscribe, companyState.get)
  const row = id && cachedList(table)?.rows.find((r) => r.id === id)
  const company = row?.companyId && companyName(row.companyId)
  const Noun = noun[0].toUpperCase() + noun.slice(1)
  const back = (
    <Button size="sm" variant={company || error ? "outline" : "primary"} onClick={() => navigate(listPath(kind), { replace: true })}>
      Back to the list
    </Button>
  )
  if (error)
    return (
      <EmptyState
        icon={Search}
        title={`This ${noun} could not be loaded`}
        description="The connection was interrupted. Nothing has been changed or lost."
        action={<div className="flex justify-center gap-2">{back}<Button size="sm" onClick={onRetry}>Try again</Button></div>}
      />
    )
  if (company)
    return (
      <EmptyState
        icon={Search}
        title={`This ${noun} belongs to ${company}`}
        description="You are looking at another company now."
        action={<div className="flex justify-center gap-2">{back}<Button size="sm" onClick={() => companyState.set(row.companyId)}>Switch to {company}</Button></div>}
      />
    )
  return <EmptyState icon={Search} title={`${Noun} not found`} description="It may have been deleted, the link may be wrong, or you may not have access to it." action={back} />
}
