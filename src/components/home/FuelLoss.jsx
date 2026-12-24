import React from "react"
import { Link } from "react-router-dom"
import { getStation } from "../../config/stations"
import { activeStation } from "../../utils/station"
import { useVarianceSummary } from "../../hooks/useVarianceSummary"
import { Bars, figure, quietButton, Sheet } from "./Sheet"
import { dayText } from "./Waiting"

const PRODUCT = { PMS: "Petrol", AGO: "Diesel", LPG: "Gas" }
const amount = (v, unit) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(Math.round(v * 10) / 10)}${unit === "KG" ? "KG" : "L"}`

/* What each tank lost against what its pumps sold, from the variance report.
   Short means fuel left the tank that no pump sold. SHORT / OVER / OK are the
   server's own verdicts. */
export default function FuelLoss({ days = 7 }) {
  const { status, rows, to } = useVarianceSummary(days)
  const tanks = (getStation(activeStation()).tanks || []).map(t => ({ ...t, rows: rows.filter(r => r.tank === t.id) })).filter(t => t.rows.length)
  const flagged = rows.filter(r => r.status !== "OK").sort((a, b) => Math.abs(b.variance) - Math.abs(a.variance))
  const dates = Array.from({ length: days }, (_, i) => { const d = new Date(`${to}T12:00:00`); d.setDate(d.getDate() - (days - 1 - i)); return d.toLocaleDateString("en-CA") })
  return (
    <Sheet title="Fuel against pump sales" aside={<Link to={`/variance/${activeStation()}`} className={quietButton}>Full report</Link>}>
      {status === "loading" || status === "idle" ? <Bars rows={5} /> : status === "error" ? <p className="m-0 pb-2 text-[13px] text-ink-3">This didn&rsquo;t load. Check your internet connection, then refresh.</p>
        : !tanks.length ? <p className="m-0 pb-2 text-[13px] text-ink-3">Shows once opening and closing dips are in for a day.</p> : (
          <div className="grid gap-x-10 gap-y-6 lg:grid-cols-[1.35fr_1fr]">
            <div>
              <p className="mb-1 mt-0 text-[13px] text-ink-3">Last {days} days. Red below the line is fuel missing, colour above is oversold.</p>
              {tanks.map(t => {
                const net = t.rows.reduce((s, r) => s + r.variance, 0)
                const by = dates.map(d => t.rows.filter(r => r.date === d).reduce((s, r) => s + r.variance, 0))
                const peak = Math.max(...by.map(Math.abs), 50)
                return (
                  <div key={t.id} className="flex items-center gap-3 border-b border-[#EDF0F5] py-2 last:border-0">
                    <div className="w-[76px] flex-shrink-0"><div className="text-[13.5px] font-bold text-ink">{t.id.replace("TK", "Tank ")}</div><div className="text-[12px] text-ink-3">{PRODUCT[t.product]}</div></div>
                    <div aria-hidden className="relative flex h-[46px] min-w-0 flex-1 items-center gap-1">
                      <span className="absolute inset-x-0 top-1/2 h-px bg-[#CBD4E1]" />
                      {by.map((v, i) => <span key={i} className="relative h-full flex-1">{v !== 0 && <span className="absolute inset-x-[15%]" style={{ height: `${Math.max((Math.abs(v) / peak) * 50, 4)}%`, background: v < 0 ? "#C0271B" : "var(--brand-accent)", [v < 0 ? "top" : "bottom"]: "50%" }} />}</span>)}
                    </div>
                    <div className={`w-[84px] flex-shrink-0 text-right text-[14px] font-extrabold ${net < 0 && t.rows.some(r => r.status === "SHORT") ? "text-[#B42318]" : "text-ink"} ${figure}`}>{amount(net, t.unit)}</div>
                  </div>
                )
              })}
            </div>
            <div>
              <h3 className="m-0 text-[13.5px] font-bold text-ink">{flagged.length ? "Days to check" : "Every tank is within limits"}</h3>
              <ul className="m-0 list-none p-0">
                {flagged.slice(0, 5).map(r => (
                  <li key={r.date + r.tank} className="flex items-baseline justify-between gap-3 border-b border-[#EDF0F5] py-2.5 last:border-0">
                    <div className="min-w-0"><div className="text-[13.5px] text-ink">{r.tank.replace("TK", "Tank ")}, {dayText(r.date)}</div><div className="text-[12px] text-ink-3">Tank lost {Math.round(r.dipDiff)}, pumps sold {Math.round(r.salesLitres)}</div></div>
                    <div className={`flex-shrink-0 text-right text-[13.5px] font-bold ${r.status === "SHORT" ? "text-[#B42318]" : "text-[#8A5300]"} ${figure}`}>{Math.abs(Math.round(r.variance * 10) / 10)}{r.unit === "KG" ? "KG" : "L"} {r.status === "SHORT" ? "short" : "over"}</div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
    </Sheet>
  )
}
