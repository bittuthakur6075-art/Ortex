import { CalendarClock, CheckCircle2, Phone, Trophy } from "../../components/ui/Icons"
import { StatStrip } from "../../components/sales/CrmParts"

export default function TelecallerStats({ stats }) {
  return (
    <StatStrip
      className="mb-4"
      stats={[
        { icon: CalendarClock, tone: "warning", label: "Due now", value: stats.due },
        { icon: Phone, tone: "primary", label: "Calls, 7 days", value: stats.week },
        { icon: Trophy, tone: "success", label: "Deals closed", value: stats.deals },
        { icon: CheckCircle2, tone: "info", label: "Needs a human", value: stats.actions, alert: stats.actions > 0 },
      ]}
    />
  )
}
