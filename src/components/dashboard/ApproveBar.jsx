import React, { useState } from "react"

/* Reject / Approve at the foot of a cash-up review. A day with a missing or wrong dip or
   pump reading can't be approved. The CEO alone can approve it as it is, with a reason,
   for a day that can no longer be corrected. The server enforces the same rule. */
export default function ApproveBar({ loading, blocked, canOverride, onApprove, onReject }) {
  const [asking, setAsking] = useState(false)
  const [reason, setReason] = useState("")
  const [busy, setBusy] = useState(false)
  const approve = why => { setBusy(true); Promise.resolve(onApprove(why)).finally(() => setBusy(false)) }
  const btn = "flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded-[11px] px-3 text-[13.5px] font-bold disabled:opacity-50"

  if (asking) return (
    <div>
      <label className="block text-[13px] font-bold text-ink" htmlFor="approve-reason">Why approve it with these errors?</label>
      <input id="approve-reason" value={reason} onChange={e => setReason(e.target.value)} placeholder="Example: tank confirmed from the paper dip"
        className="mt-1.5 w-full rounded-[10px] border border-border bg-surface px-3 py-2.5 text-[14px] text-ink outline-none" />
      <div className="mt-2.5 flex gap-2.5">
        <button type="button" onClick={() => setAsking(false)} className={`${btn} border border-border text-ink-2`}>Go back</button>
        <button type="button" disabled={busy || reason.trim().length < 3} onClick={() => approve(reason.trim())} className={`${btn} bg-red text-white`}>{busy ? "Approving…" : "Approve anyway"}</button>
      </div>
    </div>
  )
  return (
    <div>
      <div className="flex gap-2.5">
        <button type="button" onClick={onReject} className={`${btn} border border-red/25 bg-red-light text-red`}>Reject</button>
        <button type="button" disabled={loading || busy || blocked} onClick={() => approve("")} className={`${btn} bg-green text-white`}>
          {blocked ? "Can't approve yet" : busy ? "Approving…" : <><i className="bi bi-check2-all" /> Approve</>}
        </button>
      </div>
      {blocked && canOverride && <button type="button" onClick={() => setAsking(true)} className="mt-1 min-h-[44px] w-full text-[12.5px] font-bold text-ink-3 underline">Approve with a reason instead</button>}
    </div>
  )
}
