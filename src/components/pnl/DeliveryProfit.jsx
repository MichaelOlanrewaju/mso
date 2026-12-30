import React, { useState } from "react"
import { naira } from "../../utils/format"

/* Two things at the top of Profit & Loss: total litres sold per product, and every
   delivery followed first in, first out — what it cost, when it started and finished
   selling, each selling price on the way, and what it made. Worked out by
   deliverySales_ on the server. */

const NAMES = { PMS: "PMS (petrol)", AGO: "AGO (diesel)", LPG: "LPG (gas)" }
const KEYS = ["PMS", "AGO", "LPG"]
const whole = v => naira(Math.round(Number(v) || 0))
const rate = v => naira(Math.round((Number(v) || 0) * 100) / 100)
const signed = v => (v < 0 ? `− ${whole(-v)}` : whole(v))
const qty = (key, v) => `${Math.round(Number(v) || 0).toLocaleString("en-NG")} ${key === "LPG" ? "kg" : "L"}`
const day = d => new Date(`${d}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" })
const longDay = d => new Date(`${d}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })
const span = (a, b) => (a === b ? day(a) : `${day(a)} to ${day(b)}`)
const per = key => (key === "LPG" ? "kg" : "litre")

/* Sales come from the daily report. Says which days it could not be used as it is. */
function SalesSource({ data }) {
  if (data.salesBasis !== "daily") return null
  const filled = data.salesFilled || [], money = data.salesMoney || []
  return (
    <div className="border-t border-surface bg-surface px-4 py-3 text-[12.5px] leading-relaxed text-ink-3">
      From the daily report.
      {filled.length > 0 && (
        <div className="mt-2 rounded-[10px] bg-amber-light px-3 py-2.5 text-amber">
          <strong>The daily report has no litres on these days, so the pump readings were used:</strong>
          <ul className="mt-1 list-disc pl-5">{filled.map((f, i) => <li key={i}>{longDay(f.date)}, {f.product}: {qty(f.product, f.litres)}{f.from === "log" ? " (from the sales log)" : ""}</li>)}</ul>
        </div>
      )}
      {money.length > 0 && (
        <div className="mt-2 rounded-[10px] bg-amber-light px-3 py-2.5 text-amber">
          <strong>The money on these daily reports doesn't match the litres and price, so litres times price was used:</strong>
          <ul className="mt-1 list-disc pl-5">{money.map((f, i) => <li key={i}>{longDay(f.date)}, {f.product}: report {whole(f.report)}, used {whole(f.used)}</li>)}</ul>
        </div>
      )}
    </div>
  )
}

export function LitresSold({ data }) {
  const products = data.products
  if (!products) return null
  return (
    <section className="overflow-hidden rounded-[16px] bg-white shadow-sm" data-testid="litres-sold">
      <h2 className="border-b border-surface px-4 py-3 text-[14.5px] font-extrabold text-ink">Total sold in this period</h2>
      {KEYS.map(k => (
        <div key={k} className="flex items-baseline justify-between gap-3 border-b border-surface px-4 py-3 last:border-b-0">
          <span className="text-[14px] font-extrabold text-ink">{NAMES[k]}</span>
          <span className="text-right">
            <span className="mono block text-[23px] font-black leading-tight text-navy">{qty(k, products[k]?.sold)}</span>
            <span className="mono block text-[12.5px] font-bold text-ink-3">{whole(products[k]?.revenue)}</span>
          </span>
        </div>
      ))}
      <SalesSource data={data} />
    </section>
  )
}

function status(b) {
  if (!b.start) return b.finished ? { text: "Already gone by the tank dip", tone: "bg-surface text-ink-3" } : { text: "Not started selling", tone: "bg-surface text-ink-3" }
  return b.finished ? { text: "Finished", tone: "bg-green-light text-green" } : { text: "Still selling", tone: "bg-amber-light text-amber" }
}

const Row = ({ label, value, tone = "text-ink", strong }) => (
  <div className="flex items-baseline justify-between gap-3 py-1 text-[12.5px]">
    <span className={strong ? "font-extrabold text-ink" : "text-ink-3"}>{label}</span>
    <span className={`mono flex-shrink-0 font-bold ${strong ? "text-[14.5px] font-extrabold" : ""} ${tone}`}>{value}</span>
  </div>
)

function Delivery({ b }) {
  const s = status(b), k = b.product
  return (
    <li className="border-b border-border px-4 py-4 last:border-b-0" data-testid="delivery">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[14px] font-extrabold text-ink">{longDay(b.date)}, {qty(k, b.received)}</div>
          <div className="text-[12px] text-ink-3">{[b.supplier || "No supplier", b.driver && `driver ${b.driver}`].filter(Boolean).join(", ")}</div>
        </div>
        <span className={`flex-shrink-0 rounded-full px-2.5 py-1 text-[11.5px] font-bold ${s.tone}`}>{s.text}</span>
      </div>

      <div className="mt-2.5">
        <Row label={b.price ? `Bought at ${rate(b.price)} a ${per(k)}` : "Bought at"} value={b.price ? whole(b.bought) : "No price yet"} tone={b.price ? "text-ink" : "text-amber"} />
        {b.start && <Row label="Started selling" value={longDay(b.start)} />}
        {b.start && (b.finished
          ? <Row label="Finished selling" value={longDay(b.end)} />
          : <Row label="Left to sell" value={qty(k, b.left)} />)}
      </div>

      {b.prices.length > 0 && (
        <div className="mt-2 rounded-[10px] bg-surface px-3 py-2">
          {b.prices.map((p, i) => (
            <div key={i} className="flex items-baseline justify-between gap-3 border-b border-border py-1.5 text-[12.5px] last:border-b-0">
              <span className="min-w-0">
                <span className="font-bold text-ink">{i ? "Price changed to" : "Sold at"} {rate(p.price)}</span>
                <span className="block text-[12px] text-ink-3">{span(p.from, p.to)}, {qty(k, p.litres)}</span>
              </span>
              <span className="mono flex-shrink-0 font-bold text-ink">{whole(p.amount)}</span>
            </div>
          ))}
        </div>
      )}

      {b.start && (
        <div className="mt-2">
          <Row strong label={b.finished ? `Sold for (${qty(k, b.sold)})` : `Sold so far (${qty(k, b.sold)})`} value={whole(b.soldAmount)} />
          {b.price > 0 && Math.abs(b.usedCost - b.bought) > 1 && <Row label={`Cost of the ${qty(k, b.used)} used`} value={whole(b.usedCost)} />}
          <Row strong label={b.finished ? "Profit" : "Profit so far"} value={b.profit === null ? "Needs a buying price" : signed(b.profit)} tone={b.profit === null ? "text-amber" : b.profit >= 0 ? "text-green" : "text-red"} />
          {b.lost >= 1 && <Row label={`Lost from the tanks, ${qty(k, b.lost)}`} value={b.price ? `− ${whole(b.lost * b.price)} in profit` : "Not sold"} tone="text-red" />}
          {b.extra >= 1 && <Row label={`Extra from pumps, ${qty(k, b.extra)}`} value={whole(b.extraAmount)} tone="text-ink-3" />}
          {Math.abs(b.adjusted) >= 1 && <Row label="Corrected to the tank dip" value={`${b.adjusted > 0 ? "+" : "−"} ${qty(k, Math.abs(b.adjusted))}`} tone="text-ink-3" />}
        </div>
      )}
      {b.short >= 1 && <div className="mt-1 text-[12px] font-semibold text-red">{qty(k, b.short)} short on this delivery, not in the profit here.</div>}
    </li>
  )
}

const oldestFirst = list => [...list].sort((a, b) => (a.start || "9999").localeCompare(b.start || "9999") || a.date.localeCompare(b.date))
const sum = (list, f) => list.reduce((a, x) => a + (Number(f(x)) || 0), 0)

export default function DeliveryProfit({ data }) {
  const all = data.deliveries?.list
  const has = k => all?.some(b => b.product === k) || data.deliveries?.unmatched?.some(u => u.product === k)
  const keys = KEYS.filter(has)
  const [picked, setPicked] = useState("PMS")
  const [more, setMore] = useState(false)
  if (!all || !keys.length) return null
  const key = keys.includes(picked) ? picked : keys[0]
  const list = oldestFirst(all.filter(b => b.product === key))
  const none = data.deliveries.unmatched.find(u => u.product === key)
  const priced = list.filter(b => b.profit !== null && b.start), unpriced = list.filter(b => !b.price).length
  const profit = sum(priced, b => b.profit)
  const fromThese = sum(list, b => b.periodAmount), extra = sum(list, b => b.extraAmount)

  return (
    <section className="overflow-hidden rounded-[16px] bg-white shadow-sm" data-testid="delivery-profit">
      <div className="border-b border-surface px-4 py-3">
        <h2 className="text-[14.5px] font-extrabold text-ink">Profit on each delivery</h2>
        <p className="mt-0.5 text-[12px] leading-relaxed text-ink-3">First in, first out: the oldest fuel is sold first. Each delivery is followed until its last litre, before expenses and salaries.</p>
        {keys.length > 1 && (
          <div className="mt-2.5 flex gap-2">
            {keys.map(k => (
              <button key={k} type="button" aria-pressed={k === key} onClick={() => { setPicked(k); setMore(false) }}
                className={`min-h-[44px] flex-1 rounded-[10px] border text-[13px] font-extrabold ${k === key ? "border-navy bg-navy text-white" : "border-border bg-white text-ink-2"}`}>{k}</button>
            ))}
          </div>
        )}
      </div>

      {list.length > 0 && (
        <div className="border-b border-surface bg-surface px-4 py-3">
          <Row strong label={`Profit on ${priced.length} priced deliver${priced.length === 1 ? "y" : "ies"}`} value={priced.length ? signed(profit) : "None priced"} tone={!priced.length ? "text-ink-3" : profit >= 0 ? "text-green" : "text-red"} />
          {unpriced > 0 && <div className="mt-1 text-[12.5px] font-semibold leading-relaxed text-amber">{unpriced} of {list.length} deliveries {unpriced === 1 ? "has" : "have"} no buying price, so {unpriced === 1 ? "its" : "their"} profit can't be worked out. Add the price in Discharge.</div>}
          {extra >= 1 && <div className="mt-1 text-[12px] leading-relaxed text-ink-3">The pumps counted more litres than left the tanks. That extra, {whole(extra)}, is kept out of the profit on each delivery.</div>}
        </div>
      )}

      <ol>{(more ? list : list.slice(0, 6)).map((b, i) => <Delivery key={`${b.date}${b.supplier}${b.driver}${b.price}${i}`} b={b} />)}</ol>
      {list.length > 6 && <button type="button" onClick={() => setMore(v => !v)} className="min-h-[48px] w-full border-t border-border text-[13px] font-bold text-ink-2 underline">{more ? "Show fewer" : `Show all ${list.length} deliveries`}</button>}
      {!list.length && <div className="px-4 py-4 text-[12.5px] text-ink-3">No {key} delivery is recorded for this period.</div>}

      <div className="border-t border-border bg-surface px-4 py-3">
        {none && (
          <div className="mb-2 rounded-[10px] bg-amber-light px-3 py-2.5 text-[12.5px] leading-relaxed text-amber">
            <strong>{qty(key, none.litres)} sold with no delivery recorded</strong>, worth {whole(none.amount)} ({span(none.from, none.to)}). A discharge was probably not entered.
          </div>
        )}
        <Row label={`${key} sales in this period from these deliveries`} value={whole(fromThese)} />
        {none && <Row label="With no delivery recorded" value={whole(none.amount)} />}
        <Row strong label={`Total ${key} sales`} value={whole(fromThese + (none?.amount || 0))} />
      </div>
    </section>
  )
}

/* The same report in the printed copy. */
export function DeliveryPrint({ data }) {
  const all = data.deliveries?.list || []
  const cell = { padding: "4px 5px", fontSize: 10, verticalAlign: "top", borderBottom: "1px solid #D5DBE5" }
  return KEYS.map(k => {
    const list = oldestFirst(all.filter(b => b.product === k)), none = data.deliveries?.unmatched?.find(u => u.product === k)
    if (!list.length && !none) return null
    return (
      <div key={k} style={{ marginTop: 18 }}>
        <div className="font-extrabold" style={{ fontSize: 12.5, marginBottom: 4 }}>Profit on each {k} delivery, first in, first out</div>
        {list.length > 0 && <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr>{["Delivered", "Supplier", "Received", "Bought at", "Bought for", "Selling price and dates", "Sold for", "Profit"].map((x, i) => <th key={x} style={{ ...cell, borderBottom: "2px solid #000", textAlign: [0, 1, 5].includes(i) ? "left" : "right" }}>{x}</th>)}</tr></thead>
          <tbody>{list.map((b, i) => {
            const n = { ...cell, textAlign: "right", whiteSpace: "nowrap" }
            return (
              <tr key={i} style={{ breakInside: "avoid" }}>
                <td style={{ ...cell, whiteSpace: "nowrap" }}>{day(b.date)}</td><td style={cell}>{b.supplier}</td><td style={n}>{qty(k, b.received)}</td>
                <td style={n}>{b.price ? rate(b.price) : "No price"}</td><td style={n}>{b.price ? whole(b.bought) : ""}</td>
                <td style={cell}>{b.prices.map((p, j) => <div key={j} style={{ whiteSpace: "nowrap" }}>{rate(p.price)}, {span(p.from, p.to)}, {qty(k, p.litres)}</div>)}{!b.finished && <div>{qty(k, b.left)} left to sell</div>}</td>
                <td style={n}>{b.start ? whole(b.soldAmount) : ""}</td><td style={n}>{!b.start ? "" : b.profit === null ? "Needs price" : signed(b.profit)}</td>
              </tr>
            )
          })}</tbody>
        </table>}
        {none && <div style={{ fontSize: 10.5, marginTop: 4 }}>{qty(k, none.litres)} sold with no delivery recorded, worth {whole(none.amount)}, {span(none.from, none.to)}.</div>}
      </div>
    )
  })
}
