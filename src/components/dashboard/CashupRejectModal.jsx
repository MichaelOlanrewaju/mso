import React, { useState } from "react"

/* Shown when CEO/GM taps "Reject" on a pending cash reconciliation — either
   straight from the alert list or from inside CashupApprovalPreview.
   A reason is required: previously a rejection reached the cashier as a
   bare "REJECTED" status (a push notification carried a reason if one was
   typed, but nothing persisted it in the app, and nothing required typing
   one in the first place) — she had to guess what was wrong, then guess
   again on resubmission. The backend now enforces this too; this is the
   box that collects it. */
export default function CashupRejectModal({ date, onConfirm, onClose }) {
  const [reason, setReason] = useState("")
  const [busy, setBusy] = useState(false)
  const trimmed = reason.trim()

  const submit = () => {
    if (!trimmed || busy) return
    setBusy(true)
    Promise.resolve(onConfirm(trimmed)).finally(() => setBusy(false))
  }

  return (
    <div className="fixed inset-0 z-[9999] flex items-end justify-center bg-black/50 sm:items-center" onClick={onClose}>
      <div
        className="w-full max-w-[420px] rounded-t-[22px] bg-white sm:rounded-[22px]"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-surface px-5 py-4">
          <div>
            <div className="text-[15px] font-extrabold text-ink">Reject cash reconciliation</div>
            <div className="text-[11.5px] text-ink-4">{date}</div>
          </div>
          <button type="button" aria-label="Close" onClick={onClose} className="flex h-8 w-8 items-center justify-center rounded-full text-ink-4 active:bg-surface">
            <i className="bi bi-x-lg" />
          </button>
        </div>

        <div className="px-5 py-4">
          <div className="text-[12.5px] font-semibold text-ink-2">Why is this being sent back?</div>
          <div className="mt-1 text-[11.5px] text-ink-4">The cashier will see this reason, so she knows exactly what to correct.</div>
          <textarea
            autoFocus
            value={reason}
            onChange={e => setReason(e.target.value)}
            placeholder="e.g. POS total doesn't match the Moniepoint settlement proof"
            rows={3}
            className="mt-3 w-full resize-none rounded-[11px] border border-border bg-surface px-3.5 py-2.5 text-[13.5px] text-ink outline-none"
          />
        </div>

        <div className="sticky bottom-0 flex gap-2.5 border-t border-surface bg-white px-5 py-4">
          <button
            type="button" onClick={onClose}
            className="flex h-[46px] flex-1 items-center justify-center rounded-[11px] border border-border text-[13.5px] font-bold text-ink-2"
          >
            Cancel
          </button>
          <button
            type="button" onClick={submit} disabled={!trimmed || busy}
            className="flex h-[46px] flex-1 items-center justify-center gap-1.5 rounded-[11px] bg-red text-[13.5px] font-bold text-white disabled:opacity-50"
          >
            <i className="bi bi-x-circle-fill" /> {busy ? "Rejecting…" : "Reject"}
          </button>
        </div>
      </div>
    </div>
  )
}
