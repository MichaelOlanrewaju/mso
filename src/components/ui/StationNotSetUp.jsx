import React from "react"
import { useNavigate } from "react-router-dom"
import { activeStation } from "../../utils/station"
import { getStation } from "../../config/stations"

/* Shown instead of an entry screen that has nothing to enter yet — a station whose tanks or
   pumps haven't been allocated. */
export default function StationNotSetUp({ what }) {
  const navigate = useNavigate()
  const st = getStation(activeStation())
  return (
    <div className="flex min-h-screen items-center justify-center bg-pagebg px-5">
      <div className="w-full max-w-[420px] rounded-[22px] border border-border bg-white p-7 text-center shadow-card">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full text-[20px] text-white" style={{ background: "var(--brand-accent)" }}>
          <i className="bi bi-hammer" />
        </div>
        <h1 className="m-0 text-[19px] font-extrabold text-ink">{what} not set up yet</h1>
        <p className="mx-auto mt-2 max-w-[320px] text-[13px] leading-relaxed text-ink-3">
          {st.name} has no {what.toLowerCase()} allocated. This page opens as soon as the tank and pump allocation is added.
        </p>
        <button type="button" onClick={() => navigate(-1)} className="mt-5 rounded-[11px] px-5 py-2.5 text-[13px] font-bold text-white" style={{ background: "var(--brand-gradient-btn)" }}>
          Go back
        </button>
      </div>
    </div>
  )
}
