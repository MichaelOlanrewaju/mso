import React from "react"
import { motion, StateSwap, CountUp } from "../motion"
import { naira } from "../../utils/format"
import { Panel, Pill } from "./ui"

/**
 * The approvals at a glance: one count, then each kind of item that is waiting.
 * Cash-ups can be reviewed straight from here (it opens the same full-breakdown
 * preview, where Approve / Reject live). Everything else is acted on in the
 * detailed panel below, which is unchanged — this card never approves anything
 * itself.
 */
export function approvalCount({ pendingCashups = [], editRequests = [], shortages = [], pendingPayroll = [] }) {
  return pendingCashups.length + editRequests.length + shortages.length + pendingPayroll.length
}

function Row({ icon, label, count, hint, onClick, tone = "brand" }) {
  return (
    <button type="button" onClick={onClick}
      className="flex min-h-[52px] w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-[#F6F8FB] active:scale-[.99]">
      <span className={`flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-[11px] text-[15px] ${count ? "bg-[#FFF3DC] text-[#8A5300]" : "bg-[#EEF2F7] text-ink-3"}`}><i className={`bi ${icon}`} /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-bold text-ink">{label}</span>
        <span className="block truncate text-[11px] text-ink-3">{hint}</span>
      </span>
      <Pill tone={count ? "warn" : "muted"}>{count}</Pill>
    </button>
  )
}

export default function ApprovalQueue({ pendingCashups = [], editRequests = [], shortages = [], pendingPayroll = [], payrollReadOnly, onReviewCashup, onOpenDetails }) {
  const total = approvalCount({ pendingCashups, editRequests, shortages, pendingPayroll })
  const cashups = pendingCashups.slice(0, 3)
  return (
    <Panel id="approvals-queue" className="h-full overflow-hidden">
      <div className="flex items-center justify-between gap-3 px-5 py-4" style={{ background: total ? "linear-gradient(135deg,#FFF7E6,#FFFFFF)" : "linear-gradient(135deg,#ECFAF1,#FFFFFF)" }}>
        <div>
          <div className="text-[14.5px] font-extrabold text-ink">Approvals</div>
          <div className="mt-0.5 text-[11.5px] text-ink-3">{total ? "Waiting for your decision" : "Nothing is waiting"}</div>
        </div>
        <StateSwap stateKey={total ? "n" : "ok"}>
          {total ? (
            <span className="flex h-12 min-w-[48px] items-center justify-center rounded-2xl bg-[#F59E0B] px-3 text-[22px] font-extrabold text-white shadow-[0_8px_18px_-8px_rgba(245,158,11,.8)]"><CountUp value={String(total)} /></span>
          ) : (
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#22C55E] text-[22px] text-white"><i className="bi bi-check-lg" /></span>
          )}
        </StateSwap>
      </div>

      <div className="p-2">
        {cashups.map((c, i) => (
          <motion.div key={c.date} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.06 }}
            className="flex items-center gap-3 rounded-xl px-3 py-2.5">
            <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-[11px] bg-brand-light text-[15px] text-brand"><i className="bi bi-cash-stack" /></span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-bold text-ink">Cash-up · {c.date}</span>
              <span className="block truncate text-[11px] text-ink-3">{c.submittedBy || "Cashier"} · to bank <span className="mono font-bold">{naira(c.toBank)}</span></span>
            </span>
            <button type="button" onClick={() => onReviewCashup && onReviewCashup(c.date)}
              className="min-h-[40px] rounded-[10px] px-3.5 text-[12px] font-bold text-white transition hover:brightness-110 active:scale-95" style={{ background: "var(--brand-gradient-btn)" }}>
              Review
            </button>
          </motion.div>
        ))}
        {pendingCashups.length > 3 && (
          <button type="button" onClick={onOpenDetails} className="w-full px-3 py-2 text-left text-[11.5px] font-bold text-brand">+ {pendingCashups.length - 3} more cash-ups</button>
        )}
        <Row icon="bi-pencil-square" label="Edit requests" count={editRequests.length} hint="Supervisors asking to change a record" onClick={onOpenDetails} />
        <Row icon="bi-exclamation-diamond" label="Shortages" count={shortages.length} hint="Awaiting review" onClick={onOpenDetails} />
        <Row icon="bi-people" label="Payroll" count={pendingPayroll.length} hint={payrollReadOnly ? "Owner approves payroll" : "Month waiting for approval"} onClick={onOpenDetails} />
      </div>
    </Panel>
  )
}
