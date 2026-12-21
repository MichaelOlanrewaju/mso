import React, { useEffect, useState } from "react"
import BootStall from "../components/ui/BootStall"
import { litres, litresValue } from "../utils/format"
import { tanksFor, isConnected } from "../config/stations"
import { setActiveStation } from "../utils/station"
import { useAuth, dashboardPathFor } from "../hooks/useAuth"
import { usePageTitle } from "../hooks/usePageTitle"

const SCRIPT_URL = import.meta.env.VITE_SCRIPT_URL


/* Each station keeps its own brand colours. */
const THEME = {
  mso: { surface: "linear-gradient(160deg, rgba(0,170,251,0.46) 0%, rgba(0,61,92,0.40) 100%)", border: "rgba(0,170,251,0.45)", accent: "#00AAFB", name: "#FFFFFF" },
  mrs: { surface: "linear-gradient(160deg, rgba(95,31,51,0.78) 0%, rgba(46,15,25,0.60) 100%)", border: "rgba(234,170,24,0.40)", accent: "#eaaa18", name: "#F7E3B0" },
  mik: { surface: "linear-gradient(160deg, rgba(0,163,240,0.40) 0%, rgba(0,70,110,0.55) 100%)", border: "rgba(0,163,240,0.5)", accent: "#5CC8F7", name: "#FFFFFF" },
}

const stationHasLpg = key => tanksFor(key).some(t => t.product === "LPG")

function StationCard({ station, name, addr, badge, pumps, stats, hasLpg, onSelect, pending }) {
  const t = THEME[station]
  const Metric = ({ label, value }) => (
    <div className="min-w-0">
      <div className="font-mono text-[15px] font-extrabold tracking-[-0.02em] text-white">{value}</div>
      <div className="mt-0.5 text-[9.5px] font-semibold uppercase tracking-[0.6px] text-white/40">{label}</div>
    </div>
  )
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`group relative flex w-full flex-col rounded-[22px] border p-5 text-left transition-all duration-200 hover:-translate-y-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 motion-reduce:transition-none motion-reduce:hover:translate-y-0 sm:p-6`}
      style={{ background: t.surface, borderColor: t.border, outlineColor: t.accent }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="mb-3 inline-flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.6px]" style={{ color: t.accent }}>
            {pending
              ? <span className="h-1.5 w-1.5 rounded-full bg-[#FBBF24]" />
              : <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-green motion-reduce:animate-none" style={{ boxShadow: "0 0 6px rgba(34,197,94,.8)" }} />}
            {badge}
          </div>
          <div className="text-[22px] font-black leading-tight tracking-[-0.03em]" style={{ color: t.name }}>{name}</div>
          <div className="mt-1 text-[12.5px] text-white/50">{addr}</div>
        </div>
        <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-white/10 transition-transform duration-200 group-hover:translate-x-[3px]" style={{ color: t.accent }}>
          <i className="bi bi-arrow-right text-[13px]" />
        </span>
      </div>
      {pending && (
        <div className="mt-5 rounded-[12px] bg-white/[0.07] px-4 py-3 text-[12.5px] leading-relaxed text-white/60">
          4 tanks · 6 pumps · records start once the station is connected.
        </div>
      )}
      {!pending && (
        <>
          <div className="mt-5">
            <div className="text-[10px] font-semibold uppercase tracking-[0.6px] text-white/40">Yesterday's revenue</div>
            <div className="mt-1 font-mono text-[30px] font-extrabold leading-none tracking-[-0.03em]" style={{ color: t.accent }}>{stats.revenue}</div>
          </div>
          <div className={`mt-5 grid gap-3 border-t border-white/10 pt-4 ${hasLpg ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3"}`}>
            {stats.split ? (
              <>
                <Metric label="PMS" value={stats.pms} />
                <Metric label="AGO" value={stats.ago} />
                {hasLpg && <Metric label="LPG" value={stats.lpg} />}
              </>
            ) : (
              <Metric label="Litres" value={stats.litres} />
            )}
            <Metric label="Pumps" value={pumps} />
          </div>
        </>
      )}
    </button>
  )
}

export default function SelectStationPage() {
  usePageTitle("Select Station — MSO Digital Operations")
  const auth = useAuth({ requireAuth: true })
  const [stats, setStats] = useState({ mso: null, mrs: null, mik: null })

  useEffect(() => {
    if (!SCRIPT_URL) return
    fetch(SCRIPT_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: JSON.stringify({ action: "getStationSummary" }),
      redirect: "follow",
    })
      .then(r => r.json())
      .then(d => {
        if (d && (d.mso || d.mrs || d.mik)) setStats({ mso: d.mso || null, mrs: d.mrs || null, mik: d.mik || null })
      })
      .catch(() => {})
  }, [])

  if (auth.loading || !auth.user) {
    return <BootStall className="min-h-screen bg-[#0A0E1A]" dark />
  }

  const selectStation = station => {
    /* Two things have to happen here, and only one used to.

       The session record gets the station, so the choice survives a reload —
       that part already worked. But every hook that talks to the API now reads
       activeStation() to decide WHICH SPREADSHEET to write to. Without setting
       it, an owner picking M&M would see M&M's dashboard while their dip entries
       still landed in MSO's sheet. Silent, and very hard to spot. */
    setActiveStation(station)
    try {
      const raw = window.localStorage.getItem("mso_session")
      if (raw) {
        const record = JSON.parse(raw)
        record.user.station = station
        window.localStorage.setItem("mso_session", JSON.stringify(record))
      }
    } catch (e) {}
    /* Full reload rather than navigate(), so the theme repaints and every hook
       re-reads the new station from scratch. */
    window.location.href = dashboardPathFor({ role: auth.role, station, u: auth.username })
  }

  const buildStats = s => ({
    revenue: s ? `₦${Number(s.revenue).toLocaleString("en-NG")}` : "—",
    litres: s ? `${litres(s.litres)}` : "—",
    split: s ? s.pmsLitres !== undefined : true,
    pms: s && s.pmsLitres !== undefined ? litres(s.pmsLitres) : "—",
    ago: s && s.agoLitres !== undefined ? litres(s.agoLitres) : "—",
    lpg: s && s.lpgKg !== undefined ? `${litresValue(s.lpgKg)} kg` : "—",
  })

  return (
    <div className="relative flex min-h-screen items-center overflow-x-hidden bg-[#0A0E1A] py-10 text-white">
      <div className="pointer-events-none fixed inset-0" style={{ background: "radial-gradient(ellipse 70% 45% at 50% 0%, rgba(0,61,92,.55) 0%, transparent 70%)" }} />

      <div className="relative z-[1] mx-auto w-full max-w-[860px] px-5">
        <div className="mb-8 text-center">
          <div className="mb-1 text-[13px] font-semibold text-white/45">
            Welcome back, {(auth.name || auth.username || "").split(" ")[0]}
          </div>
          <h1 className="text-[clamp(1.8rem,5vw,2.5rem)] font-black leading-[1.05] tracking-[-0.04em]">Choose a station</h1>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <StationCard station="mso" name="Mobil Idowu Egba" addr="Authorised Mobil Dealer · Lagos" badge="Live · Mobil Station" pumps="P1–P6" stats={buildStats(stats.mso)} hasLpg={stationHasLpg("mso")} onSelect={() => selectStation("mso")} />
          <StationCard station="mrs" name="M&M Oil and Gas" addr="Oil and Gas Station · Lagos" badge="Live · M&M Station" pumps="P1–P4" stats={buildStats(stats.mrs)} hasLpg={stationHasLpg("mrs")} onSelect={() => selectStation("mrs")} />
          <div className="sm:col-span-2">
            <StationCard
              station="mik"
              name="Mobil Ikotun"
              addr="Igando Road · Lagos"
              badge={isConnected("mik") ? "Live · Mobil Station" : "Setting up · Mobil Station"}
              pending={!isConnected("mik")}
              pumps="P1–P5"
              stats={buildStats(stats.mik)}
              hasLpg={stationHasLpg("mik")}
              onSelect={() => selectStation("mik")}
            />
          </div>
        </div>

        <div className="mt-8 text-center">
          <button
            type="button"
            onClick={auth.logout}
            className="inline-flex items-center gap-[7px] rounded-[9px] px-4 py-2 text-[13px] font-semibold text-white/45 transition-colors hover:text-white/80"
          >
            <i className="bi bi-box-arrow-left" /> Sign out
          </button>
        </div>
      </div>
    </div>
  )
}
