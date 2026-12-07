import React, { useMemo } from "react"
import { Link } from "react-router-dom"
import { motion, EASE } from "../motion"
import { getStation } from "../../config/stations"
import { activeStation } from "../../utils/station"
import { useVarianceSummary } from "../../hooks/useVarianceSummary"
import { Panel, EmptyState, LoadingBlock, Pill } from "./ui"

/**
 * Fuel-loss monitor, from the existing Variance report (dip movement vs pump
 * sales, per tank per day). The status words — OK / OVER / SHORT — are the
 * server's own; this view only groups and displays them.
 *   SHORT = sold less than the tank lost  → stock unaccounted for (a loss)
 *   OVER  = sold more than the tank lost
 */
const fmtL = (n, unit = "L") => `${n > 0 ? "+" : ""}${(Math.round(n * 10) / 10).toLocaleString("en-NG")}${unit === "KG" ? " kg" : " L"}`
const TONE = { OK: "good", OVER: "warn", SHORT: "bad" }
const LABEL = { OK: "Normal", OVER: "Over", SHORT: "Short" }

export default function OilLossOverview({ days = 7, compact = false }) {
  const station = getStation(activeStation())
  const { status, rows, from, to } = useVarianceSummary(days)

  const model = useMemo(() => {
    const byTank = {}
    rows.forEach(r => {
      const t = (byTank[r.tank] ||= { tank: r.tank, unit: r.unit || "L", net: 0, short: 0, flagged: 0, days: {} })
      t.net += r.variance
      if (r.variance < 0) t.short += r.variance
      if (r.status !== "OK") t.flagged += 1
      t.days[r.date] = (t.days[r.date] || 0) + r.variance
    })
    const defs = station.tanks || []
    const tanks = defs.filter(d => byTank[d.id]).map(d => ({ ...byTank[d.id], product: d.product }))
    const abnormal = rows.filter(r => r.status !== "OK").sort((a, b) => Math.abs(b.variance) - Math.abs(a.variance)).slice(0, compact ? 3 : 5)
    const fuel = tanks.filter(t => t.product !== "LPG")
    const dayList = []
    for (let i = days - 1; i >= 0; i--) { const d = new Date(to + "T00:00:00"); d.setDate(d.getDate() - i); dayList.push(d.toLocaleDateString("en-CA")) }
    return {
      tanks, abnormal, dayList,
      netFuel: fuel.reduce((a, t) => a + t.net, 0),
      shortFuel: fuel.reduce((a, t) => a + t.short, 0),
      flagged: rows.filter(r => r.status !== "OK").length,
    }
  }, [rows, station, days, to, compact])

  const loading = status === "loading" || status === "idle"
  const stateTone = model.flagged === 0 ? "good" : model.shortFuel < 0 ? "bad" : "warn"

  return (
    <Panel className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EDF1F6] px-5 py-4 md:px-6">
        <div>
          <div className="text-[14.5px] font-extrabold text-ink">Oil loss monitor</div>
          <div className="mt-0.5 text-[11.5px] text-ink-3">Tank dip movement against pump sales · last {days} days</div>
        </div>
        <Link to={`/variance/${activeStation()}`} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#D8E0EA] px-3.5 text-[12px] font-bold text-ink-2 transition hover:border-[var(--brand-accent)] hover:text-brand">
          Full variance report <i className="bi bi-arrow-right" />
        </Link>
      </div>

      {loading ? <LoadingBlock rows={4} /> : status === "error" ? (
        <EmptyState icon="bi-wifi-off" title="Couldn't load variance" hint="Pull to refresh, or open the full variance report." />
      ) : model.tanks.length === 0 ? (
        <EmptyState icon="bi-droplet" title="No dip readings in this period" hint="Loss tracking starts once opening and closing dips are submitted." />
      ) : (
        <div className="grid gap-0 lg:grid-cols-12">
          <div className="p-5 md:p-6 lg:col-span-7">
            <div className="mb-4 grid grid-cols-3 gap-2.5">
              <div className={`rounded-xl px-3 py-2.5 ${stateTone === "good" ? "bg-[#E8F7EE]" : stateTone === "bad" ? "bg-[#FDECEC]" : "bg-[#FFF3DC]"}`}>
                <div className="text-[10px] font-bold uppercase tracking-[0.07em] text-ink-3">Net fuel</div>
                <div className="mono mt-1 truncate text-[15px] font-extrabold text-ink">{fmtL(model.netFuel)}</div>
              </div>
              <div className="rounded-xl bg-[#F6F8FB] px-3 py-2.5">
                <div className="text-[10px] font-bold uppercase tracking-[0.07em] text-ink-3">Shortfall</div>
                <div className={`mono mt-1 truncate text-[15px] font-extrabold ${model.shortFuel < 0 ? "text-[#B42318]" : "text-ink"}`}>{model.shortFuel < 0 ? fmtL(model.shortFuel) : "None"}</div>
              </div>
              <div className="rounded-xl bg-[#F6F8FB] px-3 py-2.5">
                <div className="text-[10px] font-bold uppercase tracking-[0.07em] text-ink-3">Flagged</div>
                <div className="mono mt-1 text-[15px] font-extrabold text-ink">{model.flagged}<span className="ml-1 text-[11px] font-semibold text-ink-3">records</span></div>
              </div>
            </div>

            <div className="flex flex-col gap-3">
              {model.tanks.map((t, ti) => {
                const vals = model.dayList.map(d => t.days[d] ?? null)
                const peak = Math.max(...vals.map(v => Math.abs(v || 0)), 50)
                const tone = t.net < 0 && t.flagged ? "bad" : t.flagged ? "warn" : "good"
                return (
                  <div key={t.tank} className="rounded-xl border border-[#E8EDF4] p-3.5">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2"><span className="text-[13px] font-extrabold text-ink">{t.tank}</span><span className="text-[11px] font-semibold text-ink-3">{t.product}</span></div>
                      <div className="flex items-center gap-2"><span className="mono text-[12.5px] font-extrabold text-ink">{fmtL(t.net, t.unit)}</span><Pill tone={tone}>{tone === "good" ? "Normal" : tone === "bad" ? "Net shortfall" : "Check"}</Pill></div>
                    </div>
                    <div className="relative flex h-[44px] items-center gap-1" aria-hidden>
                      <span className="absolute inset-x-0 top-1/2 h-px bg-[#E3E9F1]" />
                      {vals.map((v, i) => (
                        <div key={i} className="relative h-full flex-1">
                          {v != null && (
                            <motion.span className="absolute left-[18%] right-[18%] rounded-[3px]"
                              style={{ background: v < 0 ? "#DC2626" : "var(--brand-accent)", [v < 0 ? "top" : "bottom"]: "50%", originY: v < 0 ? 0 : 1 }}
                              initial={{ height: 0 }} animate={{ height: `${Math.max((Math.abs(v) / peak) * 50, 3)}%` }} transition={{ duration: 0.55, ease: EASE, delay: ti * 0.05 + i * 0.03 }} />
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
            <div className="mt-2.5 text-[11px] text-ink-3">Bars below the line are shortfalls (red); above are over-sales.</div>
          </div>

          <div className="border-t border-[#EDF1F6] bg-[#FAFBFD] p-5 md:p-6 lg:col-span-5 lg:border-l lg:border-t-0">
            <div className="mb-3 text-[12px] font-extrabold uppercase tracking-[0.08em] text-ink-3">Needs attention</div>
            {model.abnormal.length === 0 ? (
              <div className="flex items-center gap-3 rounded-xl bg-[#E8F7EE] px-4 py-3.5 text-[12.5px] font-semibold text-[#157A3E]"><i className="bi bi-check-circle-fill text-[17px]" />Every tank is within tolerance.</div>
            ) : (
              <div className="flex flex-col gap-2.5">
                {model.abnormal.map((r, i) => (
                  <motion.div key={r.date + r.tank} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}
                    className="rounded-xl border border-[#E8EDF4] bg-white p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-[12.5px] font-extrabold text-ink">{r.tank} · {r.date}</div>
                      <Pill tone={TONE[r.status] || "muted"}>{LABEL[r.status] || r.status}</Pill>
                    </div>
                    <div className="mono mt-1.5 text-[16px] font-extrabold" style={{ color: r.variance < 0 ? "#B42318" : "var(--brand-accent-dark)" }}>{fmtL(r.variance, r.unit)}</div>
                    <div className="mt-1 text-[11px] text-ink-3">Tank lost {Math.round(r.dipDiff)} · sold {Math.round(r.salesLitres)}</div>
                  </motion.div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </Panel>
  )
}
