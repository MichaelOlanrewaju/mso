import React from "react"
import { motion, Stagger, StaggerItem, EASE } from "../motion"
import { naira, litres } from "../../utils/format"
import { STATIONS } from "../../config/stations"
import { activeStation, setActiveStation } from "../../utils/station"
import { useStationSnapshots } from "../../hooks/useStationSnapshots"
import { Skeleton } from "../motion"
import { Panel, EmptyState } from "./ui"

/* Both live stations side by side, each in ITS OWN brand colours (read from the
   station config, not from the active theme) so the two never blur together.
   Figures are today's getDashboard values; a station that can't be reached
   says so rather than showing zeros. */
function Metric({ label, value, loading }) {
  return (
    <div className="min-w-0">
      <div className="text-[10px] font-bold uppercase tracking-[0.07em] text-ink-3">{label}</div>
      {loading ? <Skeleton className="mt-1.5 h-[17px] w-[80%] rounded" /> : <div className="mono mt-1 truncate text-[14px] font-extrabold text-ink">{value}</div>}
    </div>
  )
}

export default function StationComparison({ username }) {
  const { keys, snap } = useStationSnapshots(username)
  const current = activeStation()

  const rev = d => (Number(d?.pmsRevenue) || 0) + (Number(d?.agoRevenue) || 0)
  const totals = keys.map(k => rev(snap[k]?.data))
  const grand = totals.reduce((a, b) => a + b, 0)

  const open = k => {
    if (k === current) return
    setActiveStation(k)
    try {
      const raw = localStorage.getItem("mso_session")
      if (raw) {
        const record = JSON.parse(raw)
        if (record.user) record.user.station = k
        localStorage.setItem("mso_session", JSON.stringify(record))
      }
    } catch { /* session unavailable */ }
    window.location.href = `/dashboard/${k}`
  }

  return (
    <Stagger className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {keys.map((k, idx) => {
        const st = STATIONS[k], th = st.theme, s = snap[k], d = s?.data
        const loading = !s || s.status === "loading"
        const awaiting = !loading && d && (d.openingOnly || d.noData)
        const share = grand > 0 ? Math.round((totals[idx] / grand) * 100) : 0
        return (
          <StaggerItem key={k}>
            <Panel className="relative overflow-hidden">
              <div className="flex items-center justify-between gap-3 px-5 py-4 text-white" style={{ background: th.gradient }}>
                <div className="min-w-0">
                  <div className="truncate text-[15px] font-extrabold">{st.name}</div>
                  <div className="text-[11px] font-semibold text-white/70">{k === current ? "Currently viewing" : "Tap to open"}</div>
                </div>
                <span className="flex h-9 items-center rounded-full px-3 text-[12px] font-extrabold" style={{ background: th.accent, color: "#111" }}>{loading ? "…" : grand > 0 ? `${share}%` : "—"}</span>
              </div>
              {s?.status === "error" ? (
                <EmptyState icon="bi-wifi-off" title="Couldn't load this station" hint="Check the connection and refresh." />
              ) : (
                <div className="p-5">
                  <div className="mb-4">
                    <div className="text-[10px] font-bold uppercase tracking-[0.07em] text-ink-3">Fuel revenue</div>
                    {loading ? <Skeleton className="mt-2 h-[26px] w-[60%] rounded-md" /> : awaiting ? <div className="mt-1.5 text-[14px] font-bold text-ink-3">Awaiting today's readings</div> : <div className="mono mt-1 text-[24px] font-extrabold tracking-[-0.02em] text-ink">{naira(rev(d))}</div>}
                    <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#EEF2F7]">
                      <motion.div className="h-full rounded-full" style={{ background: th.accent }} initial={{ width: 0 }} animate={{ width: `${loading ? 0 : share}%` }} transition={{ duration: 0.8, ease: EASE }} />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-3.5 sm:grid-cols-4">
                    <Metric label="PMS sold" value={litres(d?.pmsLitres)} loading={loading} />
                    <Metric label="AGO sold" value={litres(d?.agoLitres)} loading={loading} />
                    <Metric label="Expenses" value={naira(d?.expenses)} loading={loading} />
                    <Metric label="To bank" value={naira(d?.cashToBank)} loading={loading} />
                  </div>
                  <button type="button" onClick={() => open(k)} disabled={k === current}
                    className="mt-4 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl text-[12.5px] font-bold transition active:scale-[.99] disabled:cursor-default"
                    style={k === current ? { background: "#EEF2F7", color: "#64748B" } : { background: th.gradientBtn, color: "#fff" }}>
                    {k === current ? "You are here" : <>Open {st.short} dashboard <i className="bi bi-arrow-right" /></>}
                  </button>
                </div>
              )}
            </Panel>
          </StaggerItem>
        )
      })}
    </Stagger>
  )
}
