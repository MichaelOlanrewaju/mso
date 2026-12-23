import { useCallback, useEffect, useState } from "react"
import { getToken } from "../utils/session"

const SCRIPT_URL = import.meta.env.VITE_SCRIPT_URL
/* The station now comes from the signed-in user's session, not from a
   build-time env var — one deployment serves both MSO and M&M. */
import { activeStation } from "../utils/station"

// Previously duplicated verbatim in both GMDashboardPage.jsx and
// DashboardPage.jsx (Owner) — both now import from here instead, so a
// fix only ever needs to happen in one place.

export function useEditRequests(username) {
  const [requests, setRequests] = useState([])

  const load = useCallback(() => {
    if (!SCRIPT_URL || !username) return
    const url = new URL(SCRIPT_URL)
    url.searchParams.set("action", "getEditRequests")
    url.searchParams.set("station", activeStation())
    url.searchParams.set("username", username)
    url.searchParams.set("token", getToken())
    fetch(url.toString(), { method: "GET", redirect: "follow" })
      .then(r => r.json())
      .then(d => {
        if (d.ok && d.requests) setRequests(d.requests)
      })
      .catch(() => {})
  }, [username])

  useEffect(() => {
    load()
  }, [load])

  const review = useCallback(
    (rowIndex, decision) => {
      // approveEditRequest only routes via doGet's switch — doPost has
      // no case for it. The approve/reject value is sent as "decision"
      // (not "action") since "action" is already consumed by the
      // ?action=approveEditRequest routing param itself.
      const url = new URL(SCRIPT_URL)
      url.searchParams.set("action", "approveEditRequest")
      url.searchParams.set("station", activeStation())
      url.searchParams.set("rowIndex", rowIndex)
      url.searchParams.set("decision", decision)
      url.searchParams.set("username", username || "")
      url.searchParams.set("token", getToken())

      return fetch(url.toString(), { method: "GET", redirect: "follow" })
        .then(r => r.json())
        .then(d => {
          if (d.ok) load()
          return d
        })
    },
    [username, load]
  )

  return { requests, refresh: load, review }
}

export function useCashupApprovals(username) {
  const [pending, setPending] = useState([])

  const load = useCallback(() => {
    if (!SCRIPT_URL || !username) return
    const url = new URL(SCRIPT_URL)
    url.searchParams.set("action", "getPendingCashups")
    url.searchParams.set("station", activeStation())
    url.searchParams.set("username", username)
    url.searchParams.set("token", getToken())
    fetch(url.toString(), { method: "GET", redirect: "follow" })
      .then(r => r.json())
      .then(d => {
        if (d.ok && d.pending) setPending(d.pending)
      })
      .catch(() => {})
  }, [username])

  useEffect(() => {
    load()
  }, [load])

  const decide = useCallback(
    (date, decision, reason) => {
      const url = new URL(SCRIPT_URL)
      url.searchParams.set("action", decision === "approve" ? "approveCashup" : "rejectCashup")
      url.searchParams.set("station", activeStation())
      url.searchParams.set("date", date)
      url.searchParams.set("username", username || "")
      url.searchParams.set("token", getToken())
      if (reason) url.searchParams.set("reason", reason)
      return fetch(url.toString(), { method: "GET", redirect: "follow" })
        .then(r => r.json())
        .then(d => {
          if (d.ok) load()
          return d
        })
    },
    [username, load]
  )

  return { pending, refresh: load, decide }
}

/* Recently reviewed (APPROVED / REJECTED) cash reconciliations for the CEO/Owner, with the
   ability to disapprove one that was approved by mistake. */
export function useReviewedCashups(username, enabled = true) {
  const [reviewed, setReviewed] = useState([])

  const load = useCallback(() => {
    if (!SCRIPT_URL || !username || !enabled) return
    const url = new URL(SCRIPT_URL)
    url.searchParams.set("action", "getReviewedCashups")
    url.searchParams.set("station", activeStation())
    url.searchParams.set("username", username)
    url.searchParams.set("token", getToken())
    fetch(url.toString(), { method: "GET", redirect: "follow" })
      .then(r => r.json())
      .then(d => { if (d.ok && d.reviewed) setReviewed(d.reviewed) })
      .catch(() => {})
  }, [username, enabled])

  useEffect(() => { load() }, [load])

  const call = useCallback((action, date, reason) => {
    const url = new URL(SCRIPT_URL)
    url.searchParams.set("action", action)
    url.searchParams.set("station", activeStation())
    url.searchParams.set("date", date)
    url.searchParams.set("username", username || "")
    url.searchParams.set("token", getToken())
    if (reason) url.searchParams.set("reason", reason)
    return fetch(url.toString(), { method: "GET", redirect: "follow" })
      .then(r => r.json())
      .then(d => { if (d.ok) load(); return d })
  }, [username, load])

  const disapprove = useCallback((date, reason) => call("disapproveCashup", date, reason), [call])
  const approveAgain = useCallback((date) => call("approveCashup", date), [call])

  return { reviewed, refresh: load, disapprove, approveAgain }
}
