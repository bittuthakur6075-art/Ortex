// Every recording of one folded website call, newest first: [{ path, at }]. A call
// that dropped and was resumed keeps its earlier parts in `call.recordings`
// (migration 0081); `call.recording` is the newest.
export function recordingsOf(call) {
  const seen = new Map()
  for (const r of call?.rows || []) {
    const earlier = Array.isArray(r.call?.recordings) ? r.call.recordings : []
    for (const path of [r.call?.recording, ...[...earlier].reverse()]) {
      if (typeof path === "string" && path && !seen.has(path)) seen.set(path, r.createdAt)
    }
  }
  return [...seen.entries()].map(([path, at]) => ({ path, at }))
}
