import React from "react"
import { motion } from "../motion"
import { EASE } from "../motion"
import { getStation } from "../../config/stations"
import { activeStation } from "../../utils/station"
import { useAgo } from "./ui"

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"
}

/**
 * Top of the executive dashboards. The banner takes the ACTIVE station's own
 * gradient and accent (Mobil blue, M&M wine with gold), so switching stations
 * re-themes it with no per-station code here.
 */
export default function ExecutiveHeader({
  variant = "ceo", name, roleText, updatedAt, loading, onRefresh, approvals = 0, onBell, children,
}) {
  const st = getStation(activeStation())
  const ago = useAgo(updatedAt)
  const first = String(name || "").split(/[ @.]/)[0]
  const today = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })
  const eyebrow = variant === "gm" ? "Operations centre" : "Executive command centre"

  return (
    <motion.header
      initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: EASE }}
      className="relative mb-5 overflow-hidden rounded-[22px] text-white shadow-[0_18px_40px_-18px_rgba(0,0,0,.45)]"
      style={{ background: "var(--brand-gradient)" }}
    >
      {/* the station accent is a clean edge, never blended into the primary */}
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-[4px]" style={{ background: "var(--brand-accent)" }} />
      <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[.07]" style={{ backgroundImage: "linear-gradient(rgba(255,255,255,.7) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.7) 1px,transparent 1px)", backgroundSize: "36px 36px" }} />

      <div className="relative flex flex-col gap-4 px-5 py-5 md:flex-row md:items-center md:justify-between md:px-7 md:py-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-white/14 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.12em] text-white/90 ring-1 ring-white/20">{eyebrow}</span>
            <span className="flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10.5px] font-bold text-white ring-1 ring-white/20" style={{ background: "rgba(255,255,255,.10)" }}>
              <span className="h-2 w-2 rounded-full" style={{ background: "var(--brand-accent)" }} />
              {st.name}
            </span>
          </div>
          <h1 className="m-0 mt-3 text-[24px] font-extrabold leading-tight tracking-[-0.025em] md:text-[30px]">
            {greeting()}{first ? `, ${first}` : ""}
          </h1>
          <div className="mt-1 text-[12.5px] font-medium text-white/70">{today}{roleText ? ` · ${roleText}` : ""}</div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 rounded-xl bg-white/10 px-3 py-2 text-[11.5px] font-semibold text-white/85 ring-1 ring-white/15">
            <span className={`h-2 w-2 rounded-full ${loading ? "animate-pulse bg-[#FBBF24]" : "bg-[#4ADE80]"}`} />
            {loading ? "Refreshing…" : updatedAt ? `Updated ${ago}` : "Live"}
          </div>
          <button type="button" onClick={onRefresh} aria-label="Refresh dashboard"
            className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/12 text-[16px] text-white ring-1 ring-white/20 transition hover:bg-white/20 active:scale-95">
            <i className={`bi bi-arrow-clockwise ${loading ? "animate-spin" : ""}`} />
          </button>
          <button type="button" onClick={onBell} aria-label={approvals ? `${approvals} items waiting for approval` : "No approvals waiting"}
            className="relative flex h-11 w-11 items-center justify-center rounded-xl bg-white/12 text-[16px] text-white ring-1 ring-white/20 transition hover:bg-white/20 active:scale-95">
            <i className="bi bi-bell" />
            {approvals > 0 && (
              <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 18 }}
                className="absolute -right-1 -top-1 flex h-[19px] min-w-[19px] items-center justify-center rounded-full bg-[#EF4444] px-1 text-[10px] font-extrabold text-white ring-2 ring-white/30">
                {approvals}
              </motion.span>
            )}
          </button>
          {children}
        </div>
      </div>
    </motion.header>
  )
}
