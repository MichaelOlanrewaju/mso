import { useCallback, useEffect, useState } from "react"
import { activeStation } from "../utils/station"
import { sessionUser } from "../utils/appLock"

const SCRIPT_URL = import.meta.env.VITE_SCRIPT_URL

async function get(action, params) {
  const user = sessionUser()
  const url = new URL(SCRIPT_URL)
  Object.entries({ action, station: activeStation(), username: user?.u || user?.username || "", ...params })
    .forEach(([k, v]) => url.searchParams.set(k, v))
  const res = await fetch(url.toString(), { method: "GET", redirect: "follow" }) // login token is attached centrally
  return res.json()
}

/* Two staff on one phone. CEO/GM dashboards only. */
export function useSharedPhones() {
  const [phones, setPhones] = useState([])
  const load = useCallback(() => {
    if (!SCRIPT_URL) return
    get("getSharedPhones").then(d => { if (d.ok) setPhones(d.phones || []) }).catch(() => {})
  }, [])
  useEffect(() => { load() }, [load])

  const markSeen = useCallback(async p => {
    try {
      const d = await get("ackSharedPhone", { phoneId: p.phoneId, user: p.user })
      if (d.ok) setPhones(list => list.filter(x => x !== p))
    } catch { /* stays in the list, so it can be tapped again */ }
  }, [])
  return { phones, markSeen }
}
