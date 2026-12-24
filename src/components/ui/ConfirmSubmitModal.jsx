import React from "react"
import { ModalLayer } from "../motion"

// Shared review-before-save popup. Shows exactly what's about to be
// submitted plus any sanity-check warnings, and requires an explicit
// tap to actually save — a deliberate speed bump against fat-finger
// entry (a misplaced decimal, a forgotten field, a value that's way
// out of the normal range), which has caused real problems this
// project before.
export default function ConfirmSubmitModal({ open, title, subtitle, rows, warnings, onConfirm, onCancel, confirming, confirmLabel, busyLabel, danger }) {
  return (
    <ModalLayer
      open={open}
      onClose={onCancel}
      className="flex items-end justify-center sm:items-center sm:p-4"
      panelClassName="max-h-[85vh] w-full max-w-[440px] overflow-y-auto rounded-t-[22px] bg-white p-5 pb-[max(20px,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-[20px]"
    >
      <>
        <div className="mb-0.5 flex items-center gap-2">
          <i className="bi bi-clipboard2-check text-[17px] text-brand" />
          <div className="text-[15px] font-extrabold text-ink">{title}</div>
        </div>
        {subtitle && <div className="mb-3.5 mt-1 text-[12px] text-ink-4">{subtitle}</div>}

        <div className="mb-3.5 divide-y divide-surface overflow-hidden rounded-[12px] border border-border">
          {rows.map((r, i) => (
            <div key={i} className="flex items-center justify-between gap-3 bg-white px-3.5 py-2.5">
              <span className="text-[12.5px] text-ink-3">{r.label}</span>
              <span className={`mono text-right text-[13px] font-bold ${r.warn ? "text-red" : "text-ink"}`}>{r.value}</span>
            </div>
          ))}
        </div>

        {warnings && warnings.length > 0 && (
          <div className="mb-3.5 space-y-1.5">
            {warnings.map((w, i) => (
              <div key={i} className="flex items-start gap-2 rounded-[10px] border border-red/25 bg-red-light px-3 py-2 text-[12px] font-medium text-red">
                <i className="bi bi-exclamation-triangle-fill mt-0.5 flex-shrink-0" />
                <span>{w}</span>
              </div>
            ))}
          </div>
        )}

        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={confirming}
            className="flex-1 rounded-[12px] border border-border bg-surface py-3 text-[13.5px] font-bold text-ink-2 disabled:opacity-60"
          >
            Go Back
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={confirming}
            className={`flex flex-1 items-center justify-center gap-2 rounded-[12px] ${danger ? "bg-[#B42318]" : confirmLabel ? "bg-brand" : "bg-navy"} py-3 text-[13.5px] font-bold text-white shadow-lift disabled:opacity-60`}
          >
            {confirming ? <span className="h-4 w-4 animate-spin-fast rounded-full border-2 border-white/30 border-t-white" /> : <i className="bi bi-check2" />}
            {confirming ? busyLabel || "Saving…" : confirmLabel || "Confirm & Save"}
          </button>
        </div>
      </>
    </ModalLayer>
  )
}
