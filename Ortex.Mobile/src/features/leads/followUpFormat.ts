import { formatDate } from "@/domain/format"
import type { FollowType } from "@/domain/followUpLog"
import type { IconName } from "@/ui"

/** One glyph per way of reaching someone, shared by the log sheet and the timeline. */
export const TYPE_ICON: Record<FollowType, IconName> = {
  call: "call",
  whatsapp: "whatsapp",
  email: "mail",
  meeting: "team",
  visit: "address",
  sample: "gift",
}

/** "3:30 pm". */
export function timeLabel(iso: string): string {
  const d = new Date(iso)
  const h = d.getHours()
  const m = d.getMinutes()
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "am" : "pm"}`
}

/** "Today", "Tomorrow" or a date. A day already gone is "Overdue" only where the caller says so. */
export function dayLabel(iso: string, now = Date.now()): string {
  const day = (t: number) => {
    const d = new Date(t)
    d.setHours(0, 0, 0, 0)
    return d.getTime()
  }
  const diff = Math.round((day(new Date(iso).getTime()) - day(now)) / 86400000)
  if (diff === 0) return "Today"
  if (diff === 1) return "Tomorrow"
  if (diff === -1) return "Yesterday"
  return formatDate(iso)
}
