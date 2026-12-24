import React, { useState } from "react"
import { dayText } from "../home/Waiting"

const naira = n => "₦" + Math.round(Number(n) || 0).toLocaleString("en-NG")

/* CEO/Owner only. Lists recently reviewed cash reconciliations. An APPROVED one can be
   disapproved (e.g. approved by mistake) — it then goes back to the cashier to correct and
   resubmit. A REJECTED one can be approved again. The confirmation is inline (no browser dialogs). */
export default function ReviewedCashupsCard({ reviewed = [], onDisapprove, onApproveAgain }) {
  const [openDate, setOpenDate] = useState(null)   // row being confirmed
  const [reason, setReason] = useState("")
  const [busy, setBusy] = useState(null)

  if (!reviewed.length) return null

  const run = async (date, fn) => {
    setBusy(date)
    try { await fn() } finally { setBusy(null); setOpenDate(null); setReason("") }
  }

  return (
    <div className="overflow-hidden rounded-panel border border-border bg-white shadow-card">
      <div className="flex items-center justify-between border-b border-surface px-[18px] py-3.5">
        <div className="flex items-center gap-2">
          <div className="flex h-6 w-6 items-center justify-center rounded-full bg-surface">
            <i className="bi bi-arrow-counterclockwise text-[11px] text-ink-2" />
          </div>
          <div className="text-[16px] font-extrabold tracking-[-0.01em] text-ink">Cash-ups you reviewed</div>
        </div>
        <span className="text-[10.5px] font-bold text-ink-3">Last 14 days</span>
      </div>

      <div>
        {reviewed.map((c, idx) => {
          const approved = c.status === "APPROVED"
          const confirming = openDate === c.date
          return (
            <div key={c.date} className={"px-[18px] py-3 " + (idx ? "border-t border-surface" : "")}>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[14px] font-bold text-ink">{dayText(c.date)}</span>
                    <span
                      className="rounded-full px-2 py-px text-[10px] font-bold"
                      style={approved ? { background: "#DCFCE7", color: "#166534" } : { background: "#FEE2E2", color: "#991B1B" }}
                    >
                      {approved ? "Approved" : "Sent back"}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[13px] text-ink-3">
                    {c.submittedBy || "Cashier"}, {naira(c.toBank)} to bank from {naira(c.grandTotal)}
                  </div>
                </div>
                {!confirming && (approved ? (
                  <button type="button" onClick={() => { setOpenDate(c.date); setReason("") }}
                    className="rounded-[9px] border border-[#FCA5A5] px-3 py-1.5 text-[12px] font-bold text-[#B91C1C]">
                    Disapprove
                  </button>
                ) : (
                  <button type="button" disabled={busy === c.date} onClick={() => run(c.date, () => onApproveAgain(c.date))}
                    className="rounded-[9px] border border-[#86EFAC] px-3 py-1.5 text-[12px] font-bold text-[#166534] disabled:opacity-50">
                    {busy === c.date ? "Approving…" : "Approve again"}
                  </button>
                ))}
              </div>

              {confirming && (
                <div className="mt-3 rounded-[11px] border border-[#FCA5A5] bg-[#FEF2F2] p-3">
                  <div className="text-[12px] font-bold text-[#991B1B]">
                    Disapprove {dayText(c.date)}? It goes back to the cashier to correct and resubmit.
                  </div>
                  <input
                    value={reason}
                    onChange={e => setReason(e.target.value)}
                    placeholder="Reason (optional) — e.g. approved by mistake"
                    className="mt-2 w-full rounded-[9px] border border-border bg-white px-3 py-2 text-[13px] text-ink outline-none"
                  />
                  <div className="mt-2 flex gap-2">
                    <button type="button" disabled={busy === c.date}
                      onClick={() => run(c.date, () => onDisapprove(c.date, reason.trim()))}
                      className="flex-1 rounded-[9px] bg-[#DC2626] py-2 text-[12.5px] font-extrabold text-white disabled:opacity-50">
                      {busy === c.date ? "Working…" : "Yes, disapprove"}
                    </button>
                    <button type="button" onClick={() => { setOpenDate(null); setReason("") }}
                      className="rounded-[9px] border border-border px-4 py-2 text-[12.5px] font-bold text-ink-2">
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
