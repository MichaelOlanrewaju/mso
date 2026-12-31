/* Is the day really closed and correct? Balanced means ALL THREE agree:
   the tank dips, the pump readings and the cash. Cash alone is not enough: a day
   whose closing dip was never typed used to say "Balanced" (Ikotun, 11 Dec 2026).

   Plain data in, plain data out, so it can be tested without the page. */

const num = v => Number(v) || 0
const show = v => (Math.round(num(v) * 100) / 100).toLocaleString("en-NG", { maximumFractionDigits: 2 })

/* The first LPG tank is stored under its old field names. */
const field = id => (id === "TK5" ? "lpg_tank" : id.toLowerCase())
const pumpLitres = entry => (entry?.sessions?.length ? entry.sessions.reduce((a, s) => a + num(s.diff), 0) : num(entry?.litres))

/* A gap bigger than this between dips and pumps is a wrong figure, not a normal margin.
   A plus (pumps sold more than left the tank) is a normal margin, so it is allowed more room
   than a minus. Only a plus too big to be real is an error. */
const limitFor = (product, sold) => Math.max(product === "LPG" ? 60 : 400, sold * 0.12)
const plusLimitFor = (product, sold) => (product === "LPG" ? Math.max(100, sold * 0.25) : Math.max(600, sold * 0.15))

export function dipProblems(report, tanks, pumps) {
  const map = report.pumpMetres || {}, list = []
  const rows = tanks.map(t => {
    const f = field(t.id)
    return { id: t.id, product: t.product, unit: t.product === "LPG" ? "kg" : "L", open: num(report[`${f}_opening`]), close: num(report[`${f}_closing`]),
      sold: pumps.filter(p => p.tank === t.id).reduce((a, p) => a + pumpLitres(map[p.id]), 0) }
  })
  const fuel = rows.filter(r => r.product !== "LPG")
  if (!fuel.some(r => r.open > 0 || r.close > 0)) return { closed: false, list: [{ title: "No tank dips", detail: "The opening and closing dips are not entered." }] }
  if (!fuel.some(r => r.close > 0)) return { closed: false, list: [{ title: "No closing dips", detail: "The closing dips are not entered yet." }] }

  rows.forEach(r => {
    const name = `Tank ${r.id.replace(/\D/g, "")} (${r.product})`, limit = limitFor(r.product, r.sold), gap = r.sold - (r.open - r.close)
    const q = v => `${show(v)} ${r.unit}`
    if (!r.open && !r.close) {
      if (r.sold > 0) list.push({ title: `${name}: dips missing`, detail: `Its pumps sold ${q(r.sold)}, but there is no opening or closing.` })
    } else if (!r.open) {
      list.push({ title: `${name}: opening missing`, detail: `Closing is ${q(r.close)}, but the opening is 0.` })
    } else if (!r.close && r.open - r.sold > limit) {
      /* Zero is only true when the pumps really emptied the tank. */
      list.push({ title: `${name}: closing missing`, detail: `Opening ${q(r.open)}, pumps sold ${q(r.sold)}, so about ${q(r.open - r.sold)} should still be there. The closing is 0.` })
    } else if (r.close > r.open) {
      list.push({ title: `${name}: closing is above opening`, detail: `Opening ${q(r.open)}, closing ${q(r.close)}. A delivery may not be added to the opening.` })
    } else if (gap < -limit || gap > plusLimitFor(r.product, r.sold)) {
      list.push({ title: `${name}: dips and pumps don't agree`, detail: `The tank went down ${q(r.open - r.close)}, but its pumps sold ${q(r.sold)}. Check the opening, the closing and the pump readings.` })
    }
  })
  return { closed: true, list }
}

export function pumpProblems(report, pumps) {
  const map = report.pumpMetres || {}, list = []
  const used = Object.values(map).some(e => pumpLitres(e) > 0)
  if (!used) return { closed: false, list: [{ title: "No closing pump readings", detail: "The pumps have no litres sold for this day yet." }] }
  pumps.forEach(p => {
    const sessions = map[p.id]?.sessions || []
    if (!sessions.length) {
      /* Only the sales are known, or the pump was never opened. */
      if (!map[p.id]?.litres && p.product !== "LPG") list.push({ title: `Pump ${p.id}: no reading`, detail: "Nothing was entered for this pump. If it was not working, enter the same opening and closing." })
      return
    }
    sessions.forEach(s => {
      const open = num(s.open), close = num(s.close), diff = num(s.diff)
      /* A meter that passes its last figure starts again from 0. */
      const rolled = close < open && [1e5, 1e6, 1e7].some(m => Math.abs(close + m - open - diff) <= 1)
      const when = sessions.length > 1 ? ` (session ${s.sessNum || 1})` : ""
      if (rolled) { /* fine */ }
      else if (open > 0 && close === 0) list.push({ title: `Pump ${p.id}${when}: closing missing`, detail: `Opening is ${show(open)}, but there is no closing reading.` })
      else if (close > 0 && open === 0) list.push({ title: `Pump ${p.id}${when}: opening missing`, detail: `Closing is ${show(close)}, but the opening is 0.` })
      else if (close > 0 && close < open) list.push({ title: `Pump ${p.id}${when}: closing is below opening`, detail: `Opening ${show(open)}, closing ${show(close)}.` })
      else if (Math.abs(close - open - diff) > 1) list.push({ title: `Pump ${p.id}${when}: litres are wrong`, detail: `Closing less opening is ${show(close - open)}, but ${show(diff)} was saved.` })
      if (diff > 0 && num(s.price) === 0) list.push({ title: `Pump ${p.id}${when}: no price`, detail: `${show(diff)} sold with no price.` })
    })
  })
  return { closed: true, list }
}

/* variance: money collected less fuel sales, or null when it can't be worked out. */
export function dayHealth({ report, tanks, pumps, variance, money }) {
  const dips = dipProblems(report, tanks, pumps), meters = pumpProblems(report, pumps)
  const cashIn = !!report.cashup_status || num(report.pos_mp) + num(report.pos_zm) + num(report.cash) + num(report.trf_mp) > 0
  const wrong = (dips.closed ? dips.list.length : 0) + (meters.closed ? meters.list.length : 0)
  const open = !dips.closed || !meters.closed || !cashIn || variance === null
  const off = variance !== null && cashIn && Math.abs(variance) >= 1

  const part = (x, ok) => (!x.closed ? { label: "Not entered", tone: "warning" } : x.list.length ? { label: `${x.list.length} to fix`, tone: "danger" } : { label: ok, tone: "good" })
  const cash = !cashIn ? { label: "Not entered", tone: "warning" } : variance === null ? { label: "Pending", tone: "neutral" } : !off ? { label: "Balanced", tone: "good" }
    : { label: `${variance < 0 ? "Shortage" : "Surplus"} ${money(Math.abs(variance))}`, tone: variance < 0 ? "danger" : "warning" }

  let label, tone, note
  if (wrong) { label = "Not balanced"; tone = "danger"; note = `${wrong} dip or pump ${wrong === 1 ? "entry needs" : "entries need"} to be corrected${off ? ", and the cash does not match" : ""}.` }
  else if (open) { label = "Not closed"; tone = "warning"; note = `Still waiting for ${[!dips.closed && "tank dips", !meters.closed && "pump readings", !cashIn && "cash-up"].filter(Boolean).join(", ") || "sales figures"}.` }
  else if (off) { label = variance < 0 ? "Shortage" : "Surplus"; tone = variance < 0 ? "danger" : "warning"; note = `Dips and pumps are correct. Money collected is ${variance < 0 ? "below" : "above"} fuel sales.` }
  else { label = "Balanced"; tone = "good"; note = "Tank dips, pump readings and cash all agree." }

  return { label, tone, note, balanced: label === "Balanced", problems: [...dips.list, ...meters.list],
    parts: [{ name: "Tank dips", ...part(dips, "Correct") }, { name: "Pump readings", ...part(meters, "Correct") }, { name: "Cash", ...cash }] }
}
