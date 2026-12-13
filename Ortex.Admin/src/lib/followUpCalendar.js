// Date maths for the Follow-ups calendar (pages/leads/FollowUpCalendar.jsx).

/** "2026-12-13" for a date or timestamp, in the viewer's own time zone. */
export const dayKey = (d) => {
  const x = new Date(d)
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`
}

/** The 42 days (6 weeks, Monday first) that cover the month holding `month`. */
export function monthCells(month) {
  const first = new Date(month.getFullYear(), month.getMonth(), 1)
  const lead = (first.getDay() + 6) % 7
  return Array.from({ length: 42 }, (_, i) => new Date(first.getFullYear(), first.getMonth(), 1 - lead + i))
}

/** Follow-ups grouped by the day they are due: Map of dayKey to items. */
export function groupByDay(items) {
  const m = new Map()
  for (const x of items) {
    const k = dayKey(x.due)
    if (!m.has(k)) m.set(k, [])
    m.get(k).push(x)
  }
  return m
}
