import { useEffect, useState } from "react"
import { STATION_KEYS, STATIONS } from "../config/stations"
import { getCached, setCached } from "../utils/fetchCache"

const SCRIPT_URL = import.meta.env.VITE_SCRIPT_URL

/* Read-only: the SAME getDashboard endpoint, once per live station, so the CEO
   can compare stations side by side. Stations not yet connected to a workbook are skipped.
   Nothing here writes, and nothing is estimated — a station that fails to load
   simply shows as unavailable. */
export function useStationSnapshots(username, enabled = true) {
  const keys = STATION_KEYS.filter(k => STATIONS[k].connected !== false)
  const [snap, setSnap] = useState({})

  useEffect(() => {
    if (!SCRIPT_URL || !enabled) return
    let alive = true
    keys.forEach(st => {
      const cacheKey = `dashboard:${st}:${username || "owner"}`
      const cached = getCached(cacheKey)
      if (cached) setSnap(s => ({ ...s, [st]: { status: "ready", data: cached } }))
      else setSnap(s => ({ ...s, [st]: { status: "loading" } }))
      const url = new URL(SCRIPT_URL)
      url.searchParams.set("action", "getDashboard")
      url.searchParams.set("station", st)
      url.searchParams.set("username", username || "owner")
      fetch(url.toString(), { method: "GET", redirect: "follow" })
        .then(r => r.json())
        .then(p => {
          if (!alive) return
          if (p && p.ok) { setCached(cacheKey, p); setSnap(s => ({ ...s, [st]: { status: "ready", data: p } })) }
          else setSnap(s => ({ ...s, [st]: s[st]?.data ? s[st] : { status: "error" } }))
        })
        .catch(() => alive && setSnap(s => ({ ...s, [st]: s[st]?.data ? s[st] : { status: "error" } })))
    })
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [username, enabled])

  return { keys, snap }
}
