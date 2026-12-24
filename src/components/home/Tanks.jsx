import React, { useState } from "react"
import { litres, litresValue } from "../../utils/format"
import { Bars, figure, Sheet } from "./Sheet"

const PRODUCT = { PMS: "Petrol", AGO: "Diesel", LPG: "Gas" }
const LOW = 20

/* A buried tank seen from the side, filled to its last dip. */
function Tank({ t }) {
  const raw = t.cap > 0 ? (t.vol / t.cap) * 100 : 0
  const pct = Math.round(raw), low = t.vol > 0 && pct <= LOW, over = raw > 105
  const unit = v => (t.product === "LPG" ? `${litresValue(Math.round(v))}KG` : litres(Math.round(v * 100) / 100))
  const colour = low || over ? "#C0271B" : t.product === "AGO" ? "var(--brand-accent)" : t.product === "LPG" ? "#64748B" : "var(--brand-primary)"
  return (
    <li className="min-w-0">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h3 className="m-0 text-[14px] font-bold text-ink">{t.id.replace(/^TK\s*/, "Tank ")} <span className="font-medium text-ink-3">{PRODUCT[t.product] || t.product}</span></h3>
        <span className={`text-[13px] font-bold ${low || over ? "text-[#B42318]" : "text-ink-2"} ${figure}`}>{t.vol > 0 ? `${pct}%` : ""}</span>
      </div>
      <div role="img" aria-label={t.vol > 0 ? `${pct}% full` : "No dip yet"} className="relative h-[84px] overflow-hidden rounded-[42px/42px] border-2 border-[#CBD4E1] bg-[#F3F5F9]">
        <div className="absolute inset-x-0 bottom-0" style={{ height: `${Math.min(100, Math.max(raw, t.vol > 0 ? 3 : 0))}%`, background: colour }} />
        {[25, 50, 75].map(m => <span key={m} aria-hidden className="absolute left-1/2 h-px w-5 -translate-x-1/2 bg-[#94A3B8]/70" style={{ bottom: `${m}%` }} />)}
      </div>
      <div className={`mt-2 truncate text-[17px] font-extrabold tracking-[-0.01em] text-ink ${figure}`}>{t.vol > 0 ? unit(t.vol) : "No dip yet"}</div>
      <div className="text-[12px] leading-snug text-ink-3">{over ? "More than the tank holds. Check the dip." : t.vol > 0 ? `Room for ${unit(Math.max(0, t.cap - t.vol))}` : `Holds ${unit(t.cap)}`}</div>
    </li>
  )
}

export default function Tanks({ status, data }) {
  const [open, setOpen] = useState(false)
  const loading = status === "loading" || status === "idle"
  const tanks = (data?.tankLevels || []).filter(t => t.vol > 0 || t.product !== "LPG")
  const low = tanks.filter(t => t.vol > 0 && t.cap > 0 && Math.round((t.vol / t.cap) * 100) <= LOW)
  const pumps = Object.entries(data?.pumpMetres || {}).sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
  const when = data?.tankLevelsAsOfYesterday ? "Yesterday’s closing dip" : data?.todayStatus?.closingDip ? "Today’s closing dip" : "This morning’s opening dip"
  return (
    <Sheet title="Tanks" aside={!loading && tanks.length > 0 && when}>
      {loading ? <Bars rows={4} /> : !tanks.length ? <p className="m-0 pb-2 text-[13px] text-ink-3">Tank levels show here after the first dip.</p> : (
        <>
          {low.length > 0 && <p className="mb-4 mt-0 text-[13.5px] font-bold text-[#B42318]"><i className="bi bi-exclamation-triangle-fill mr-1.5" />{low.map(t => t.id.replace(/^TK\s*/, "Tank ")).join(" and ")} {low.length > 1 ? "are" : "is"} low. Arrange a discharge.</p>}
          <ul className={`m-0 grid list-none grid-cols-2 gap-x-4 gap-y-6 p-0 ${tanks.length > 4 ? "lg:grid-cols-5" : tanks.length === 3 ? "lg:grid-cols-3" : "lg:grid-cols-4"}`}>{tanks.map(t => <Tank key={t.id} t={t} />)}</ul>
          {pumps.length > 0 && (
            <div className="mt-5 border-t border-[#E3E8F0]">
              <button type="button" aria-expanded={open} onClick={() => setOpen(o => !o)} className="flex min-h-[48px] w-full items-center justify-between text-left text-[13.5px] font-bold text-ink">
                <span>Opening pump meters{data?.submittedBy && <span className="font-medium text-ink-3">, sent by {data.submittedBy}</span>}</span>
                <i className={`bi bi-chevron-down text-[12px] text-ink-3 ${open ? "rotate-180" : ""}`} />
              </button>
              {open && (
                <dl className="m-0 grid grid-cols-2 gap-x-6 sm:grid-cols-4">
                  {pumps.map(([id, p]) => (
                    <div key={id} className="border-t border-[#EDF0F5] py-2.5">
                      <dt className="text-[12px] text-ink-3">{id.replace("_AGO", " diesel")}{p.tank && `, ${p.tank}`}</dt>
                      <dd className={`m-0 text-[14px] font-bold text-ink ${figure}`}>{p.open > 0 ? litresValue(p.open) : "Not read"}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
          )}
        </>
      )}
    </Sheet>
  )
}
