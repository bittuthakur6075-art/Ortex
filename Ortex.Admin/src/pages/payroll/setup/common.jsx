// Shared components for the payroll setup pages (Settings, Employees, the pay
// profile, Loans): the "not set up" or "could not load" banner. The plain
// helpers are in helpers.js, so this file exports components only.

import { Banner, Button } from "../../../components/ui/Ui"
import { friendlyError } from "../../../lib/friendlyError"
import { NOT_SET_UP } from "../../../services/payroll"

/** The same banner whenever migration 0040 is missing, or the error in words. */
export function LoadError({ error, onRetry }) {
  if (!error) return null
  return (
    <Banner tone={error.missing ? "warning" : "danger"} className="mb-4" action={onRetry && !error.missing && <Button size="sm" variant="outline" onClick={() => onRetry()}>Try again</Button>}>
      {error.missing ? NOT_SET_UP : friendlyError(error)}
    </Banner>
  )
}
