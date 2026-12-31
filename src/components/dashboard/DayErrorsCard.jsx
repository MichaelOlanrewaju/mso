import React, { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import { activeStation } from "../../utils/station"
import { getToken } from "../../utils/session"
import { readJsonReply } from "../../utils/readReply"

const SCRIPT_URL = import.meta.env.VITE_SCRIPT_URL
const nice = d => new Date(`${d}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })

/* Days whose tank dips or pump readings are missing or can't be right. Shows nothing
   when every day is correct. */
export default function DayErrorsCard({ username, onStatus }) {
  const [days, setDays] = useState([])
  const [all, setAll] = useState(false)
  const navigate = useNavigate()
  const station = activeStation()

  useEffect(() => {
    if (!SCRIPT_URL || !username) return
    let live = true
    const url = new URL(SCRIPT_URL)
    Object.entries({ action: "getDayErrors", station, username, token: getToken() }).forEach(([k, v]) => url.searchParams.set(k, v))
    fetch(url.toString(), { method: "GET", redirect: "follow" }).then(readJsonReply)
      .then(d => { if (live && d.ok) setDays(d.days || []) })
      .catch(() => { /* the dashboard works without it */ })
    return () => { live = false }
  }, [station, username, onStatus])

  if (!days.length) return null
  return (
    <section className="mb-5 overflow-hidden rounded-[16px] border-2 border-red bg-white" data-testid="day-errors">
      <div className="bg-red-light px-4 py-3.5">
        <h2 className="text-[15px] font-extrabold text-red">{days.length} day{days.length === 1 ? " has" : "s have"} wrong dips or pump readings</h2>
        <p className="mt-0.5 text-[12.5px] leading-relaxed text-ink-2">These days are not balanced and can't be approved until they are corrected.</p>
      </div>
      <ul>
        {(all ? days : days.slice(0, 3)).map(d => (
          <li key={d.date} className="border-t border-border">
            <button type="button" onClick={() => navigate(`/summary/${station}?date=${d.date}`)} className="flex w-full items-start gap-3 px-4 py-3 text-left active:bg-surface">
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2 text-[13.5px] font-extrabold text-ink">{nice(d.date)}
                  {d.cashup === "APPROVED" && <span className="rounded-full bg-amber-light px-2 py-0.5 text-[11.5px] font-bold text-amber">Already approved</span>}
                </span>
                {d.problems.map((p, i) => <span key={i} className="mt-1 block text-[12.5px] leading-relaxed text-ink-3"><b className="text-red">{p.title}.</b> {p.detail}</span>)}
              </span>
              <i className="bi bi-chevron-right mt-1 text-[12px] text-ink-4" />
            </button>
          </li>
        ))}
      </ul>
      {days.length > 3 && <button type="button" onClick={() => setAll(v => !v)} className="min-h-[46px] w-full border-t border-border text-[13px] font-bold text-ink-2 underline">{all ? "Show fewer" : `Show all ${days.length} days`}</button>}
    </section>
  )
}
