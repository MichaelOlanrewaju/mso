import React from "react"
import { useNavigate } from "react-router-dom"
import { getStation, STATION_KEYS } from "../../config/stations"
import { activeStation, setActiveStation } from "../../utils/station"

/**
 * Station switcher for people who oversee more than one site.
 *
 * The topbar already names the current station, but that's a label — easy to
 * miss and not obviously tappable. An owner moving between MSO and M&M several
 * times a day needs the switch to be unmissable, so this is a real control:
 * both stations shown side by side, the active one highlighted in its own brand
 * colour, one tap to move.
 *
 * Switching does a full reload rather than a client-side navigation. Every hook
 * reads the active station when it initialises, and the theme is painted onto
 * <html> — a soft navigation would leave stale data and the wrong colours until
 * something happened to re-render. A reload is a beat slower and unambiguously
 * correct, which is the right trade when the risk is showing one station's
 * figures under another's name.
 */
export default function StationSwitcherCard({ show = true }) {
  const navigate = useNavigate()
  if (!show) return null

  const current = activeStation()

  const switchTo = key => {
    if (key === current) return
    setActiveStation(key)
    let role = ""
    try {
      const raw = localStorage.getItem("mso_session")
      if (raw) {
        const record = JSON.parse(raw)
        role = record.user?.role
        if (record.user) record.user.station = key
        localStorage.setItem("mso_session", JSON.stringify(record))
      }
    } catch { /* session unavailable — the sessionStorage set above still applies */ }
    window.location.href = role === "gm" ? `/dashboard-gm/${key}` : `/dashboard/${key}`
  }

  return (
    <div className="mb-4 flex items-center gap-2 rounded-panel border border-border bg-white p-1.5 shadow-card">
      <div role="group" aria-label="Switch station" className="grid min-w-0 flex-1 grid-cols-3 gap-1.5">
        {STATION_KEYS.map(key => {
          const st = getStation(key)
          const active = key === current
          return (
            <button
              key={key}
              type="button"
              onClick={() => switchTo(key)}
              aria-current={active ? "true" : undefined}
              className={`flex min-w-0 items-center justify-center gap-1.5 rounded-[10px] px-2 py-2 text-[12px] font-extrabold transition-all duration-150 ${
                active ? "text-white" : "text-ink-3 hover:bg-surface active:scale-[0.98]"
              }`}
              style={active ? { background: st.theme.primary } : undefined}
            >
              <span className="h-1.5 w-1.5 flex-shrink-0 rounded-full" style={{ background: active ? st.theme.accent : "#CBD5E1" }} />
              <span className="truncate">{st.switchLabel || st.short}</span>
            </button>
          )
        })}
      </div>
      <button
        type="button"
        onClick={() => navigate("/select")}
        aria-label="All stations"
        className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-[10px] text-[14px] text-ink-4 hover:bg-surface hover:text-ink-2"
      >
        <i className="bi bi-grid-3x3-gap" />
      </button>
    </div>
  )
}
