import { useEffect, useMemo } from "react"
import { useLocation } from "react-router-dom"
import { getStation, STATION_KEYS, themeFor } from "../config/stations"
import { activeStation } from "../utils/station"

/**
 * Which station am I looking at, and what does it look like?
 *
 * The station used to come from VITE_activeStation() — a BUILD-time constant baked
 * into the bundle. That meant one deployment could only ever serve one station,
 * so moving a supervisor from MSO to M&M did nothing: they'd land on a page
 * that still read MSO's spreadsheet.
 *
 * Now it comes from the signed-in user's Staff record. Owners and anyone marked
 * `both` pick at /select; everyone else lands on their own station and can't
 * reach the other one's data.
 *
 * The theme is applied by writing CSS custom properties onto <html>, so a
 * single stylesheet serves both brands and nothing has to re-render to change
 * colour.
 */
export function useStation(auth) {
  const { pathname } = useLocation()
  /* The station the user is actually working in:
       - a single-station user has it fixed on their Staff row
       - an owner / `both` user: the station in the address, the same one
         StationGuard loads figures for, otherwise the last one they chose.
     This used to read a sessionStorage key nothing wrote to, so an owner at
     M&M got M&M's figures in Mobil's colours. */
  const key = useMemo(() => {
    const own = auth?.station
    if (own && own !== "both") return own
    const inUrl = String(pathname.split("/")[2] || "").toLowerCase()
    return STATION_KEYS.includes(inUrl) ? inUrl : activeStation()
  }, [auth?.station, pathname])

  const station = getStation(key)
  const theme = themeFor(key)

  /* Paint the theme onto the document. Every component reads these variables
     rather than a hardcoded hex, so M&M's wine-and-gold and MSO's navy-and-cyan
     come from the same stylesheet. */
  useEffect(() => {
    if (typeof document === "undefined") return
    const root = document.documentElement
    Object.entries(theme).forEach(([k, v]) => {
      root.style.setProperty(`--brand-${k.replace(/[A-Z]/g, m => "-" + m.toLowerCase())}`, v)
    })
    root.setAttribute("data-station", key)
    /* The PWA's status bar and task-switcher colour should match the station
       too — otherwise an M&M user sees MSO navy behind their own app. */
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) meta.setAttribute("content", theme.primary)
  }, [key, theme])

  return { key, station, theme, name: station.name, short: station.short }
}

export default useStation
