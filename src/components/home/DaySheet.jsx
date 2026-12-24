import React from "react"
import { litres, litresValue, naira } from "../../utils/format"
import { Bars, figure, Sheet } from "./Sheet"

const inTanks = (levels, product) => (levels || []).filter(t => t.product === product).reduce((s, t) => s + (t.vol || 0), 0)
const kg = v => `${litresValue(v, { maximumFractionDigits: 0 })}KG`

/* Three jobs make a trading day, always in this order. */
function DayStep({ label, done, next }) {
  return (
    <li className="min-w-0 flex-1">
      <div className={`flex min-h-[28px] items-end gap-1.5 border-b pb-1 text-[13px] ${done ? "border-brand font-bold text-ink" : "border-dashed border-[#B8C2D0] text-ink-3"}`}>
        {done && <i className="bi bi-check-circle-fill text-[13px] text-brand" />}
        <span className="truncate">{done ? "Done" : next ? "Waiting" : "Not yet"}</span>
      </div>
      <div className="mt-1 text-[12px] text-ink-3">{label}</div>
    </li>
  )
}

/* The day so far. Petrol, diesel and gas are never added together: different
   products, different prices, and gas is weighed in kilograms. */
export default function DaySheet({ status, data }) {
  const loading = status === "loading" || status === "idle"
  const { openingDip, closingDip, cashierRecon } = data?.todayStatus || {}
  const levels = data?.tankLevels
  const pms = inTanks(levels, "PMS"), ago = inTanks(levels, "AGO"), lpg = inTanks(levels, "LPG")
  const pumps = Object.values(data?.pumpMetres || {}).filter(p => p.open > 0).length
  const stock = [["Petrol", litres(pms)], ["Diesel", litres(ago)], ...(lpg ? [["Gas", kg(lpg)]] : [])]

  let big, line, facts
  if (status === "ready") {
    big = naira(data.grandTotal)
    const c = data.totalChange
    line = data.live ? "Sales so far. Cash-up not sent yet." : c == null ? "Sold today" : c === 0 ? "Same as yesterday" : `${Math.abs(c)}% ${c > 0 ? "more" : "less"} than yesterday`
    facts = [["Petrol", litres(data.pmsLitres), naira(data.pmsRevenue)], ["Diesel", litres(data.agoLitres), naira(data.agoRevenue)], ["Expenses", naira(data.expenses)], ["To bank", naira(data.cashToBank)]]
  } else if (status === "opening") {
    big = litres(pms)
    line = "Petrol in the tanks this morning. Sales show after the closing dip."
    facts = [...stock.slice(1), ["Pumps read", String(pumps)]]
  } else if (status === "error") {
    line = "Check your internet connection, then tap refresh."
  } else {
    line = pms ? "Until then, this is what yesterday's closing dip left in the tanks." : "Sales and stock show here once the supervisor sends it."
    facts = pms ? stock : null
  }

  return (
    <Sheet lead title={new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}
      aside={!loading && status !== "error" && <b className={cashierRecon ? "text-[#136C36]" : "text-ink-3"}>{cashierRecon ? "Day complete" : openingDip ? "Day in progress" : "Not started"}</b>}>
      {loading ? <Bars rows={5} /> : (
        <>
          {big ? <div className={`mt-2 truncate text-[clamp(32px,10vw,46px)] font-extrabold leading-none tracking-[-0.03em] text-brand ${figure}`}>{big}</div>
            : <div className="mt-2 text-[24px] font-extrabold leading-tight tracking-[-0.02em] text-brand">{status === "error" ? "Today didn’t load" : "Waiting for the opening dip"}</div>}
          <p className="mb-0 mt-2.5 text-[13px] leading-snug text-ink-2">{line}</p>
          {facts?.length > 0 && (
            <dl className="mb-0 mt-5 grid grid-cols-2 gap-x-4 gap-y-3 border-y border-[#E3E8F0] py-3.5 sm:grid-cols-4">
              {facts.map(([k, v, sub]) => (
                <div key={k} className="min-w-0">
                  <dt className="text-[12px] text-ink-3">{k}</dt>
                  <dd className={`m-0 mt-0.5 truncate text-[15px] font-bold text-ink ${figure}`}>{v}</dd>
                  {sub && <dd className={`m-0 truncate text-[12px] text-ink-3 ${figure}`}>{sub}</dd>}
                </div>
              ))}
            </dl>
          )}
          {status !== "error" && (
            <ol className="m-0 mt-4 flex list-none gap-4 p-0">
              <DayStep label="Opening dip" done={openingDip} next />
              <DayStep label="Closing dip" done={closingDip} next={openingDip} />
              <DayStep label="Cash-up" done={cashierRecon} next={closingDip} />
            </ol>
          )}
        </>
      )}
    </Sheet>
  )
}
