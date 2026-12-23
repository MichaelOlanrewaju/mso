import React, { useCallback, useEffect, useState } from "react"
import BootStall from "../components/ui/BootStall"
import { getStation } from "../config/stations"
import { useNavigate } from "react-router-dom"
import SafeAreaDebug from "../components/ui/SafeAreaDebug"
import { useAuth, dashboardPathFor } from "../hooks/useAuth"
import { usePageTitle } from "../hooks/usePageTitle"
import { getToken } from "../utils/session"
import { DataTable } from "../components/ui/system/DataTable"

const SCRIPT_URL = import.meta.env.VITE_SCRIPT_URL
/* The station now comes from the signed-in user's session, not from a
   build-time env var — one deployment serves both MSO and M&M. */
import { activeStation } from "../utils/station"

function getAPI(action, extra = {}) {
  if (!SCRIPT_URL) return Promise.resolve({ ok: false })
  const url = new URL(SCRIPT_URL)
  url.searchParams.set("action", action)
  url.searchParams.set("station", activeStation())
  Object.entries(extra).forEach(([k, v]) => { if (v) url.searchParams.set(k, v) })
  return fetch(url.toString(), { method: "GET", redirect: "follow" }).then(r => r.json())
}

// Actions get a small color/icon treatment so a long log is scannable —
// grouped loosely by what kind of thing happened, not exhaustive.
function actionStyle(action) {
  const a = action.toUpperCase()
  if (a.includes("SHARED_PHONE")) return { icon: "bi-phone", color: "#C2410C" }
  if (a.includes("LOGIN")) return { icon: "bi-box-arrow-in-right", color: "#64748B" }
  if (a.includes("APPROV") || a.includes("PRICED")) return { icon: "bi-check-circle", color: "#16A34A" }
  if (a.includes("REJECT") || a.includes("FAIL")) return { icon: "bi-x-circle", color: "#DC2626" }
  if (a.includes("EDIT_REQUEST")) return { icon: "bi-pencil-square", color: "#7C3AED" }
  if (a.includes("SHORTAGE")) return { icon: "bi-exclamation-triangle", color: "var(--brand-accent)" }
  if (a.includes("SAVE") || a.includes("UPDATE")) return { icon: "bi-cloud-check", color: "var(--brand-accent)" }
  return { icon: "bi-info-circle", color: "#64748B" }
}

function timeLabel(iso) {
  const d = new Date(iso)
  if (isNaN(d.getTime())) return iso
  const now = new Date()
  const sameDay = d.toDateString() === now.toDateString()
  const datePart = sameDay ? "Today" : d.toLocaleDateString("en-NG", { day: "numeric", month: "short" })
  const timePart = d.toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit", hour12: true })
  return `${datePart} · ${timePart}`
}

export default function ActivityLogPage() {
  const auth = useAuth({ requireAuth: true })
  const navigate = useNavigate()
  usePageTitle(`Activity Log — ${getStation(activeStation()).name}`)
  const [entries, setEntries] = useState([])
  const [actions, setActions] = useState([])
  const [loading, setLoading] = useState(true)
  const [dateFilter, setDateFilter] = useState("")
  const [actionFilterSel, setActionFilterSel] = useState("")
  const [query, setQuery] = useState("")

  const load = useCallback(async () => {
    setLoading(true)
    const res = await getAPI("getActivityLog", { date: dateFilter, actionFilter: actionFilterSel, username: auth.username, token: getToken() })
    if (res.ok) { setEntries(res.entries || []); setActions(res.actions || []) }
    setLoading(false)
  }, [dateFilter, actionFilterSel, auth.username])

  useEffect(() => { load() }, [load])

  if (auth.loading || !auth.user) return <BootStall />

  // Read-only audit tool — Owner/GM only, same boundary as everything else
  // that isn't a floor-operations task.
  const canView = auth.isOwner || auth.isGM || auth.role === "ceo" || auth.role === "owner" || auth.role === "gm"
  if (!canView) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-pagebg px-6 text-center">
        <i className="bi bi-shield-lock text-4xl text-ink-4" />
        <div className="text-[14px] font-bold text-ink">Owner/GM only</div>
        <button type="button" onClick={() => navigate(dashboardPathFor({ role: auth.role, station: auth.station }))}
          className="mt-2 rounded-[10px] bg-navy px-4 py-2 text-[12.5px] font-bold text-white">
          Back to Dashboard
        </button>
      </div>
    )
  }

  return (
    <div className="mso-ops-page min-h-screen bg-pagebg pb-10">
      <SafeAreaDebug />
      <div className="sticky top-0 z-[200] border-b border-border bg-white shadow-sm" style={{ paddingTop: "max(var(--sat),52px)" }}>
        <div className="flex items-center gap-3 px-4 pb-2.5">
          <button type="button" onClick={() => navigate(dashboardPathFor({ role: auth.role, station: auth.station }))}
            className="flex h-9 w-9 items-center justify-center rounded-[9px] border border-border bg-surface text-ink-2">
            <i className="bi bi-arrow-left" />
          </button>
          <div className="flex-1">
            <div className="text-[16px] font-extrabold text-ink">Activity Log</div>
            <div className="text-[10px] text-ink-4">Who did what, when — most recent first</div>
          </div>
          <button type="button" onClick={load} className="flex h-9 w-9 items-center justify-center rounded-[9px] border border-border bg-surface text-ink-2">
            <i className={`bi bi-arrow-clockwise ${loading ? "animate-spin-fast" : ""}`} />
          </button>
        </div>
        <div className="flex gap-2 border-t border-border px-4 py-2.5">
          <input
            type="date" value={dateFilter} onChange={e => setDateFilter(e.target.value)}
            className="flex-1 rounded-[9px] border border-border bg-surface px-2.5 py-1.5 text-[12px] text-ink outline-none focus:border-cyan [color-scheme:light]"
          />
          <select
            value={actionFilterSel} onChange={e => setActionFilterSel(e.target.value)}
            className="flex-1 rounded-[9px] border border-border bg-surface px-2.5 py-1.5 text-[12px] text-ink outline-none focus:border-cyan"
          >
            <option value="">All actions</option>
            {actions.map(a => <option key={a} value={a}>{a}</option>)}
          </select>
          <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search activity" aria-label="Search activity" className="min-w-0 flex-1 rounded-[9px] border border-border bg-white px-2.5 py-1.5 text-[12px] text-ink outline-none focus:border-cyan" />
          {(dateFilter || actionFilterSel || query) && (
            <button type="button" onClick={() => { setDateFilter(""); setActionFilterSel(""); setQuery("") }}
              className="rounded-[9px] border border-border bg-white px-2.5 text-[11px] font-bold text-ink-3">
              Clear
            </button>
          )}
        </div>
      </div>

      <div className="mx-auto max-w-[640px] px-4 py-4">
        {loading && (
          <div className="flex justify-center py-14"><span className="h-6 w-6 animate-spin-fast rounded-full border-2 border-cyan/20 border-t-cyan" /></div>
        )}
        {!loading && entries.length === 0 && (
          <div className="flex flex-col items-center gap-2 rounded-[16px] bg-white py-14 text-center shadow-sm">
            <i className="bi bi-journal-text text-4xl text-ink-4" />
            <div className="text-[14px] font-bold text-ink">No activity found</div>
            <div className="text-[12px] text-ink-4">Try clearing the filters above</div>
          </div>
        )}
        {!loading && entries.length > 0 && (
          <DataTable
            rows={entries}
            search={query}
            pageSize={12}
            rowKey={(e) => `${e.timestamp || ""}-${e.username || ""}-${e.action || ""}-${e.detail || ""}`}
            columns={[
              { key: "action", label: "Action", render: e => { const style = actionStyle(e.action); return <div className="flex items-center gap-2"><span className="flex h-7 w-7 items-center justify-center rounded-full" style={{ background: `${style.color}18`, color: style.color }}><i className={`bi ${style.icon} text-[12px]`} /></span><span className="font-extrabold text-ink">{e.action}</span></div> } },
              { key: "username", label: "User", value: e => e.username || "—" },
              { key: "timestamp", label: "When", render: e => <span className="whitespace-nowrap text-ink-3">{timeLabel(e.timestamp)}</span> },
              { key: "detail", label: "Detail", render: e => <span className="block max-w-[360px] truncate text-ink-4">{e.detail || "—"}</span>, sortable: false },
            ]}
            emptyTitle="No matching activity"
            emptyDescription="Try a different search term or clear the filters."
          />
        )}
        {!loading && entries.length >= 200 && (
          <div className="mt-3 text-center text-[11px] text-ink-4">Showing the most recent 200 — narrow with a date or action filter to see more.</div>
        )}
      </div>
    </div>
  )
}
