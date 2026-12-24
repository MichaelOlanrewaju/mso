import React, { useState } from "react"
import { useNavigate } from "react-router-dom"
import { quickActionsFor } from "../dashboard/QuickActionsCard"
import { Sheet } from "./Sheet"

const FIRST = ["Summary", "Payroll", "P&L Report", "Tank and Pump Analysis", "Discharge Report", "Bank Deposits", "Debtors", "Variance"]
const rank = a => { const i = FIRST.indexOf(a.label); return i < 0 ? FIRST.length : i }

/* The same pages this person could always open, most used first. */
export default function Pages({ role, username }) {
  const navigate = useNavigate()
  const [all, setAll] = useState(false)
  const pages = quickActionsFor(role, username).sort((a, b) => rank(a) - rank(b))
  if (!pages.length) return null
  return (
    <Sheet title="Go to" bodyClassName="px-2 pb-2 sm:px-4" aside={pages.length > 8 && <button type="button" aria-expanded={all} onClick={() => setAll(v => !v)} className="min-h-[40px] text-[13px] font-bold text-brand">{all ? "Show fewer" : `Show all ${pages.length}`}</button>}>
      <div className="grid grid-cols-2 lg:grid-cols-4">
        {(all ? pages : pages.slice(0, 8)).map(p => (
          <button key={p.href} type="button" onClick={() => navigate(p.href)} className="flex min-h-[52px] min-w-0 items-center gap-2.5 rounded-[6px] px-2 text-left hover:bg-[#F3F5F9]">
            <i className={`bi ${p.icon} w-5 flex-shrink-0 text-center text-[17px] text-brand`} />
            <span className="text-[13px] font-semibold leading-tight text-ink">{p.label === "Station Assign." ? "Station assignments" : p.label}</span>
          </button>
        ))}
      </div>
    </Sheet>
  )
}
