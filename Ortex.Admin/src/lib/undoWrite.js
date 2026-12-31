// Undo for a write that logged an entry on a record's `activity`. It takes out only
// that entry, and puts back only the fields nobody has changed since, so undoing
// your own log never removes a colleague's.
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

/** `changes`: what was written. `before`: the record then. Returns a patch function for repo.update. */
export function undoWrite(changes, before, entryId) {
  return (now) => {
    const out = {}
    for (const k of Object.keys(changes)) {
      if (k === "activity") out.activity = (now.activity || []).filter((a) => a.id !== entryId)
      else if (same(now[k], changes[k])) out[k] = before[k] ?? null
    }
    return out
  }
}
