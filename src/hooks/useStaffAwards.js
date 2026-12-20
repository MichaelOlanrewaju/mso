import { useCallback, useEffect, useRef, useState } from "react"
import { getToken } from "../utils/session"

const SCRIPT_URL = import.meta.env.VITE_SCRIPT_URL

/* Poll status: whether voting is open, the 24h deadline, and whether THIS
   signed-in person has already voted. Polled on mount/focus like the rest
   of the dashboard data — cheap, and it's how the countdown stays honest
   if the CEO starts/ends the poll from another device while this one is
   open. */
export function useAwardsStatus(username) {
  const [status, setStatus] = useState("loading")
  const [info, setInfo] = useState(null)
  const isMounted = useRef(true)
  useEffect(() => { isMounted.current = true; return () => { isMounted.current = false } }, [])

  const load = useCallback(() => {
    if (!SCRIPT_URL || !username) { setStatus("idle"); return }
    setStatus(s => (s === "ready" ? "ready" : "loading"))
    const url = new URL(SCRIPT_URL)
    url.searchParams.set("action", "getAwardsStatus")
    url.searchParams.set("username", username)
    url.searchParams.set("token", getToken())
    fetch(url.toString(), { method: "GET", redirect: "follow" })
      .then(r => r.json())
      .then(d => {
        if (!isMounted.current) return
        if (d && d.ok) { setInfo(d); setStatus("ready") }
        else setStatus("error")
      })
      .catch(() => { if (isMounted.current) setStatus("error") })
  }, [username])

  useEffect(() => { load() }, [load])
  return { status, info, refresh: load }
}

export async function submitAwardsVote(username, picks) {
  if (!SCRIPT_URL) return { ok: false, error: "Not connected." }
  try {
    const res = await fetch(SCRIPT_URL, {
      method: "POST", headers: { "Content-Type": "text/plain" },
      body: JSON.stringify({ action: "submitAwardsVote", username, token: getToken(), picks }),
    })
    return JSON.parse(await res.text())
  } catch (e) {
    return { ok: false, error: String(e.message || e) }
  }
}

export async function startAwardsPoll(username) {
  if (!SCRIPT_URL) return { ok: false, error: "Not connected." }
  try {
    const res = await fetch(SCRIPT_URL, {
      method: "POST", headers: { "Content-Type": "text/plain" },
      body: JSON.stringify({ action: "startAwardsPoll", username, token: getToken() }),
    })
    return JSON.parse(await res.text())
  } catch (e) {
    return { ok: false, error: String(e.message || e) }
  }
}

export async function endAwardsPoll(username) {
  if (!SCRIPT_URL) return { ok: false, error: "Not connected." }
  try {
    const res = await fetch(SCRIPT_URL, {
      method: "POST", headers: { "Content-Type": "text/plain" },
      body: JSON.stringify({ action: "endAwardsPoll", username, token: getToken() }),
    })
    return JSON.parse(await res.text())
  } catch (e) {
    return { ok: false, error: String(e.message || e) }
  }
}

/* Owner/CEO only — the live or final tally. Pass enabled=false to skip the
   fetch entirely until the poll has actually been started (no point
   querying an empty sheet). */
export function useAwardsResults(username, { enabled = true } = {}) {
  const [status, setStatus] = useState("loading")
  const [results, setResults] = useState(null)
  const isMounted = useRef(true)
  useEffect(() => { isMounted.current = true; return () => { isMounted.current = false } }, [])

  const load = useCallback(() => {
    if (!SCRIPT_URL || !username || !enabled) { setStatus("idle"); return }
    setStatus(s => (s === "ready" ? "ready" : "loading"))
    const url = new URL(SCRIPT_URL)
    url.searchParams.set("action", "getAwardsResults")
    url.searchParams.set("username", username)
    url.searchParams.set("token", getToken())
    fetch(url.toString(), { method: "GET", redirect: "follow" })
      .then(r => r.json())
      .then(d => {
        if (!isMounted.current) return
        if (d && d.ok) { setResults(d); setStatus("ready") }
        else setStatus("error")
      })
      .catch(() => { if (isMounted.current) setStatus("error") })
  }, [username, enabled])

  useEffect(() => { load() }, [load])
  return { status, results, refresh: load }
}

/* A small ticking "time left" string, shared by the banner and the CEO
   card so the two never disagree. Returns null once the deadline's past. */
export function useCountdown(deadlineIso) {
  const [label, setLabel] = useState(null)
  useEffect(() => {
    if (!deadlineIso) { setLabel(null); return }
    const deadline = new Date(deadlineIso).getTime()
    const tick = () => {
      const ms = deadline - Date.now()
      if (ms <= 0) { setLabel(null); return }
      const h = Math.floor(ms / 3600000)
      const m = Math.floor((ms % 3600000) / 60000)
      const s = Math.floor((ms % 60000) / 1000)
      setLabel(h > 0 ? `${h}h ${m}m left` : m > 0 ? `${m}m ${s}s left` : `${s}s left`)
    }
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [deadlineIso])
  return label
}
