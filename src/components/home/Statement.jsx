import React, { useEffect, useState } from "react"
import { activeStation } from "../../utils/station"
import { litres, litresValue, naira } from "../../utils/format"
import { Bars, Choice, figure, Sheet } from "./Sheet"
import { dayText } from "./Waiting"

const SCRIPT_URL = import.meta.env.VITE_SCRIPT_URL
const n = v => Number(v) || 0

function Line({ label, sub, value, items }) {
  const [open, setOpen] = useState(false)
  const Tag = items?.length ? "button" : "div"
  return (
    <div className="border-b border-[#EDF0F5]">
      <Tag {...(items?.length ? { type: "button", "aria-expanded": open, onClick: () => setOpen(o => !o) } : {})} className="flex min-h-[46px] w-full items-center justify-between gap-3 py-2 text-left text-[13.5px]">
        <span className="min-w-0 text-ink-2">{label}{items?.length > 0 && <i className={`bi bi-chevron-down ml-1.5 inline-block text-[11px] text-ink-3 ${open ? "rotate-180" : ""}`} />}
          {sub && <span className="block text-[12px] text-ink-3">{sub}</span>}</span>
        <span className={`font-bold text-ink ${figure}`}>{value}</span>
      </Tag>
      {open && (
        <ul className="m-0 list-none bg-[#F6F8FB] px-3 py-1.5">
          {items.map((it, i) => (
            <li key={i} className="flex justify-between gap-3 py-1.5 text-[12.5px]">
              <span className="min-w-0 text-ink-2">{dayText(it.date)}, {litres(it.litres)} {it.product}{it.supplier && ` from ${it.supplier}`}
                {it.shortageLitres > 0 && <span className="text-[#B42318]"> ({litres(it.shortageLitres)} short)</span>}</span>
              <span className={`font-semibold text-ink ${figure}`}>{naira(it.cost)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/* Sales down to net, one deduction per line. The net is the server's own
   figure, and every line it subtracts is shown, so the column adds up. */
export default function Statement() {
  const [data, setData] = useState(null)
  const [state, setState] = useState("loading")
  const [period, setPeriod] = useState("yesterday")

  const load = () => {
    if (!SCRIPT_URL) return
    setState("loading")
    const url = new URL(SCRIPT_URL)
    url.searchParams.set("action", "getPeriodTotals")
    url.searchParams.set("station", activeStation())
    fetch(url.toString(), { method: "GET", redirect: "follow" }).then(r => r.json())
      .then(d => { if (d.ok) { setData(d); setState("ready") } else setState("error") })
      .catch(() => setState("error"))
  }
  useEffect(load, [])

  const b = data?.[period] || {}
  const other = Math.round(n(b.totalRevenue) - n(b.pmsRevenue) - n(b.agoRevenue) - n(b.lpgRevenue))
  const month = d => new Date(`${d}T12:00:00`).toLocaleDateString("en-GB", { month: "long", year: "numeric" })
  const span = !data ? "" : { yesterday: dayText(data.yesterdayDate), week: `Since ${dayText(data.weekStart)}`, month: month(data.monthStart), year: String(data.yearStart).slice(0, 4) }[period]
  const reports = n(b.shortageCount)
  const minus = [
    ["Expenses", b.expenses, null, null, true],
    ["Truck transfer (FCMB)", b.trfTruck],
    ["Amelia", b.amelia],
    ["Cash to MD", b.cashToMd],
    ["Station shortage", b.stationShortage, reports ? `${reports} report${reports > 1 ? "s" : ""}` : null],
    ["Fuel bought", b.dischargeCost, n(b.dischargeCount) ? `${litres(b.dischargeLitres)} in ${b.dischargeCount} deliver${b.dischargeCount > 1 ? "ies" : "y"}` : null, b.dischargeItems, true],
    ["Fuel short on delivery", b.dischargeShortageAmount, n(b.dischargeShortageLitres) ? `${litres(Math.abs(b.dischargeShortageLitres))} ${b.dischargeShortageLitres > 0 ? "short" : "extra"}` : null, null, true],
  ].filter(([, v, , , always]) => always || n(v) !== 0)
  const heading = "pb-1 pt-4 text-[12.5px] font-bold text-ink-3"

  return (
    <Sheet title="Sales to net" aside={<Choice label="Period" options={[["yesterday", "Yesterday"], ["week", "Week"], ["month", "Month"], ["year", "Year"]]} value={period} onChange={setPeriod} />}>
      {state === "loading" && !data ? <Bars rows={7} /> : !data ? (
        <div className="pb-2 text-[13px] text-ink-3">These totals didn&rsquo;t load. <button type="button" onClick={load} className="min-h-[40px] font-bold text-brand underline underline-offset-2">Try again</button></div>
      ) : (
        <>
          <div className="text-[13px] text-ink-3">{span}</div>
          <div className={heading}>Sales</div>
          <Line label="Petrol" sub={litres(b.pmsLitres)} value={naira(b.pmsRevenue)} />
          <Line label="Diesel" sub={litres(b.agoLitres)} value={naira(b.agoRevenue)} />
          {n(b.lpgKg) > 0 && <Line label="Gas" sub={`${litresValue(b.lpgKg)}KG`} value={naira(b.lpgRevenue)} />}
          {Math.abs(other) > 1 && <Line label="Other sales" value={naira(other)} />}
          <div className="flex justify-between gap-3 py-3 text-[14.5px] font-extrabold text-ink"><span>Total sales</span><span className={figure}>{naira(b.totalRevenue)}</span></div>
          <div className={heading}>Taken away</div>
          {minus.map(([label, v, sub, items]) => <Line key={`${period}-${label}`} label={label} sub={sub} items={items} value={`${n(v) > 0 ? "−" : n(v) < 0 ? "+" : ""}${naira(Math.abs(n(v)))}`} />)}
          <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-3 border-t-2 border-brand pt-3">
            <span className="text-[15px] font-extrabold text-ink">Net</span>
            <span className={`text-[26px] font-extrabold tracking-[-0.03em] ${n(b.netProfit) < 0 ? "text-[#B42318]" : "text-brand"} ${figure}`}>{n(b.netProfit) < 0 && "−"}{naira(Math.abs(n(b.netProfit)))}</span>
          </div>
        </>
      )}
    </Sheet>
  )
}
