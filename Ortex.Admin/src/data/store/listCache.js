// The last list each collection returned, kept for the session so a page that
// opens a collection another page already loaded draws at once and refreshes
// in the background, instead of starting from a skeleton every time. Every
// hook still re-reads on a change, so this is only ever a head start.
const cache = new Map()

export const cachedList = (name) => cache.get(name) || null
export const keepList = (name, rows) => cache.set(name, { rows, at: Date.now() })
export const forgetLists = () => cache.clear()
