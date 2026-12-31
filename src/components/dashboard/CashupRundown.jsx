import React from "react"
import { naira, litresValue } from "../../utils/format"
import { activeStation } from "../../utils/station"
import { tanksFor, pumpsFor } from "../../config/stations"
import { dayHealth } from "../../utils/dayHealth"
import { liveFuelData, liveMarginByTank, tankRows, pumpRows, reconciliationFor } from "../../pages/SummaryPage"

/**
 * The FULL run-down of a day's cash-up, shown to the CEO / GM BEFORE they
 * approve: fuel sales, tanks, pumps, every payment channel, LPG, lubricant,
 * each expense, the to-bank workings, variance, remarks. Uses the same
 * helpers as the Daily Summary page so the numbers are identical.
 */
function Section({ title, children, aside }) {
  return (
    <div className="mb-3.5 rounded-[14px] border border-border p-3.5">
      <div className="mb-2 flex items-center justify-between">
        <div className="text-[10px] font-extrabold uppercase tracking-[0.7px] text-ink-4">{title}</div>
        {aside ? <div className="text-[10.5px] font-semibold text-ink-4">{aside}</div> : null}
      </div>
      {children}
    </div>
  )
}
function Line({ label, value, tone, bold, sub }) {
  const color = tone === "red" ? "text-red" : tone === "green" ? "text-green" : "text-ink"
  return (
    <div className="flex items-start justify-between gap-3 py-[3px] text-[12.5px]">
      <span className={`min-w-0 ${bold ? "font-extrabold text-ink" : "text-ink-3"}`}>
        {label}
        {sub ? <span className="block text-[10.5px] font-normal text-ink-4">{sub}</span> : null}
      </span>
      <span className={`mono shrink-0 ${bold ? "font-extrabold" : "font-semibold"} ${color}`}>{value}</span>
    </div>
  )
}
const n = v => Number(v) || 0
const L = v => litresValue(n(v), { maximumFractionDigits: 2 })
const neg = v => `−${naira(Math.abs(n(v)))}`

/* Dips and pump readings that must be corrected before this day can be approved. */
export function dayProblems(report) {
  if (!report) return []
  const station = activeStation(), recon = reconciliationFor(report)
  return dayHealth({ report, tanks: tanksFor(station), pumps: pumpsFor(station), variance: recon.hasData ? recon.variance : null, money: naira }).problems
}

export default function CashupRundown({ report, date }) {
  if (!report) return null
  const station = activeStation()
  const fuel = liveFuelData(report)
  const marginByTank = liveMarginByTank(report, station)
  const tanks = tankRows(report, marginByTank)
  const pumps = pumpRows(report)
  const recon = reconciliationFor(report)
  const variance = recon.hasData ? recon.variance : null
  const varLabel = variance === null ? "Pending" : Math.abs(variance) < 1 ? "Balanced" : variance < 0 ? "Shortage" : "Surplus"
  const varTone = variance === null ? "" : Math.abs(variance) < 1 ? "green" : variance < 0 ? "red" : "green"

  const payments = [["Cash", n(report.cash)], ["POS · Moniepoint", n(report.pos_mp)], ["POS · ZM", n(report.pos_zm)], ["Transfer", n(report.trf_mp)]]
  const collected = payments.reduce((a, [, v]) => a + v, 0)
  const expenseItems = report.expense_items || []
  const excessItems = report.excess_items || []
  const lubeItems = report.lubricantItems || []

  const cash = n(report.cash), expenses = n(report.total_expenses)
  const lpg = n(report.lpg_revenue), lube = n(report.lubricant_rev)
  const truck = n(report.trf_fcmb_truck), zb = n(report.trf_zb_amelia), md = n(report.trf_fcmb_md)
  const computedBank = Math.round((cash - expenses + lpg + lube - truck - zb - md) * 100) / 100
  const bankMismatch = Math.abs(computedBank - n(report.to_bank)) >= 1

  const flags = []
  if (variance !== null && variance < -1) flags.push(`Cash shortage ${naira(Math.abs(variance))} against fuel sales`)
  if (bankMismatch) flags.push(`Cash to bank saved as ${naira(report.to_bank)} but the workings give ${naira(computedBank)}`)
  if (!fuel.hasFuelData) flags.push("No pump readings found for this day")
  if (expenseItems.length && Math.abs(expenseItems.reduce((a, e) => a + n(e.amount), 0) - expenses) >= 1) flags.push("Expense items do not add up to the expenses total")
  const dup = {}
  expenseItems.forEach(e => { const k = `${String(e.description || "").trim().toLowerCase()}|${n(e.amount)}`; dup[k] = (dup[k] || 0) + 1 })
  if (Object.values(dup).some(c => c > 1)) flags.push("Possible duplicate expense (same description and amount twice)")

  const problems = dayProblems(report)

  return (
    <div>
      {problems.length > 0 && (
        <div className="mb-3.5 rounded-[14px] border-2 border-red bg-red-light p-3.5" data-testid="blocked">
          <div className="text-[14px] font-extrabold text-red">This day has wrong entries</div>
          <div className="mt-0.5 text-[12.5px] text-red">Correct these first. The cash alone can't make the day balanced.</div>
          <ul className="mt-2 space-y-2">{problems.map((p, i) => <li key={i} className="text-[12.5px] leading-relaxed text-ink"><b className="block text-red">{p.title}</b>{p.detail}</li>)}</ul>
        </div>
      )}
      {flags.length > 0 && (
        <div className="mb-3.5 rounded-[14px] border border-red/25 bg-red-light p-3.5">
          <div className="mb-1 text-[10px] font-extrabold uppercase tracking-[0.7px] text-red">Check before approving</div>
          {flags.map((f, i) => <div key={i} className="text-[12px] font-semibold text-red">• {f}</div>)}
        </div>
      )}

      <div className="mb-3.5 rounded-[14px] bg-surface p-4">
        <div className="text-[10px] font-bold uppercase tracking-[0.6px] text-ink-4">Cash to Bank</div>
        <div className="mono mt-1 text-[26px] font-black text-ink">{naira(n(report.to_bank))}</div>
        <div className="mt-1 text-[11px] text-ink-4">
          Submitted by {report.submitted_by || "—"} · Status {report.cashup_status || "Not submitted"}
        </div>
      </div>

      <Section title="Fuel sales" aside={naira(fuel.fuelRevenue)}>
        <Line label="PMS" value={naira(fuel.pmsRevenue)} sub={`${L(fuel.pmsLitres)} L${n(report.pms_price) > 0 ? ` @ ${naira(report.pms_price)}` : ""}`} />
        <Line label="AGO" value={naira(fuel.agoRevenue)} sub={`${L(fuel.agoLitres)} L${n(report.ago_price) > 0 ? ` @ ${naira(report.ago_price)}` : ""}`} />
        {pumps.length > 0 && (
          <div className="mt-2 border-t border-surface pt-2">
            {pumps.map(pm => (
              <div key={pm.pump}>
                <Line label={pm.pump} value={`${L(pm.diff)} L`} sub={pm.amount > 0 ? naira(pm.amount) : null} />
                {pm.priceBreakdown && pm.priceBreakdown.map((b, i) => (
                  <div key={i} className="pl-3 text-[10.5px] text-ink-4">{L(b.litres)} L @ {naira(b.price)} = {naira(b.amount)}</div>
                ))}
              </div>
            ))}
          </div>
        )}
      </Section>

      <Section title="Tanks (dip)">
        <div className="grid grid-cols-[1fr_auto_auto_auto] gap-x-3 gap-y-1 text-[11.5px]">
          <div className="text-[9.5px] font-bold uppercase text-ink-4">Tank</div>
          <div className="text-right text-[9.5px] font-bold uppercase text-ink-4">Open</div>
          <div className="text-right text-[9.5px] font-bold uppercase text-ink-4">Close</div>
          <div className="text-right text-[9.5px] font-bold uppercase text-ink-4">Margin</div>
          {tanks.map(t => (
            <React.Fragment key={t.id}>
              <div className="font-semibold text-ink-3">{t.id} · {t.product}</div>
              <div className="mono text-right">{L(t.opening)}</div>
              <div className="mono text-right">{L(t.closing)}</div>
              <div className={`mono text-right font-semibold ${n(t.margin) < 0 ? "text-red" : "text-ink"}`}>{L(t.margin)}</div>
            </React.Fragment>
          ))}
        </div>
      </Section>

      <Section title="Money collected" aside={naira(collected)}>
        {payments.map(([label, v]) => <Line key={label} label={label} value={naira(v)} />)}
        <div className="mt-1 border-t border-surface pt-1.5">
          <Line label="Fuel sales" value={naira(fuel.fuelRevenue)} />
          <Line label={`Variance · ${varLabel}`} value={variance === null ? "—" : naira(variance)} tone={varTone} bold />
        </div>
      </Section>

      {(lpg > 0 || n(report.lpg_kg) > 0 || lube > 0 || lubeItems.length > 0 || n(report.emtl_amount) > 0) && (
        <Section title="LPG, lubricant & other">
          {(lpg > 0 || n(report.lpg_kg) > 0) && <Line label="LPG" value={naira(lpg)} sub={`${L(report.lpg_kg)} kg${n(report.lpg_price) > 0 ? ` @ ${naira(report.lpg_price)}` : ""}${n(report.lpg_remitted) > 0 ? ` · remitted ${naira(report.lpg_remitted)}` : ""}`} />}
          {lubeItems.map((it, i) => <Line key={i} label={it.product || "Lubricant"} value={naira(it.amount)} sub={`${n(it.qty)} × ${naira(it.unitPrice)}`} />)}
          {lubeItems.length === 0 && lube > 0 && <Line label="Lubricant" value={naira(lube)} />}
          {n(report.emtl_amount) > 0 && <Line label="EMTL" value={naira(report.emtl_amount)} />}
        </Section>
      )}

      <Section title="Expenses" aside={naira(expenses)}>
        {expenseItems.length === 0 && <div className="text-[12px] text-ink-4">{expenses > 0 ? "Total recorded but no itemised lines" : "No expenses"}</div>}
        {expenseItems.map((e, i) => (
          <Line key={i} label={e.description || "Expense"} value={naira(n(e.amount))} sub={e.category || null} />
        ))}
      </Section>

      {excessItems.length > 0 && (
        <Section title="Excess (to Cash At Hand)" aside={naira(excessItems.reduce((a, e) => a + n(e.amount), 0))}>
          {excessItems.map((e, i) => <Line key={i} label={e.description || "Excess"} value={naira(n(e.amount))} sub={e.submittedBy ? `by ${e.submittedBy}` : null} />)}
        </Section>
      )}

      <Section title="How cash to bank is worked out">
        <Line label="Cash" value={naira(cash)} />
        <Line label="− Expenses" value={neg(expenses)} tone={expenses ? "red" : undefined} />
        {lpg > 0 && <Line label="+ LPG cash" value={naira(lpg)} />}
        {lube > 0 && <Line label="+ Lubricant" value={naira(lube)} />}
        {truck > 0 && <Line label="− Truck transfer" value={neg(truck)} tone="red" />}
        {zb > 0 && <Line label="− ZB / Amelia" value={neg(zb)} tone="red" />}
        {md > 0 && <Line label="− Cash to MD / E.D" value={neg(md)} tone="red" />}
        <div className="mt-1 border-t border-surface pt-1.5">
          <Line label="Cash to bank" value={naira(computedBank)} bold tone={bankMismatch ? "red" : "green"} />
          {(n(report.pos_mp_charge) > 0 || n(report.pos_zm_charge) > 0) && <Line label="POS charges (info)" value={naira(n(report.pos_mp_charge) + n(report.pos_zm_charge))} />}
        </div>
      </Section>

      <Section title="Notes & proof">
        <Line label="Bank proof photo" value={report.bank_proof_file_id ? "Attached" : "Not attached"} tone={report.bank_proof_file_id ? "green" : undefined} />
        {report.remarks ? <div className="mt-1.5 rounded-[10px] bg-surface p-2.5 text-[12px] text-ink-3">{report.remarks}</div> : <div className="text-[11.5px] text-ink-4">No remarks</div>}
      </Section>
    </div>
  )
}
