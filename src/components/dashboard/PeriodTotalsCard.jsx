import React, { useCallback, useEffect, useState } from "react"
import { naira, litres, litresValue } from "../../utils/format"

const SCRIPT_URL = import.meta.env.VITE_SCRIPT_URL
/* The station now comes from the signed-in user's session, not from a
   build-time env var — one deployment serves both MSO and M&M. */
import { activeStation } from "../../utils/station"

function usePeriodTotals() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    if (!SCRIPT_URL) { setLoading(false); return }
    setLoading(true)
    try {
      const url = new URL(SCRIPT_URL)
      url.searchParams.set("action", "getPeriodTotals")
      url.searchParams.set("station", activeStation())
      const res = await fetch(url.toString(), { method: "GET", redirect: "follow" }).then(r => r.json())
      if (res.ok) setData(res)
    } catch (e) {
      // leave data as-is; card just shows its loading/empty state
    }
    setLoading(false)
  }, [])

  useEffect(() => { load() }, [load])
  return { data, loading, refresh: load }
}

function StatRow({ icon, label, value, sub, valueColor, items }) {
  const [expanded, setExpanded] = useState(false)
  const hasItems = items && items.length > 0

  return (
    <div className="border-b border-surface last:border-b-0">
      <button
        type="button"
        onClick={() => hasItems && setExpanded(e => !e)}
        className="flex w-full items-center justify-between px-4 py-3 text-left"
      >
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-[9px] bg-surface text-[13px] text-ink-3">
            <i className={`bi ${icon}`} />
          </div>
          <div>
            <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-ink-2">
              {label}
              {hasItems && <i className={`bi bi-chevron-${expanded ? "up" : "down"} text-[9px] text-ink-4`} />}
            </div>
            {sub && <div className="mono text-[10.5px] text-ink-4">{sub}</div>}
          </div>
        </div>
        <div className={`mono text-[14px] font-extrabold ${valueColor || "text-ink"}`}>{value}</div>
      </button>

      {/* Itemized breakdown — this used to only ever show one lump total
          with no way to see what was actually in it. Same spirit as the
          expense breakdown: what makes up the number, not just the number. */}
      {hasItems && expanded && (
        <div className="space-y-1.5 border-t border-surface bg-surface/40 px-4 py-3">
          {items.map((it, i) => (
            <div key={i} className="flex items-center justify-between gap-3 text-[11.5px]">
              <div className="min-w-0 flex-1">
                <span className="font-semibold text-ink-2">{it.product || "—"}</span>
                <span className="ml-1.5 text-ink-4">
                  {it.date} · {litres(it.litres)}{it.supplier ? ` · ${it.supplier}` : ""}
                </span>
                {it.shortageLitres > 0 && (
                  <span className="ml-1.5 font-semibold text-red">· {litres(it.shortageLitres)} short</span>
                )}
              </div>
              <span className="mono flex-shrink-0 font-bold text-ink-3">{naira(it.cost)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

/* How the Net figure above is worked out, line by line — every deduction visible, including the oil loss
   (delivery shortage). The numbers are the same ones the server subtracts, so this always adds up to Net. */
function NetBreakdown({ bucket }) {
  const [open, setOpen] = useState(true)
  const n = (v) => Number(v) || 0
  const lines = [
    { label: "Expenses", value: n(bucket.expenses), show: true },
    { label: "TRF FCMB Truck", value: n(bucket.trfTruck), show: n(bucket.trfTruck) !== 0 },
    { label: "Amelia", value: n(bucket.amelia), show: n(bucket.amelia) !== 0 },
    { label: "Cash to MD / E.D", value: n(bucket.cashToMd), show: n(bucket.cashToMd) !== 0 },
    { label: "Station shortage", value: n(bucket.stationShortage), show: n(bucket.stationShortage) !== 0 },
    { label: "Discharge bought (stock cost)", value: n(bucket.dischargeCost), show: true },
    { label: "Oil loss (delivery shortage)", value: n(bucket.dischargeShortageAmount), show: true, highlight: true,
      sub: n(bucket.dischargeShortageLitres) !== 0 ? `${litres(Math.abs(n(bucket.dischargeShortageLitres)))} ${n(bucket.dischargeShortageLitres) > 0 ? "short" : "extra"}` : "none this period" },
  ].filter(l => l.show)
  return (
    <div className="mx-4 mb-2 overflow-hidden rounded-[12px] border border-border">
      <button type="button" onClick={() => setOpen(o => !o)} className="flex w-full items-center justify-between bg-surface px-3 py-2.5 text-left">
        <span className="text-[11.5px] font-bold text-ink-2">How Net is worked out</span>
        <i className={`bi bi-chevron-${open ? "up" : "down"} text-[10px] text-ink-4`} />
      </button>
      {open && (
        <div className="divide-y divide-surface bg-white text-[12px]">
          <div className="flex items-center justify-between px-3 py-2">
            <span className="font-semibold text-ink-2">Total revenue</span>
            <span className="mono font-bold text-navy">{naira(bucket.totalRevenue)}</span>
          </div>
          {lines.map(l => (
            <div key={l.label} className={`flex items-center justify-between gap-3 px-3 py-2 ${l.highlight ? "bg-red-light/60" : ""}`}>
              <div className="min-w-0">
                <div className={`font-semibold ${l.highlight ? "text-red" : "text-ink-2"}`}>− {l.label}</div>
                {l.sub && <div className="text-[10.5px] text-ink-4">{l.sub}</div>}
              </div>
              <span className={`mono flex-shrink-0 font-bold ${l.highlight && l.value > 0 ? "text-red" : "text-ink-3"}`}>{l.value < 0 ? `+ ${naira(Math.abs(l.value))}` : naira(l.value)}</span>
            </div>
          ))}
          <div className="flex items-center justify-between bg-surface px-3 py-2.5">
            <span className="font-extrabold text-ink">= Net</span>
            <span className={`mono text-[13px] font-extrabold ${n(bucket.netProfit) >= 0 ? "text-green" : "text-red"}`}>{naira(bucket.netProfit)}</span>
          </div>
        </div>
      )}
    </div>
  )
}

export default function PeriodTotalsCard() {
  const { data, loading } = usePeriodTotals()
  const [period, setPeriod] = useState("yesterday") // "yesterday" | "week" | "month" | "year"

  if (loading) {
    return (
      <div className="rounded-panel border border-border bg-white p-4 shadow-card">
        <div className="mb-3 text-[13.5px] font-extrabold tracking-[-0.02em] text-ink">Totals</div>
        <div className="flex justify-center py-8">
          <span className="h-5 w-5 animate-spin-fast rounded-full border-2 border-cyan/20 border-t-cyan" />
        </div>
      </div>
    )
  }

  if (!data) return null

  const bucket = data[period] || {}
  const periodLabel = period === "yesterday" ? new Date(data.yesterdayDate).toLocaleDateString("en-NG", { weekday: "long", day: "numeric", month: "short" })
    : period === "week" ? "Since " + new Date(data.weekStart).toLocaleDateString("en-NG", { day: "numeric", month: "short" })
    : period === "month" ? new Date(data.monthStart).toLocaleDateString("en-NG", { month: "long", year: "numeric" })
    : new Date(data.yearStart).getFullYear()

  return (
    <div className="overflow-hidden rounded-panel border border-border bg-white shadow-card transition-all duration-300 hover:-translate-y-[2px] hover:shadow-lift">
      <div className="flex items-center justify-between px-4 pt-4">
        <div className="text-[13.5px] font-extrabold tracking-[-0.02em] text-ink">Totals</div>
        <div className="flex gap-1 rounded-full bg-surface p-1">
          {[["yesterday", "Yesterday"], ["week", "Week"], ["month", "Month"], ["year", "Year"]].map(([k, l]) => (
            <button key={k} type="button" onClick={() => setPeriod(k)}
              className={`rounded-full px-2.5 py-1 text-[10.5px] font-bold transition ${period === k ? "bg-navy text-white" : "text-ink-4"}`}>
              {l}
            </button>
          ))}
        </div>
      </div>
      <div className="flex items-center gap-1.5 px-4 pb-1 pt-1.5 text-[10.5px] text-ink-4">
        {periodLabel}
      </div>

      {/* Revenue hero strip */}
      <div className="mx-4 my-3 overflow-hidden rounded-[12px]" style={{ background: "var(--brand-gradient-btn)" }}>
        <div className="grid grid-cols-2 divide-x divide-white/10 px-1 py-3.5">
          <div className="px-3 text-center">
            <div className="text-[9px] font-bold uppercase tracking-[0.5px] text-white/50">Total Revenue</div>
            <div className="mono mt-1 text-[16px] font-extrabold text-white">{naira(bucket.totalRevenue)}</div>
          </div>
          <div className="px-3 text-center">
            <div className="text-[9px] font-bold uppercase tracking-[0.5px] text-white/50">Net (after cost)</div>
            <div className={`mono mt-1 text-[16px] font-extrabold ${bucket.netProfit >= 0 ? "text-white" : "text-red"}`}>{naira(bucket.netProfit)}</div>
          </div>
        </div>
      </div>

      <NetBreakdown bucket={bucket} />

      {/* Fuel sold */}
      <div className="px-4 pb-1 pt-1 text-[10px] font-bold uppercase tracking-[0.5px] text-ink-4">Fuel Sold</div>
      <div>
        <StatRow icon="bi-fuel-pump" label="PMS Sold" value={litres(bucket.pmsLitres)} sub={naira(bucket.pmsRevenue)} valueColor="text-navy" />
        <StatRow icon="bi-fuel-pump-diesel" label="AGO Sold" value={litres(bucket.agoLitres)} sub={naira(bucket.agoRevenue)} valueColor="text-navy" />
        {/* Was previously missing here entirely — Total Revenue above
            already included LPG, but with nowhere to show in this
            breakdown, the two numbers never quite reconciled. Only shown
            when the station actually has LPG activity, so a station or
            period with none doesn't get a stray zero row. */}
        {bucket.lpgKg > 0 && (
          <StatRow icon="bi-fire" label="LPG Sold" value={`${litresValue(bucket.lpgKg, { maximumFractionDigits: 2 })}KG`} sub={naira(bucket.lpgRevenue)} valueColor="text-navy" />
        )}
      </div>

      {/* Costs & issues */}
      <div className="px-4 pb-1 pt-2 text-[10px] font-bold uppercase tracking-[0.5px] text-ink-4">Costs & Issues</div>
      <div>
        <StatRow icon="bi-arrow-down-circle" label="Expenses" value={naira(bucket.expenses)} valueColor="text-red" />
        {/* Same reasoning as LPG above — was silently missing from this
            card entirely, even though it already reduces Net Profit at
            the top now. Only shown when it's actually non-zero. */}
        {bucket.trfTruck > 0 && (
          <StatRow icon="bi-truck" label="TRF FCMB Truck" value={naira(bucket.trfTruck)} valueColor="text-red" />
        )}
        {/* Amelia — same class of item as TRF Truck just above: confirmed
            directly, money spent, not collected from a customer. Now
            reduces Net Profit above, same as TRF Truck; only shown when
            actually non-zero. */}
        {bucket.amelia > 0 && (
          <StatRow icon="bi-cash-coin" label="Amelia" value={naira(bucket.amelia)} valueColor="text-red" />
        )}
        <StatRow icon="bi-truck" label="Discharge Bought" value={naira(bucket.dischargeCost)}
          sub={`${litres(bucket.dischargeLitres)} · ${bucket.dischargeCount} record${bucket.dischargeCount !== 1 ? "s" : ""}`}
          valueColor="text-ink" items={bucket.dischargeItems} />
        <StatRow icon="bi-exclamation-triangle" label="Oil Loss (Discharge Shortage)" value={naira(bucket.dischargeShortageAmount)}
          sub={bucket.dischargeShortageLitres > 0 ? litres(bucket.dischargeShortageLitres) + " short · taken off Net" : "None"}
          valueColor={bucket.dischargeShortageAmount > 0 ? "text-red" : "text-green"} />
        <StatRow icon="bi-flag" label="Station Shortage" value={naira(bucket.stationShortage)}
          sub={`${bucket.shortageCount} report${bucket.shortageCount !== 1 ? "s" : ""}`}
          valueColor={bucket.stationShortage > 0 ? "text-red" : "text-green"} />
      </div>
    </div>
  )
}
