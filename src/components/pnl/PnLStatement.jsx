import React, { useState } from "react"
import { naira, litres, litresValue } from "../../utils/format"
import { monthLabel } from "../../utils/payMonth"
import { DeliveryPrint } from "./DeliveryProfit"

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

const Note = ({ children }) => <div className="py-2 text-[12.5px] leading-relaxed text-ink-3">{children}</div>
const unitOf = l => (l.kind === "LPG" ? " kg" : "L")
const amt = (v, u) => `${litresValue(v)}${u}`

/* A long list opens with its first ten rows, so the page stays quick on a phone. */
function More({ items, row, word }) {
  const [all, setAll] = useState(false)
  return (
    <>
      {(all ? items : items.slice(0, 10)).map(row)}
      {items.length > 10 && <button type="button" onClick={() => setAll(v => !v)} className="min-h-[44px] w-full text-[12.5px] font-bold text-ink-2 underline">{all ? "Show fewer" : `Show all ${items.length} ${word}`}</button>}
    </>
  )
}

/* Every delivery that came short (or over): what was ordered, what came, what it cost. */
function ShortReport({ data }) {
  const list = (data.dischargeLines || []).filter(l => l.shortageLitres)
  if (!list.length) return <Note>Every delivery in this period came complete.</Note>
  const bySupplier = Object.values(list.reduce((a, l) => {
    const k = l.supplier || "No supplier", x = a[k] || (a[k] = { name: k, fuel: 0, gas: 0, value: 0, n: 0, unpriced: 0 })
    x.n++; x[l.kind === "LPG" ? "gas" : "fuel"] += l.shortageLitres; x.value += l.shortageAmount || 0; if (!l.priced) x.unpriced++
    return a
  }, {})).sort((a, b) => b.fuel - a.fuel)
  return (
    <>
      <Note>Ordered litres less litres received, times the cost price.</Note>
      <div className="pt-1 text-[12.5px] font-extrabold text-ink">By supplier</div>
      {bySupplier.map(x => <Sub key={x.name} left={x.name} note={`${[x.fuel && `${amt(Math.abs(x.fuel), "L")} ${x.fuel > 0 ? "short" : "extra"}`, x.gas && `${amt(Math.abs(x.gas), " kg")} ${x.gas > 0 ? "short" : "extra"}`].filter(Boolean).join(", ") || "Evens out"} on ${x.n} tank${x.n === 1 ? "" : "s"}${x.unpriced ? `, ${x.unpriced} with no price` : ""}`} right={x.unpriced === x.n ? "No price" : minus(x.value)} tone={x.value > 0 ? "text-red" : x.value < 0 ? "text-green" : "text-ink-3"} />)}
      <div className="pt-3 text-[12.5px] font-extrabold text-ink">Every delivery</div>
      <More items={list} word="deliveries" row={(l, i) => (
        <div key={i} className="border-b border-border py-2.5 last:border-b-0">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 text-[12.5px]"><span className="font-bold text-ink">{niceDate(l.date)}, {l.product}</span><span className="block text-[11.5px] text-ink-3">{[l.supplier, l.driver && `Driver ${l.driver}`, l.truck, l.waybill && `Waybill ${l.waybill}`].filter(Boolean).join(", ") || "No supplier"}</span></div>
            <span className={`mono flex-shrink-0 text-[12.5px] font-bold ${l.priced ? (l.shortageAmount > 0 ? "text-red" : "text-green") : "text-ink-3"}`}>{l.priced ? minus(l.shortageAmount) : "No price"}</span>
          </div>
          <div className="mt-1.5 grid grid-cols-4 gap-2 text-[11.5px] text-ink-3">
            {[["Ordered", l.ordered ? amt(l.ordered, unitOf(l)) : "Not typed"], ["Received", amt(l.litres, unitOf(l))], [l.shortageLitres > 0 ? "Short" : "Extra", amt(Math.abs(l.shortageLitres), unitOf(l))], ["Price", l.price > 0 ? money(l.price) : "None"]].map(([k, v], j) => (
              <div key={k}>{k}<div className={`mono text-[12px] font-bold ${j === 2 ? (l.shortageLitres > 0 ? "text-red" : "text-green") : "text-ink"}`}>{v}</div></div>
            ))}
          </div>
        </div>
      )} />
    </>
  )
}

/* Every day the tanks and the pumps disagreed. */
function TankReport({ data }) {
  const list = [...(data.tankDays || [])].sort((a, b) => b.date.localeCompare(a.date) || a.product.localeCompare(b.product))
  if (!list.length) return <Note>Dips and pumps match on every day.</Note>
  return (
    <>
      <Note>What left the tanks by the dips, compared with what the pumps sold.</Note>
      <More items={list} word="entries" row={(d, i) => (
        <div key={i} className="border-b border-border py-2.5 last:border-b-0">
          <div className="flex items-start justify-between gap-3 text-[12.5px]"><span className="font-bold text-ink">{niceDate(d.date)}, {d.product}</span><span className={`mono flex-shrink-0 font-bold ${d.value > 0 ? "text-red" : d.value < 0 ? "text-green" : "text-ink-3"}`}>{minus(d.value)}</span></div>
          <div className="mt-1.5 grid grid-cols-3 gap-2 text-[11.5px] text-ink-3">
            {[["Left tanks", qty(d.product, d.left)], ["Pumps sold", qty(d.product, d.sold)], [d.qty > 0 ? "Lost" : "Extra", qty(d.product, Math.abs(d.qty))]].map(([k, v], j) => <div key={k}>{k}<div className={`mono text-[12px] font-bold ${j === 2 ? (d.qty > 0 ? "text-red" : "text-green") : "text-ink"}`}>{v}</div></div>)}
          </div>
        </div>
      )} />
    </>
  )
}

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
          {data.dischargeLines?.length > 0 && <div className="pt-3 text-[12.5px] font-extrabold text-ink">Every delivery bought</div>}
          <More items={data.dischargeLines || []} word="deliveries" row={(l, i) => <Sub key={i} left={`${niceDate(l.date)}, ${l.product}`} note={`${l.supplier || "No supplier"}: ${amt(l.litres, unitOf(l))}${l.price > 0 ? ` at ${money(l.price)}` : ""}`} right={l.priced ? money(l.total) : "No price"} />} />
        </Line>
        {lub && <Line item={lub} open={open === "lub"} onToggle={toggle("lub")}>
          <More items={data.lubricant.lines || []} word="products" row={(l, i) => <Sub key={i} left={l.product} note={`${l.units} sold, ${money(l.sales)}`} right={l.cost > 0 ? signed(l.sales - l.cost * l.units) : "No cost price"} />} />
        </Line>}
        <Total label="Gross profit" note={pct} value={signed(data.grossProfit)} good={data.grossProfit >= 0} />
        <Line item={at(below, "tank")} open={open === "tank"} onToggle={toggle("tank")}><TankReport data={data} /></Line>
        <Line item={at(below, "short")} open={open === "short"} onToggle={toggle("short")}><ShortReport data={data} /></Line>
        <Line item={at(below, "exp")} open={open === "exp"} onToggle={toggle("exp")}>
          {data.expenseLines?.some(l => !l.salary) ? <More items={data.expenseLines.filter(l => !l.salary)} word="expenses" row={(l, i) => <Sub key={i} left={l.description || "No description"} note={niceDate(l.date)} right={money(l.amount)} />} /> : <div className="py-2 text-[12.5px] text-ink-3">No expenses recorded.</div>}
        </Line>
        <Line item={at(below, "pos")} open={open === "pos"} onToggle={toggle("pos")}>
          {data.posLines?.length ? <More items={[...data.posLines].reverse()} word="days" row={(l, i) => <Sub key={i} left={niceDate(l.date)} note={`On POS sales of ${money(l.sales)}`} right={money(l.amount)} />} /> : <Note>No charges recorded.</Note>}
        </Line>
        <Line item={at(below, "pay")} open={open === "pay"} onToggle={toggle("pay")}>
          {(data.salaryLines || []).map(l => <Sub key={l.month} left={monthLabel(l.month)} note={`${l.staff} staff${l.days < l.ofDays ? `, ${l.days} of ${l.ofDays} days` : ""}`} right={money(l.amount)} />)}
          {data.expenseLines?.some(l => l.salary) && <div className="pt-3 text-[12.5px] font-extrabold text-ink">Salaries typed in Expenses{data.salaryFromExpenses ? "" : ", not counted again"}</div>}
          {(data.expenseLines || []).filter(l => l.salary).map((l, i) => <Sub key={i} left={l.description} note={niceDate(l.date)} right={money(l.amount)} tone={data.salaryFromExpenses ? "" : "text-ink-3"} />)}
          {!data.salaryLines?.length && !data.expenseLines?.some(l => l.salary) && <Note>Nothing recorded for this period.</Note>}
        </Line>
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
              <button type="button" aria-expanded={open === "shortlist"} onClick={toggle("shortlist")} className="min-h-[44px] text-[12.5px] font-bold text-ink-2 underline">{open === "shortlist" ? "Hide the report" : "See the full report"}</button>
              {open === "shortlist" && <ShortReport data={data} />}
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

function PrintTable({ title, head, rows, left }) {
  const cell = i => ({ padding: "3px 6px", fontSize: 10.5, textAlign: i < left ? "left" : "right", whiteSpace: i === 2 && left === 3 ? "normal" : "nowrap", borderBottom: "1px solid #D5DBE5" })
  return (
    <div style={{ marginTop: 18 }}>
      <div className="font-extrabold" style={{ fontSize: 12.5, marginBottom: 4 }}>{title}</div>
      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead><tr>{head.map((x, i) => <th key={x} style={{ ...cell(i), borderBottom: "2px solid #000" }}>{x}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i} style={{ breakInside: "avoid" }}>{r.map((v, j) => <td key={j} style={cell(j)}>{v}</td>)}</tr>)}</tbody>
      </table>
    </div>
  )
}

/* For the file: the statement first, then every short delivery and tank difference. */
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
  const shorts = (data.dischargeLines || []).filter(l => l.shortageLitres).sort((a, b) => a.date.localeCompare(b.date))
  const tanks = [...(data.tankDays || [])].sort((a, b) => a.date.localeCompare(b.date))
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
      <DeliveryPrint data={data} />
      {shorts.length > 0 && <PrintTable title="Short on delivery, every delivery" head={["Date", "Tank", "Supplier and driver", "Ordered", "Received", "Short", "Price", "Value"]} left={3}
        rows={shorts.map(l => [niceDate(l.date), l.product, [l.supplier, l.driver].filter(Boolean).join(", "), l.ordered ? amt(l.ordered, unitOf(l)) : "Not typed", amt(l.litres, unitOf(l)), `${l.shortageLitres < 0 ? "Extra " : ""}${amt(Math.abs(l.shortageLitres), unitOf(l))}`, l.price > 0 ? money(l.price) : "None", l.priced ? minus(l.shortageAmount) : "No price"])} />}
      {tanks.length > 0 && <PrintTable title="Tank difference, by day" head={["Date", "Product", "Left tanks", "Pumps sold", "Difference", "Value"]} left={2}
        rows={tanks.map(d => [niceDate(d.date), d.product, qty(d.product, d.left), qty(d.product, d.sold), `${qty(d.product, Math.abs(d.qty))} ${d.qty > 0 ? "lost" : "extra"}`, minus(d.value)])} />}
      <div className="print-avoid-break" style={{ display: "flex", gap: 40, marginTop: 44 }}>
        {["Prepared by", "Approved by"].map(l => <div key={l} style={{ flex: 1, borderTop: "1px solid #000", paddingTop: 5, fontSize: 11.5 }}>{l}, name, signature and date</div>)}
      </div>
    </div>
  )
}
