import { AlertTriangle, CalendarClock, Package, Users } from "../../components/ui/Icons"
import { StatStrip } from "../../components/sales/CrmParts"

export default function VoiceStats({ stats }) {
  return (
    <StatStrip
      className="mb-4"
      stats={[
        { icon: Users, tone: "primary", label: "Callers", value: stats.callers },
        { icon: CalendarClock, tone: "success", label: "Last 7 days", value: stats.week },
        { icon: AlertTriangle, tone: "destructive", label: "Support issues", value: stats.support, alert: stats.support > 0 },
        { icon: Package, tone: "warning", label: "Most asked", value: stats.topProduct || "Not captured" },
      ]}
    />
  )
}
