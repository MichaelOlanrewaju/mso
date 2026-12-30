import React, { useState } from "react"
import { naira, litres, litresValue } from "../../utils/format"

const PRICE = "Price Per Litre (₦)"
const LITRES = "Actual Received"

/* Change a price that was already entered for one supplier's delivery. All its
   tanks are ticked to start with; untick one that was bought at another price.
   onSave returns an error message, or "" when it worked. */
export default function ChangePriceModal({ title, rows, unit, onSave, onClose }) {
  const [picked, setPicked] = useState(() => rows.map(r => r.rowIndex))
  const [price, setPrice] = useState("")
  const [reason, setReason] = useState("")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")

  const chosen = rows.filter(r => picked.includes(r.rowIndex))
  const newPrice = Number(price) || 0
  const oldTotal = chosen.reduce((t, r) => t + Number(r[PRICE]) * Number(r[LITRES]), 0)
  const newTotal = chosen.reduce((t, r) => t + newPrice * Number(r[LITRES]), 0)
  const diff = newTotal - oldTotal
  const same = chosen.length > 0 && chosen.every(r => Number(r[PRICE]) === newPrice)
  const big = chosen.some(r => newPrice > 0 && Math.abs(newPrice / Number(r[PRICE]) - 1) > 0.25)
  const qty = v => (unit === "KG" ? `${litresValue(v)}KG` : litres(v))
  const ready = chosen.length > 0 && newPrice > 0 && !same && reason.trim().length >= 3 && !saving

  const save = async () => {
    setSaving(true)
    setError("")
    const message = await onSave(chosen, newPrice, reason.trim())
    if (message) { setError(message); setSaving(false) }
  }

  const input = "w-full rounded-[10px] border-[1.5px] border-border bg-surface px-3.5 py-2.5 text-ink outline-none focus:border-brand-accent focus:bg-white"

  return (
    <div className="fixed inset-0 z-[300] flex items-end justify-center bg-black/40 sm:items-center" onClick={() => !saving && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="Change price" onClick={e => e.stopPropagation()}
        className="max-h-[88vh] w-full max-w-[440px] overflow-y-auto rounded-t-[20px] bg-white p-5 sm:rounded-[20px]"
        style={{ paddingBottom: "max(var(--sab, 0px), 20px)" }}>
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <div className="text-[16px] font-extrabold text-ink">Change price</div>
            <div className="mt-0.5 text-[12.5px] text-ink-3">{title}</div>
          </div>
          <button type="button" onClick={onClose} disabled={saving} aria-label="Close" className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full border border-border text-ink-3">
            <i className="bi bi-x-lg text-[13px]" />
          </button>
        </div>

        <div className="mb-3 space-y-2">
          {rows.map(r => (
            <label key={r.rowIndex} className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-[10px] border border-border px-3 py-2">
              <input type="checkbox" className="h-5 w-5 flex-shrink-0" checked={picked.includes(r.rowIndex)}
                onChange={() => setPicked(p => p.includes(r.rowIndex) ? p.filter(x => x !== r.rowIndex) : [...p, r.rowIndex])} />
              <span className="flex-1 text-[13px] font-bold text-ink">{r.Product} <span className="font-medium text-ink-3">{qty(r[LITRES])}</span></span>
              <span className="mono text-[13px] font-bold text-ink-2">{naira(r[PRICE])}</span>
            </label>
          ))}
        </div>

        <label className="mb-3 block">
          <span className="mb-1 block text-[12px] font-semibold text-ink-3">New price per {unit === "KG" ? "KG" : "litre"} (₦)</span>
          <input type="number" inputMode="decimal" min="0" step="0.01" value={price} onChange={e => setPrice(e.target.value)} placeholder="0"
            className={`${input} text-right font-mono text-[18px] font-extrabold`} />
        </label>

        <label className="mb-3 block">
          <span className="mb-1 block text-[12px] font-semibold text-ink-3">Reason</span>
          <input type="text" value={reason} maxLength={200} onChange={e => setReason(e.target.value)} placeholder="Example: wrong price typed, invoice says 1,092"
            className={`${input} text-[14px] font-medium`} />
        </label>

        {newPrice > 0 && chosen.length > 0 && !same && (
          <div className="mb-3 rounded-[10px] bg-surface px-3.5 py-3 text-[13px] text-ink-2">
            <div className="flex justify-between"><span>Old total</span><span className="mono font-bold">{naira(oldTotal)}</span></div>
            <div className="mt-1 flex justify-between"><span>New total</span><span className="mono font-extrabold text-ink">{naira(newTotal)}</span></div>
            <div className="mt-1 flex justify-between"><span>Cost goes {diff < 0 ? "down" : "up"} by</span><span className="mono font-bold">{naira(Math.abs(diff))}</span></div>
          </div>
        )}
        {big && <div className="mb-3 rounded-[10px] bg-amber-light px-3.5 py-2.5 text-[12.5px] font-semibold text-amber">This is more than 25% away from the old price. Please check it.</div>}
        {same && <div className="mb-3 text-[12.5px] font-semibold text-ink-3">That is already the price.</div>}
        {error && <div role="alert" className="mb-3 rounded-[10px] bg-red-light px-3.5 py-2.5 text-[12.5px] font-semibold text-red">{error}</div>}

        <div className="flex gap-2">
          <button type="button" onClick={onClose} disabled={saving} className="min-h-[46px] flex-1 rounded-[10px] border border-border text-[13.5px] font-semibold text-ink-3">Cancel</button>
          <button type="button" onClick={save} disabled={!ready} className="min-h-[46px] flex-1 rounded-[10px] bg-green text-[13.5px] font-bold text-white disabled:opacity-50">{saving ? "Saving…" : "Change price"}</button>
        </div>
      </div>
    </div>
  )
}
