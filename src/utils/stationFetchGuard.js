import { STATIONS, CONNECTED_KEYS, STATION_KEYS } from "../config/stations"
import { getToken } from "./session"
import { clearCached } from "./fetchCache"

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

/* Attach the login token to every backend request, in this one place. About half
   the screens never sent it, so the server could only take their word for who
   was asking. A token the caller set itself is left alone. */
function withToken(input, init) {
  const token = getToken()
  if (!token) return [input, init]
  try {
    const body = init && init.body
    if (typeof body === "string") {
      const parsed = JSON.parse(body)
      if (!parsed || Array.isArray(parsed) || parsed.token || parsed.action === "login" || parsed.action === "resetPassword") return [input, init]
      return [input, { ...init, body: JSON.stringify({ ...parsed, token }) }]
    }
    if (typeof input === "string" && !body) {
      const u = new URL(input)
      if (!u.searchParams.get("token")) u.searchParams.set("token", token)
      return [u.toString(), init]
    }
  } catch { /* leave the request exactly as it was */ }
  return [input, init]
}

/* The server says this login is no longer valid: go to the login page rather
   than leaving every card on the screen showing an error. */
let leaving = false
function watchForExpiry(response) {
  response.clone().text().then(t => {
    if (leaving || t.length > 500 || !/"loginRequired"\s*:\s*true/.test(t)) return
    leaving = true
    try { localStorage.removeItem("mso_session"); sessionStorage.removeItem("mso_session") } catch { /* storage blocked */ }
    window.location.replace("/login?expired=1")
  }).catch(() => {})
}

/* Ask the backend which stations have a workbook. An older backend (or one where Ikotun's workbook
   hasn't been created yet) doesn't list it, so Ikotun stays blocked; once the new Code.gs is deployed
   and the workbook exists, it appears in `stations` and the block lifts by itself — no front-end change.
   The app waits briefly for this answer before drawing, so every screen starts in the right state. */
let pingFull = null      // the real answer from the backend, however long it takes
let pingOk = false       // did the last ping actually get an answer?

function runPing(timeoutMs = 20000) {
  const real = window.__realFetch || window.fetch.bind(window)
  const ctl = typeof AbortController !== "undefined" ? new AbortController() : null
  const to = ctl ? setTimeout(() => ctl.abort(), timeoutMs) : null
  return real(`${SCRIPT_URL}?action=ping`, { redirect: "follow", signal: ctl ? ctl.signal : undefined })
    .then(r => r.json())
    .then(d => {
      if (d && Array.isArray(d.stations)) {
        pingOk = true
        Object.keys(STATIONS).forEach(k => {
          if (STATIONS[k].connected === false && d.stations.includes(k)) { STATIONS[k].connected = true; if (!CONNECTED_KEYS.includes(k)) { CONNECTED_KEYS.push(k); CONNECTED_KEYS.sort((a, b) => STATION_KEYS.indexOf(a) - STATION_KEYS.indexOf(b)) } }
        })
      }
    })
    .catch(() => { pingOk = false })
    .finally(() => { if (to) clearTimeout(to) })
}

/* Ask the backend which stations have a workbook. The app waits briefly (timeoutMs) before drawing so most
   screens start in the right state — but the ping itself keeps running past that, and the guard below waits
   for its real answer. (An Apps Script cold start can take several seconds; giving up after 2.5s used to leave a
   live station blocked for the whole visit, so its dips and sales looked empty.) */
export function syncConnectedStations(timeoutMs = 2500) {
  if (!SCRIPT_URL) return Promise.resolve()
  pingFull = runPing()
  return Promise.race([pingFull, new Promise(res => setTimeout(res, timeoutMs))])
}

export function installStationFetchGuard() {
  if (!SCRIPT_URL || window.__stationFetchGuard) return
  window.__stationFetchGuard = true
  const real = window.fetch.bind(window)
  window.__realFetch = real
  window.fetch = async (input, init) => {
    const url = typeof input === "string" ? input : input?.url
    if (url && url.startsWith(SCRIPT_URL) && unconnected(stationOf(input, init))) {
      /* Not known to be connected yet — wait for the backend's real answer (and retry it once if it failed)
         before refusing, so a slow first ping can't block a live station. */
      if (!pingFull) pingFull = runPing()
      await pingFull
      if (!pingOk && unconnected(stationOf(input, init))) { pingFull = runPing(); await pingFull }
    }
    if (url && url.startsWith(SCRIPT_URL) && unconnected(stationOf(input, init))) {
      const name = STATIONS[String(stationOf(input, init)).toLowerCase()].name
      return new Response(
        JSON.stringify({ ok: false, notConnected: true, error: `${name} is not connected to its records yet.` }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    }
    if (!url || !url.startsWith(SCRIPT_URL)) return real(input, init)
    const [i, o] = withToken(input, init)
    const response = await real(i, o)
    /* Any action that is not a plain read may have corrected a figure. */
    if (!/["=]action["=:\s]*"?(get|adminGet|login|ping|chat)|[?&]action=(get|adminGet|login|ping|chat)/.test(typeof o?.body === "string" ? o.body.slice(0, 400) : String(i))) clearCached()
    watchForExpiry(response)
    return response
  }
}
