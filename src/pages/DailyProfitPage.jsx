import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"
import BootStall from "../components/ui/BootStall"
import { PrintHeader } from "../components/ui/PrintElements"
import { PageHeader } from "../components/ui/system/Ui"
import { DayCard, Money, PRODUCTS, ProductLines, qty, signed } from "../components/pnl/DayProfit"
import { getStation } from "../config/stations"
import { useAuth, dashboardPathFor } from "../hooks/useAuth"
import { usePageTitle } from "../hooks/usePageTitle"
import { toLocalISO } from "../utils/dateRange"
import { naira } from "../utils/format"
import { printReport } from "../utils/printDoc"
import { readJsonReply } from "../utils/readReply"
import { getToken } from "../utils/session"
import { activeStation } from "../utils/station"

/* The profit made each day, each week and each month. Every litre is matched to the
   delivery it came from, oldest fuel first. Salaries are monthly, so only the months
   carry them; the full monthly statement is on its own page. */

const SCRIPT_URL = import.meta.env.VITE_SCRIPT_URL
const ALLOWED = ["ceo", "owner", "gm"]
const at = d => new Date(`${d}T12:00:00`)
const short = d => at(d).toLocaleDateString("en-GB", { day: "numeric", month: "short" })
const longDay = d => at(d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })
const monthName = m => at(`${m}-15`).toLocaleDateString("en-GB", { month: "long", year: "numeric" })
const thisMonth = () => toLocalISO(new Date()).slice(0, 7)
const shift = (m, by) => { const d = at(`${m}-15`); d.setMonth(d.getMonth() + by); return toLocalISO(d).slice(0, 7) }
const daysIn = m => new Date(Number(m.slice(0, 4)), Number(m.slice(5)), 0).getDate()
const sundayOf = d => { const x = at(d); x.setDate(x.getDate() - x.getDay()); return toLocalISO(x) }
const plus = (d, n) => { const x = at(d); x.setDate(x.getDate() + n); return toLocalISO(x) }

/* Weeks and months are compared by the average day, because a station's first month
   or the current week is not a full one. */
function group(all, keyOf) {
  const map = new Map()
  all.forEach(x => {
    const k = keyOf(x.d)
    const g = map.get(k) || { key: k, days: 0, sales: 0, fuel: 0, margin: 0, lub: 0, expenses: 0, pos: 0, profit: 0, est: false, noCost: 0, by: {} }
    if (x.r > 0) g.days++
    g.sales += x.r; g.fuel += x.f; g.margin += x.m; g.lub += x.l; g.expenses += x.e; g.pos += x.c; g.profit += x.n; g.noCost += x.z || 0
    Object.entries(x.p || {}).forEach(([k, v]) => { const o = g.by[k] || (g.by[k] = [0, 0]); o[0] += v[0]; o[1] += v[1] })
    if (x.est) g.est = true
    map.set(k, g)
  })
  const list = [...map.values()].filter(g => g.days).sort((a, b) => (a.key < b.key ? -1 : 1))
  list.forEach((g, i) => {
    g.perDay = g.profit / g.days
    g.salesPerDay = g.sales / g.days
    const p = list[i - 1]
    g.growth = p && p.perDay > 0 ? (g.perDay - p.perDay) / p.perDay * 100 : null
    g.salesGrowth = p && p.salesPerDay > 0 ? (g.salesPerDay - p.salesPerDay) / p.salesPerDay * 100 : null
  })
  return list
}

const Growth = ({ v, word }) => v === null ? null : (
  <span className={`whitespace-nowrap text-[12px] font-bold ${v < 0 ? "text-red" : "text-green"}`}><i className={`bi ${v < 0 ? "bi-arrow-down-short" : "bi-arrow-up-short"}`} />{Math.abs(v) < 0.05 ? "0" : Math.abs(v).toFixed(Math.abs(v) < 10 ? 1 : 0)}% {word}</span>
)

/* One bar each, green up for profit and red down for a loss, on one scale. */
function Bars({ items, label }) {
  const top = Math.max(0, ...items.map(x => x.value)), low = Math.min(0, ...items.map(x => x.value)), span = top - low || 1
  const zero = top / span * 100
  return (
    <figure className="rounded-[16px] bg-white px-4 pb-3 pt-4 shadow-sm">
      <figcaption className="mb-3 text-[13.5px] font-extrabold text-ink">{label}</figcaption>
      <div className="relative h-[120px]" role="img" aria-label={items.map(x => `${x.name}: ${signed(x.value)}`).join(", ")}>
        <div className="absolute inset-x-0 border-t border-border" style={{ top: `${zero}%` }} />
        <div className="flex h-full gap-[3px]">
          {items.map(x => (
            <div key={x.name} title={`${x.name}: ${signed(x.value)}`} className="relative h-full min-w-0 flex-1">
              <div className={`absolute left-1/2 w-full max-w-[44px] -translate-x-1/2 ${x.value < 0 ? "rounded-b-[3px] bg-red" : "rounded-t-[3px] bg-green"}`}
                style={x.value < 0 ? { top: `${zero}%`, height: `${-x.value / span * 100}%` } : { bottom: `${100 - zero}%`, height: `${x.value / span * 100}%` }} />
            </div>
          ))}
        </div>
      </div>
      <div className="mt-1.5 flex justify-between text-[11.5px] text-ink-3"><span>{items[0].name}</span>{items.length > 1 && <span>{items[items.length - 1].name}</span>}</div>
    </figure>
  )
}

const Row = ({ label, value, strong, minus }) => (
  <div className={`flex items-baseline justify-between gap-3 py-1.5 text-[13px] ${strong ? "mt-1 border-t-2 border-navy pt-2.5" : ""}`}>
    <span className={strong ? "font-extrabold text-ink" : "text-ink-2"}>{label}</span>
    {strong ? <Money v={value} className="text-[15px]" /> : <span className={`mono font-bold ${minus || value < 0 ? "text-red" : "text-ink"}`}>{minus ? `− ${naira(Math.round(value))}` : signed(value)}</span>}
  </div>
)

function Build({ g, pay }) {
  return (
    <>
      <ProductLines by={g.by} />
      {!!g.lub && <Row label="Lubricants" value={g.lub} />}
      <Row label="Expenses" value={g.expenses} minus />
      <Row label="POS charges" value={g.pos} minus />
      {pay !== undefined && <Row label="Salaries" value={pay} minus />}
      <Row label={pay !== undefined ? "Net profit" : "Profit"} value={g.profit - (pay || 0)} strong />
    </>
  )
}

function Period({ g, name, note, pay, word }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="border-b border-surface last:border-b-0">
      <button type="button" aria-expanded={open} onClick={() => setOpen(v => !v)} className="flex min-h-[64px] w-full items-center gap-3 px-4 py-3 text-left">
        <span className="min-w-0 flex-1">
          <span className="block text-[14px] font-extrabold text-ink">{name} <i className={`bi bi-chevron-down text-[10px] text-ink-4 transition-transform ${open ? "inline-block rotate-180" : ""}`} /></span>
          <span className="block text-[12px] text-ink-3">{note}</span>
        </span>
        <span className="flex-shrink-0 text-right">
          <Money v={g.profit - (pay || 0)} className="block text-[15px]" />
          <Growth v={g.growth} word={word} />
        </span>
      </button>
      {open && (
        <div className="bg-surface px-4 py-3">
          <div className="mb-2 grid grid-cols-2 gap-3 text-[12px] text-ink-3">
            <div>Sales<div className="mono text-[13px] font-bold text-ink">{naira(Math.round(g.sales))}</div><Growth v={g.salesGrowth} word={word} /></div>
            <div>Average profit a day<div className="mono text-[13px] font-bold text-ink">{signed(g.perDay)}</div>{pay !== undefined && <div className="text-[11.5px]">before salaries</div>}</div>
          </div>
          <Build g={g} pay={pay} />
        </div>
      )}
    </div>
  )
}

/* What the coming month looks like if the last 30 selling days carry on. */
function Projection({ all, salaries, months }) {
  const sold = all.filter(x => x.r > 0).slice(-30)
  if (sold.length < 7) return null
  const from = sold[0].d, recent = all.filter(x => x.d >= from)
  const avg = k => recent.reduce((t, x) => t + x[k], 0) / sold.length
  const last = months[months.length - 1], now = last.key, left = Math.max(0, daysIn(now) - Number(all[all.length - 1].d.slice(8)))
  const paid = Object.keys(salaries).sort()
  /* December's pay can hold a 13th month, so a normal month's pay is the one to expect. */
  const usual = paid.filter(m => !m.endsWith("-12")).pop() || paid[paid.length - 1]
  /* A month whose payroll is only partly approved still has the rest to pay. */
  const pay = m => Math.max(salaries[m] || 0, salaries[usual] || 0)
  const next = shift(now, 1)
  const cards = [
    ...(left > 0 ? [{ name: monthName(now), note: `${last.days} days so far and ${left} to go`, sales: last.sales + avg("r") * left, profit: last.profit + avg("n") * left, pay: pay(now) }] : []),
    { name: monthName(next), note: `${daysIn(next)} days`, sales: avg("r") * daysIn(next), profit: avg("n") * daysIn(next), pay: pay(next) },
  ]
  return (
    <section className="overflow-hidden rounded-[16px] bg-white shadow-sm" data-testid="projection">
      <div className="border-b border-surface px-4 py-3">
        <h2 className="text-[14.5px] font-extrabold text-ink">What to expect</h2>
        <p className="mt-0.5 text-[12px] leading-relaxed text-ink-3">If sales, prices and expenses stay like the last {sold.length} days of business: {naira(Math.round(avg("r")))} of sales and {signed(avg("n"))} profit a day. An estimate, not a promise.</p>
      </div>
      {cards.map(c => (
        <div key={c.name} className="border-b border-surface px-4 py-3 last:border-b-0">
          <div className="flex items-baseline justify-between gap-3"><span className="text-[13.5px] font-extrabold text-ink">{c.name}</span><span className="text-[12px] text-ink-3">{c.note}</span></div>
          <Row label="Sales" value={c.sales} />
          <Row label="Profit before salaries" value={c.profit} />
          <Row label="Salaries" value={c.pay} minus />
          <Row label="Net profit" value={c.profit - c.pay} strong />
        </div>
      ))}
    </section>
  )
}

/* Names what is missing, so somebody can go and enter it. For one month: the deliveries of
   that month with no price, and any older one still being sold in it. */
function NotFinal({ data, month, days, onOpen }) {
  const [all, setAll] = useState(false)
  const used = new Set(days.flatMap(d => d.products.flatMap(x => x.lots.filter(l => l.est).map(l => `${l.delivered}${x.product}`))))
  const prices = (data.unpriced || []).filter(x => !month || x.date.slice(0, 7) === month || used.has(`${x.date}${x.product}`))
  const gone = (data.noDelivery || []).filter(x => !month || x.month === month)
  if (!prices.length && !gone.length) return null
  const span = x => (x.from === x.to ? `on ${short(x.from)}` : `between ${short(x.from)} and ${short(x.to)}`)
  return (
    <div className="rounded-[14px] bg-amber-light px-4 py-3 text-[12.5px] leading-relaxed text-amber" data-testid="not-final">
      <strong>Not final.</strong> The nearest known price is used for the fuel below until the real one is entered.
      {prices.length > 0 && (
        <>
          <div className="mt-2 font-extrabold">{prices.length} deliver{prices.length === 1 ? "y has" : "ies have"} no buying price</div>
          <ul className="list-disc pl-5">{(all ? prices : prices.slice(0, 8)).map((x, i) => <li key={i}>{longDay(x.date)}, {x.product}, {qty(x.product, x.litres)}{x.supplier ? `, ${x.supplier}` : ""}</li>)}</ul>
          {prices.length > 8 && <button type="button" onClick={() => setAll(v => !v)} className="min-h-[44px] font-bold underline">{all ? "Show fewer" : `Show all ${prices.length}`}</button>}
        </>
      )}
      {gone.length > 0 && (
        <>
          <div className="mt-2 font-extrabold">Sold with no delivery recorded</div>
          <ul className="list-disc pl-5">{gone.slice(0, all || month ? undefined : 8).map((x, i) => <li key={i}>{qty(x.product, x.litres)} of {x.product}, sold {span(x)}</li>)}</ul>
          <div>Stock went into the tank that was never entered as a delivery.</div>
        </>
      )}
      <button type="button" onClick={onOpen} className="mt-1 min-h-[44px] font-extrabold underline">Open Discharge</button>
    </div>
  )
}

function PrintTable({ head, rows, foot }) {
  const cell = i => ({ padding: "4px 3px", fontSize: 8.8, letterSpacing: 0, textTransform: "none", textAlign: i ? "right" : "left", whiteSpace: "nowrap", borderBottom: "1px solid #D5DBE5" })
  return (
    <div className="print-document hidden print:block">
      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead><tr>{head.map((h, i) => <th key={h} style={{ ...cell(i), borderBottom: "2px solid #000", fontWeight: 800 }}>{h}</th>)}</tr></thead>
        <tbody>
          {rows.map((r, i) => <tr key={i} style={{ breakInside: "avoid" }}>{r.map((v, j) => <td key={j} style={cell(j)}>{v}</td>)}</tr>)}
          {foot && <tr>{foot.map((v, j) => <td key={j} style={{ ...cell(j), borderTop: "2px solid #000", borderBottom: "none", fontWeight: 800, background: "#EEF2F8" }}>{v}</td>)}</tr>}
        </tbody>
      </table>
      <div style={{ fontSize: 10.5, marginTop: 8 }}>All amounts are in naira. Oldest fuel is sold first. Profit is selling less buying. Margin is what the pumps sold more, or less, than left the tanks.</div>
    </div>
  )
}

export default function DailyProfitPage() {
  const auth = useAuth({ requireAuth: true })
  const navigate = useNavigate()
  const station = getStation(activeStation())
  usePageTitle(`Daily Profit — ${station.name}`)
  const [view, setView] = useState("day")
  const [month, setMonth] = useState(thisMonth)
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const allowed = ALLOWED.includes(auth.role)

  const load = useCallback(async () => {
    if (!allowed) return
    setLoading(true)
    setError("")
    try {
      const url = new URL(SCRIPT_URL)
      Object.entries({ action: "getDailyProfit", station: activeStation(), month, username: auth.username, token: getToken() }).forEach(([k, v]) => url.searchParams.set(k, v))
      const res = await fetch(url.toString(), { method: "GET", redirect: "follow" }).then(readJsonReply)
      if (res.ok) setData(res)
      else setError(/unknown action/i.test(String(res.error || "")) ? "This page needs the latest Code file. Deploy it in Apps Script, then try again." : res.error || "The figures could not be loaded.")
    } catch {
      setError("Could not reach the server. Check your connection and try again.")
    } finally {
      setLoading(false)
    }
  }, [allowed, month, auth.username])

  useEffect(() => { load() }, [load])

  const weeks = useMemo(() => group(data?.all || [], sundayOf), [data])
  const months = useMemo(() => group(data?.all || [], d => d.slice(0, 7)), [data])

  if (auth.loading || !auth.user) return <BootStall />
  if (!allowed) return <div className="flex min-h-screen items-center justify-center text-[14px] font-bold text-ink">Only the CEO and GM can open this page.</div>

  const ready = !loading && !error && data
  const days = ready ? data.days : []
  const total = months.find(m => m.key === data?.month)
  const weekName = k => `${short(k)} to ${short(plus(k, 6))}`
  const shown = view === "day" ? days : view === "week" ? weeks : months
  const noCost = view === "day" ? total?.noCost || 0 : shown.reduce((t, g) => t + g.noCost, 0)
  const guessed = view === "day" ? days.some(d => d.est) : shown.some(g => g.est)
  const n0 = v => signed(v).replace("₦", "")
  /* Petrol, diesel and gas each keep their own columns on paper too. */
  const sold = PRODUCTS.filter(([k]) => k !== "OTHER" && months.some(g => g.by[k])).map(([k]) => k), lubs = months.some(g => Math.round(g.lub))
  const heads = [...sold.flatMap(k => [`${k} profit`, `${k} margin`]), ...(lubs ? ["Lubes"] : []), "Expenses", "POS"]
  const cells = g => [...sold.flatMap(k => (g.by[k] || [0, 0]).map(n0)), ...(lubs ? [n0(g.lub)] : []), n0(g.expenses), n0(g.pos)]
  const byDay = d => ({ by: Object.fromEntries(d.products.map(x => [x.product, [x.fuelProfit, x.marginValue]])), lub: d.lubricants, expenses: d.expenses, pos: d.pos })

  const paper = !ready || !shown.length ? null
    : view === "day" ? { head: ["Date", "Sales", ...heads, "Total"], rows: days.map(d => [longDay(d.date), n0(d.revenue), ...cells(byDay(d)), n0(d.profit)]), foot: total && ["Total", n0(total.sales), ...cells(total), n0(total.profit)] }
    : view === "week" ? { head: ["Week", "Sales", ...heads, "Total"], rows: weeks.map(g => [weekName(g.key), n0(g.sales), ...cells(g), n0(g.profit)]) }
    : { head: ["Month", "Sales", ...heads, "Salaries", "Net"], rows: months.map(g => [at(`${g.key}-15`).toLocaleDateString("en-GB", { month: "short", year: "numeric" }), n0(g.sales), ...cells(g), n0(data.salaries[g.key] || 0), n0(g.profit - (data.salaries[g.key] || 0))]) }

  const print = async () => {
    const res = await printReport([".print-header", ".print-document"], `${{ day: "Daily", week: "Weekly", month: "Monthly" }[view]}-Profit-${station.short}${view === "day" ? `-${month}` : ""}.pdf`)
    if (!res.ok) setError(res.error)
  }

  return (
    <div className="min-h-screen bg-pagebg pb-16 print:min-h-0 print:pb-0">
      <main className="mso-mobile-page-space print-release mx-auto w-full max-w-[820px] px-4 py-6 md:px-7 lg:py-8">
        {paper && (<><PrintHeader title={{ day: "Daily Profit", week: "Weekly Profit", month: "Monthly Profit" }[view]} subtitle={`${station.name}${view === "day" ? `, ${monthName(month)}` : ""}`} /><PrintTable {...paper} /></>)}
        <div className="print-screen">
          <PageHeader title="Daily profit" description={station.legalName} back onBack={() => navigate(dashboardPathFor({ role: auth.role, station: auth.station }))} />

          <div className="mb-3 grid grid-cols-3 gap-2">
            {[["day", "Daily"], ["week", "Weekly"], ["month", "Monthly"]].map(([k, l]) => (
              <button key={k} type="button" aria-pressed={view === k} onClick={() => setView(k)} className={`min-h-[44px] rounded-[10px] border text-[13px] font-extrabold ${view === k ? "border-navy bg-navy text-white" : "border-border bg-white text-ink-2"}`}>{l}</button>
            ))}
          </div>
          {view === "day" && (
            <div className="mb-3 flex items-center justify-between rounded-[12px] border border-border bg-white">
              <button type="button" aria-label="Month before" onClick={() => setMonth(m => shift(m, -1))} className="flex h-11 w-11 items-center justify-center text-ink-2"><i className="bi bi-chevron-left" /></button>
              <span className="text-[14px] font-extrabold text-ink">{monthName(month)}</span>
              <button type="button" aria-label="Month after" disabled={month >= thisMonth()} onClick={() => setMonth(m => shift(m, 1))} className="flex h-11 w-11 items-center justify-center text-ink-2 disabled:opacity-30"><i className="bi bi-chevron-right" /></button>
            </div>
          )}

          {loading && <div className="flex justify-center py-12"><span className="h-6 w-6 animate-spin-fast rounded-full border-2 border-cyan/20 border-t-cyan" /></div>}
          {!loading && error && (
            <div role="alert" className="rounded-[16px] bg-white px-5 py-8 text-center shadow-sm">
              <div className="text-[13.5px] font-semibold text-ink">{error}</div>
              <button type="button" onClick={load} className="mt-4 min-h-[44px] rounded-full bg-navy px-6 text-[13px] font-bold text-white">Try again</button>
            </div>
          )}
          {ready && !shown.length && <div className="rounded-[16px] bg-white px-5 py-8 text-center text-[13.5px] text-ink-2 shadow-sm">Nothing recorded for {view === "day" ? monthName(month) : "this station"} yet.</div>}

          {ready && shown.length > 0 && (
            <div className="space-y-3">
              {noCost >= 1 && <div className="rounded-[14px] bg-red-light px-4 py-3 text-[12.5px] leading-relaxed text-red"><strong>The profit is too high.</strong> {naira(Math.round(noCost))} of these sales have no buying price at all, so the whole amount is counted as profit. Add the price under Discharge.</div>}
              {guessed && <NotFinal data={data} month={view === "day" ? data.month : ""} days={days} onOpen={() => navigate(`/discharge/${activeStation()}`)} />}

              {view === "day" && total && (
                <section className="rounded-[16px] bg-white px-4 py-3 shadow-sm" data-testid="month-total">
                  <h2 className="text-[14.5px] font-extrabold text-ink">{monthName(data.month)}, {total.days} day{total.days === 1 ? "" : "s"}</h2>
                  <p className="mb-1 text-[12px] text-ink-3">Before salaries. Average {signed(total.perDay)} a day.</p>
                  <Build g={total} />
                  <button type="button" onClick={() => navigate(`/pnl/${activeStation()}`)} className="mt-1 min-h-[44px] text-[12.5px] font-bold text-ink-2 underline">Open the monthly Profit and Loss</button>
                </section>
              )}
              {shown.length > 1 && <Bars label={{ day: "Profit each day", week: "Profit each week", month: "Net profit each month" }[view]}
                items={(view === "day" ? days.map(d => ({ name: longDay(d.date), value: d.profit })) : view === "week" ? weeks.slice(-12).map(g => ({ name: weekName(g.key), value: g.profit })) : months.slice(-12).map(g => ({ name: monthName(g.key), value: g.profit - (data.salaries[g.key] || 0) })))} />}

              {view === "day" && [...days].reverse().map((d, i) => <DayCard key={d.date} day={d} start={i === 0} />)}
              {view === "week" && (
                <section className="overflow-hidden rounded-[16px] bg-white shadow-sm" data-testid="weeks">
                  <p className="border-b border-surface px-4 py-3 text-[12px] leading-relaxed text-ink-3">Sunday to Saturday, before salaries. The percentage compares the average day with the week before.</p>
                  {[...weeks].reverse().map(g => <Period key={g.key} g={g} name={weekName(g.key)} note={`${g.days} day${g.days === 1 ? "" : "s"}, sales ${naira(Math.round(g.sales))}`} word="vs week before" />)}
                </section>
              )}
              {view === "month" && (
                <>
                  <Projection all={data.all} salaries={data.salaries} months={months} />
                  <section className="overflow-hidden rounded-[16px] bg-white shadow-sm" data-testid="months">
                    <p className="border-b border-surface px-4 py-3 text-[12px] leading-relaxed text-ink-3">After salaries. The percentage compares the average day, before salaries, with the month before.</p>
                    {[...months].reverse().map(g => <Period key={g.key} g={g} name={monthName(g.key)} note={`${g.days} day${g.days === 1 ? "" : "s"}${data.salaries[g.key] ? "" : ", no approved payroll"}`} pay={data.salaries[g.key] || 0} word="vs month before" />)}
                  </section>
                </>
              )}
              <button type="button" onClick={print} className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-[12px] border border-border bg-white text-[12.5px] font-bold text-ink-2"><i className="bi bi-printer" /> Print or save PDF</button>
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
