import React from "react"
import { useNavigate } from "react-router-dom"
import { useBankDeposits } from "../../hooks/useBankDeposits"
import { useLubricantSummary } from "../../hooks/useLubricant"
import { activeStation } from "../../utils/station"
import { naira } from "../../utils/format"
import { Bars, figure, Sheet } from "./Sheet"
import { dayText } from "./Waiting"

export function CashAtHand() {
  const navigate = useNavigate()
  const { needsSetup, cashAtHand, lastDepositDate, loading } = useBankDeposits(activeStation())
  return (
    <Sheet bodyClassName="">
      <button type="button" onClick={() => navigate(`/bank-deposits/${activeStation()}`)} className="flex w-full items-center gap-3 px-4 py-4 text-left hover:bg-[#F9FAFC] sm:px-6">
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] text-ink-3">Cash at hand</span>
          <span className={`mt-0.5 block truncate text-[24px] font-extrabold tracking-[-0.02em] text-ink ${figure}`}>{loading ? "…" : needsSetup ? "Not set up" : naira(cashAtHand || 0)}</span>
          <span className="block text-[12.5px] text-ink-3">{needsSetup ? "Set a starting amount" : lastDepositDate ? `Last deposit ${dayText(lastDepositDate)}` : "No deposits yet"}</span>
        </span>
        <i className="bi bi-chevron-right text-[13px] text-ink-3" />
      </button>
    </Sheet>
  )
}

const METHOD = { "POS (MP Terminal)": "Moniepoint POS", "POS (ZM Terminal)": "ZM POS", "Bank Transfer": "Bank transfer", Cash: "Cash" }
const SHADE = ["var(--brand-primary)", "var(--brand-accent)", "#64748B", "#B8C2D0"]

export function Payments({ status, payments, date }) {
  const total = (payments || []).reduce((s, p) => s + p.amount, 0)
  return (
    <Sheet title="How customers paid" aside={date && dayText(date)}>
      {status === "loading" || status === "idle" ? <Bars rows={4} /> : !total ? <p className="m-0 pb-2 text-[13px] text-ink-3">Shows once yesterday&rsquo;s cash-up is sent.</p> : (
        <>
          <div aria-hidden className="flex h-4 gap-[3px] overflow-hidden rounded-[3px]">{payments.map((p, i) => <span key={p.name} style={{ width: `${(p.amount / total) * 100}%`, background: SHADE[i % 4] }} />)}</div>
          <dl className="m-0 mt-2">
            {payments.map((p, i) => (
              <div key={p.name} className="flex items-center gap-2.5 border-b border-[#EDF0F5] py-2.5 text-[13.5px]">
                <span aria-hidden className="h-3 w-3 flex-shrink-0 rounded-[2px]" style={{ background: SHADE[i % 4] }} />
                <dt className="min-w-0 flex-1 truncate text-ink-2">{METHOD[p.name] || p.name} <span className="text-ink-3">{Math.round((p.amount / total) * 100)}%</span></dt>
                <dd className={`m-0 font-bold text-ink ${figure}`}>{naira(p.amount)}</dd>
              </div>
            ))}
            <div className="flex justify-between pt-3 text-[14px] font-extrabold text-ink"><dt>Total</dt><dd className={`m-0 ${figure}`}>{naira(total)}</dd></div>
          </dl>
        </>
      )}
    </Sheet>
  )
}

export function Lubricants() {
  const { status, summary } = useLubricantSummary()
  if (status === "error" || (status !== "loading" && !summary)) return null
  const flags = summary?.flags || []
  return (
    <Sheet title="Engine oil" aside={summary && `${summary.unitsSold} sold, ${summary.stockUnits} on the shelf`}>
      {!summary ? <Bars /> : (
        <>
          <dl className="m-0 grid grid-cols-3 gap-3 border-y border-[#E3E8F0] py-3">
            {[["Sales", summary.revenue], ["Profit", summary.grossMargin], ["Stock at cost", summary.stockValue]].map(([k, v]) => (
              <div key={k} className="min-w-0"><dt className="text-[12px] text-ink-3">{k}</dt><dd className={`m-0 mt-0.5 truncate text-[14px] font-bold ${v < 0 ? "text-[#B42318]" : "text-ink"} ${figure}`}>{naira(v)}</dd></div>
            ))}
          </dl>
          {!summary.marginReliable && <p className="mb-0 mt-3 text-[12.5px] leading-snug text-[#8A5300]">Some products have no cost price, so real profit is lower than this.</p>}
          {flags.length > 0 && (
            <ul className="m-0 mt-1 max-h-[210px] list-none overflow-y-auto p-0">
              {flags.slice(0, 8).map((f, i) => <li key={`${f.product}-${f.type}-${i}`} className="border-b border-[#EDF0F5] py-2.5 last:border-0"><div className="text-[13.5px] font-semibold text-ink">{f.product}</div><div className={`text-[12.5px] ${f.type === "oversold" || f.type === "loss" ? "text-[#B42318]" : "text-ink-3"}`}>{f.note}</div></li>)}
            </ul>
          )}
        </>
      )}
    </Sheet>
  )
}
