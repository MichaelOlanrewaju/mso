import React from "react"
import { activeStation } from "../../utils/station"
import { getStation } from "../../config/stations"

/* Shown on the executive dashboards for a station that is built but not connected to a workbook yet,
   so empty cards read as "not set up yet" rather than "something broke". Renders nothing otherwise. */
export default function StationSetupNotice() {
  const st = getStation(activeStation())
  if (st.connected !== false) return null
  /* While the new-station welcome card is on screen it already says this — don't repeat it. */
  let welcomeShown = false
  try { welcomeShown = !!st.isNew && localStorage.getItem("mso.newStationWelcome.dismissed." + st.key) !== "1" } catch { welcomeShown = !!st.isNew }
  if (welcomeShown) return null
  return (
    <div role="status" className="mb-4 flex items-start gap-3 rounded-panel border border-border bg-white px-4 py-3.5 shadow-card">
      <span className="mt-0.5 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-[14px] text-white" style={{ background: "var(--brand-accent)" }}>
        <i className="bi bi-hammer" />
      </span>
      <div className="min-w-0">
        <div className="text-[13.5px] font-extrabold text-ink">{st.name} is being set up</div>
        <div className="mt-0.5 text-[12px] leading-relaxed text-ink-3">
          Its tanks and pumps are in place. Records start once the station is connected to its own workbook.
        </div>
      </div>
    </div>
  )
}
