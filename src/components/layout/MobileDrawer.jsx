import React from "react"
import { activeStation } from "../../utils/station"
import { getStation } from "../../config/stations"
import { useNavigate } from "react-router-dom"
import { BUILD_ID } from "../../utils/buildInfo"
import { motion, AnimatePresence, EASE } from "../motion"

// NOTE: MobileDrawer is only ever rendered for owner/gm (supervisor and
// cashier have their own dedicated mobile dashboard UIs) — so nothing here
// should be a floor-operations task like Record Sales, Tank Dip, Cash Up,
// or Expenses entry. Those belong to supervisor/cashier only.
const buildLinks = () => [
  { href: `/discharge/${activeStation()}`,icon: "bi-truck",                  color: "var(--brand-accent)", text: "Discharge" },
  { href: `/shortage/${activeStation()}`, icon: "bi-exclamation-triangle",   color: "#F87171", text: "Shortage" },
  { href: `/debtors/${activeStation()}`,  icon: "bi-person-fill-exclamation",color: "#DC2626", text: "Debtors" },
  { href: `/orders/${activeStation()}`,   icon: "bi-box-arrow-in-down",      color: "var(--brand-accent)", text: "Orders" },
  { href: `/audit/${activeStation()}`,    icon: "bi-shield-check",           color: "var(--brand-accent)", text: "Data Audit" },
  { href: `/variance/${activeStation()}`, icon: "bi-graph-up-arrow",         color: "#0891B2", text: "Variance" },
  { href: `/daily-profit/${activeStation()}`, icon: "bi-cash-coin",          color: "#15803D", text: "Daily Profit" },
  { href: `/pnl/${activeStation()}`,      icon: "bi-bar-chart-line-fill",    color: "#06091A", text: "Monthly P&L" },
  { href: `/margins/${activeStation()}`,  icon: "bi-table",                  color: "#0891B2", text: "Litres and Margin" },
  { href: `/stock-pl/${activeStation()}`, icon: "bi-layers-fill",            color: "#059669", text: "Tank and Pump Analysis" },
  { href: `/summary/${activeStation()}`,  icon: "bi-printer",                color: "#06091A", text: "Summary" },
  { href: `/records/${activeStation()}`,  icon: "bi-journal-text",           color: "#06091A", text: "Records" },
  { href: `/activity/${activeStation()}`, icon: "bi-journal-check",          color: "#06091A", text: "Activity Log" },
  { href: `/payroll/${activeStation()}`,  icon: "bi-wallet2",                color: "var(--brand-primary)", text: "Payroll" },
  { href: `/add-staff/${activeStation()}`,icon: "bi-person-plus",            color: "var(--brand-primary)", text: "Add Staff" },
  { href: "/notes",                       icon: "bi-journal-text",           color: "#D99A00", text: "Notes" },
  { href: "/profile",      icon: "bi-person-circle",          color: "#64748B", text: "My Profile" },
]

export default function MobileDrawer({ open, onClose, onLogout }) {
  const station = getStation(activeStation())
  /* Per-render, so links track the active station rather than freezing to
     whatever was active at first import. */
  const LINKS = buildLinks()
  const navigate = useNavigate()

  const go = href => { onClose(); navigate(href) }

  return (
    <AnimatePresence>
      {open && (<React.Fragment key="drawer">
      <motion.div className="fixed inset-0 z-[300] bg-black/40 backdrop-blur-sm" onClick={onClose}
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} />
      <motion.div className="fixed inset-y-0 right-0 z-[301] flex w-[80vw] max-w-[320px] flex-col bg-white shadow-2xl"
        initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} transition={{ duration: 0.3, ease: EASE }}>
        <div className="flex items-center justify-between border-b border-border px-5 py-4"
          style={{ paddingTop: "max(16px,var(--sat))" }}>
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-[8px]" style={{ background: "var(--brand-primary)" }}>
              <span className="text-[10px] font-extrabold text-white">{station.short}</span>
            </div>
            <span className="text-[14px] font-extrabold text-ink">Menu</span>
          </div>
          <button type="button" onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-border text-ink-4">
            <i className="bi bi-x-lg text-[13px]" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-3">
          <div className="grid grid-cols-3 gap-2">
            {LINKS.map((l, i) => (
              <motion.button key={l.href} type="button" onClick={() => go(l.href)}
                initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.28, ease: EASE, delay: 0.12 + i * 0.03 }}
                whileTap={{ scale: 0.94 }}
                className="flex flex-col items-center gap-1.5 rounded-[12px] border border-surface bg-surface px-2 py-3 text-center active:bg-border">
                <i className={`bi ${l.icon} text-[20px]`} style={{ color: l.color }} />
                <span className="text-[10.5px] font-semibold leading-tight text-ink">{l.text}</span>
              </motion.button>
            ))}
          </div>
        </div>

        <div className="border-t border-surface px-4 pb-[max(16px,var(--sab))] pt-3">
          <button type="button" onClick={() => { onClose(); onLogout() }}
            className="flex w-full items-center justify-center gap-2 rounded-[10px] border border-red/20 bg-red-light py-3 text-[13px] font-bold text-red">
            <i className="bi bi-box-arrow-right" /> Sign Out
          </button>
          <div className="mt-2.5 text-center text-[10px] text-ink-4">Version {BUILD_ID}</div>
        </div>
      </motion.div>
      </React.Fragment>)}
    </AnimatePresence>
  )
}
