import React, { useMemo, useState } from "react"
import { motion, AnimatePresence, EASE } from "../motion"
import { litres } from "../../utils/format"
import { Panel, EmptyState, LoadingBlock } from "./ui"

/* 7-day sales chart from getDashboard's `weekly` ({days, pms, ago} in litres).
   Hand-drawn with HTML so it needs no chart library and animates cleanly.
   Nothing is invented: no data → an honest empty state. */
const TABS = [["total", "All fuel"], ["pms", "PMS"], ["ago", "AGO"]]

function niceMax(v) {
  if (v <= 0) return 1
  const p = Math.pow(10, Math.floor(Math.log10(v)))
  const f = v / p
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p
}
const short = n => (n >= 1000 ? `${Math.round(n / 100) / 10}k` : String(Math.round(n)))

export default function PerformanceChart({ status, weekly, title = "Sales performance", description = "Litres sold, last 7 days" }) {
  const [tab, setTab] = useState("total")
  const [hover, setHover] = useState(null)
  const loading = status === "loading" || status === "idle"
  const ok = weekly && weekly.days && weekly.days.length > 0

  const model = useMemo(() => {
    if (!ok) return null
    const rows = weekly.days.map((d, i) => {
      const pms = Number(weekly.pms?.[i]) || 0, ago = Number(weekly.ago?.[i]) || 0
      return { day: d, pms, ago, total: pms + ago }
    })
    const val = r => (tab === "pms" ? r.pms : tab === "ago" ? r.ago : r.total)
    const max = niceMax(Math.max(...rows.map(val), 1))
    const sum = rows.reduce((a, r) => a + val(r), 0)
    const best = rows.reduce((b, r) => (val(r) > val(b) ? r : b), rows[0])
    return { rows, val, max, sum, best, avg: sum / rows.length }
  }, [ok, weekly, tab])

  return (
    <Panel className="h-full p-5 md:p-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="text-[14.5px] font-extrabold text-ink">{title}</div>
          <div className="mt-0.5 text-[11.5px] text-ink-3">{description}</div>
        </div>
        <div role="tablist" className="relative flex rounded-xl bg-[#EEF2F7] p-1">
          {TABS.map(([k, l]) => (
            <button key={k} role="tab" aria-selected={tab === k} type="button" onClick={() => setTab(k)}
              className={`relative z-10 min-h-[34px] rounded-[9px] px-3.5 text-[12px] font-bold transition-colors ${tab === k ? "text-white" : "text-ink-2"}`}>
              {tab === k && <motion.span layoutId="perf-tab" className="absolute inset-0 -z-10 rounded-[9px]" style={{ background: "var(--brand-gradient-btn)" }} transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
              {l}
            </button>
          ))}
        </div>
      </div>

      {loading ? <LoadingBlock rows={5} /> : !ok ? (
        <EmptyState icon="bi-bar-chart" title="No sales recorded yet" hint="The chart fills in as daily sales are submitted." />
      ) : (
        <>
          <div className="mb-4 grid grid-cols-3 gap-2.5">
            {[["7-day total", litres(model.sum)], ["Daily average", litres(Math.round(model.avg))], ["Best day", `${model.best.day}`]].map(([l, v]) => (
              <div key={l} className="min-w-0 rounded-xl bg-[#F6F8FB] px-3 py-2.5">
                <div className="truncate text-[10px] font-bold uppercase tracking-[0.07em] text-ink-3">{l}</div>
                <div className="mono mt-1 truncate text-[14px] font-extrabold text-ink">{v}</div>
              </div>
            ))}
          </div>

          <div className="relative">
            <div aria-hidden className="absolute inset-x-0 bottom-6 top-2 flex flex-col justify-between">
              {[1, 0.5, 0].map(f => (
                <div key={f} className="flex items-center gap-2">
                  <span className="mono w-9 flex-shrink-0 text-right text-[9.5px] text-ink-4">{short(model.max * f)}</span>
                  <span className="h-px flex-1 bg-[#E8EDF4]" />
                </div>
              ))}
            </div>
            <div className="relative flex h-[210px] items-end gap-1.5 pl-11 md:gap-3">
              {model.rows.map((r, i) => {
                const h = Math.max((model.val(r) / model.max) * 100, model.val(r) > 0 ? 2 : 0)
                const showPms = tab !== "ago", showAgo = tab !== "pms"
                const pmsShare = tab === "total" && r.total > 0 ? (r.pms / r.total) * 100 : 100
                const last = i === model.rows.length - 1
                return (
                  <div key={r.day + i} className="relative flex h-full min-w-0 flex-1 flex-col items-center justify-end">
                    <AnimatePresence>
                      {hover === i && (
                        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                          className="pointer-events-none absolute -top-1 z-20 -translate-y-full whitespace-nowrap rounded-xl bg-[#0F172A] px-3 py-2 text-[11px] text-white shadow-xl">
                          <div className="font-extrabold">{r.day}</div>
                          <div className="text-white/70">PMS <span className="mono font-bold text-white">{litres(r.pms)}</span></div>
                          <div className="text-white/70">AGO <span className="mono font-bold text-white">{litres(r.ago)}</span></div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                    <button type="button" aria-label={`${r.day}: ${litres(r.pms)} PMS, ${litres(r.ago)} AGO`}
                      onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} onClick={() => setHover(hover === i ? null : i)}
                      className="relative flex w-full flex-1 items-end justify-center pb-6 outline-none">
                      <motion.div
                        className="w-full max-w-[52px] origin-bottom overflow-hidden rounded-t-[8px]"
                        initial={{ height: 0 }} animate={{ height: `${h}%` }} transition={{ duration: 0.7, ease: EASE, delay: i * 0.05 }}
                        style={{ opacity: hover === null || hover === i ? 1 : 0.55, transition: "opacity .2s", boxShadow: last ? "0 0 0 2px var(--brand-accent)" : "none" }}>
                        <div className="flex h-full w-full flex-col">
                          {showAgo && tab === "total" && <div style={{ height: `${100 - pmsShare}%`, background: "var(--brand-accent)" }} />}
                          {showAgo && tab === "ago" && <div className="flex-1" style={{ background: "var(--brand-accent)" }} />}
                          {showPms && <div className="flex-1" style={{ background: "var(--brand-primary)" }} />}
                        </div>
                      </motion.div>
                      <span className={`absolute bottom-0 text-[10.5px] ${last ? "font-extrabold text-ink" : "font-semibold text-ink-3"}`}>{r.day}</span>
                    </button>
                  </div>
                )
              })}
            </div>
          </div>
          <div className="mt-3 flex items-center gap-4 text-[11.5px] text-ink-2">
            {tab !== "ago" && <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: "var(--brand-primary)" }} />PMS</span>}
            {tab !== "pms" && <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: "var(--brand-accent)" }} />AGO</span>}
          </div>
        </>
      )}
    </Panel>
  )
}
