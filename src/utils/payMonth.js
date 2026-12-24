/* Payroll periods. "2026-12" is December's work. "2026-13" is the 13th month
   salary for 2026: its own run, prepared and approved apart from December. */
const pad = n => String(n).padStart(2, "0")

export function normaliseMonth(raw) {
  if (!raw) return ""
  const s = String(raw).trim()
  if (/^\d{4}-\d{2}$/.test(s)) return s
  const d = new Date(s)
  return isNaN(d.getTime()) ? s : `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
}

export const isThirteenth = m => /-13$/.test(normaliseMonth(m))

export function monthLabel(m) {
  const s = normaliseMonth(m)
  if (!s) return "—"
  const [y, mo] = s.split("-")
  if (mo === "13") return `13th Month Salary ${y}`
  return new Date(Number(y), Number(mo) - 1, 1).toLocaleDateString("en-NG", { month: "long", year: "numeric" })
}

/* Salaries are prepared in the first days of the NEXT month, so for the first
   10 days this opens on the month just worked. It used to open on the current
   month, which is how August to November 2026 were saved one month ahead. */
export function defaultPayMonth(now = new Date()) {
  const back = now.getDate() <= 10 ? 1 : 0
  const d = new Date(now.getFullYear(), now.getMonth() - back, 1)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
}

/* Newest first. The 13th month sits after December of its year. */
export function payMonthOptions(selected, now = new Date()) {
  const list = []
  for (let i = 0; i < 24; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    if (d.getMonth() === 11) list.push(`${d.getFullYear()}-13`)
    list.push(`${d.getFullYear()}-${pad(d.getMonth() + 1)}`)
  }
  if (selected && !list.includes(selected)) { list.push(selected); list.sort((a, b) => b.localeCompare(a)) }
  return list
}
