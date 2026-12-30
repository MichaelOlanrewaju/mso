import React, { useState } from "react"
import { naira, litres, litresValue } from "../../utils/format"
import { monthLabel } from "../../utils/payMonth"

/* The profit and loss statement: sales down to net profit, with fuel losses kept
   apart. "Short on delivery" is fuel paid for that never arrived. "Tank difference"
   is fuel that left the tanks but the pumps did not sell. They are different
   problems with different people to ask, so they are never added into one line. */

const KEYS = ["PMS", "AGO", "LPG"]
const NAMES = { PMS: "PMS (petrol)", AGO: "AGO (diesel)", LPG: "LPG (gas)" }
const qty = (key, v) => (key === "LPG" ? `${litresValue(v)} kg` : litres(v))
/* Prices keep their kobo; totals are whole naira. */
const money = v => { const n = Number(v) || 0; return naira(Math.abs(n) >= 10000 ? Math.round(n) : Math.round(n * 100) / 100) }
const minus = v => (Math.abs(v || 0) < 0.005 ? money(0) : v > 0 ? `− ${money(v)}` : `+ ${money(-v)}`)
const signed = v => (v < 0 ? `− ${money(-v)}` : money(v))
const niceDate = d => new Date(`${d}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })

function perProduct(data) {
  return KEYS.map(key => {
    const s = data.products?.[key] || {}, c = data.costByProduct?.[key] || {}
    const sold = Number(s.sold) || 0, sales = Number(s.revenue) || 0, cost = Number(c.soldCost) || 0
    return { key, sold, sales, cost, profit: sales - cost, noCost: (c.noCostQty || 0) > 0, tankQty: c.tankQty || 0, tankValue: c.tankValue || 0,
      sell: sold ? sales / sold : 0, buy: c.soldQty ? cost / c.soldQty : 0 }
  }).filter(p => p.sales || p.cost || p.tankQty)
}

function salaryNote(data) {
  if (data.salaryFromExpenses) return "From Expenses. No approved payroll for this period"
  if (!data.staffSalaryMonths?.length) return "No approved payroll for this period"
  const months = data.staffSalaryMonths.map(monthLabel).join(", ")
  return data.salaryExpenses > 0 ? `${months}. ${money(data.salaryExpenses)} of salaries typed in Expenses is not counted again` : months
}

/* The lines of the statement, shared by the screen and the printed copy. */
function lines(data) {
  const L = data.lubricant || {}
  return {
    top: [
      { id: "sales", label: "Fuel and gas sales", value: money(data.revenue) },
      { id: "cost", label: "Cost of what you sold", value: minus(data.fuelSoldCost), tone: "red" },
      ...(L.sales > 0 ? [{ id: "lub", label: "Lubricant profit", value: signed(L.profit), tone: L.profit < 0 ? "red" : "", note: L.uncostedSales > 0 ? `${money(L.uncostedSales)} of lubricant sales have no cost price, so they are left out` : `Sales ${money(L.sales)}` }] : []),
    ],
    below: [
      { id: "tank", label: data.tankLoss >= 0 ? "Lost from tanks" : "Extra from pumps", value: minus(data.tankLoss), tone: data.tankLoss > 0 ? "red" : "green", note: data.tankLoss >= 0 ? "Left the tanks, but the pumps did not sell it" : "The pumps counted more than left the tanks" },
      { id: "short", label: data.oilLoss >= 0 ? "Short on delivery" : "Extra on delivery", value: minus(data.oilLoss), tone: data.oilLoss > 0 ? "red" : "green", note: `${data.oilLoss >= 0 ? "Paid for, but never received" : "Received more than ordered"}${data.unpricedShortageLitres > 0 ? `. ${litres(data.unpricedShortageLitres)} more has no price yet` : ""}` },
      { id: "exp", label: "Expenses", value: minus(data.expenses), tone: "red" },
      { id: "pos", label: "POS and bank charges", value: minus(data.posCharges), tone: "red" },
      { id: "pay", label: "Salaries", value: minus(data.staffSalary), tone: "red", note: salaryNote(data) },
    ],
  }
}

function Line({ item, open, onToggle, children }) {
  const tone = item.tone === "red" ? "text-red" : item.tone === "green" ? "text-green" : "text-ink"
  const body = (
    <>
      <span className="min-w-0 flex-1 text-left">
        <span className="flex items-center gap-1.5 text-[13.5px] font-bold text-ink">{item.label}{children && <i className={`bi bi-chevron-down text-[10px] text-ink-4 transition-transform ${open ? "rotate-180" : ""}`} />}</span>
        {item.note && <span className="mt-0.5 block text-[12px] leading-snug text-ink-3">{item.note}</span>}
      </span>
      <span className={`mono flex-shrink-0 text-[14px] font-extrabold ${tone}`}>{item.value}</span>
    </>
  )
  return (
    <div className="border-b border-surface">
      {children
        ? <button type="button" aria-expanded={open} onClick={onToggle} className="flex min-h-[52px] w-full items-center gap-3 px-4 py-2.5">{body}</button>
        : <div className="flex min-h-[52px] items-center gap-3 px-4 py-2.5">{body}</div>}
      {children && open && <div className="bg-surface px-4 py-2">{children}</div>}
    </div>
  )
}

const Sub = ({ left, note, right, tone = "" }) => (
  <div className="flex items-start justify-between gap-3 border-b border-border py-2 text-[12.5px] last:border-b-0">
    <span className="min-w-0"><span className="font-semibold text-ink-2">{left}</span>{note && <span className="block text-[11.5px] text-ink-3">{note}</span>}</span>
    <span className={`mono flex-shrink-0 font-bold ${tone || "text-ink"}`}>{right}</span>
  </div>
)

const Total = ({ label, note, value, good, big }) => (
  <div className={`flex items-center justify-between gap-3 px-4 ${big ? "py-4" : "border-b border-surface py-3"} ${big ? (good ? "bg-green-light" : "bg-red-light") : "bg-surface"}`}>
    <div>
      <div className={`font-extrabold text-ink ${big ? "text-[15px]" : "text-[13.5px]"}`}>{label}</div>
      {note && <div className="text-[12px] text-ink-3">{note}</div>}
    </div>
    <div className={`mono font-extrabold ${big ? "text-[19px]" : "text-[15px]"} ${good ? "text-green" : "text-red"}`}>{value}</div>
  </div>
)

const Card = ({ title, note, children }) => (
  <section className="overflow-hidden rounded-[16px] bg-white shadow-sm">
    <div className="border-b border-surface px-4 py-3">
      <h2 className="text-[14.5px] font-extrabold text-ink">{title}</h2>
      {note && <p className="mt-0.5 text-[12px] leading-relaxed text-ink-3">{note}</p>}
    </div>
    {children}
  </section>
)

export default function PnLStatement({ data }) {
  const [open, setOpen] = useState("")
  const [allDays, setAllDays] = useState(false)
  const toggle = id => () => setOpen(v => (v === id ? "" : id))
  const rows = perProduct(data), { top, below } = lines(data)
  const at = (list, id) => list.find(x => x.id === id)
  const pct = data.revenue > 0 ? `${Math.round(data.grossProfit / data.revenue * 1000) / 10}% of sales` : ""
  const lub = at(top, "lub")

  const short = data.oilLossByProduct || {}
  const shortRows = [...KEYS, "OTHER"].filter(k => short[k]?.litres).map(k => ({ key: k, ...short[k] }))
  const shortLines = (data.dischargeLines || []).filter(l => l.shortageLitres)
  const worst = (data.tankDays || []).filter(d => d.qty > 0).sort((a, b) => b.value - a.value || b.qty - a.qty).slice(0, 5)
  const days = [...(data.dailyBreakdown || [])].reverse()
  const gains = rows.some(p => p.tankQty < 0)

  return (
    <div className="space-y-3" data-testid="pnl-statement">
      <Card title="Profit and loss statement">
        <Line item={at(top, "sales")} open={open === "sales"} onToggle={toggle("sales")}>
          {rows.map(p => <Sub key={p.key} left={NAMES[p.key]} note={`${qty(p.key, p.sold)} at ${money(p.sell)}`} right={money(p.sales)} />)}
        </Line>
        <Line item={at(top, "cost")} open={open === "cost"} onToggle={toggle("cost")}>
          {rows.map(p => <Sub key={p.key} left={NAMES[p.key]} note={p.buy ? `Bought at ${money(p.buy)} on average` : "No cost price"} right={money(p.cost)} />)}
          <Sub left="Fuel bought in this period" right={money(data.stockBought)} />
          <Sub left="Still in the tanks, about" right={money(data.stockLeftValue)} />
        </Line>
        {lub && <Line item={lub} />}
        <Total label="Gross profit" note={pct} value={signed(data.grossProfit)} good={data.grossProfit >= 0} />
        <Line item={at(below, "tank")} />
        <Line item={at(below, "short")} />
        <Line item={at(below, "exp")} open={open === "exp"} onToggle={toggle("exp")}>
          {data.expenseLines?.some(l => !l.salary) ? data.expenseLines.filter(l => !l.salary).map((l, i) => <Sub key={i} left={l.description || "No description"} note={niceDate(l.date)} right={money(l.amount)} />) : <div className="py-2 text-[12.5px] text-ink-3">No expenses recorded.</div>}
        </Line>
        <Line item={at(below, "pos")} />
        <Line item={at(below, "pay")} />
        <Total big label="Net profit" note={`${data.margin}% of sales`} value={signed(data.netProfit)} good={data.netProfit >= 0} />
      </Card>

      <Card title="Fuel losses" note="Two different problems. A short delivery is for the supplier or driver. A tank difference is for the dips, the pumps or the tanks.">
        <div className="border-b border-surface px-4 py-3">
          <div className="text-[13px] font-extrabold text-ink">1. Short on delivery</div>
          <div className="mb-1 text-[12px] text-ink-3">Ordered and paid for, but not received.</div>
          {shortRows.length ? shortRows.map(s => (
            <Sub key={s.key} left={NAMES[s.key] || "Other"} note={`${qty(s.key, Math.abs(s.litres))} ${s.litres >= 0 ? "short" : "extra"}`} right={minus(s.amount)} tone={s.amount > 0 ? "text-red" : "text-green"} />
          )) : <div className="py-2 text-[12.5px] text-ink-3">None in this period.</div>}
          {data.unpricedShortageLitres > 0 && <div className="mt-2 rounded-[10px] bg-amber-light px-3 py-2.5 text-[12.5px] leading-relaxed text-amber">{litres(data.unpricedShortageLitres)} of this is on deliveries with no price, so its value is not counted yet.</div>}
          {shortLines.length > 0 && (
            <>
              <button type="button" aria-expanded={open === "shortlist"} onClick={toggle("shortlist")} className="min-h-[44px] text-[12.5px] font-bold text-ink-2 underline">{open === "shortlist" ? "Hide deliveries" : `See the ${shortLines.length} deliver${shortLines.length === 1 ? "y" : "ies"}`}</button>
              {open === "shortlist" && shortLines.map((l, i) => (
                <Sub key={i} left={`${niceDate(l.date)}, ${l.product}`} note={`${l.supplier || "No supplier"}: ${litresValue(Math.abs(l.shortageLitres))} ${l.shortageLitres > 0 ? "short" : "extra"}`} right={l.priced ? minus(l.shortageAmount) : "No price"} tone={l.shortageLitres > 0 ? "text-red" : "text-green"} />
              ))}
            </>
          )}
        </div>
        <div className="px-4 py-3">
          <div className="text-[13px] font-extrabold text-ink">2. Tank difference</div>
          <div className="mb-1 text-[12px] text-ink-3">What left the tanks compared with what the pumps sold.</div>
          {rows.map(p => (
            <Sub key={p.key} left={NAMES[p.key]}
              note={Math.abs(p.tankQty) < 0.01 ? "Dips and pumps match" : p.tankQty > 0 ? `${qty(p.key, p.tankQty)} lost` : `Pumps counted ${qty(p.key, -p.tankQty)} more`}
              right={minus(p.tankValue)} tone={p.tankValue > 0 ? "text-red" : p.tankValue < 0 ? "text-green" : "text-ink-3"} />
          ))}
          {gains && <div className="mt-2 rounded-[10px] bg-amber-light px-3 py-2.5 text-[12.5px] leading-relaxed text-amber">Pumps that count more than left the tanks are not always real profit. Have the pumps and dipsticks checked.</div>}
          {worst.length > 0 && (
            <div className="mt-3">
              <div className="text-[12.5px] font-bold text-ink-2">Days with the biggest loss</div>
              {worst.map((d, i) => <Sub key={i} left={`${niceDate(d.date)}, ${d.product}`} note={`${qty(d.product, d.qty)} lost`} right={minus(d.value)} tone="text-red" />)}
            </div>
          )}
        </div>
      </Card>

      <Card title="Profit by product" note="Before losses, expenses and salaries.">
        {rows.map(p => (
          <div key={p.key} className="border-b border-surface px-4 py-3 last:border-b-0">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-[13.5px] font-extrabold text-ink">{NAMES[p.key]}</span>
              <span className={`mono text-[14px] font-extrabold ${p.noCost && !p.cost ? "text-ink-3" : p.profit >= 0 ? "text-green" : "text-red"}`}>{p.noCost && !p.cost ? "No cost price" : signed(p.profit)}</span>
            </div>
            <div className="mt-1.5 grid grid-cols-3 gap-2 text-[12px] text-ink-3">
              <div>Sold at<div className="mono text-[13px] font-bold text-ink">{money(p.sell)}</div></div>
              <div>Cost<div className="mono text-[13px] font-bold text-ink">{p.buy ? money(p.buy) : "None"}</div></div>
              <div>Profit per {p.key === "LPG" ? "kg" : "litre"}<div className={`mono text-[13px] font-bold ${p.sell - p.buy >= 0 ? "text-ink" : "text-red"}`}>{p.buy ? signed(p.sell - p.buy) : "None"}</div></div>
            </div>
          </div>
        ))}
      </Card>

      {days.length > 0 && (
        <Card title="Day by day" note="Profit after fuel, losses, expenses and charges. Salaries are monthly, so they are not in the daily figures.">
          <div className="px-4 py-1">
            {(allDays ? days : days.slice(0, 7)).map(d => <Sub key={d.date} left={niceDate(d.date)} note={`Sales ${money(d.revenue)}`} right={signed(d.netProfit)} tone={d.netProfit >= 0 ? "text-green" : "text-red"} />)}
            {days.length > 7 && <button type="button" onClick={() => setAllDays(v => !v)} className="min-h-[44px] w-full text-[12.5px] font-bold text-ink-2 underline">{allDays ? "Show fewer days" : `Show all ${days.length} days`}</button>}
          </div>
        </Card>
      )}
    </div>
  )
}

/* One A4 page for the file: the same lines, no buttons, places to sign. */
export function PnLPrintDocument({ data }) {
  if (data.fuelSoldCost === undefined) return null
  const rows = perProduct(data), { top, below } = lines(data)
  const row = (label, value, strong, note) => (
    <tr key={label} style={{ borderBottom: "1px solid #D5DBE5", background: strong ? "#EEF2F8" : "transparent" }}>
      <td style={{ padding: "5px 8px", fontSize: strong ? 13 : 12 }} className={strong ? "font-extrabold" : ""}>{label}{note && <span style={{ fontSize: 10.5 }}> ({note})</span>}</td>
      <td style={{ padding: "5px 8px", textAlign: "right", whiteSpace: "nowrap", fontSize: strong ? 13 : 12 }} className="mono">{value}</td>
    </tr>
  )
  const th = { padding: "5px 8px", textAlign: "right", fontSize: 11, borderBottom: "2px solid #000" }, td = { padding: "5px 8px", textAlign: "right", fontSize: 11.5, whiteSpace: "nowrap", borderBottom: "1px solid #D5DBE5" }
  const missing = Object.values(data.costByProduct || {}).some(p => p.estQty > 0 || p.noCostQty > 0)
  return (
    <div className="print-document hidden print:block">
      <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: 14 }}><tbody>
        {top.map(l => row(l.label, l.value, false, l.id === "lub" ? l.note : ""))}
        {row("Gross profit", signed(data.grossProfit), true)}
        {below.map(l => row(l.label, l.value, false, l.note))}
        {row("Net profit", signed(data.netProfit), true, `${data.margin}% of sales`)}
      </tbody></table>
      <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: 14 }}>
        <thead><tr>{["Product", "Sold", "Sales", "Cost", "Gross profit", "Short on delivery", "Tank difference"].map((h, i) => <th key={h} style={{ ...th, textAlign: i ? "right" : "left" }}>{h}</th>)}</tr></thead>
        <tbody>{rows.map(p => (
          <tr key={p.key}>
            <td style={{ ...td, textAlign: "left" }}>{p.key}</td><td style={td}>{qty(p.key, p.sold)}</td><td style={td}>{money(p.sales)}</td><td style={td}>{money(p.cost)}</td><td style={td}>{signed(p.profit)}</td>
            <td style={td}>{qty(p.key, data.oilLossByProduct?.[p.key]?.litres || 0)}</td><td style={td}>{p.tankQty > 0 ? `${qty(p.key, p.tankQty)} lost` : p.tankQty < 0 ? `${qty(p.key, -p.tankQty)} extra` : "None"}</td>
          </tr>))}</tbody>
      </table>
      <div style={{ fontSize: 11.5, marginBottom: 6 }}>Fuel bought {money(data.stockBought)}. Still in the tanks, about {money(data.stockLeftValue)}.</div>
      {missing && <div style={{ fontSize: 11.5, marginBottom: 6 }}>Not final: some fuel sold has no cost price, so part of the cost is estimated or missing.</div>}
      <div style={{ display: "flex", gap: 40, marginTop: 44 }}>
        {["Prepared by", "Approved by"].map(l => <div key={l} style={{ flex: 1, borderTop: "1px solid #000", paddingTop: 5, fontSize: 11.5 }}>{l}, name, signature and date</div>)}
      </div>
    </div>
  )
}
