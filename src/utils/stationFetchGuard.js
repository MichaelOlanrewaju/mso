import { STATIONS, CONNECTED_KEYS, STATION_KEYS } from "../config/stations"

/**
 * Safety net for stations that are built in the front end but have no backend
 * workbook yet (config `connected: false`).
 *
 * The Apps Script backend maps any station key it doesn't know to "mso". So a
 * request carrying station=mik would be answered from, and written to, Mobil
 * Idowu Egba's sheet. This wraps fetch and refuses those requests before they
 * leave the browser, answering with a plain "not connected" reply instead.
 * Reads then show an empty state, and nothing can be written to the wrong books.
 *
 * Requests with no explicit station (login, notes, profile, station summary)
 * pass through untouched.
 */
const SCRIPT_URL = import.meta.env.VITE_SCRIPT_URL

function unconnected(key) {
  const st = STATIONS[String(key || "").toLowerCase()]
  return !!st && st.connected === false
}

function stationOf(input, init) {
  try {
    const url = typeof input === "string" ? input : input?.url
    if (url) {
      const u = new URL(url, window.location.origin)
      const q = u.searchParams.get("station")
      if (q) return q
    }
    const body = init && init.body
    if (typeof body === "string" && body.includes("station")) {
      const parsed = JSON.parse(body)
      if (parsed && parsed.station) return parsed.station
    }
  } catch { /* not JSON, not a URL we can read — let it through */ }
  return null
}

/* Ask the backend which stations have a workbook. An older backend (or one where Ikotun's workbook
   hasn't been created yet) doesn't list it, so Ikotun stays blocked; once the new Code.gs is deployed
   and the workbook exists, it appears in `stations` and the block lifts by itself — no front-end change.
   The app waits briefly for this answer before drawing, so every screen starts in the right state. */
export function syncConnectedStations(timeoutMs = 2500) {
  if (!SCRIPT_URL) return Promise.resolve()
  const real = window.__realFetch || window.fetch.bind(window)
  const ask = real(`${SCRIPT_URL}?action=ping`, { redirect: "follow" })
    .then(r => r.json())
    .then(d => {
      if (d && Array.isArray(d.stations)) {
        Object.keys(STATIONS).forEach(k => {
          if (STATIONS[k].connected === false && d.stations.includes(k)) { STATIONS[k].connected = true; if (!CONNECTED_KEYS.includes(k)) { CONNECTED_KEYS.push(k); CONNECTED_KEYS.sort((a, b) => STATION_KEYS.indexOf(a) - STATION_KEYS.indexOf(b)) } }
        })
      }
    })
    .catch(() => {})
  return Promise.race([ask, new Promise(res => setTimeout(res, timeoutMs))])
}

export function installStationFetchGuard() {
  if (!SCRIPT_URL || window.__stationFetchGuard) return
  window.__stationFetchGuard = true
  const real = window.fetch.bind(window)
  window.__realFetch = real
  window.fetch = (input, init) => {
    const url = typeof input === "string" ? input : input?.url
    if (url && url.startsWith(SCRIPT_URL) && unconnected(stationOf(input, init))) {
      const name = STATIONS[String(stationOf(input, init)).toLowerCase()].name
      return Promise.resolve(new Response(
        JSON.stringify({ ok: false, notConnected: true, error: `${name} is not connected to its records yet.` }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      ))
    }
    return real(input, init)
  }
}
