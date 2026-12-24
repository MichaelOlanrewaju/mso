/* Payroll sums and wording, shared by the GM and CEO sides. */
import { normaliseMonth, isThirteenth } from "./payMonth"

const num = v => Number(v) || 0

/* Basic x days worked / days expected, less shortages. No days entered means
   full pay. The backend uses the same rule when it saves. */
export function netOf(l) {
  const total = num(l.bonus)
  return Math.round(num(l.basicSalary) * (total > 0 ? num(l.allowances) / total : 1)) - num(l.deductions)
}

const GROUPS = [
  ["Management and office", ["ceo", "owner", "gm", "admin"]],
  ["Supervisors", ["supervisor"]],
  ["Cashiers", ["cashier"]],
  ["Attendants", ["attendant"]],
]
export function groupByRole(people) {
  const left = new Set(people)
  const out = GROUPS.map(([title, roles]) => {
    const members = people.filter(p => roles.includes(String(p.role || "").toLowerCase()))
    members.forEach(p => left.delete(p))
    return { title, members }
  })
  if (left.size) out.push({ title: "Other staff", members: [...left] })
  return out.filter(g => g.members.length)
}

/* Attendance in words. Early payrolls kept an amount in the days column, so
   anything above a month's worth of days is not attendance. */
export function daysText(l) {
  const total = num(l.bonus)
  return total > 0 && total <= 31 ? `${num(l.allowances)} of ${total} days` : ""
}

/* The last ordinary payroll before this one, for "what changed". */
export function previousRun(book, month) {
  if (isThirteenth(month)) return null
  const key = Object.keys(book)
    .filter(m => m < month && !isThirteenth(m) && book[m][0]?.status !== "REJECTED")
    .sort().pop()
  return key ? { month: key, lines: book[key] } : null
}

export function toBook(rows) {
  const book = {}
  rows.forEach(r => {
    const m = normaliseMonth(r.month)
    // Rows typed into the sheet by hand before the app hold a number where the name should be
    if (!/^\d{4}-\d{2}$/.test(m) || !r.staffName || /^\d+$/.test(r.staffName)) return
    ;(book[m] = book[m] || []).push(r)
  })
  return book
}

const ONES = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"]
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"]
function under1000(n) {
  const h = Math.floor(n / 100), r = n % 100
  const small = r < 20 ? ONES[r] : TENS[Math.floor(r / 10)] + (r % 10 ? `-${ONES[r % 10]}` : "")
  return [h ? `${ONES[h]} hundred` : "", small].filter(Boolean).join(" and ")
}
/* The way an amount is written on a Nigerian cheque. */
export function nairaInWords(value) {
  let n = Math.round(Math.abs(num(value)))
  if (!n) return "Nil"
  const parts = []
  ;[["billion", 1e9], ["million", 1e6], ["thousand", 1e3]].forEach(([word, size]) => {
    if (n >= size) { parts.push(`${under1000(Math.floor(n / size))} ${word}`); n %= size }
  })
  if (n) parts.push(parts.length && n < 100 ? `and ${under1000(n)}` : under1000(n))
  const text = parts.join(", ").replace(/, and /g, " and ")
  return `${text.charAt(0).toUpperCase()}${text.slice(1)} naira only`
}
