import React, { useCallback, useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import BootStall from "../components/ui/BootStall"
import { PrintHeader } from "../components/ui/PrintElements"
import { PageHeader } from "../components/ui/system/Ui"
import { getStation } from "../config/stations"
import { useAuth, dashboardPathFor } from "../hooks/useAuth"
import { usePageTitle } from "../hooks/usePageTitle"
import { toLocalISO } from "../utils/dateRange"
import { printReport } from "../utils/printDoc"
import { readJsonReply } from "../utils/readReply"
import { getToken } from "../utils/session"
import { activeStation } from "../utils/station"

/* One line per day: litres sold and margin for PMS, AGO and LPG, with the month's
   total under them. The total grows as each day's report comes in. */

const SCRIPT_URL = import.meta.env.VITE_SCRIPT_URL
const KEYS = ["PMS", "AGO", "LPG"]
const ALLOWED = ["ceo", "owner", "gm", "admin"]
const two = v => (Number(v) || 0).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const margin = v => (v === null || v === undefined ? "No dip" : `${v < 0 ? "−" : ""}${two(Math.abs(v))}`)
const tone = v => (v === null || v === undefined ? "text-ink-3" : v < 0 ? "text-red" : v > 0 ? "text-green" : "text-ink-3")
const dayLabel = d => new Date(`${d}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric" })
const longDay = d => new Date(`${d}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })
const monthName = m => new Date(`${m}-15T12:00:00`).toLocaleDateString("en-GB", { month: "long", year: "numeric" })
const thisMonth = () => toLocalISO(new Date()).slice(0, 7)
const shift = (m, by) => { const d = new Date(`${m}-15T12:00:00`); d.setMonth(d.getMonth() + by); return toLocalISO(d).slice(0, 7) }

function PrintTable({ data }) {
  const cell = { padding: "4px 7px", fontSize: 11, textAlign: "right", whiteSpace: "nowrap", borderBottom: "1px solid #D5DBE5" }
  const head = { ...cell, borderBottom: "2px solid #000", fontWeight: 800 }, foot = { ...cell, borderTop: "2px solid #000", borderBottom: "none", fontSize: 12, fontWeight: 800, background: "#EEF2F8" }
  const left = { textAlign: "left" }
  return (
    <div className="print-document hidden print:block">
      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead><tr><th style={{ ...head, ...left }}>Date</th>{KEYS.map(k => <React.Fragment key={k}><th style={head}>{k} ({k === "LPG" ? "kg" : "L"})</th><th style={head}>Margin</th></React.Fragment>)}</tr></thead>
        <tbody>
          {data.days.map(d => <tr key={d.date}><td style={{ ...cell, ...left }}>{longDay(d.date)}</td>{KEYS.map(k => <React.Fragment key={k}><td style={cell}>{two(d[k].sold)}</td><td style={cell}>{d[k].margin === null && !d[k].sold ? "" : margin(d[k].margin)}</td></React.Fragment>)}</tr>)}
          <tr><td style={{ ...foot, ...left }}>Total</td>{KEYS.map(k => <React.Fragment key={k}><td style={foot}>{two(data.total[k].sold)}</td><td style={foot}>{margin(data.total[k].margin)}</td></React.Fragment>)}</tr>
        </tbody>
      </table>
      <div style={{ fontSize: 10.5, marginTop: 8 }}>Margin is what the pumps sold less what left the tanks by the dips. A minus means the tanks lost more than the pumps sold.</div>
    </div>
  )
}

export default function LitresMarginPage() {
  const auth = useAuth({ requireAuth: true })
  const navigate = useNavigate()
  const station = getStation(activeStation())
  usePageTitle(`Litres and Margin — ${station.name}`)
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
      Object.entries({ action: "getDailyMargins", station: activeStation(), month, username: auth.username, token: getToken() }).forEach(([k, v]) => url.searchParams.set(k, v))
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

  const print = async () => {
    const res = await printReport([".print-header", ".print-document"], `Litres-and-Margin-${station.short}-${month}.pdf`)
    if (!res.ok) setError(res.error)
  }

  if (auth.loading || !auth.user) return <BootStall />
  if (!allowed) return <div className="flex min-h-screen items-center justify-center text-[14px] font-bold text-ink">Only the CEO, GM and admin can open this page.</div>

  const ready = !loading && !error && data
  const th = "whitespace-nowrap !bg-navy !px-1.5 py-2.5 text-right !text-[11.5px] !normal-case !tracking-normal font-extrabold !text-white sm:!px-3 sm:!text-[13px]"
  const td = "mono whitespace-nowrap !px-1.5 py-2.5 text-right text-[11.5px] sm:!px-3 sm:text-[13px]"
  /* The date stays in view when the table is moved sideways on a phone. */
  const stick = "sticky left-0 z-[1]"

  return (
    <div className="min-h-screen bg-pagebg pb-16 print:min-h-0 print:pb-0">
      <main className="mso-mobile-page-space print-release mx-auto w-full max-w-[1000px] px-4 py-6 md:px-7 lg:py-8">
        {ready && data.days.length > 0 && (<><PrintHeader title="Litres and Margin" subtitle={`${station.name}, ${monthName(month)}`} /><PrintTable data={data} /></>)}
        <div className="print-screen">
          <PageHeader title="Litres and margin" description={station.legalName} back onBack={() => navigate(dashboardPathFor({ role: auth.role, station: auth.station }))} />

          <div className="mb-4 flex flex-wrap items-center gap-2">
            <div className="flex flex-1 items-center justify-between rounded-[12px] border border-border bg-white">
              <button type="button" aria-label="Month before" onClick={() => setMonth(m => shift(m, -1))} className="flex h-11 w-11 items-center justify-center text-ink-2"><i className="bi bi-chevron-left" /></button>
              <span className="text-[14px] font-extrabold text-ink">{monthName(month)}</span>
              <button type="button" aria-label="Month after" disabled={month >= thisMonth()} onClick={() => setMonth(m => shift(m, 1))} className="flex h-11 w-11 items-center justify-center text-ink-2 disabled:opacity-30"><i className="bi bi-chevron-right" /></button>
            </div>
            {ready && data.days.length > 0 && <button type="button" onClick={print} className="flex h-11 items-center gap-1.5 rounded-[12px] border border-border bg-white px-3.5 text-[12.5px] font-bold text-ink-2"><i className="bi bi-printer" /> Print or PDF</button>}
          </div>

          {loading && <div className="flex justify-center py-12"><span className="h-6 w-6 animate-spin-fast rounded-full border-2 border-cyan/20 border-t-cyan" /></div>}
          {!loading && error && (
            <div role="alert" className="rounded-[16px] bg-white px-5 py-8 text-center shadow-sm">
              <div className="text-[13.5px] font-semibold text-ink">{error}</div>
              <button type="button" onClick={load} className="mt-4 min-h-[44px] rounded-full bg-navy px-6 text-[13px] font-bold text-white">Try again</button>
            </div>
          )}
          {ready && !data.days.length && <div className="rounded-[16px] bg-white px-5 py-8 text-center text-[13.5px] text-ink-2 shadow-sm">No daily report for {monthName(month)} yet.</div>}

          {ready && data.days.length > 0 && (
            <div className="space-y-3">
              <div className="overflow-hidden rounded-[16px] bg-white shadow-sm">
                <div className="overflow-x-auto" data-testid="margin-table">
                  <table className="w-full border-collapse">
                    <thead>
                      <tr className="bg-navy">
                        <th scope="col" className={`${th} ${stick} !pl-3 !text-left`}>Date</th>
                        {KEYS.map(k => <React.Fragment key={k}><th scope="col" className={`${th} border-l border-white/15`}>{k}</th><th scope="col" className={th}>Margin</th></React.Fragment>)}
                      </tr>
                    </thead>
                    <tbody>
                      {data.days.map(d => (
                        <tr key={d.date} className="border-b border-surface">
                          <th scope="row" className={`${stick} whitespace-nowrap bg-white py-2.5 pl-3 pr-1 text-left text-[11.5px] sm:text-[13px] font-bold text-ink`}>{dayLabel(d.date)}</th>
                          {KEYS.map(k => (
                            <React.Fragment key={k}>
                              <td className={`${td} border-l border-surface font-semibold text-ink`}>{two(d[k].sold)}</td>
                              <td className={`${td} font-bold ${tone(d[k].margin)}`}>{d[k].margin === null && !d[k].sold ? "" : margin(d[k].margin)}</td>
                            </React.Fragment>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t-2 border-navy bg-surface">
                        <th scope="row" className={`${stick} bg-surface py-3.5 pl-3 pr-1 text-left text-[13px] font-black text-ink`}>Total</th>
                        {KEYS.map(k => (
                          <React.Fragment key={k}>
                            <td className={`${td} border-l border-border !py-3.5 font-black text-ink`}>{two(data.total[k].sold)}</td>
                            <td className={`${td} !py-3.5 font-black ${tone(data.total[k].margin)}`}>{margin(data.total[k].margin)}</td>
                          </React.Fragment>
                        ))}
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
              <p className="px-1 text-[12.5px] leading-relaxed text-ink-3">
                PMS and AGO are in litres, LPG in kg. Margin is what the pumps sold less what left the tanks by the dips. <span className="font-bold text-red">Red with a minus</span> means the tanks lost more than the pumps sold.
              </p>
              {data.check?.length > 0 && (
                <div className="rounded-[14px] bg-red-light px-4 py-3 text-[12.5px] leading-relaxed text-red">
                  <strong>Check these dips. The difference is too big to be normal:</strong>
                  <ul className="mt-1 list-disc pl-5">{data.check.map((x, i) => <li key={i}>{longDay(x.date)}, {x.product}: pumps sold {two(x.sold)}, tanks went down {two(x.left)}</li>)}</ul>
                </div>
              )}
              {data.noDip.length > 0 && <div className="rounded-[14px] bg-amber-light px-4 py-3 text-[12.5px] leading-relaxed text-amber"><strong>No closing dip, so no margin:</strong> {data.noDip.map(x => `${longDay(x.date)} ${x.product}`).join(", ")}.</div>}
              {data.filled.length > 0 && <div className="rounded-[14px] bg-amber-light px-4 py-3 text-[12.5px] leading-relaxed text-amber"><strong>The daily report has no litres on these days, so the pump readings were used:</strong> {data.filled.map(x => `${longDay(x.date)} ${x.product}`).join(", ")}.</div>}
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
