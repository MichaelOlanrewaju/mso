import React from "react"
import { getStation, STATION_KEYS } from "../../config/stations"
import { activeStation } from "../../utils/station"
import { useAgo } from "../executive/ui"
import { switchStation } from "../dashboard/StationSwitcherCard"

const round = "relative flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full text-[18px] text-white hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"

export default function HomeHeader({ name, role, menuOpen, onMenu, loading, updatedAt, onRefresh, waiting, onBell }) {
  const ago = useAgo(updatedAt)
  const h = new Date().getHours()
  const hello = h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"
  const first = String(name || "").split(/[ @.]/)[0]
  const current = activeStation()
  return (
    <header className="pb-[104px] text-white" style={{ background: "var(--brand-primary)", paddingTop: "max(var(--sat), 14px)" }}>
      <div className="mx-auto max-w-[1240px] px-3 sm:px-6">
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={onMenu} aria-label={menuOpen ? "Close menu" : "Open menu"} className={`${round} lg:hidden`}><i className="bi bi-list text-[23px]" /></button>
          <div className="min-w-0 flex-1 px-1">
            <h1 className="m-0 truncate text-[20px] font-extrabold tracking-[-0.02em] sm:text-[24px]">{hello}{first && `, ${first}`}</h1>
            <div className="truncate text-[12.5px] text-white/75">{getStation(current).legalName}</div>
          </div>
          <span className="hidden text-[12.5px] text-white/75 sm:block">{loading ? "Updating…" : updatedAt ? `Updated ${ago}` : ""}</span>
          <button type="button" onClick={onRefresh} aria-label="Refresh" className={round}><i className={`bi bi-arrow-clockwise ${loading ? "animate-spin" : ""}`} /></button>
          <button type="button" onClick={onBell} aria-label={waiting ? `${waiting} waiting for you` : "Nothing waiting for you"} className={round}>
            <i className="bi bi-bell" />
            {waiting > 0 && <span className="absolute right-0 top-0 flex h-[19px] min-w-[19px] items-center justify-center rounded-full bg-white px-1 text-[11.5px] font-extrabold text-[#B42318]">{waiting}</span>}
          </button>
        </div>
        <div role="group" aria-label="Station" className="mt-3 flex gap-1.5 sm:max-w-[460px]">
          {STATION_KEYS.map(k => {
            const on = k === current, st = getStation(k)
            return (
              <button key={k} type="button" aria-pressed={on} onClick={() => switchStation(k, role)}
                className={`min-h-[44px] min-w-0 flex-1 rounded-[10px] px-2 text-[13.5px] font-extrabold focus-visible:outline focus-visible:outline-2 focus-visible:outline-white ${on ? "bg-white text-brand" : "text-white hover:bg-white/10"}`}>
                <span className="block truncate">{st.short}</span>
              </button>
            )
          })}
        </div>
      </div>
    </header>
  )
}
