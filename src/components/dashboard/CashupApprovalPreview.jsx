import React from "react"
import { useRecordsData } from "../../hooks/useRecordsData"
import { activeStation } from "../../utils/station"
import { getStation } from "../../config/stations"
import CashupRundown, { dayProblems } from "./CashupRundown"
import ApproveBar from "./ApproveBar"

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
export default function CashupApprovalPreview({ date, canOverride, onApprove, onReject, onClose }) {
  const { status, report } = useRecordsData(null, date)
  const loading = status === "loading"
  const problems = dayProblems(report)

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

        <div className="sticky bottom-0 border-t border-surface bg-white px-5 py-4">
          <ApproveBar loading={loading || !report} blocked={problems.length > 0} canOverride={canOverride} onApprove={onApprove} onReject={onReject} />
        </div>
      </div>
    </div>
  )
}
