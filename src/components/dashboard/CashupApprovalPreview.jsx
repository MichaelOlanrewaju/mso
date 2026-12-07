import React from "react"
import { useRecordsData } from "../../hooks/useRecordsData"
import { naira } from "../../utils/format"
import { activeStation } from "../../utils/station"
import { getStation } from "../../config/stations"
import CashupRundown from "./CashupRundown"

/**
 * Shown when someone taps "Approve" on a pending cash reconciliation.
 *
 * Previously, Approve fired immediately — the report was only visible via a
 * separate "View" button, and nothing required looking at it first. So it was
 * genuinely possible to approve money without ever having seen the numbers.
 * This makes the report the thing you're looking at in the same moment you
 * decide, rather than trusting that whoever's approving already checked
 * separately.
 */
export default function CashupApprovalPreview({ date, onApprove, onReject, onClose }) {
  const { status, report } = useRecordsData(null, date)
  const loading = status === "loading"

  const expected = (report?.pms_revenue || 0) + (report?.ago_revenue || 0)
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
  const collected = (report?.pos_mp || 0) + (report?.pos_zm || 0) + (report?.cash || 0)
    + (report?.trf_mp || 0)
  const variance = collected - expected
  const varianceLabel = Math.abs(variance) < 1 ? "Balanced" : variance < 0 ? "Shortage" : "Surplus"
  const varianceColor = Math.abs(variance) < 1 ? "text-green" : variance < 0 ? "text-red" : "text-cyan"

  return (
    <div className="fixed inset-0 z-[9999] flex items-end justify-center bg-black/50 sm:items-center" onClick={onClose}>
      <div
        className="max-h-[90vh] w-full max-w-[480px] overflow-y-auto rounded-t-[22px] bg-white sm:rounded-[22px]"
        onClick={e => e.stopPropagation()}
      >
        <div className="sticky top-0 flex items-center justify-between border-b border-surface bg-white px-5 py-4">
          <div>
            <div className="text-[15px] font-extrabold text-ink">Review before approving</div>
            <div className="text-[11.5px] text-ink-4">{date} · {getStation(activeStation()).short}</div>
          </div>
          <button type="button" aria-label="Close" onClick={onClose} className="flex h-8 w-8 items-center justify-center rounded-full text-ink-4 active:bg-surface">
            <i className="bi bi-x-lg" />
          </button>
        </div>

        <div className="px-5 py-4">
          {loading ? (
            <div className="flex justify-center py-10">
              <span className="h-6 w-6 animate-spin-fast rounded-full border-2 border-ink-4/30 border-t-ink-4" />
            </div>
          ) : (
            <CashupRundown report={report} date={date} />
          )}
        </div>

        <div className="sticky bottom-0 flex gap-2.5 border-t border-surface bg-white px-5 py-4">
          <button
            type="button" onClick={onReject}
            className="flex h-[46px] flex-1 items-center justify-center rounded-[11px] border border-red/25 bg-red-light text-[13.5px] font-bold text-red"
          >
            Reject
          </button>
          <button
            type="button" onClick={onApprove}
            className="flex h-[46px] flex-1 items-center justify-center gap-1.5 rounded-[11px] bg-green text-[13.5px] font-bold text-white"
          >
            <i className="bi bi-check2-all" /> Approve
          </button>
        </div>
      </div>
    </div>
  )
}
