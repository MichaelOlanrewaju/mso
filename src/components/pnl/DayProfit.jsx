import React, { useState } from "react"
import { naira } from "../../utils/format"

/* One day's profit: where each litre came from, what it was bought and sold at, the
   margin, then that day's expenses and POS charges. */

const NAMES = { PMS: "PMS (petrol)", AGO: "AGO (diesel)", LPG: "LPG (gas)", OTHER: "Other sales" }
export const qty = (k, v) => `${(Number(v) || 0).toLocaleString("en-NG", { maximumFractionDigits: 2 })} ${k === "LPG" ? "kg" : "L"}`
export const signed = v => (Math.round(v) < 0 ? `− ${naira(Math.round(-v))}` : naira(Math.round(v || 0)))
export const Money = ({ v, className = "" }) => <span className={`mono font-extrabold ${Math.round(v) < 0 ? "text-red" : "text-green"} ${className}`}>{signed(v)}</span>

/* Petrol, diesel and gas are never added together: each has its own line, first what the
   price made (selling less buying), then what the margin made. `by` is { PMS: [price, margin] }. */
export const PRODUCTS = [["PMS", "Petrol (PMS)"], ["AGO", "Diesel (AGO)"], ["LPG", "Gas (LPG)"], ["OTHER", "Other sales"]]
export function ProductLines({ by }) {
  const part = (i, title, note) => {
    const rows = PRODUCTS.filter(([k]) => by[k] && (k !== "OTHER" || Math.round(by[k][i])))
    return rows.length > 0 && (
      <div className="border-b border-border py-2">
        <div className="text-[12.5px] font-extrabold text-ink">{title} <span className="font-medium text-ink-3">{note}</span></div>
        {rows.map(([k, name]) => <div key={k} className="flex items-baseline justify-between gap-3 py-1 text-[13px]"><span className="text-ink-2">{name}</span><Money v={by[k][i]} /></div>)}
      </div>
    )
  }
  return <div data-testid="product-lines">{part(0, "Profit from price", "selling less buying")}{part(1, "Margin", "pumps against tank dips")}</div>
}
const price = v => naira(Math.round(v * 100) / 100)
const short = d => new Date(`${d}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" })
const longDay = d => new Date(`${d}T12:00:00`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short" })

function Lot({ k, l }) {
  const from = [l.supplier, l.driver].filter(Boolean).join(", ")
  return (
    <div className="border-b border-border py-2.5 last:border-b-0">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 text-[13px]">
          <span className="font-bold text-ink">{qty(k, l.litres)}</span> <span className="text-ink-2">{l.delivered ? `from the ${short(l.delivered)} delivery` : l.start ? "already in the tank when records began" : "with no delivery recorded"}</span>
          {from && <span className="block text-[12px] text-ink-3">{from}</span>}
        </div>
        <Money v={l.profit} className="flex-shrink-0 text-[13px]" />
      </div>
      <div className="mt-1.5 grid grid-cols-2 gap-3 text-[12px] text-ink-3">
        <div>Bought at<div className={`mono text-[13px] font-bold ${l.est ? "text-amber" : "text-ink"}`}>{l.buy ? price(l.buy) : "No price"}</div>{l.est && l.buy > 0 && <div className="text-[11.5px] text-amber">Nearest price used</div>}{l.start && l.buy > 0 && <div className="text-[11.5px]">Price of the first delivery</div>}</div>
        <div>Sold at{l.sells.map((s, i) => <div key={i} className="mono text-[13px] font-bold text-ink">{price(s.price)}{l.sells.length > 1 && <span className="font-medium text-ink-3"> ({qty(k, s.litres)})</span>}</div>)}</div>
        <div>Cost us<div className="mono text-[13px] font-bold text-ink">{l.buy ? naira(Math.round(l.cost)) : "Not known"}</div></div>
        <div>Sold for<div className="mono text-[13px] font-bold text-ink">{naira(Math.round(l.revenue))}</div></div>
      </div>
    </div>
  )
}

/* The dips the litres come from, tank by tank. */
function Tanks({ k, x }) {
  if (!x.tanks?.length) return null
  const down = x.tanks.reduce((t, a) => t + a.down, 0), used = Math.abs(down - x.left) < 1
  const n = v => (Number(v) || 0).toLocaleString("en-NG", { maximumFractionDigits: 2 })
  const cell = "mono py-1.5 text-right text-[12.5px] font-bold"
  return (
    <div className="my-2 rounded-[10px] bg-surface px-3 py-2" data-testid="day-tanks">
      <table className="w-full border-collapse">
        <thead><tr>{["Tank dip", "Opening", "Closing", "Went down"].map((h, i) => <th key={h} scope="col" className={`!bg-transparent !p-0 !py-1 !text-[11.5px] !font-semibold !normal-case !tracking-normal !text-ink-3 ${i ? "!text-right" : "!text-left"}`}>{h}</th>)}</tr></thead>
        <tbody>
          {x.tanks.map(t => (
            <React.Fragment key={t.name}>
              <tr className="border-t border-border"><th scope="row" className="py-1.5 text-left text-[12.5px] font-bold text-ink">{t.name}</th><td className={`${cell} text-ink`}>{n(t.open)}</td><td className={`${cell} text-ink`}>{t.close ? n(t.close) : t.down ? "0" : "No dip"}</td><td className={`${cell} text-ink`}>{n(t.down)}</td></tr>
              {(t.delivered > 0 || t.extra !== 0) && <tr><td colSpan={4} className="pb-1.5 text-[11.5px] leading-snug text-ink-3">{t.delivered > 0 && t.extra >= 0 && <>Opening includes {qty(k, t.delivered)} delivered that day. </>}{t.extra > 0 && <span className="text-red">Opening is {qty(k, t.extra)} more than the last closing, with no delivery recorded for it.</span>}{t.extra < 0 && <span className="text-red">{t.delivered > 0 ? `${qty(k, t.delivered)} was recorded as delivered, but the tank rose by ${qty(k, t.delivered + t.extra)}. Check for a double entry.` : `Opening is ${qty(k, -t.extra)} less than the last closing.`}</span>}</td></tr>}
            </React.Fragment>
          ))}
          <tr className="border-t border-ink-3"><th scope="row" colSpan={3} className="py-1.5 text-left text-[12.5px] font-extrabold text-ink">Left the tanks</th><td className={`${cell} !font-extrabold text-ink`}>{n(down)}</td></tr>
        </tbody>
      </table>
      {!used && <div className="pb-1 text-[11.5px] leading-snug text-red">These dips do not agree with the pumps, so the pump litres are used instead.</div>}
    </div>
  )
}

function Product({ x }) {
  const k = x.product
  return (
    <div className="border-b border-surface px-4 py-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[13.5px] font-extrabold text-ink">{NAMES[k]}</span>
        <span className="mono text-[12.5px] font-bold text-ink-2">{k === "OTHER" ? naira(Math.round(x.revenue)) : `${qty(k, x.sold)} sold`}</span>
      </div>
      <Tanks k={k} x={x} />
      {x.lots.map((l, i) => <Lot key={i} k={k} l={l} />)}
      {Math.abs(x.margin) >= 0.01 && (
        <div className="flex items-start justify-between gap-3 border-t border-border py-2.5 text-[13px]">
          <span className="min-w-0"><span className="font-bold text-ink">Margin {x.margin > 0 ? "+" : "−"}{qty(k, Math.abs(x.margin))}</span><span className="block text-[12px] text-ink-3">{qty(k, x.sold)} sold by the pumps, {qty(k, x.left)} left the tanks</span></span>
          <Money v={x.marginValue} className="flex-shrink-0 text-[13px]" />
        </div>
      )}
    </div>
  )
}

const Line = ({ label, value, minus }) => (
  <div className="flex items-baseline justify-between gap-3 py-1.5 text-[13px]">
    <span className="min-w-0 text-ink-2">{label}</span>
    <span className={`mono flex-shrink-0 font-bold ${minus || value < 0 ? "text-red" : "text-ink"}`}>{minus && value ? `− ${naira(Math.round(value))}` : signed(value)}</span>
  </div>
)

export function DayCard({ day, start }) {
  const [open, setOpen] = useState(!!start)
  const sold = day.products.filter(x => x.product !== "OTHER" && x.sold).map(x => `${x.product} ${qty(x.product, x.sold)}`).join(", ")
  return (
    <section className="overflow-hidden rounded-[16px] bg-white shadow-sm" data-testid={`day-${day.date}`}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(v => !v)} className="flex min-h-[64px] w-full items-center gap-3 px-4 py-3 text-left">
        <span className="min-w-0 flex-1">
          <span className="block text-[14px] font-extrabold text-ink">{longDay(day.date)} <i className={`bi bi-chevron-down inline-block text-[10px] text-ink-4 transition-transform ${open ? "rotate-180" : ""}`} /></span>
          <span className="block text-[12px] leading-snug text-ink-3">{sold || "No sales entered for this day yet"}</span>
        </span>
        <span className="flex-shrink-0 text-right"><Money v={day.profit} className="block text-[15px]" /><span className="text-[12px] text-ink-3">{!sold ? "so far" : Math.round(day.profit) < 0 ? "loss" : "profit"}</span></span>
      </button>
      {open && (
        <div className="border-t border-surface">
          {day.badDips.length > 0 && <div className="mx-4 mt-3 rounded-[10px] bg-red-light px-3 py-2.5 text-[12.5px] leading-relaxed text-red">The {day.badDips.join(" and ")} dips do not agree with the pumps, so the pump litres are used and no margin is counted. Check the dips.</div>}
          {day.products.map(x => <Product key={x.product} x={x} />)}
          <div className="bg-surface px-4 py-2.5">
            <ProductLines by={Object.fromEntries(day.products.map(x => [x.product, [x.fuelProfit, x.marginValue]]))} />
            {!!day.lubricants && <Line label="Lubricants" value={day.lubricants} />}
            <Line label="Expenses" value={day.expenses} minus />
            {day.expenseLines.map((e, i) => <div key={i} className="flex justify-between gap-3 pb-1 pl-3 text-[12px] text-ink-3"><span className="min-w-0 break-words">{e.text || "No description"}</span><span className="mono flex-shrink-0">{naira(e.amount)}</span></div>)}
            <Line label="POS charges" value={day.pos} minus />
            {day.salaryLines > 0 && <div className="py-1 text-[12px] text-ink-3">{naira(day.salaryLines)} of salaries typed in Expenses is left for the monthly figures.</div>}
            <div className="mt-1.5 flex items-baseline justify-between gap-3 border-t-2 border-navy pt-2.5"><span className="text-[14px] font-extrabold text-ink">{!sold ? "So far" : Math.round(day.profit) < 0 ? "Loss for the day" : "Profit for the day"}</span><Money v={day.profit} className="text-[17px]" /></div>
          </div>
        </div>
      )}
    </section>
  )
}
