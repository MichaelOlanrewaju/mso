import { useCallback, useEffect, useRef, useState } from "react"
import { getToken } from "../utils/session"
import { toBook } from "../utils/payroll"

const SCRIPT_URL = import.meta.env.VITE_SCRIPT_URL
/* The station now comes from the signed-in user's session, not from a
   build-time env var — one deployment serves both MSO and M&M. */
import { activeStation } from "../utils/station"

/* ── useStaff ─────────────────────────────────────────────── */
// actingUsername = the currently logged-in caller (auth.username), used
// server-side to verify THIS person actually has permission to view/edit
// the roster — the backend looks up their real role rather than trusting
// anything the client claims, so this must always be the real, logged-in
// user's own username, never the username of the staff record being
// viewed or edited.
/* viewStation is an OPTIONAL override for reading the staff list only — used
   by Chat's station toggle so CEO/GM/Lanre can see the OTHER station's
   people to message, without affecting anything else. Every write action
   below (save/invite/delete) still uses the real session station always —
   staff management should never accidentally act on a station someone was
   just glancing at. */
export function useStaff(actingUsername, viewStation) {
  const [status, setStatus] = useState("loading")
  const [staff, setStaff] = useState([])
  const [saving, setSaving] = useState(false)
  const isMounted = useRef(true)

  useEffect(() => {
    isMounted.current = true
    return () => { isMounted.current = false }
  }, [])

  const load = useCallback(() => {
    if (!SCRIPT_URL || !actingUsername) { setStatus("idle"); return }
    setStatus("loading")
    const url = new URL(SCRIPT_URL)
    url.searchParams.set("action", "getStaff")
    url.searchParams.set("station", viewStation || activeStation())
    url.searchParams.set("username", actingUsername)
    url.searchParams.set("token", getToken())
    fetch(url.toString(), { method: "GET", redirect: "follow" })
      .then(r => r.json())
      .then(d => {
        if (!isMounted.current) return
        setStaff(d.ok ? (d.staff || []) : [])
        setStatus("ready")
      })
      .catch(() => { if (isMounted.current) setStatus("error") })
  }, [actingUsername, viewStation])

  useEffect(() => { load() }, [load])

  const saveStaffMember = useCallback(async ({ username, name, role, phone, basicSalary, status: empStatus }) => {
    if (!SCRIPT_URL) return { ok: false, error: "Not connected." }
    setSaving(true)
    try {
      const res = await fetch(SCRIPT_URL, {
        method: "POST", headers: { "Content-Type": "text/plain" },
        body: JSON.stringify({ action: "saveStaff", station: activeStation(), token: getToken(), username: actingUsername, targetUsername: username, name, role, phone, basicSalary, status: empStatus || "active" }),
      })
      const text = await res.text()
      const d = JSON.parse(text)
      if (d.ok) load()
      return d
    } catch (e) {
      return { ok: false, error: String(e.message || e) }
    } finally {
      if (isMounted.current) setSaving(false)
    }
  }, [load, actingUsername])

  const inviteStaff = useCallback(async ({ username, name, role, phone, basicSalary, email }) => {
    if (!SCRIPT_URL) return { ok: false, error: "Not connected." }
    setSaving(true)
    try {
      const res = await fetch(SCRIPT_URL, {
        method: "POST", headers: { "Content-Type": "text/plain" },
        body: JSON.stringify({ action: "inviteStaff", station: activeStation(), token: getToken(), username: actingUsername, username_new: username, name, role, phone, basicSalary, email }),
      })
      const text = await res.text()
      const d = JSON.parse(text)
      if (d.ok) load()
      return d
    } catch (e) {
      return { ok: false, error: String(e.message || e) }
    } finally {
      if (isMounted.current) setSaving(false)
    }
  }, [load, actingUsername])

  /* For adding someone to the payroll list who doesn't need — or isn't
     getting — a login account at all. Confirmed directly: not every
     Attendant or Supervisor needs app access, just to be paid. */
  const addPayrollOnly = useCallback(async ({ name, role, phone, basicSalary }) => {
    if (!SCRIPT_URL) return { ok: false, error: "Not connected." }
    setSaving(true)
    try {
      const res = await fetch(SCRIPT_URL, {
        method: "POST", headers: { "Content-Type": "text/plain" },
        body: JSON.stringify({ action: "addPayrollOnlyStaff", station: activeStation(), token: getToken(), username: actingUsername, name, role, phone, basicSalary }),
      })
      const text = await res.text()
      const d = JSON.parse(text)
      if (d.ok) load()
      return d
    } catch (e) {
      return { ok: false, error: String(e.message || e) }
    } finally {
      if (isMounted.current) setSaving(false)
    }
  }, [load, actingUsername])

  /* Brings every ACTIVE tracked Attendant (from the Attendance/pump-
     allocation system) onto the payroll roster as a payroll-only
     entry, so GM can assign each one a salary — confirmed directly
     this was the actual need, not just viewing them. Existing Staff
     entries are never touched or duplicated. */
  const syncAttendants = useCallback(async () => {
    if (!SCRIPT_URL) return { ok: false, error: "Not connected." }
    setSaving(true)
    try {
      const res = await fetch(SCRIPT_URL, {
        method: "POST", headers: { "Content-Type": "text/plain" },
        body: JSON.stringify({ action: "syncAttendantsToPayroll", station: activeStation(), token: getToken(), username: actingUsername }),
      })
      const text = await res.text()
      const d = JSON.parse(text)
      if (d.ok) load()
      return d
    } catch (e) {
      return { ok: false, error: String(e.message || e) }
    } finally {
      if (isMounted.current) setSaving(false)
    }
  }, [load, actingUsername])

  /* Confirmed directly: GM/CEO needed a real way to remove a mistaken
     entry themselves, in-app, without a one-off script every time. */
  const deleteStaff = useCallback(async (targetUsername) => {
    if (!SCRIPT_URL) return { ok: false, error: "Not connected." }
    setSaving(true)
    try {
      const res = await fetch(SCRIPT_URL, {
        method: "POST", headers: { "Content-Type": "text/plain" },
        body: JSON.stringify({ action: "deleteStaffMember", station: activeStation(), token: getToken(), username: actingUsername, targetUsername }),
      })
      const text = await res.text()
      const d = JSON.parse(text)
      if (d.ok) load()
      return d
    } catch (e) {
      return { ok: false, error: String(e.message || e) }
    } finally {
      if (isMounted.current) setSaving(false)
    }
  }, [load, actingUsername])

  return { status, staff, saving, saveStaffMember, inviteStaff, addPayrollOnly, syncAttendants, deleteStaff, refresh: load }
}

/* ── usePayrollBook ───────────────────────────────────────── */
/* Every payroll for this station in one read, keyed by month. Moving between
   months is instant, one month's figures can never appear under another, and
   each run can be compared with the one before it. */
export function usePayrollBook(username) {
  const [status, setStatus] = useState("loading")
  const [book, setBook] = useState({})
  const [busy, setBusy] = useState(null) // "save" | "approve" | "reject"
  const isMounted = useRef(true)

  useEffect(() => {
    isMounted.current = true
    return () => { isMounted.current = false }
  }, [])

  const call = useCallback(async params => {
    const url = new URL(SCRIPT_URL)
    Object.entries({ station: activeStation(), username, token: getToken(), ...params }).forEach(([k, v]) => url.searchParams.set(k, v))
    const res = await fetch(url.toString(), { method: "GET", redirect: "follow" })
    return res.json()
  }, [username])

  const load = useCallback(async () => {
    if (!SCRIPT_URL || !username) return
    try {
      const d = await call({ action: "getPayroll" })
      if (!isMounted.current) return
      if (d.ok) { setBook(toBook(d.payroll || [])); setStatus("ready") }
      else setStatus(s => (s === "ready" ? s : "error"))
    } catch {
      if (isMounted.current) setStatus(s => (s === "ready" ? s : "error"))
    }
  }, [call, username])

  useEffect(() => { load() }, [load])

  const act = useCallback(async (kind, params) => {
    setBusy(kind)
    try {
      const d = await call(params)
      await load() // also when refused: the GM or admin may have sent it already
      return d
    } catch {
      return { ok: false, error: navigator.onLine ? "Could not reach the server. Try again." : "No internet. Your figures are kept on this phone." }
    } finally {
      if (isMounted.current) setBusy(null)
    }
  }, [call, load])

  /* `seen` is the time stamp of the copy on screen. The server refuses to correct
     or approve anything newer than what the person was looking at. */
  const save = useCallback(({ month, lines, remarks, seen }) =>
    act("save", { action: "savePayrollGET", month, remarks: remarks || "", ...(seen ? { correct: "1", seen } : {}), lines: encodeURIComponent(JSON.stringify(lines)) }), [act])
  const decide = useCallback(({ month, decision, seen }) => act(decision, { action: "approvePayroll", month, decision, seen: seen || "" }), [act])
  const retry = useCallback(() => { setStatus("loading"); load() }, [load])

  return { status, book, busy, save, decide, retry }
}

/* ── usePendingPayroll — Owner dashboard ──────────────────── */
export function usePendingPayroll(username) {
  const [pending, setPending] = useState([])
  const [status, setStatus] = useState("loading")
  const isMounted = useRef(true)

  useEffect(() => {
    isMounted.current = true
    return () => { isMounted.current = false }
  }, [])

  const load = useCallback(() => {
    if (!SCRIPT_URL || !username) { setStatus("idle"); return }
    const url = new URL(SCRIPT_URL)
    url.searchParams.set("action", "getPendingPayroll")
    url.searchParams.set("station", activeStation())
    url.searchParams.set("username", username)
    url.searchParams.set("token", getToken())
    fetch(url.toString(), { method: "GET", redirect: "follow" })
      .then(r => r.json())
      .then(d => {
        if (!isMounted.current) return
        setPending(d.ok ? (d.pending || []) : [])
        setStatus("ready")
      })
      .catch(() => { if (isMounted.current) setStatus("error") })
  }, [username])

  useEffect(() => { load() }, [load])

  const approve = useCallback(async ({ month, decision, username }) => {
    if (!SCRIPT_URL) return { ok: false }
    const url = new URL(SCRIPT_URL)
    url.searchParams.set("action", "approvePayroll")
    url.searchParams.set("station", activeStation())
    url.searchParams.set("month", month)
    url.searchParams.set("decision", decision)
    url.searchParams.set("seen", pending.find(p => p.month === month)?.submittedAt || "")
    url.searchParams.set("username", username || "")
      url.searchParams.set("token", getToken())
    try {
      const res = await fetch(url.toString(), { method: "GET", redirect: "follow" })
      const d = await res.json()
      load() // also when refused: it may have been corrected since
      return d
    } catch { return { ok: false, error: "Network error" } }
  }, [load, pending])

  return { status, pending, approve, refresh: load }
}
