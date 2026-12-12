import { useState } from "react"
import { useNavigate } from "react-router-dom"
import { ArrowDownLeft, Maximize, QrCode, RefreshCw } from "../../components/ui/Icons"
import { useGateCode } from "../../hooks/useGateCode"
import { Countdown, QrImage, scanTime } from "../attendance/gate"
import { cn } from "../../lib/cn"
import { initials } from "../../lib/format"

// The gate code on the Dashboard, for the people who issue it (see
// canShowGateCode). Opening the Dashboard does NOT fetch the code: every
// attendance_qr_show() rotates the token and records the viewer (0065
// own_code), so the card shows the station, today's count and the last scan
// from the Dashboard's own reads, and starts the live code only on "Show gate
// code". From then on it is the same code the gate shows: useGateCode keeps it
// live, and a scan at the gate redraws it here too.

export default function GateCard({ inToday, total, punches = [], names = {} }) {
  const navigate = useNavigate()
  const [showing, setShowing] = useState(false)
  const gate = useGateCode({ live: showing })
  if (gate.missing) return null
  const live = gate.state === "ok"
  // Before the code is shown, the last scan at this station from today's punches.
  const lastHere = punches
    .filter((p) => p.qr_site_id && p.qr_site_id === gate.siteId && p.review !== "rejected")
    .reduce((a, p) => (!a || new Date(p.at) > new Date(a.at) ? p : a), null)
  const scan =
    gate.justScanned ||
    gate.code?.lastScan ||
    (lastHere && { name: names[lastHere.user_id]?.name || "Someone", kind: lastHere.kind, at: lastHere.at })

  const station = gate.stations.length > 1 ? (
    <label className="relative inline-flex items-center gap-1 text-[12px] text-muted-foreground">
      <select value={gate.siteId} onChange={(e) => gate.setSiteId(e.target.value)} aria-label="Station" className="cursor-pointer appearance-none bg-transparent pr-4 outline-none">
        {gate.stations.map((s) => (
          <option key={s.id} value={s.id}>{s.name}</option>
        ))}
      </select>
      <ArrowDownLeft className="pointer-events-none absolute right-0 h-3.5 w-3.5" />
    </label>
  ) : (
    <p className="truncate text-[12px] text-muted-foreground">{gate.station?.name || gate.code?.siteName || "Attendance"}</p>
  )

  return (
    <section className="squircle rounded-card bg-card p-5">
      <header className="flex items-center gap-3">
        <span className="grid h-10 w-10 flex-none place-items-center rounded-full bg-primary/10 text-primary">
          <QrCode variant="Bold" className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[16px] font-semibold leading-5 text-foreground">Attendance</h2>
          {station}
        </div>
        {showing ? (
          <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold", live ? "bg-success/12 text-success-text" : "bg-warning/15 text-warning-text")}>
            <span className={cn("h-1.5 w-1.5 rounded-full", live ? "bg-success" : "bg-warning")} />
            {live ? "Live" : gate.state === "loading" ? "Starting" : "Reconnecting"}
          </span>
        ) : (
          <button type="button" onClick={() => setShowing(true)} disabled={!gate.siteId} className="squircle inline-flex h-8 items-center gap-1.5 rounded-full bg-primary/15 px-3.5 text-[14px] font-semibold text-primary transition-colors hover:bg-primary/20 disabled:opacity-50">
            Show code
          </button>
        )}
        <button type="button" onClick={() => navigate("/attendance?tab=qr&full=1")} title="Open full screen" aria-label="Open full screen" className="grid h-8 w-8 flex-none place-items-center rounded-full bg-border text-foreground transition-colors hover:bg-primary/10 hover:text-primary">
          <Maximize className="h-4 w-4" />
        </button>
      </header>

      {gate.error && !showing && <p className="mt-3 text-[12px] text-destructive-text" title={gate.errorDetail || undefined}>{gate.error}</p>}

      {showing && (
        <div className="mt-4 flex items-center gap-4">
          {gate.error && !gate.code ? (
            <p className="py-4 text-[14px] text-muted-foreground" title={gate.errorDetail || undefined}>{gate.error}</p>
          ) : (
            <QrImage payload={gate.code?.payload} size={132} dim={!live} />
          )}
          <div className="min-w-0 flex-1 space-y-2">
            <Countdown left={gate.left} total={gate.rotateSec} tone={live ? "primary" : "warning"} segmentClassName="w-1.5 flex-none" />
            <p className="text-[12px] text-muted-foreground">
              {gate.state === "stale" ? <span className="font-medium text-warning-text">Could not refresh, retrying</span> : <>New code in <span className="font-semibold text-primary tabular">{gate.left} s</span>. Works once.</>}
            </p>
            <button type="button" onClick={() => void gate.reload()} className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-primary hover:underline">
              <RefreshCw className="h-3.5 w-3.5" /> New code now
            </button>
          </div>
        </div>
      )}

      <div className="mt-4 flex items-center gap-4 border-t border-border pt-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-1.5">
            <span className="text-[20px] font-semibold leading-6 tabular text-foreground">{inToday}</span>
            <span className="text-[12px] text-muted-foreground">{total ? `of ${total} in today` : "in today"}</span>
          </div>
          {total ? (
            <span aria-hidden="true" className="mt-1.5 block h-1 overflow-hidden rounded-full bg-border">
              <span className="block h-full rounded-full bg-success" style={{ width: `${Math.min(100, (inToday / total) * 100)}%` }} />
            </span>
          ) : null}
        </div>
        {scan ? (
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <span className="grid h-8 w-8 flex-none place-items-center rounded-full bg-success/12 text-[12px] font-semibold text-success-text">{initials(scan.name)}</span>
            <div className="min-w-0">
              <div className="truncate text-[14px] font-semibold text-foreground">{scan.name}</div>
              <div className="text-[12px] text-muted-foreground">{scan.kind === "out" ? "out" : "in"} at {scanTime(scan.at)}</div>
            </div>
          </div>
        ) : (
          <span className="flex-1 text-[12px] text-muted-foreground">No scans yet</span>
        )}
      </div>
    </section>
  )
}
