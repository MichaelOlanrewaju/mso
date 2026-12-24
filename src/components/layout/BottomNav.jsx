import React from "react"
import { activeStation } from "../../utils/station"
import { NavLink } from "react-router-dom"
import { motion } from "../motion"

const BASE =
  "flex flex-1 flex-col items-center gap-[3px] rounded-[10px] border border-transparent px-2.5 py-[5px] text-[9.5px] font-semibold transition-all duration-150 active:scale-90 [&_i]:text-xl [&_i]:leading-none"

function itemClass({ isActive }) {
  return `${BASE} ${isActive ? "border-white/20 bg-white/15 text-white" : "text-white/70"}`
}

// NOTE: BottomNav is only ever rendered for owner/gm (supervisor and
// cashier have their own dedicated bottom nav built into their dashboard
// pages) — so nothing here should be a floor-operations task like Record
// Sales, Tank Dip, or Expenses entry. Those belong to supervisor/cashier only.
export default function BottomNav({ homePath }) {
  /* Default to the ACTIVE station, not a hardcoded /mso — otherwise an M&M user
     tapping Home lands on MSO's dashboard. */
  const home = homePath || `/dashboard/${activeStation()}`
  return (
    <motion.nav
      initial={{ y: 70, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.4, ease: [0.2, 0.7, 0.2, 1], delay: 0.15 }}
      className="fixed bottom-0 left-0 right-0 z-[500] flex px-1 py-1.5 shadow-[0_-4px_20px_rgba(19,6,86,.35)] lg:hidden"
      style={{ paddingBottom: "calc(6px + var(--sab))", background: "var(--brand-gradient)" }}
    >
      <div className="flex w-full justify-around">
        <NavLink to={home} end className={itemClass}>
          <i className="bi bi-grid-1x2-fill" />
          <span>Home</span>
        </NavLink>
        <NavLink to={`/discharge/${activeStation()}`} className={itemClass}>
          <i className="bi bi-truck" />
          <span>Discharge</span>
        </NavLink>
        <NavLink to={`/summary/${activeStation()}`} className={itemClass}>
          <i className="bi bi-printer" />
          <span>Summary</span>
        </NavLink>
        <NavLink to={`/payroll/${activeStation()}`} className={itemClass}>
          <i className="bi bi-wallet2" />
          <span>Payroll</span>
        </NavLink>
        {/* Notes replaced Chat here — confirmed directly. Staff Chat is still
            reachable on desktop. Notes is not station-specific, so no station
            in the path. */}
        <NavLink to="/notes" className={itemClass}>
          <i className="bi bi-journal-text" />
          <span>Notes</span>
        </NavLink>
      </div>
    </motion.nav>
  )
}
