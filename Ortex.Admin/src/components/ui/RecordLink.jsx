import { Link } from "react-router-dom"
import { cn } from "../../lib/cn"
import { recordPath } from "../../lib/recordLinks"

/**
 * A record's name or number in a list, as a real link: Ctrl-click or the right-click menu
 * opens it in a new tab and copies its address, while a click anywhere else on the row
 * opens it here.
 */
export default function RecordLink({ kind, id, state, className, children, ...props }) {
  return (
    <Link to={recordPath(kind, id)} state={state} onClick={(e) => e.stopPropagation()} className={cn("block max-w-full truncate hover:text-primary hover:underline", className)} {...props}>
      {children}
    </Link>
  )
}
