/**
 * One run at a time. `load` joins a run already going. `reload` is for "something
 * changed": a run that started before the change may already have read past it, so
 * it runs once more afterwards, however many reloads were asked for meanwhile.
 */
export function singleFlight(run: () => Promise<void>): { load: () => Promise<void>; reload: () => Promise<void> } {
  let current: Promise<void> | null = null
  let next: Promise<void> | null = null
  const load = () => {
    if (!current) {
      current = run().finally(() => {
        current = null
      })
    }
    return current
  }
  const reload = () => {
    if (!current) return load()
    if (!next) {
      const again = () => {
        next = null
        return load()
      }
      next = current.then(again, again)
    }
    return next
  }
  return { load, reload }
}
