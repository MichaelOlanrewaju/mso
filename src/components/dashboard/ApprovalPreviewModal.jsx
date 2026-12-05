import React, { useEffect, useState } from "react"
import { activeStation } from "../../utils/station"
import { naira } from "../../utils/format"
import CashupRundown from "./CashupRundown"

const SCRIPT_URL = import.meta.env.VITE_SCRIPT_URL

/**
 * Shows the day's actual money — collected, expenses, cash to bank, variance
 * — right in the approve/reject confirmation, so a CEO or GM never has to
 * approve blind or hunt down a separate page first. Tapping Approve on the
 * dashboard alert used to fire immediately with zero preview; this is the fix.
 */
export default function ApprovalPreviewModal({ date, username, onApprove, onReject, onClose }) {
  const [report, setReport] = useState(null)
  const [status, setStatus] = useState("loading")

  useEffect(() => {
    if (!SCRIPT_URL || !date) return
    const url = new URL(SCRIPT_URL)
    url.searchParams.set("action", "getDailyReport")
    url.searchParams.set("station", activeStation())
    url.searchParams.set("date", date)
    url.searchParams.set("username", username || "")
    fetch(url.toString(), { method: "GET", redirect: "follow" })
      .then(r => r.json())
      .then(d => {
        if (d.ok) { setReport(d.report); setStatus("ready") }
        else setStatus("error")
      })
      .catch(() => setStatus("error"))
  }, [date, username])

  /* Same bug found and fixed in Summary/Records: trf_zb doesn't exist under
     that name (the real field is trf_zb_amelia), and trf_fcmb_truck /
     trf_fcmb_md were entirely absent — confirmed directly on a real day
     where a ₦329,800 truck transfer produced a fabricated shortage here
     too, since this preview never picked up the earlier fix.

     trf_zb_amelia, trf_fcmb_truck, and trf_fcmb_md were then all found to
     be expenses, not collection channels — confirmed directly, one at a
     time: each is money the station spent (Amelia, truck diesel, cash
     handed to the MD), not money customers paid for fuel. Removed from
     Collected entirely, same reasoning as the backend fix. */
  const collected = report ? (report.pos_mp || 0) + (report.pos_zm || 0) + (report.cash || 0) + (report.trf_mp || 0) : 0
  const expected = report ? (report.pms_revenue || 0) + (report.ago_revenue || 0) : 0
  const variance = collected - expected
  const varianceLabel = Math.abs(variance) < 1 ? "Balanced" : variance < 0 ? "Shortage" : "Surplus"
  const varianceColor = Math.abs(variance) < 1 ? "text-green" : variance < 0 ? "text-red" : "text-cyan"

  return (
    <div className="fixed inset-0 z-[9999] flex items-end justify-center bg-black/50 sm:items-center" onClick={onClose}>
      <div className="max-h-[90vh] w-full max-w-[480px] overflow-y-auto rounded-t-[22px] bg-white sm:rounded-[22px]" onClick={e => e.stopPropagation()}>
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-surface bg-white px-5 py-4">
          <div>
            <div className="text-[15px] font-extrabold text-ink">Cash Reconciliation</div>
            <div className="text-[12px] text-ink-4">{date}</div>
          </div>
          <button type="button" onClick={onClose} className="flex h-8 w-8 items-center justify-center rounded-full text-ink-4 active:bg-surface">
            <i className="bi bi-x-lg" />
          </button>
        </div>

        <div className="px-5 py-4">
          {status === "loading" && (
            <div className="flex justify-center py-10"><span className="h-6 w-6 animate-spin-fast rounded-full border-2 border-ink-4/30 border-t-ink-4" /></div>
          )}
          {status === "error" && (
            <div className="py-8 text-center text-[13px] text-ink-4">Couldn't load this day's figures. You can still open the full summary instead.</div>
          )}
          {status === "ready" && report && (
            <CashupRundown report={report} date={date} />
          )}
        </div>

        <div className="sticky bottom-0 flex gap-2.5 border-t border-surface bg-white px-5 py-4">
          <button type="button" onClick={() => onReject(date)}
            className="flex-1 rounded-[12px] border border-red/25 bg-red-light py-3 text-[13.5px] font-bold text-red">
            Reject
          </button>
          <button type="button" onClick={() => onApprove(date)}
            className="flex-1 rounded-[12px] bg-green py-3 text-[13.5px] font-bold text-white">
            Approve
          </button>
        </div>
      </div>
    </div>
  )
}
