// Which of a page's lists to read again, and how the answer joins the lists
// already on screen (hooks/useCollection.js useCollections). Pure, tested.

/**
 * `tables`: the names that changed, or null for all. `held(name)` says whether a
 * list was ever loaded. `stale` (a Set, kept between loads) collects every name
 * not on screen yet, so a load that is overtaken or fails leaves its names for
 * the next one. Returns the names to read now.
 */
export function namesToRead(names, tables, held, stale) {
  for (const n of names) if (!tables || tables.includes(n) || !held(n)) stale.add(n)
  return names.filter((n) => stale.has(n))
}

/** The lists read now over the ones on screen; a list the page no longer asks for goes. */
export function mergeLists(names, prev, wanted, lists, stale) {
  const next = {}
  for (const n of names) if (n in prev) next[n] = prev[n]
  wanted.forEach((n, i) => {
    next[n] = lists[i]
    stale.delete(n)
  })
  return next
}
