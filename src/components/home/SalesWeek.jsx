import React, { useState } from "react"
import { litres } from "../../utils/format"
import { Bars, Choice, figure, Sheet } from "./Sheet"

const PRODUCTS = [["pms", "Petrol"], ["ago", "Diesel"]]

/* One product at a time. Diesel is a sliver beside petrol, so sharing a scale
   hides it, and litres of the two should not be added. Tap a bar for its day. */
export default function SalesWeek({ status, weekly, todayIn }) {
  const [product, setProduct] = useState("pms")
  const [pick, setPick] = useState(null)
  // The server calls its newest day "Today" even before today has a record
  const days = (weekly?.days || []).map(d => (d === "Today" && !todayIn ? "Latest" : d))
  const vals = days.map((_, i) => Number(weekly[product]?.[i]) || 0)
  const max = Math.max(...vals, 1), sum = vals.reduce((a, b) => a + b, 0)
  const sold = vals.filter(v => v > 0).length
  const at = pick !== null && pick < vals.length ? pick : null
  const colour = product === "pms" ? "var(--brand-primary)" : "var(--brand-accent)"
  const choose = p => { setProduct(p); setPick(null) }
  return (
    <Sheet title="Last 7 days" aside={<Choice label="Product" options={PRODUCTS} value={product} onChange={choose} />}>
      {status === "loading" || status === "idle" ? <Bars rows={6} /> : !sum ? <p className="m-0 pb-6 text-[13px] text-ink-3">No {product === "pms" ? "petrol" : "diesel"} sales recorded in this period.</p> : (
        <>
          <div aria-live="polite">
            <div className={`text-[26px] font-extrabold tracking-[-0.03em] text-ink ${figure}`}>{litres(at === null ? sum : vals[at])}</div>
            <div className="text-[13px] text-ink-3">{at === null ? `Sold, about ${litres(Math.round(sum / sold))} a day` : days[at] === "Today" ? "Sold today" : days[at] === "Latest" ? "Sold on the latest day" : `Sold on ${days[at]}`}</div>
          </div>
          <div className="mt-5 flex h-[190px] items-end gap-2 border-b border-[#CBD4E1] sm:gap-4">
            {vals.map((v, i) => (
              <button key={i} type="button" aria-label={`${days[i]}: ${litres(v)}`} aria-pressed={at === i} onClick={() => setPick(at === i ? null : i)} className="flex h-full min-w-0 flex-1 items-end justify-center">
                <span className="block w-full max-w-[56px] rounded-t-[3px]" style={{ height: `${v ? Math.max((v / max) * 100, 2) : 0}%`, background: colour, opacity: at === null || at === i ? 1 : 0.35 }} />
              </button>
            ))}
          </div>
          <div aria-hidden className="flex gap-2 pt-2 sm:gap-4">{days.map((d, i) => <span key={i} className={`min-w-0 flex-1 truncate text-center text-[12px] ${at === i ? "font-bold text-ink" : "text-ink-3"}`}>{d}</span>)}</div>
        </>
      )}
    </Sheet>
  )
}
