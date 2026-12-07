import { useCallback, useEffect, useState } from "react"
import { activeStation } from "../utils/station"
import { getCached, setCached } from "../utils/fetchCache"
import { toLocalISO, addDaysISO } from "../utils/dateRange"

const SCRIPT_URL = import.meta.env.VITE_SCRIPT_URL

/* Read-only: the SAME getVariance endpoint the Variance page uses, for the last
   `days` days. Nothing is calculated here beyond grouping the rows the server
   already returned. */
export function useVarianceSummary(days = 7, enabled = true) {
  const [state, setState] = useState({ status: "idle", rows: [], from: "", to: "" })

  const load = useCallback((skipCache = false) => {
    if (!SCRIPT_URL || !enabled) return
    const to = toLocalISO(new Date())
    const from = addDaysISO(to, -(days - 1))
    const station = activeStation()
    const key = `variance-summary:${station}:${from}:${to}`
    const cached = !skipCache && getCached(key)
    if (cached) setState({ status: "ready", rows: cached, from, to })
    else setState(s => ({ ...s, status: "loading", from, to }))

    const url = new URL(SCRIPT_URL)
    url.searchParams.set("action", "getVariance")
    url.searchParams.set("station", station)
    url.searchParams.set("dateFrom", from)
    url.searchParams.set("dateTo", to)
    let alive = true
    fetch(url.toString(), { method: "GET", redirect: "follow" })
      .then(r => r.json())
      .then(res => {
        if (!alive) return
        if (res && res.ok) { setCached(key, res.variance || [], 60000); setState({ status: "ready", rows: res.variance || [], from, to }) }
        else setState(s => ({ ...s, status: "error" }))
      })
      .catch(() => alive && setState(s => ({ ...s, status: "error" })))
    return () => { alive = false }
  }, [days, enabled])

  useEffect(() => load(), [load])
  return { ...state, refresh: () => load(true) }
}
