import React, { useCallback, useEffect, useMemo, useState } from "react"
import BootStall from "../components/ui/BootStall"
import { getStation } from "../config/stations"
import { useNavigate } from "react-router-dom"
import SafeAreaDebug from "../components/ui/SafeAreaDebug"
import { useAuth, dashboardPathFor } from "../hooks/useAuth"
import { usePageTitle } from "../hooks/usePageTitle"
import { naira, litres, litresValue } from "../utils/format"
import { getToken } from "../utils/session"
import { readJsonReply } from "../utils/readReply"
import { toLocalISO } from "../utils/dateRange"
import { monthLabel } from "../utils/payMonth"
import { PrintHeader } from "../components/ui/PrintElements"
import { printReport } from "../utils/printDoc"
import DeliveryProfit, { LitresSold } from "../components/pnl/DeliveryProfit"
import PnLStatement, { PnLPrintDocument } from "../components/pnl/PnLStatement"
import { PageHeader, SectionHeader, StatCard, StatusBadge, DataToolbar, EmptyState } from "../components/ui/system/Ui"

const SCRIPT_URL = import.meta.env.VITE_SCRIPT_URL
/* The station now comes from the signed-in user's session, not from a
   build-time env var — one deployment serves both MSO and M&M. */
import { activeStation } from "../utils/station"

/* Local calendar date, NOT d.toISOString() — that works in UTC and made "September" ask for 31 Aug – 29 Sep
   for anyone in Nigeria (UTC+1). See utils/dateRange.js. */
const toISO = toLocalISO

/* Confirmed directly: the date picker should be structured, not a
   freeform "pick any two dates" pair — Week always runs Sunday to
   Saturday, Month always runs the 1st to the actual last day (28-31,
   whichever the month has), Year runs Jan 1 to Dec 31. offset moves
   backward/forward by whole periods from the current one (0 = this
   week/month/year, -1 = the previous one, etc.), the same pattern as
   a calendar app's prev/next arrows. */
function rangeFor(mode, offset) {
  const today = new Date()
  if (mode === "week") {
    const ref = new Date(today)
    ref.setDate(ref.getDate() + offset * 7)
    const sun = new Date(ref)
    sun.setDate(sun.getDate() - sun.getDay())
    const sat = new Date(sun)
    sat.setDate(sat.getDate() + 6)
    return {
      from: toISO(sun), to: toISO(sat),
      label: `${sun.toLocaleDateString("en-GB", { day: "numeric", month: "short" })} – ${sat.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`,
    }
  }
  if (mode === "year") {
    const y = today.getFullYear() + offset
    return { from: `${y}-01-01`, to: `${y}-12-31`, label: String(y), subLabel: "1 Jan – 31 Dec" }
  }
  // month
  const ref = new Date(today.getFullYear(), today.getMonth() + offset, 1)
  const first = new Date(ref.getFullYear(), ref.getMonth(), 1)
  const last = new Date(ref.getFullYear(), ref.getMonth() + 1, 0)
  return {
    from: toISO(first), to: toISO(last),
    label: ref.toLocaleDateString("en-GB", { month: "long", year: "numeric" }),
    subLabel: `1 – ${last.getDate()} ${ref.toLocaleDateString("en-GB", { month: "short" })}`,
  }
}

function getAPI(action, extra = {}) {
  if (!SCRIPT_URL) return Promise.resolve({ ok: false })
  const url = new URL(SCRIPT_URL)
  url.searchParams.set("action", action)
  url.searchParams.set("station", activeStation())
  Object.entries(extra).forEach(([k, v]) => url.searchParams.set(k, v))
  /* readJsonReply, not r.json(): when Google answers with an error page instead of data, Safari's r.json() fails
     with "The string did not match the expected pattern". This turns that into a plain-English reason. */
  return fetch(url.toString(), { method: "GET", redirect: "follow" }).then(readJsonReply)
}

function SummaryRow({ label, value, tone, hint, expandable, open, onToggle, children }) {
  const toneClass = tone === "green" ? "text-green" : tone === "red" ? "text-red" : "text-navy"
  return (
    <div className="overflow-hidden rounded-[16px] bg-white shadow-sm">
      {expandable ? (
        <button type="button" onClick={onToggle} className="flex w-full items-center justify-between px-4 py-3 text-left">
          <div className="flex items-center gap-2">
            <div className="text-[12.5px] font-bold text-ink">{label}</div>
            <i className={`bi bi-chevron-down text-[10px] text-ink-4 transition-transform ${open ? "rotate-180" : ""}`} />
          </div>
          <div className={`mono text-[15px] font-extrabold ${toneClass}`}>{value}</div>
        </button>
      ) : (
        <div className="flex items-center justify-between px-4 py-3">
          <div className="text-[12.5px] font-bold text-ink">{label}</div>
          <div className={`mono text-[15px] font-extrabold ${toneClass}`}>{value}</div>
        </div>
      )}
      {hint && <div className="border-t border-surface px-4 py-2.5 text-[12px] text-ink-4">{hint}</div>}
      {expandable && open && <div className="border-t border-surface bg-surface">{children}</div>}
    </div>
  )
}

/* PMS, AGO and LPG each get their own line for the selected period (week, month or year), then a total.
   Before this the page showed ONE litres figure that added all three together — which put LPG's kilograms
   into the litres and hid how each product was doing.
   "Margin" is the same daily figure the Summary page shows: what the pumps sold minus what the tank dip
   says left the tank, summed over the period. Positive means the pumps sold more than the tank lost.
   Litres and kilograms are never added together — only money is totalled. */
const PRODUCT_META = [
  { key: "PMS", label: "PMS", sub: "Petrol", pill: "bg-cyan/10 text-cyan" },
  { key: "AGO", label: "AGO", sub: "Diesel", pill: "bg-navy/10 text-navy" },
  { key: "LPG", label: "LPG", sub: "Gas · sold by kg", pill: "bg-amber-light text-amber" },
]
const qty = (p, v) => (p.unit === "KG" ? `${litresValue(v)} kg` : litres(v))
const signed = (n, fmt) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${fmt(Math.abs(n))}`
const marginTone = n => (n > 0 ? "text-green" : n < 0 ? "text-red" : "text-ink-3")

function ProductBreakdown({ products, totals }) {
  const other = products.OTHER
  return (
    <div className="overflow-hidden rounded-[16px] bg-white shadow-sm" data-testid="product-breakdown">
      <div className="border-b border-surface px-4 py-3">
        <div className="text-[12.5px] font-bold text-ink">Sales & margin by product</div>
        <div className="mt-0.5 text-[11px] leading-relaxed text-ink-4">
          PMS, AGO and LPG kept separate for this period. Margin is what the pumps sold minus what the tank dip lost, added up from the daily records.
        </div>
      </div>
      {PRODUCT_META.map(m => {
        const p = products[m.key]
        if (!p) return null
        return (
          <div key={m.key} className="border-b border-surface px-4 py-3" data-testid={`product-${m.key}`}>
            <div className="mb-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${m.pill}`}>{m.label}</span>
                <span className="text-[11px] text-ink-4">{m.sub}</span>
              </div>
              <div className="mono text-[14px] font-extrabold text-navy">{naira(p.revenue)}</div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div><div className="text-[9.5px] font-bold uppercase tracking-wide text-ink-4">{p.unit === "KG" ? "Sold (kg)" : "Litres sold"}</div><div className="mono mt-0.5 text-[12.5px] font-bold text-ink">{qty(p, p.sold)}</div></div>
              <div><div className="text-[9.5px] font-bold uppercase tracking-wide text-ink-4">Margin</div><div className={`mono mt-0.5 text-[12.5px] font-bold ${marginTone(p.marginQty)}`}>{signed(p.marginQty, v => qty(p, v))}</div></div>
              <div><div className="text-[9.5px] font-bold uppercase tracking-wide text-ink-4">Margin value</div><div className={`mono mt-0.5 text-[12.5px] font-bold ${marginTone(p.marginValue)}`}>{signed(p.marginValue, naira)}</div></div>
            </div>
          </div>
        )
      })}
      {other && other.revenue > 0 && (
        <div className="flex items-center justify-between border-b border-surface px-4 py-2.5 text-[12px]">
          <span className="text-ink-3">Other sales <span className="text-ink-4">(not PMS, AGO or LPG)</span></span>
          <span className="mono font-bold text-navy">{naira(other.revenue)}</span>
        </div>
      )}
      <div className="bg-surface px-4 py-3.5" data-testid="product-total">
        <div className="flex items-center justify-between">
          <div className="text-[13px] font-extrabold text-ink">Total</div>
          <div className="mono text-[15px] font-extrabold text-navy">{naira(totals.revenue)}</div>
        </div>
        <div className="mt-2 flex items-center justify-between text-[12px]">
          <span className="text-ink-3">Total margin value</span>
          <span className={`mono font-extrabold ${marginTone(totals.marginValue)}`}>{signed(totals.marginValue, naira)}</span>
        </div>
        <div className="mt-2 border-t border-black/5 pt-2 text-[11px] leading-relaxed text-ink-4">
          Fuel litres (PMS + AGO): <strong className="text-ink-3">{litres(totals.fuelLitres)}</strong> · LPG: <strong className="text-ink-3">{litresValue(totals.lpgKg)} kg</strong>
        </div>
      </div>
    </div>
  )
}

/* Only when the server costs the fuel SOLD (stockBasis "sold"). Says plainly which
   parts of the cost are estimated or left out, so a wrong figure never looks final. */
function CostWarnings({ data }) {
  const by = Object.entries(data.costByProduct || {})
  const amount = (key, v) => `${key} ${key === "LPG" ? `${litresValue(v)} kg` : litres(v)}`
  const est = by.filter(([, p]) => p.estQty > 0).map(([k, p]) => amount(k, p.estQty))
  const none = by.filter(([, p]) => p.noCostQty > 0).map(([k, p]) => amount(k, p.noCostQty))
  const days = data.dipDays || []
  if (!est.length && !none.length && !days.length) return null
  return (
    <div className="space-y-2 rounded-[14px] border border-amber/25 bg-amber-light px-4 py-3.5 text-[12.5px] leading-relaxed text-amber" data-testid="cost-warnings">
      {none.length > 0 && <div><strong>No cost price for {none.join(", ")} sold.</strong> The cost is missing, so profit looks higher than it is. Enter the price in Discharge.</div>}
      {est.length > 0 && <div><strong>Estimated cost for {est.join(", ")} sold.</strong> No price or no delivery is recorded for it, so the last known price was used.</div>}
      {days.length > 0 && (
        <div>
          <strong>Tank dips and pumps don't match on {days.length} day{days.length !== 1 ? "s" : ""}.</strong> The pump litres were used. Check these entries:
          <ul className="mt-1 list-disc pl-5">
            {days.slice(0, 5).map((d, i) => <li key={i}>{d.date}, {d.product}: pumps {d.product === "LPG" ? `${litresValue(d.pumps)} kg` : litres(d.pumps)}, tank dip {d.product === "LPG" ? `${litresValue(d.dip)} kg` : litres(d.dip)}</li>)}
          </ul>
          {days.length > 5 && <div>and {days.length - 5} more.</div>}
        </div>
      )}
    </div>
  )
}

export default function PnLPage() {
  const auth = useAuth({ requireAuth: true })
  const navigate = useNavigate()
  usePageTitle(`P&L — ${getStation(activeStation()).name}`)
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [mode, setMode] = useState("month") // "week" | "month" | "year"
  const [offset, setOffset] = useState(0)
  const [expanded, setExpanded] = useState(null) // "revenue" | "stockCost" | "expenses" | null

  const range = useMemo(() => rangeFor(mode, offset), [mode, offset])
  const [prev, setPrev] = useState(null) // { label, netProfit } of the period before, for the comparison
  const [printError, setPrintError] = useState("")

  /* The period before, fetched after this one is on screen so it never slows it. */
  useEffect(() => {
    setPrev(null)
    if (!data || data.stockBasis !== "sold" || data.dateFrom !== range.from) return
    let live = true
    const before = rangeFor(mode, offset - 1)
    getAPI("getPnL", { dateFrom: before.from, dateTo: before.to, username: auth.username, token: getToken() })
      .then(res => { if (live && res.ok && res.revenue > 0) setPrev({ label: before.label, netProfit: res.netProfit }) })
      .catch(() => {})
    return () => { live = false }
  }, [data, mode, offset, range.from, auth.username])

  const print = async () => {
    setPrintError("")
    const res = await printReport([".print-header", ".print-document"], `Profit-and-Loss-${getStation(activeStation()).short}-${range.from}.pdf`)
    if (!res.ok) setPrintError(res.error)
  }

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await getAPI("getPnL", { dateFrom: range.from, dateTo: range.to, username: auth.username, token: getToken() })
      if (res.ok) setData(res)
      else setError(res.error || "Couldn't load P&L data.")
    } catch (e) {
      // Was uncaught before — a thrown error (bad JSON from the backend,
      // a network failure) meant setLoading(false) never ran at all,
      // leaving the page spinning forever with no explanation. Confirmed
      // directly this is what "page isn't loading" actually was.
      setError("Something went wrong loading this page. " + String(e.message || e))
    } finally {
      setLoading(false)
    }
  }, [range.from, range.to, auth.username])

  useEffect(() => { load() }, [load])

  if (auth.loading || !auth.user) return <BootStall />
  if (!auth.isGM && !auth.isOwner && auth.role !== "ceo" && auth.role !== "owner") {
    return <div className="flex min-h-screen items-center justify-center"><div className="text-[14px] font-bold text-ink">Restricted to GM and Owner.</div></div>
  }

  return (
    <div className="min-h-screen bg-pagebg pb-16">
      <SafeAreaDebug />

      <main className="mso-mobile-page-space print-release mx-auto w-full max-w-[1180px] px-4 py-6 md:px-7 lg:py-8">
        {data?.stockBasis === "sold" && (
          <>
            <PrintHeader title="Profit and Loss" subtitle={`${getStation(activeStation()).name}, ${range.label}${range.subLabel ? ` (${range.subLabel})` : ""}`} />
            <PnLPrintDocument data={data} />
          </>
        )}
        <div className="print-screen">
        <PageHeader eyebrow="Finance / Performance" title="Profit & Loss" description={`Management view for ${getStation(activeStation()).legalName}.`} back onBack={() => navigate(dashboardPathFor({ role: auth.role, station: auth.station }))} meta={data ? <StatusBadge tone={data.netProfit >= 0 ? "success" : "danger"}>{data.margin}% margin</StatusBadge> : null} />
        <div className="mb-5 grid gap-3 lg:grid-cols-[1fr_auto]">
          <div className="mso-surface mso-surface-pad">
            <div className="mso-eyebrow mb-2">Reporting period</div>
            <div className="flex flex-wrap items-center gap-2">
              {data?.stockBasis === "sold" && !loading && (
                <button type="button" onClick={print} className="order-last flex min-h-[44px] items-center gap-1.5 rounded-[9px] border border-border bg-white px-3.5 text-[12.5px] font-bold text-ink-2">
                  <i className="bi bi-printer" /> Print or save PDF
                </button>
              )}
              {[['week','Week'],['month','Month'],['year','Year']].map(([m,l]) => (
                <button key={m} type="button" onClick={() => { setMode(m); setOffset(0) }} className={`rounded-[9px] border px-3.5 py-2 text-[11px] font-bold transition ${mode===m ? "border-brand bg-brand text-white" : "border-border bg-white text-ink-3 hover:border-brand/30 hover:text-brand"}`}>{l}</button>
              ))}
              <div className="ml-0 flex items-center rounded-[9px] border border-border bg-surface p-1">
                <button type="button" onClick={() => setOffset(o => o - 1)} className="flex h-8 w-8 items-center justify-center rounded-[7px] text-ink-3 hover:bg-white"><i className="bi bi-chevron-left" /></button>
                <div className="min-w-[150px] px-2 text-center"><div className="text-[12px] font-bold text-ink">{range.label}</div>{range.subLabel && <div className="text-[9px] text-ink-4">{range.subLabel}</div>}</div>
                <button type="button" onClick={() => setOffset(o => Math.min(0, o + 1))} disabled={offset >= 0} className="flex h-8 w-8 items-center justify-center rounded-[7px] text-ink-3 hover:bg-white disabled:opacity-30"><i className="bi bi-chevron-right" /></button>
              </div>
            </div>
          </div>
          {data && <StatCard label="Net profit" value={naira(Math.round(data.netProfit))} hint={prev ? `${data.margin}% of sales. ${data.netProfit >= prev.netProfit ? "Up" : "Down"} ${naira(Math.round(Math.abs(data.netProfit - prev.netProfit)))} from ${prev.label}` : `${data.margin}% of sales`} icon="bi-graph-up-arrow" tone={data.netProfit >= 0 ? "positive" : "negative"} />}
        </div>

      <div className="w-full">
        {printError && <div role="alert" className="mb-3 rounded-[12px] bg-red-light px-4 py-3 text-[12.5px] font-semibold text-red">{printError}</div>}
        {loading && <div className="flex justify-center py-12"><span className="h-6 w-6 animate-spin-fast rounded-full border-2 border-cyan/20 border-t-cyan" /></div>}

        {!loading && error && (
          <div className="flex flex-col items-center gap-3 rounded-[16px] bg-white px-6 py-10 text-center shadow-sm">
            <i className="bi bi-exclamation-circle text-3xl text-red" />
            <div className="text-[13px] font-bold text-ink">Couldn't load this page</div>
            <div className="text-[12px] text-ink-4">{error}</div>
            <button type="button" onClick={load}
              className="mt-1 rounded-full bg-navy px-4 py-2 text-[12.5px] font-bold text-white">
              Retry
            </button>
          </div>
        )}

        {!loading && !error && data && (
          <div className="space-y-3">
            {/* First on the page: how much was sold, then what each delivery made. */}
            <LitresSold products={data.products} />
            <DeliveryProfit key={`${data.dateFrom}${data.dateTo}`} data={data} />
            {/* Unpriced deliveries — real cost sitting outside the
                calculation entirely until GM prices them. Shown as its
                own banner rather than silently missing, since a stock
                cost that looks low just because pricing hasn't happened
                yet is misleading, not good news. */}
            {data.dischargeLines?.some(l => !l.priced) && (
              <div className="flex items-start gap-2.5 rounded-[14px] border border-amber/25 bg-amber-light px-4 py-3.5">
                <i className="bi bi-exclamation-triangle-fill mt-0.5 text-[13px] text-amber" />
                <div className="text-[12px] leading-relaxed text-amber">
                  <strong>{data.dischargeLines.filter(l => !l.priced).length} deliver{data.dischargeLines.filter(l => !l.priced).length !== 1 ? "ies" : "y"} in this period not yet priced by GM.</strong> {data.stockBasis === "sold" ? "Until they are, any of that fuel already sold is costed at the last known price." : "Their real cost isn't reflected in Stock Cost or Net Profit below until they are."}
                  {data.unpricedShortageLitres > 0 && <> This includes <strong>{litres(data.unpricedShortageLitres)}</strong> of shortage, which can't be valued as oil loss until the delivery is priced.</>}
                </div>
              </div>
            )}

            {data.stockBasis === "sold" && <CostWarnings data={data} />}

            {/* PMS / AGO / LPG separately, with margin, then the total. Only when the server sends the split
                (an older backend doesn't — the page then behaves exactly as before). */}
            {data.stockBasis === "sold" && data.fuelSoldCost !== undefined && <PnLStatement data={data} />}

            {data.fuelSoldCost === undefined && <>
            {data.products && data.productTotals && <ProductBreakdown products={data.products} totals={data.productTotals} />}

            {/* Revenue */}
            <SummaryRow label="Revenue" value={naira(data.revenue)} tone="navy"
              hint={data.products
                ? `PMS ${litres(data.products.PMS.sold)} · AGO ${litres(data.products.AGO.sold)} · LPG ${litresValue(data.products.LPG.sold)} kg`
                : (data.litresSold ? `${litres(data.litresSold)} sold` : "No sales data")}
              expandable open={expanded === "revenue"} onToggle={() => setExpanded(v => v === "revenue" ? null : "revenue")}>
              {data.dailyBreakdown?.length > 0 ? [...data.dailyBreakdown].reverse().map(d => (
                <div key={d.date} className="flex items-center justify-between border-b border-border px-4 py-2.5 text-[12px] last:border-b-0">
                  <span className="text-ink-3">{d.date}</span>
                  <span className="mono font-bold text-navy">{naira(d.revenue)}</span>
                </div>
              )) : <div className="px-4 py-3 text-[12px] text-ink-4">No daily data for this range.</div>}
            </SummaryRow>

            {/* Stock Cost */}
            <SummaryRow label={data.stockBasis === "sold" ? "Cost of fuel sold" : "Stock Cost"} value={`− ${naira(data.stockCost)}`} tone="red"
              hint={data.stockBasis === "sold"
                ? `Fuel bought ${naira(data.stockBought)} · still in the tanks about ${naira(data.stockLeftValue)}`
                : "From priced discharge records"}
              expandable open={expanded === "stockCost"} onToggle={() => setExpanded(v => v === "stockCost" ? null : "stockCost")}>
              {data.stockBasis === "sold" && Object.entries(data.costByProduct || {}).filter(([, p]) => p.qty > 0).map(([key, p]) => (
                <div key={key} className="flex items-center justify-between gap-2 border-b border-border px-4 py-2.5 text-[12px]">
                  <span className="font-semibold text-ink-2">{key} <span className="font-normal text-ink-4">{key === "LPG" ? `${litresValue(p.qty)} kg` : litres(p.qty)} left the tanks</span></span>
                  <span className="mono flex-shrink-0 font-bold text-red">{naira(p.cost)}</span>
                </div>
              ))}
              {data.stockBasis === "sold" && data.dischargeLines?.length > 0 && <div className="px-4 pb-1 pt-3 text-[11.5px] font-bold text-ink-3">Fuel bought in this period</div>}
              {data.dischargeLines?.length > 0 ? data.dischargeLines.map((l, i) => (
                <div key={i} className="flex items-center justify-between gap-2 border-b border-border px-4 py-2.5 text-[12px] last:border-b-0">
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-ink-2">{l.supplier || "—"} · {l.product}</div>
                    <div className="text-[10.5px] text-ink-4">{l.date} · {litres(l.litres)}</div>
                  </div>
                  {l.priced ? (
                    <span className="mono flex-shrink-0 font-bold text-navy">{naira(l.total)}</span>
                  ) : (
                    <span className="flex-shrink-0 rounded-full bg-amber-light px-2 py-0.5 text-[10px] font-bold text-amber">Not priced</span>
                  )}
                </div>
              )) : <div className="px-4 py-3 text-[12px] text-ink-4">No deliveries for this range.</div>}
            </SummaryRow>

            {/* Gross Profit */}
            <div className="overflow-hidden rounded-[16px] border-2 border-cyan/20 bg-white shadow-sm">
              <div className="flex items-center justify-between px-4 py-3.5">
                <div className="text-[13px] font-extrabold text-ink">Gross Profit</div>
                <div className={`mono text-[16px] font-extrabold ${data.grossProfit >= 0 ? "text-green" : "text-red"}`}>{naira(data.grossProfit)}</div>
              </div>
            </div>

            {/* Expenses */}
            <SummaryRow label="Expenses" value={`− ${naira(data.expenses)}`} tone="red"
              hint="Operating expenses for the period"
              expandable open={expanded === "expenses"} onToggle={() => setExpanded(v => v === "expenses" ? null : "expenses")}>
              {data.expenseLines?.length > 0 ? data.expenseLines.map((l, i) => (
                <div key={i} className="flex items-center justify-between gap-2 border-b border-border px-4 py-2.5 text-[12px] last:border-b-0">
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-ink-2">{l.description || "—"}</div>
                    <div className="text-[10.5px] text-ink-4">{l.date}{l.submittedBy ? ` · ${l.submittedBy}` : ""}</div>
                  </div>
                  <span className="mono flex-shrink-0 font-bold text-red">− {naira(l.amount)}</span>
                </div>
              )) : <div className="px-4 py-3 text-[12px] text-ink-4">No expenses for this range.</div>}
            </SummaryRow>

            {/* Staff Salary — confirmed directly: once GM's payroll for a
                month is approved, that's real money going out and Net
                Profit below should reflect it. Kept as its own line
                rather than folded into Expenses, since it comes from a
                completely different sheet/process (Payroll approval,
                not the day-to-day Expenses log). */}
            {data.staffSalary > 0 && (
              <SummaryRow label="Staff Salary" value={`− ${naira(data.staffSalary)}`} tone="red"
                hint={data.staffSalaryMonths?.length ? `Approved payroll: ${data.staffSalaryMonths.map(monthLabel).join(", ")}` : "Approved payroll for this period"} />
            )}

            {/* Oil Loss — fuel paid for but never received (ordered minus actual litres on a delivery).
                Stock Cost above is only the litres that arrived, so the missing litres are a real extra cost
                and come off Net Profit here. Shown whenever the server reports it; an overage (negative)
                nets the loss down. */}
            {data.oilLoss !== undefined && (data.oilLoss !== 0 || data.oilLossLitres !== 0) && (
              <SummaryRow label="Oil Loss (delivery shortage)" value={`${data.oilLoss >= 0 ? "− " : "+ "}${naira(Math.abs(data.oilLoss))}`} tone={data.oilLoss >= 0 ? "red" : "green"}
                hint={`PMS ${litres(data.oilLossByProduct?.PMS?.litres || 0)} · AGO ${litres(data.oilLossByProduct?.AGO?.litres || 0)}${data.oilLossByProduct?.LPG?.litres ? ` · LPG ${litresValue(data.oilLossByProduct.LPG.litres)} kg` : ""}${data.oilLossByProduct?.OTHER?.litres ? ` · other ${litres(data.oilLossByProduct.OTHER.litres)}` : ""} short on delivery${data.oilLossByProduct?.PMS?.amount ? ` · PMS loss ${naira(data.oilLossByProduct.PMS.amount)}` : ""}`}
                expandable open={expanded === "oilLoss"} onToggle={() => setExpanded(v => v === "oilLoss" ? null : "oilLoss")}>
                {data.dischargeLines?.filter(l => l.shortageLitres).length > 0 ? data.dischargeLines.filter(l => l.shortageLitres).map((l, i) => (
                  <div key={i} className="flex items-center justify-between gap-2 border-b border-border px-4 py-2.5 text-[12px] last:border-b-0">
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-ink-2">{l.supplier || "—"} · {l.product}</div>
                      <div className="text-[10.5px] text-ink-4">{l.date} · {l.shortageLitres > 0 ? `${litres(l.shortageLitres)} short` : `${litres(Math.abs(l.shortageLitres))} extra`}</div>
                    </div>
                    {l.priced ? (
                      <span className={`mono flex-shrink-0 font-bold ${l.shortageAmount >= 0 ? "text-red" : "text-green"}`}>{l.shortageAmount >= 0 ? "− " : "+ "}{naira(Math.abs(l.shortageAmount))}</span>
                    ) : (
                      <span className="flex-shrink-0 rounded-full bg-amber-light px-2 py-0.5 text-[10px] font-bold text-amber">Not priced</span>
                    )}
                  </div>
                )) : <div className="px-4 py-3 text-[12px] text-ink-4">No shortages for this range.</div>}
              </SummaryRow>
            )}

            {/* Net Profit */}
            <div className={`overflow-hidden rounded-[16px] shadow-sm ${data.netProfit >= 0 ? "bg-green-light" : "bg-red-light"}`}>
              <div className="flex items-center justify-between px-4 py-4">
                <div>
                  <div className={`text-[14px] font-extrabold ${data.netProfit >= 0 ? "text-green" : "text-red"}`}>Net Profit</div>
                  <div className={`text-[11px] ${data.netProfit >= 0 ? "text-green/70" : "text-red/70"}`}>{data.margin}% net margin</div>
                </div>
                <div className={`mono text-[20px] font-extrabold ${data.netProfit >= 0 ? "text-green" : "text-red"}`}>{naira(data.netProfit)}</div>
              </div>
              {/* The formula, spelled out plainly — confirmed directly
                  CEO wasn't sure the number was right; showing exactly
                  how it's built is more reassuring than just asserting
                  it's correct. */}
              <div className="border-t border-black/5 px-4 py-3 text-[11px] leading-relaxed text-ink-3">
                {naira(data.revenue)} revenue − {naira(data.stockCost)} {data.stockBasis === "sold" ? "cost of fuel sold" : "stock"} − {naira(data.expenses)} expenses
                {data.staffSalary > 0 ? ` − ${naira(data.staffSalary)} salary` : ""}{data.oilLoss ? ` ${data.oilLoss >= 0 ? "−" : "+"} ${naira(Math.abs(data.oilLoss))} oil loss` : ""} = <strong>{naira(data.netProfit)}</strong>
              </div>
            </div>
            </>}
          </div>
        )}
      </div>
        </div>
      </main>
    </div>
  )
}
