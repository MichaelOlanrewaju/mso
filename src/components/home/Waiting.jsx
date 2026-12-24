import React, { useState } from "react"
import { useNavigate } from "react-router-dom"
import { activeStation } from "../../utils/station"
import { naira } from "../../utils/format"
import { monthLabel } from "../../utils/payMonth"
import { mainButton, quietButton, Sheet } from "./Sheet"

export const dayText = iso => {
  const d = new Date(`${iso}T12:00:00`)
  return isNaN(d) ? String(iso || "") : d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })
}

function recordName(type = "") {
  const pump = type.match(/^pump_(?:(open|close)_)?(.+)$/)
  if (pump) return `pump ${pump[2]}${pump[1] ? ` ${pump[1] === "open" ? "opening" : "closing"} meter` : ""}`
  return { dip_opening: "the opening dip", dip_closing: "the closing dip", expense: "an expense", bank_deposit: "a bank deposit", discharge: "a discharge", cashup: "the cash-up" }[type] || "a record"
}

/* Everything that needs this person, once each. Cash-ups open the full figures
   first; nothing involving money is approved from the list itself. */
export default function Waiting({ gm, cashups, edits, shortages, payrolls, phones, onReviewCashup, onRejectCashup, onEdit, onShortage, onSeen }) {
  const navigate = useNavigate()
  const [all, setAll] = useState(false)
  const [busy, setBusy] = useState(null)
  const run = (key, fn) => async () => { setBusy(key); try { await fn() } finally { setBusy(null) } }
  const report = date => ({ text: "Day report", go: () => navigate(`/summary/${activeStation()}?date=${date}`) })

  const items = [
    ...(gm ? [] : payrolls.map(p => ({
      key: `pay-${p.month}`, title: `${monthLabel(p.month)} payroll`, amount: naira(Math.round(p.totalNet)),
      text: `${p.staffCount} staff, prepared by ${p.preparedBy || "the GM"}`,
      actions: [{ text: "Open payroll", main: true, go: () => navigate(`/payroll/${activeStation()}?month=${p.month}`) }],
    }))),
    ...cashups.map(c => ({
      key: `cash-${c.date}`, title: `Cash-up for ${dayText(c.date)}`, amount: naira(Math.round(c.toBank)),
      text: `${c.submittedBy || "Cashier"} is sending this to the bank, from ${naira(Math.round(c.grandTotal))} sales.${c.remarks ? ` “${c.remarks}”` : ""}`,
      actions: [{ text: "Review", main: true, go: () => onReviewCashup(c.date) }, { text: "Reject", bad: true, go: () => onRejectCashup(c.date) }, report(c.date)],
    })),
    ...shortages.map(s => ({
      key: `short-${s.rowIndex}`, title: `Shortage on ${dayText(s.date)}`, amount: naira(Math.round(s.amount)),
      text: [s.category, `reported by ${s.reportedBy || "staff"}`].filter(Boolean).join(", ") + (s.description ? `. ${s.description}` : ""),
      actions: [{ text: "Mark reviewed", main: true, go: () => onShortage(s.rowIndex, "reviewed") }],
    })),
    ...edits.map(r => ({
      key: `edit-${r.rowIndex}`, title: r.type === "shortage" ? `Delete a shortage from ${dayText(r.date)}` : `Change ${recordName(r.type)} for ${dayText(r.date)}`,
      text: `${r.name || r.requestedBy}: ${r.message || "No reason given."}`,
      actions: [{ text: "Approve", main: true, go: () => onEdit(r.rowIndex, "approve") }, { text: "Reject", bad: true, go: () => onEdit(r.rowIndex, "reject") }, report(r.date)],
    })),
    ...phones.map(p => ({
      key: `phone-${p.phoneId}-${p.user}`, title: "Two staff on one phone",
      text: `${p.name} logged in on ${p.when} on a phone already used by ${p.sharedWith}${p.device ? ` (${p.device})` : ""}.`,
      actions: [{ text: "OK, seen", go: () => onSeen(p) }],
    })),
  ]
  const shown = all ? items : items.slice(0, 4)

  return (
    <Sheet lead id="waiting" title="Waiting for you" className="scroll-mt-4" bodyClassName="" aside={items.length > 0 && <b className="text-[#B42318]">{items.length} to look at</b>}>
      {!items.length && (
        <div className="px-4 pb-7 pt-3 sm:px-6">
          <div className="text-[15px] font-bold text-ink">You&rsquo;re up to date</div>
          <p className="mb-0 mt-1 max-w-[44ch] text-[13px] leading-snug text-ink-3">Cash-ups, shortages and requests to change a record come here{gm ? "" : ", with payroll"}.</p>
        </div>
      )}
      {gm && payrolls.map(p => <p key={p.month} className="m-0 border-t border-[#E3E8F0] px-4 py-3 text-[13px] text-ink-2 sm:px-6">{monthLabel(p.month)} payroll is with the CEO.</p>)}
      <ul className="m-0 list-none p-0">
        {shown.map(it => (
          <li key={it.key} className="border-t border-[#E3E8F0] px-4 py-3.5 sm:px-6">
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="m-0 min-w-0 text-[14px] font-bold leading-snug text-ink">{it.title}</h3>
              {it.amount && <span className="text-[14px] font-extrabold text-ink [font-variant-numeric:tabular-nums]">{it.amount}</span>}
            </div>
            <p className="mb-0 mt-0.5 break-words text-[13px] leading-snug text-ink-3">{it.text}</p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {it.actions.map(a => (
                <button key={a.text} type="button" disabled={busy === it.key} onClick={run(it.key, a.go)}
                  className={a.main ? mainButton : `${quietButton} disabled:opacity-50 ${a.bad ? "!text-[#B42318]" : ""}`}>{a.text}</button>
              ))}
            </div>
          </li>
        ))}
      </ul>
      {items.length > 4 && <button type="button" onClick={() => setAll(v => !v)} className="min-h-[48px] w-full border-t border-[#E3E8F0] text-[13px] font-bold text-brand">{all ? "Show fewer" : `Show all ${items.length}`}</button>}
    </Sheet>
  )
}
