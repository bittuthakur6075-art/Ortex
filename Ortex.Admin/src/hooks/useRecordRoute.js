import { useCallback, useEffect } from "react"
import { useLocation, useNavigate, useParams } from "react-router-dom"
import { listPath, recordPath } from "../lib/recordLinks"
import { allowNextLeave } from "./useLeaveGuard"
import { stepsBack } from "./useBackClose"

/**
 * The record a list page has open, held in the address so a refresh, Back, a
 * bookmark and a link in a message all land on it. Returns { id, open, close }:
 * `id` is undefined on the list and "new" for a record not saved yet.
 */
export default function useRecordRoute(kind) {
  const { id } = useParams()
  const navigate = useNavigate()
  const { state } = useLocation()

  const open = useCallback((next, options) => navigate(recordPath(kind, next), options), [kind, navigate])

  // Back to where the record was opened from (the list as it was left, a
  // customer, the Dashboard); opened straight from a link, to its list.
  const close = useCallback(() => {
    if (window.history.state?.idx > 0) {
      allowNextLeave()
      navigate(stepsBack())
    } else navigate(listPath(kind), { replace: true })
  }, [kind, navigate])

  // Links made before records had addresses named the record in router state.
  const legacy = state?.openId && !state.send ? state.openId : null
  useEffect(() => {
    if (legacy) open(legacy, { replace: true })
  }, [legacy, open])

  return { id, open, close }
}
