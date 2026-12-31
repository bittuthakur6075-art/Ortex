import { Banner, Button, EmptyState } from "./Ui"
import { AlertTriangle } from "./Icons"
import { friendlyError } from "../../lib/friendlyError"

/**
 * Shown when a page's figures could not be read, so a failed load is never
 * mistaken for zero invoices or ₹0. Pass the hook's `error` and `reload`.
 */
export default function LoadErrorBanner({ error, onRetry, className }) {
  if (!error) return null
  return (
    <Banner tone="danger" className={className}>
      <span className="min-w-0 flex-1">
        These figures could not be loaded, so totals below may be incomplete. {friendlyError(error)}
      </span>
      {onRetry && (
        <Button size="sm" variant="outline" onClick={() => onRetry()}>
          Try again
        </Button>
      )}
    </Banner>
  )
}

/**
 * In place of a list that could not be read at all, so a failed load never says
 * "No invoices yet". Rows already on screen stay there when a refresh fails.
 */
export function LoadFailed({ error, onRetry, noun = "This list" }) {
  return (
    <div role="alert">
      <EmptyState
        icon={AlertTriangle}
        title={`${noun} could not be loaded`}
        description={friendlyError(error, "Check the connection and try again. Nothing has been changed or lost.")}
        action={onRetry && <Button size="sm" onClick={() => onRetry()}>Try again</Button>}
      />
    </div>
  )
}
