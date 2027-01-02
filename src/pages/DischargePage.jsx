import { toLocalISO } from "../utils/dateRange"
import React, { useCallback, useEffect, useMemo, useState } from "react"
import BootStall from "../components/ui/BootStall"
import { getStation, tanksFor } from "../config/stations"
import { useNavigate } from "react-router-dom"
import SafeAreaDebug from "../components/ui/SafeAreaDebug"
import { useAuth, dashboardPathFor } from "../hooks/useAuth"
import { usePageTitle } from "../hooks/usePageTitle"
import ConfirmSubmitModal from "../components/ui/ConfirmSubmitModal"
import { naira, litres, litresValue } from "../utils/format"
import { getToken } from "../utils/session"
import { readJsonReply } from "../utils/readReply"
import { useSettings } from "../hooks/useSettings"
import { monthLabel } from "../utils/payMonth"
import ChangePriceModal from "../components/discharge/ChangePriceModal"

const SCRIPT_URL = import.meta.env.VITE_SCRIPT_URL
/* The station now comes from the signed-in user's session, not from a
   build-time env var — one deployment serves both MSO and M&M. */
import { activeStation } from "../utils/station"
import { motion, AnimatePresence, Collapse, Stagger, StaggerItem, EASE, CountUp } from "../components/motion"
/* Used to be a single hardcoded list ("Tank 3 (AGO)") that didn't match
   either station's real configuration — MSO's TK3 actually holds PMS, and
   M&M has no TK3 at all. Built from each station's real tank config instead,
   so the option shown always matches reality. The stored VALUE is a clean
   tank id ("TK1") rather than a decorative label — needed so a discharge can
   be reliably matched back to a specific tank later (for the dip diff fix). */
function dischargeOptionsFor(stationKey) {
  /* Was excluding LPG here — "refilled by cylinder swap, not tanker
     discharge" — confirmed directly this has changed: LPG restocking
     should now go through the same discharge analysis as PMS/AGO,
     tracked in KG rather than litres. */
  return tanksFor(stationKey)
    .map(t => ({ value: t.id, label: t.name ? `${t.name} (${t.id})` : `${t.id} — ${t.product}` }))
}

// Real Discharge sheet column names — these match the live spreadsheet
// headers exactly, including the ones with parentheses/currency symbols.
const COL = {
  DATE: "Date", STATION: "Station", PRODUCT: "Product", DRIVER: "Driver Name",
  ORDERED: "Ordered Litres / KG", ACTUAL: "Actual Received", SHORTAGE: "Shortage",
  PRICE: "Price Per Litre (₦)", TOTAL: "Total Cost (₦)", WAYBILL: "Waybill No.",
  TRUCK: "Truck No.", SUPPLIER: "Supplier", APPROVED_BY: "Approved By", NOTES: "Notes",
  SUBMITTED_BY: "SubmittedBy", STATUS: "Status", SHORTAGE_AMOUNT: "ShortageAmount",
}

function get(action, extra = {}) {
  if (!SCRIPT_URL) return Promise.resolve({ ok: false, error: "Not connected." })
  const url = new URL(SCRIPT_URL)
  url.searchParams.set("action", action)
  url.searchParams.set("station", activeStation())
  Object.entries(extra).forEach(([k, v]) => url.searchParams.set(k, v))
  return fetch(url.toString(), { method: "GET", redirect: "follow" }).then(r => r.json())
}

function useDischarge(username) {
  const [records, setRecords] = useState([])
  const [loading, setLoading] = useState(true)

  /* silent = refresh in the background WITHOUT flipping the page back to its
     loading state — used after pricing so the screen doesn't blank out. */
  const load = useCallback(async (silent) => {
    if (silent !== true) setLoading(true)
    try {
      const res = await get("getDischarge", { username: username || "", token: getToken() })
      if (res.ok) setRecords(res.discharge || [])
    } catch { /* keep what is on screen */ }
    setLoading(false)
  }, [username])

  /* Apply known changes to the rows already on screen, so a save shows
     instantly instead of waiting for the whole list to be fetched again. */
  const patch = useCallback((byRow) => {
    setRecords(rs => rs.map(r => byRow[r.rowIndex] ? { ...r, ...byRow[r.rowIndex] } : r))
  }, [])

  useEffect(() => { load() }, [load])
  return { records, loading, refresh: load, patch }
}

function productIcon(product) {
  const p = String(product || "").toUpperCase()
  if (p.includes("AGO")) return "bi-fuel-pump-diesel"
  return "bi-fuel-pump"
}

// Who saved the delivery, and when. Older Code files send only the username.
function AddedBy({ r, priced }) {
  const plain = u => { const n = String(u || "").split("@")[0]; return n && n[0].toUpperCase() + n.slice(1) }
  const who = r.addedBy || plain(r[COL.SUBMITTED_BY])
  const by = priced ? r.pricedBy || plain(r["Approved By"]) : ""
  const t = r.Timestamp ? new Date(r.Timestamp) : null
  const when = t && !isNaN(t) ? t.toLocaleString("en-GB", { timeZone: "Africa/Lagos", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }) : ""
  if (!who && !by) return null
  return (
    <div className="mt-0.5 text-[11.5px] leading-snug text-ink-3" data-testid="added-by">
      {who && <>Added by <strong className="text-ink-2">{who}</strong>{when && `, ${when}`}</>}
      {by && <span className="block">Priced by <strong className="text-ink-2">{by}</strong></span>}
    </div>
  )
}

// Robust status check — a record only counts as priced if Status is
// explicitly "PRICED". Anything else (blank, "PENDING", unexpected
// casing from older rows saved before the schema was fully migrated)
// is treated as still needing a price, so nothing silently disappears
// from GM's queue.
function isPriced(r) {
  // A blank line saved by mistake has no litres, so there is nothing to price.
  if (!(Number(r[COL.ACTUAL]) > 0)) return true
  if (String(r[COL.STATUS] || "").trim().toUpperCase() === "PRICED") return true
  // Fallback for sheets where the Status column hasn't been migrated in yet —
  // a filled-in price is itself proof the record was priced.
  return Number(r[COL.PRICE]) > 0
}

// Sheet dates can come back either as "YYYY-MM-DD" strings or as ISO
// datetime strings (if Google Sheets auto-formatted the cell as a Date).
// This normalizes either into a real Date object for comparisons.
function parseSheetDate(v) {
  if (!v) return null
  const s = String(v)
  const d = new Date(s.length <= 10 ? s + "T00:00:00" : s)
  return isNaN(d.getTime()) ? null : d
}

function formatDateLabel(v) {
  const d = parseSheetDate(v)
  if (!d) return String(v || "—")
  return d.toLocaleDateString("en-NG", { weekday: "short", day: "numeric", month: "short", year: "numeric" })
}

function startOfWeek(d) {
  const date = new Date(d)
  const day = date.getDay() // 0 = Sunday
  const diff = day === 0 ? -6 : 1 - day // back to Monday
  date.setDate(date.getDate() + diff)
  date.setHours(0, 0, 0, 0)
  return date
}

function startOfMonth(d) {
  const date = new Date(d.getFullYear(), d.getMonth(), 1)
  date.setHours(0, 0, 0, 0)
  return date
}

function localDateInput(d = new Date()) {
  const year = d.getFullYear()
  const month = String(d.getMonth() + 1).padStart(2, "0")
  const day = String(d.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

function dateKey(value) {
  const d = parseSheetDate(value)
  return d ? localDateInput(d) : ""
}

function displayDateRange(from, to, preset) {
  const fmt = value => {
    if (!value) return ""
    const [y, m, d] = value.split("-").map(Number)
    return new Date(y, m - 1, d).toLocaleDateString("en-NG", { day: "numeric", month: "long", year: "numeric" })
  }
  if (preset === "today") return `Today, ${fmt(from)}`
  if (preset === "yesterday") return fmt(from)
  if (preset === "all") return "All recorded history"
  if (from && to) {
    const short = value => {
      const [y, m, d] = value.split("-").map(Number)
      return new Date(y, m - 1, d).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })
    }
    return `${short(from)} – ${short(to)}`
  }
  if (from) return `From ${fmt(from)}`
  if (to) return `Through ${fmt(to)}`
  return "All recorded history"
}

/* Discharge variance is a single signed number: positive = shortage (received
   less than ordered), negative = overage (received more). Rendering it as one
   value keeps the two impossible to contradict, and lets period totals net out
   correctly — a 600L overage genuinely offsets a 600L shortage elsewhere. */
function varianceLabel(v) {
  const n = Number(v) || 0
  if (!n) return { text: "None", cls: "text-green" }
  return n > 0
    ? { text: `${litres(n)} short`, cls: "text-red font-extrabold" }
    : { text: `${litres(Math.abs(n))} over`, cls: "text-amber font-extrabold" }
}

function varianceMoney(v) {
  const n = Number(v) || 0
  if (!n) return { text: "—", cls: "text-ink-4" }
  return n > 0
    ? { text: naira(n), cls: "text-red font-extrabold" }
    : { text: `+${naira(Math.abs(n))}`, cls: "text-green font-extrabold" }
}

export default function DischargePage() {
  const auth = useAuth({ requireAuth: true })
  const navigate = useNavigate()
  usePageTitle(`Discharge — ${getStation(activeStation()).name}`)

  const { records, loading, refresh, patch } = useDischarge(auth.username)
  const [tab, setTab] = useState("records")
  const [saving, setSaving] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [feedback, setFeedback] = useState(null)

  // Supervisor form
  const [form, setForm] = useState({
    date: toLocalISO(new Date()),
    product: "", supplier: "", driverName: "",
    orderedLitres: "", actualReceived: "", shortage: "",
    truckNumber: "", waybillNo: "", notes: "",
  })

  // GM price form
  const [priceErrors, setPriceErrors] = useState({}) // { "supplier|date": why it was not saved }
  const [priceInputs, setPriceInputs] = useState({}) // { rowIndex: "1229" } — one price per delivery, not per product
  /* Asked immediately after a discharge is submitted, for a tank whose
     opening was already recorded today — the same question the Dip page
     asks when discharge arrives first, now asked from this side too when
     the order is reversed. Confirmed directly this gap existed: opening
     submitted first, discharge added a second time on top of it, silently.

     Array, not a single object — same shape as the Dip page's version,
     since more than one tank can be pending at once. Also checked on page
     load now, not just right after a fresh submission — confirmed
     directly this was a real gap: a discharge submitted earlier, with
     nobody present to answer the prompt at that exact moment (browser
     closed, page navigated away), had no other way to ever get resolved. */
  const [dischargeResolutionPrompt, setDischargeResolutionPrompt] = useState(null) // [{tank, actual, date, answer}]

  useEffect(() => {
    /* Only on the History tab — confirmed directly this was interrupting
       someone actively filling in a brand-new, unrelated discharge on the
       Record tab, popping up over their in-progress form before they'd
       even submitted anything. The immediate post-submission check
       (further down, inside doSubmitDischarge) still covers the case
       where THIS record itself needs resolving right away. */
    if (tab !== "records") return
    if (!auth.username || auth.loading) return
    const checkUrl = new URL(SCRIPT_URL)
    checkUrl.searchParams.set("action", "getPendingDischargeForOpening")
    checkUrl.searchParams.set("station", activeStation())
    checkUrl.searchParams.set("date", toLocalISO(new Date()))
    fetch(checkUrl.toString(), { method: "GET", redirect: "follow" })
      .then(r => r.json())
      .then(d => {
        if (d.ok && (d.pending || []).length > 0) {
          setDischargeResolutionPrompt(d.pending.map(p => ({ tank: p.tank, actual: p.actual, date: d.date, answer: null })))
        }
      })
      .catch(() => {})
  }, [auth.username, auth.loading, tab])

  const { settings } = useSettings()
  const dischargeEditEnabled = settings.dischargeEditEnabled !== "false"
  const [editingRecord, setEditingRecord] = useState(null) // full row being edited
  const [editForm, setEditForm] = useState({})
  const [savingEdit, setSavingEdit] = useState(false)
  const [confirmDeleteDischarge, setConfirmDeleteDischarge] = useState(null)
  const [changePriceRows, setChangePriceRows] = useState(null) // the priced rows of one supplier's delivery
  const [requestingDischargeEdit, setRequestingDischargeEdit] = useState(null)

  const isSupervisor = auth.role === "supervisor" || auth.role === "cashier" || auth.role === "admin"
  const isGM         = auth.role === "gm" || auth.role === "admin"  // admin gets the same Price Discharge tab access as GM
  // isGMOrOwner previously missed admin entirely (auth.isGM only checks
  // role==='gm') even though isGM already let admin open this tab — so
  // admin could price a delivery but then never see the price/total
  // columns it just set. Added 23 Dec 2026 at the owner's request.
  const isGMOrOwner  = auth.isGM || auth.isOwner || auth.role === "ceo" || auth.role === "owner" || auth.role === "admin"

  const resetForm = () => setForm({
    date: toLocalISO(new Date()),
    product: "", supplier: "", driverName: "",
    orderedLitres: "", actualReceived: "", shortage: "",
    truckNumber: "", waybillNo: "", notes: "",
  })

  const [period, setPeriod] = useState("week") // "week" | "month" | "all"
  const [datePreset, setDatePreset] = useState("all")
  const [draftFrom, setDraftFrom] = useState("")
  const [draftTo, setDraftTo] = useState("")
  const [appliedFrom, setAppliedFrom] = useState("")
  const [appliedTo, setAppliedTo] = useState("")
  const [dateFilterError, setDateFilterError] = useState("")

  const applyDatePreset = (preset) => {
    const today = new Date()
    const todayKey = localDateInput(today)
    let from = "", to = ""
    if (preset === "today") from = to = todayKey
    if (preset === "yesterday") {
      const yesterday = new Date(today)
      yesterday.setDate(yesterday.getDate() - 1)
      from = to = localDateInput(yesterday)
    }
    if (preset === "last7") {
      const start = new Date(today)
      start.setDate(start.getDate() - 6)
      from = localDateInput(start); to = todayKey
    }
    if (preset === "month") {
      from = localDateInput(new Date(today.getFullYear(), today.getMonth(), 1))
      to = localDateInput(new Date(today.getFullYear(), today.getMonth() + 1, 0))
    }
    setDatePreset(preset); setDraftFrom(from); setDraftTo(to)
    setAppliedFrom(from); setAppliedTo(to); setDateFilterError("")
  }

  const applyCustomDateRange = () => {
    if (draftFrom && draftTo && draftFrom > draftTo) {
      setDateFilterError("The start date must be on or before the end date.")
      return
    }
    setAppliedFrom(draftFrom); setAppliedTo(draftTo)
    setDatePreset(draftFrom || draftTo ? "custom" : "all")
    setDateFilterError("")
  }

  const clearDateRange = () => {
    setDraftFrom(""); setDraftTo(""); setAppliedFrom(""); setAppliedTo("")
    setDatePreset("all"); setDateFilterError("")
  }
  /* PMS and AGO are never blended into one figure — same principle as the
     fuel-stock hero never combining PMS-on-hand with AGO-on-hand. GM/CEO
     pick which one they're looking at; everything downstream (History,
     period totals, Pricing) respects that choice rather than mixing both
     products into a single misleading number. */
  const [productFilter, setProductFilter] = useState("PMS") // "PMS" | "AGO" | "LPG"
  const [supplierFilter, setSupplierFilter] = useState("all")
  const [showPriced, setShowPriced] = useState(false)  // priced deliveries stay out of the way — they live in the printable Report
  const [showDates, setShowDates] = useState(false)

  /* Every section on this page below the PMS/AGO/LPG toggle is already
     scoped to whichever product is currently selected — so rather than
     threading a per-record unit through 20+ individual display sites,
     the unit just follows productFilter directly. LPG is tracked in
     KG, confirmed directly, never litres. */
  const qty = (value) => productFilter === "LPG" ? `${litresValue(value)}KG` : litres(value)
  const stationTanksTop = tanksFor(activeStation())
  const productForTankId = (tankId) => stationTanksTop.find(t => t.id === tankId)?.product || tankId

  const pending = useMemo(
    () => records.filter(r => !isPriced(r) && productForTankId(r[COL.PRODUCT]) === productFilter),
    [records, productFilter]
  )

  /* Deliveries that already have a price, one line per supplier per day, newest first. */
  const lastPriced = useMemo(() => {
    const by = {}
    records.forEach(r => {
      if (!(Number(r[COL.PRICE]) > 0) || !(Number(r[COL.ACTUAL]) > 0) || productForTankId(r[COL.PRODUCT]) !== productFilter) return
      const supplier = r[COL.SUPPLIER] || "No supplier recorded", key = `${String(r[COL.DATE]).slice(0, 10)}|${supplier}`
      ;(by[key] = by[key] || { key, supplier, rows: [] }).rows.push(r)
    })
    return Object.values(by).sort((a, b) => b.key.localeCompare(a.key))
  }, [records, productFilter])

  /* Every unpriced delivery across ALL products (the "pending" list above is
     only the product currently selected). Drives the banner and the red
     counts on the PMS / AGO / LPG buttons, so nothing unpriced hides behind
     the toggle. */
  const unpricedByProduct = useMemo(() => {
    const out = { PMS: 0, AGO: 0, LPG: 0 }
    records.forEach(r => {
      if (isPriced(r)) return
      const p = productForTankId(r[COL.PRODUCT])
      if (out[p] !== undefined) out[p] += 1
    })
    return out
  }, [records])
  const unpricedTotal = unpricedByProduct.PMS + unpricedByProduct.AGO + unpricedByProduct.LPG

  const landedRef = React.useRef(false)
  useEffect(() => {
    if (landedRef.current || loading || !records.length) return
    landedRef.current = true
    const first = ["PMS", "AGO", "LPG"].find(p => unpricedByProduct[p] > 0)
    if (first) {
      setProductFilter(first)
      if (isGM) setTab("pricing")
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, records])

  const now = useMemo(() => new Date(), [])
  const weekStart = useMemo(() => startOfWeek(now), [now])
  const monthStart = useMemo(() => startOfMonth(now), [now])

  const sumRecords = (list) => list.reduce((acc, r) => {
    acc.ordered += Number(r[COL.ORDERED]) || 0
    acc.litres += Number(r[COL.ACTUAL]) || 0
    acc.cost   += Number(r[COL.TOTAL]) || 0
    acc.shortageAmount += Number(r[COL.SHORTAGE_AMOUNT]) || 0
    acc.shortageLitres += Number(r[COL.SHORTAGE]) || 0
    acc.count += 1
    return acc
  }, { ordered: 0, litres: 0, cost: 0, shortageAmount: 0, shortageLitres: 0, count: 0 })

  /* Per-tank breakdown — the summary strip used to only ever show one
     combined total across every tank, with no way to see which tank
     actually received what. Groups by the product label as stored
     (old-style "Tank 2 (PMS)" or the newer clean form), summed separately. */
  const sumByTank = (list) => {
    const byTank = {}
    list.forEach(r => {
      const label = String(r[COL.PRODUCT] || "Unknown")
      if (!byTank[label]) byTank[label] = { label, litres: 0, cost: 0, count: 0 }
      byTank[label].litres += Number(r[COL.ACTUAL]) || 0
      byTank[label].cost   += Number(r[COL.TOTAL]) || 0
      byTank[label].count  += 1
    })
    return Object.values(byTank).sort((a, b) => b.litres - a.litres)
  }

  /* Per-supplier breakdown — confirmed directly this was needed once
     pricing became per-supplier rather than per-product: with different
     companies now genuinely charging different rates, there was no way
     to see who's actually cheaper, or who tends to deliver short,
     without scrolling through every individual record by hand.
     avgPrice and shortagePct are both derived, not stored — computed
     fresh from whatever's actually priced in the selected period. */
  const sumBySupplier = (list) => {
    const bySupplier = {}
    list.forEach(r => {
      const label = String(r[COL.SUPPLIER] || "No supplier recorded")
      if (!bySupplier[label]) bySupplier[label] = { label, litres: 0, cost: 0, ordered: 0, shortageLitres: 0, count: 0, pricedLitres: 0 }
      const actual = Number(r[COL.ACTUAL]) || 0
      const cost = Number(r[COL.TOTAL]) || 0
      bySupplier[label].litres += actual
      bySupplier[label].cost += cost
      bySupplier[label].ordered += Number(r[COL.ORDERED]) || 0
      bySupplier[label].shortageLitres += Number(r[COL.SHORTAGE]) || 0
      bySupplier[label].count += 1
      // Only litres that actually have a price behind them count toward
      // the average — an unpriced delivery would otherwise drag a
      // supplier's average price toward zero, which isn't real.
      if (cost > 0) bySupplier[label].pricedLitres += actual
    })
    return Object.values(bySupplier)
      .map(s => ({
        ...s,
        avgPrice: s.pricedLitres > 0 ? s.cost / s.pricedLitres : null,
        shortagePct: s.ordered > 0 ? (s.shortageLitres / s.ordered) * 100 : null,
      }))
      .sort((a, b) => b.litres - a.litres)
  }

  const productFilteredRecords = useMemo(
    () => records.filter(r =>
      productForTankId(r[COL.PRODUCT]) === productFilter &&
      (supplierFilter === "all" || String(r[COL.SUPPLIER] || "No supplier recorded") === supplierFilter)
    ),
    [records, productFilter, supplierFilter]
  )

  // Date filtering is intentionally client-side: the existing discharge
  // endpoint and request parameters remain unchanged.
  const visibleRecords = useMemo(() => productFilteredRecords.filter(r => {
    const key = dateKey(r[COL.DATE])
    if (!key) return !appliedFrom && !appliedTo
    return (!appliedFrom || key >= appliedFrom) && (!appliedTo || key <= appliedTo)
  }), [productFilteredRecords, appliedFrom, appliedTo])

  /* Full list of suppliers ever recorded, for the filter dropdown —
     confirmed directly this was needed: CEO wanting to review one
     company's full history had no way to isolate it from everything
     else, only ever seeing it split across many different day-cards. */
  const allSuppliers = useMemo(() => {
    const set = new Set()
    records.forEach(r => set.add(String(r[COL.SUPPLIER] || "No supplier recorded")))
    return Array.from(set).sort()
  }, [records])

  const weekRecords = useMemo(() => productFilteredRecords.filter(r => {
    const d = parseSheetDate(r[COL.DATE])
    return d && d >= weekStart
  }), [productFilteredRecords, weekStart])

  /* Was reading from records directly, not productFilteredRecords —
     confirmed directly this meant "This Month" silently ignored both
     the product filter and the new supplier filter, while "This Week"
     correctly respected both. Fixed to match. */
  const monthRecords = useMemo(() => productFilteredRecords.filter(r => {
    const d = parseSheetDate(r[COL.DATE])
    return d && d >= monthStart
  }), [productFilteredRecords, monthStart])

  const periodLabel = displayDateRange(appliedFrom, appliedTo, datePreset)

  // Group only the records in the active date range so the heading, summary,
  // and visible history always describe the same period.
  const groupedRecords = useMemo(() => {
    const groups = []
    const byDate = {}
    visibleRecords.forEach(r => {
      if (!showPriced && isPriced(r)) return
      const key = String(r[COL.DATE] || "").slice(0, 10)
      if (!byDate[key]) {
        byDate[key] = { date: r[COL.DATE], items: [] }
        groups.push(byDate[key])
      }
      byDate[key].items.push(r)
    })
    return groups.sort((a, b) => String(b.date).slice(0, 10).localeCompare(String(a.date).slice(0, 10)))
  }, [visibleRecords, showPriced])


  if (auth.loading || !auth.user) return <BootStall />

  const doSubmitDischarge = async () => {
    setConfirmOpen(false)
    setSaving(true)
    setFeedback(null)
    const url = new URL(SCRIPT_URL)
    url.searchParams.set("action", "saveDischarge")
    url.searchParams.set("station", activeStation())
    Object.entries({ ...form, username: auth.username, token: getToken() }).forEach(([k, v]) => url.searchParams.set(k, v))
    const res = await fetch(url.toString(), { method: "GET", redirect: "follow" }).then(r => r.json())
    setSaving(false)
    if (res.ok) {
      setFeedback({ ok: true, text: "Discharge recorded." })

      /* Check right away whether this tank's opening was already recorded
         today — if so, this discharge is sitting pending, and the person
         who just submitted it is exactly who should answer whether that
         opening already includes it, not left for whoever happens to open
         Dip entry next. */
      const tankMatch = String(form.product || "").toUpperCase().match(/TANK\s*(\d+)|TK\s*(\d+)/)
      const tankId = tankMatch ? `TK${tankMatch[1] || tankMatch[2]}` : null
      if (tankId) {
        const checkUrl = new URL(SCRIPT_URL)
        checkUrl.searchParams.set("action", "getPendingDischargeForOpening")
        checkUrl.searchParams.set("station", activeStation())
        checkUrl.searchParams.set("date", form.date)
        const pendingRes = await fetch(checkUrl.toString(), { method: "GET", redirect: "follow" }).then(r => r.json())
        const thisTankPending = pendingRes.ok && (pendingRes.pending || []).find(p => p.tank === tankId)
        if (thisTankPending) {
          setDischargeResolutionPrompt([{ tank: tankId, actual: thisTankPending.actual, date: form.date, answer: null }])
          resetForm()
          return // hold off on navigating away until this is resolved
        }
      }

      resetForm()
      refresh()
      setTab("records")
    } else {
      setFeedback({ ok: false, text: res.error || "Save failed." })
    }
  }

  const finishDischargeResolution = async () => {
    if (!dischargeResolutionPrompt || dischargeResolutionPrompt.some(p => p.answer === null)) return
    setSaving(true)
    let allOk = true
    for (const p of dischargeResolutionPrompt) {
      const res = await fetch(SCRIPT_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: JSON.stringify({
          action: "resolveDischargeAfterEntry", station: activeStation(), token: getToken(), username: auth.username,
          date: p.date, tank: p.tank, alreadyIncludesDelivery: p.answer === "yes",
        }),
      }).then(r => r.json()).catch(() => ({ ok: false }))
      if (!res.ok) allOk = false
    }
    setSaving(false)
    setDischargeResolutionPrompt(null)
    if (allOk) {
      setFeedback({ ok: true, text: "Opening confirmed for all pending tanks." })
    } else {
      setFeedback({ ok: false, text: "Some tanks could not be resolved — check the Discharge record manually." })
    }
    refresh()
    setTab("records")
  }

  const handleRequestDischargeEdit = async (r) => {
    setRequestingDischargeEdit(r.rowIndex)
    const res = await fetch(SCRIPT_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: JSON.stringify({
        action: "saveEditRequest", station: activeStation(), token: getToken(), username: auth.username,
        date: r[COL.DATE], type: "discharge", message: `Correct a discharge record on ${r[COL.DATE]}`,
      }),
    }).then(r2 => r2.json()).catch(() => ({ ok: false, error: "Network error — check connection" }))
    setRequestingDischargeEdit(null)
    if (res.ok) {
      setFeedback({ ok: true, text: "Request sent — GM/CEO will be notified for approval." })
    } else {
      setFeedback({ ok: false, text: res.error || "Could not send request." })
    }
  }

  const openEditRecord = (r) => {
    setEditingRecord(r)
    setEditForm({
      driverName: r[COL.DRIVER] || "",
      orderedLitres: r[COL.ORDERED] || "",
      actualReceived: r[COL.ACTUAL] || "",
      waybillNo: r[COL.WAYBILL] || "",
      truckNo: r[COL.TRUCK] || "",
      supplier: r[COL.SUPPLIER] || "",
      notes: r[COL.NOTES] || "",
    })
  }

  const saveEditRecord = async () => {
    if (!editingRecord) return
    setSavingEdit(true)
    const url = new URL(SCRIPT_URL)
    url.searchParams.set("action", "updateDischarge")
    url.searchParams.set("station", activeStation())
    url.searchParams.set("rowIndex", editingRecord.rowIndex)
    url.searchParams.set("username", auth.username)
    url.searchParams.set("role", auth.role)
    url.searchParams.set("token", getToken())
    Object.entries(editForm).forEach(([k, v]) => url.searchParams.set(k, v))
    const res = await fetch(url.toString(), { method: "GET", redirect: "follow" }).then(r => r.json())
    setSavingEdit(false)
    if (res.ok) {
      setFeedback({ ok: true, text: "Discharge record updated." })
      setEditingRecord(null)
      refresh()
    } else {
      setFeedback({ ok: false, text: res.error || "Could not save changes." })
    }
  }

  const handleDeleteDischarge = async () => {
    if (!confirmDeleteDischarge) return
    setSavingEdit(true)
    const url = new URL(SCRIPT_URL)
    url.searchParams.set("action", "deleteDischarge")
    url.searchParams.set("station", activeStation())
    url.searchParams.set("rowIndex", confirmDeleteDischarge.rowIndex)
    url.searchParams.set("username", auth.username)
    url.searchParams.set("token", getToken())
    const res = await fetch(url.toString(), { method: "GET", redirect: "follow" }).then(r => r.json())
    setSavingEdit(false)
    setConfirmDeleteDischarge(null)
    if (res.ok) {
      setFeedback({ ok: true, text: "Discharge record deleted." })
      refresh()
    } else {
      setFeedback({ ok: false, text: res.error || "Could not delete record." })
    }
  }

  /* Correct a price that was already entered. The server checks each row still
     holds the price and litres shown here, and logs old price, new price, reason. */
  const handleChangePrice = async (rows, price, reason) => {
    let res
    try {
      res = await fetch(SCRIPT_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: JSON.stringify({
          action: "changeDischargePrice", station: activeStation(), token: getToken(), username: auth.username,
          pricePerLitre: price, reason,
          rows: rows.map(r => ({ rowIndex: r.rowIndex, price: Number(r[COL.PRICE]), litres: Number(r[COL.ACTUAL]) })),
        }),
      }).then(readJsonReply)
    } catch {
      res = { ok: false, error: "Could not reach the server. Check your connection and try again." }
    }
    if (!res.ok) {
      return /unknown action/i.test(String(res.error || ""))
        ? "Changing a price needs the latest Code.gs. Ask the CEO to deploy it."
        : res.error || "Could not change the price."
    }
    const byRow = {}
    ;(res.items || []).forEach(it => {
      byRow[it.rowIndex] = {
        [COL.PRICE]: price, [COL.TOTAL]: it.totalCost,
        "ShortageAmount": it.shortageAmount, "Approved By": auth.username, [COL.STATUS]: "PRICED",
      }
    })
    patch(byRow)
    setChangePriceRows(null)
    const moved = (res.months || []).map(m => `${monthLabel(m.month)} profit ${m.profit > 0 ? "up" : "down"} ${naira(Math.abs(m.profit))}`).join(", ")
    /* The profit can move by more than this delivery: litres whose own delivery has no price, or was never
       recorded, are costed at the nearest price known. Say so, or the figure looks wrong. */
    const costMove = Math.abs(rows.reduce((t, r) => t + (price - Number(r[COL.PRICE])) * Number(r[COL.ACTUAL]), 0))
    const wider = Math.abs((res.months || []).reduce((t, m) => t + m.profit, 0)) > costMove + 1
    setFeedback({ ok: true, text: [
      `Price changed to ${naira(price)} for ${rows.length} tank${rows.length !== 1 ? "s" : ""}. New total ${naira(res.totalCost)}.`,
      moved ? `${moved}.` : Array.isArray(res.months) && "Profit has not moved yet, because fuel from this delivery has not been sold.",
      wider && "This includes litres sold with no buying price of their own, which use the nearest price.",
      res.months ? "Daily Profit, Monthly P&L and the discharge report now use the new price." : "All reports now use the new price.",
    ].filter(Boolean).join(" ") })
    window.scrollTo({ top: 0, behavior: "smooth" })
    refresh(true)
    return ""
  }

  const handleSubmitDischarge = () => {
    if (!isSupervisor) {
      setFeedback({ ok: false, text: "Only supervisors can record a discharge." })
      return
    }
    if (!form.product || !form.supplier || !form.actualReceived) {
      setFeedback({ ok: false, text: "Product, supplier and actual litres received are required." })
      return
    }
    setConfirmOpen(true)
  }

  // The entry form isn't scoped by productFilter — it's whatever tank
  // the supervisor picks — so its unit follows the selected tank's own
  // product directly, same LPG-is-KG rule as everywhere else.
  const formQty = (value) => productForTankId(form.product) === "LPG" ? `${litresValue(value)}KG` : litres(value)

  // What the review popup shows before the actual save.
  const dischargeReviewRows = [
    { label: "Product / Tank", value: form.product },
    { label: "Supplier", value: form.supplier },
    { label: "Driver", value: form.driverName || "Not entered", warn: !form.driverName },
    { label: "Actual Received", value: `${formQty(form.actualReceived || 0)}` },
    ...(form.orderedLitres ? [{ label: "Ordered", value: `${formQty(form.orderedLitres)}` }] : []),
    { label: "Variance",
      value: (() => {
        const v = form.shortage !== "" ? Number(form.shortage)
                : (form.orderedLitres && form.actualReceived ? Number(form.orderedLitres) - Number(form.actualReceived) : 0)
        if (!v) return "None"
        return v > 0 ? `${formQty(v)} short` : `${formQty(Math.abs(v))} over`
      })(),
      warn: Number(form.shortage) !== 0 },
    ...(form.truckNumber ? [{ label: "Truck No.", value: form.truckNumber }] : []),
    ...(form.waybillNo ? [{ label: "Waybill No.", value: form.waybillNo }] : []),
  ]
  const dischargeWarnings = []
  if (!form.driverName) dischargeWarnings.push("No driver name entered.")
  {
    const v = form.shortage !== "" ? Number(form.shortage)
            : (form.orderedLitres && form.actualReceived ? Number(form.orderedLitres) - Number(form.actualReceived) : 0)
    if (v > 0) {
      dischargeWarnings.push(`Shortage of ${formQty(v)} recorded — this will be flagged for GM/CEO review.`)
    } else if (v < 0) {
      dischargeWarnings.push(`Overage of ${formQty(Math.abs(v))} — you received more than ordered. Confirm the waybill before submitting.`)
    }
  }

  /* Each delivery is priced independently now — a tank getting fuel from
     two different suppliers on the same day (confirmed directly: this
     happens regularly) previously had to share one price for the whole
     product, even though different suppliers can genuinely charge
     different rates. addDischargePrice already existed for exactly
     this — pricing one row at a time — the UI just never used it,
     always calling priceDischargeDay (one price per product, whole day)
     instead. This was a deliberate choice in an earlier session
     ("GM prices a whole day at once, not each tank separately") —
     confirmed directly again just now that this should change. */
  /* One price per SUPPLIER per day, not per individual tank delivery —
     confirmed directly with a real example: AITEO delivering to TK1,
     TK2, and TK3 on the same day should show as one group (49,100L
     total across 3 tanks), one price input, one confirm action — not
     three separate price fields for the same company's single
     delivery run. The backend still only prices one row at a time
     (addDischargePrice), so this loops through every row for that
     supplier+day and prices each one with the same confirmed price,
     rather than needing a new backend endpoint. */
  const handlePriceSupplierGroup = async (rows, price, groupKey) => {
    if (!isGM) {
      setFeedback({ ok: false, text: "Only GM can add pricing." })
      return
    }
    if (!price) return
    setSaving(true)
    setFeedback(null)
    const priceNum = Number(price)
    const rowIndexes = rows.map(r => r.rowIndex)
    let totalCost = 0
    let failedCount = 0
    let errorText = ""
    const done = {}   // rowIndex -> the fields that changed, for the instant on-screen update

    /* ONE request prices every tank in the group (addDischargePriceBatch).
       Before, each tank was its own server round trip, one after another —
       that was the long wait before "saved". */
    const url = new URL(SCRIPT_URL)
    url.searchParams.set("action", "addDischargePriceBatch")
    url.searchParams.set("station", activeStation())
    url.searchParams.set("rowIndexes", rowIndexes.join(","))
    url.searchParams.set("pricePerLitre", priceNum)
    url.searchParams.set("username", auth.username)
    url.searchParams.set("token", getToken())
    let res
    try {
      res = await fetch(url.toString(), { method: "GET", redirect: "follow" }).then(readJsonReply)
    } catch {
      res = { ok: false, error: "Could not reach the server. Check your connection and try again.", network: true }
    }

    if (res.ok) {
      totalCost = res.totalCost || 0
      ;(res.items || []).forEach(it => { done[it.rowIndex] = it })
    } else if (/unknown action/i.test(String(res.error || ""))) {
      /* The server hasn't been updated with the batch action yet — fall back
         to the old tank-by-tank way so pricing never stops working. */
      for (const r of rows) {
        const u = new URL(SCRIPT_URL)
        u.searchParams.set("action", "addDischargePrice")
        u.searchParams.set("station", activeStation())
        u.searchParams.set("rowIndex", r.rowIndex)
        u.searchParams.set("pricePerLitre", priceNum)
        u.searchParams.set("username", auth.username)
        u.searchParams.set("token", getToken())
        const one = await fetch(u.toString(), { method: "GET", redirect: "follow" }).then(readJsonReply).catch(() => ({ ok: false }))
        if (one.ok) { totalCost += one.totalCost || 0; done[r.rowIndex] = { totalCost: one.totalCost, shortageAmount: one.shortageAmount } }
        else { failedCount++; errorText = one.error || errorText }
      }
    } else {
      failedCount = rows.length
      errorText = res.error || ""
    }
    setSaving(false)

    const pricedRows = rows.filter(r => done[r.rowIndex])
    if (pricedRows.length) {
      /* Show the result immediately. */
      const byRow = {}
      pricedRows.forEach(r => {
        byRow[r.rowIndex] = {
          "Price Per Litre (₦)": priceNum,
          "Total Cost (₦)": done[r.rowIndex].totalCost,
          "ShortageAmount": done[r.rowIndex].shortageAmount,
          "Approved By": auth.username,
          "Status": "PRICED",
        }
      })
      patch(byRow)
    }
    if (failedCount === 0) {
      setFeedback({ ok: true, text: `Saved for ${getStation(activeStation()).name}. Priced ${rows.length} tank${rows.length !== 1 ? "s" : ""} at ${naira(price)}/L — total ${naira(totalCost)}.` })
    } else {
      setFeedback({ ok: false, text: `${rows.length - failedCount} of ${rows.length} priced — ${failedCount} failed.${errorText ? " " + errorText : " Check and retry."}` })
    }
    /* A price that did not save stays in its box, with the reason beside the button. */
    setPriceErrors(v => ({ ...v, [groupKey]: failedCount ? errorText || "Check your connection and try again." : "" }))
    if (!failedCount) setPriceInputs(v => ({ ...v, [groupKey]: "" }))
    refresh(true)   // quiet re-sync in the background; the screen is already up to date
  }

  const inputCls = "w-full rounded-[10px] border border-border bg-surface px-3.5 py-2.5 text-[13.5px] text-ink outline-none transition focus:border-brand-accent focus:bg-white"
  const labelCls = "mb-1 block text-[11px] font-bold uppercase tracking-[0.5px] text-ink-4"

  return (
    <div className="mso-ops-page fintech-dark discharge-redesign min-h-screen pb-16" style={{ background: "var(--ftk-bg)" }}>
      <SafeAreaDebug />

      <style>{`
        /* V11 — a genuinely new motion-led Discharge Control Center.
           Presentation only: all existing handlers and data flow stay intact. */
        .discharge-redesign {
          --dc-ink: #111a31;
          --dc-muted: #7a879c;
          --dc-line: #e6ebf4;
          --dc-canvas: #f3f6fc;
          color: var(--dc-ink);
          background: var(--dc-canvas) !important;
          overflow-x: clip;
        }
        .discharge-redesign .discharge-workspace { width: 100%; max-width: 1600px; padding-top: 26px; }
        .discharge-redesign > .sticky {
          color: #fff;
          background: linear-gradient(135deg, var(--brand-primary-dark), var(--brand-primary)) !important;
          border-bottom: 3px solid var(--brand-accent) !important;
          box-shadow: 0 12px 35px rgba(7,15,34,.18);
          backdrop-filter: blur(20px);
        }
        .discharge-redesign > .sticky > div:first-child {
          max-width: 1600px; margin-inline: auto; padding-inline: 24px;
          padding-top: max(var(--sat), 14px); padding-bottom: 14px;
        }
        .discharge-redesign > .sticky > div:first-child button:first-child {
          width: 42px; height: 42px; border-radius: 14px !important;
          color: #d9e6ff !important; background: rgba(255,255,255,.07);
          border: 1px solid rgba(255,255,255,.14) !important;
          transition: transform .25s ease, background .25s ease;
        }
        .discharge-redesign > .sticky > div:first-child button:first-child:hover { transform: translateX(-3px); background: rgba(255,255,255,.14); }
        .discharge-redesign > .sticky > div:first-child .text-\[16px\] { font-size: 17px; letter-spacing: -.4px; color: #fff !important; }
        .discharge-redesign > .sticky > div:first-child .text-\[10\.5px\] { margin-top: 3px; font-size: 11px; color: #9cacc8 !important; }
        .discharge-redesign > .sticky > div:first-child button:last-child {
          border-radius: 12px !important; padding: 10px 15px; color: #07152c !important;
          background: var(--brand-accent) !important;
          box-shadow: 0 5px 22px color-mix(in srgb, var(--brand-accent) 35%, transparent);
          transition: transform .25s ease, box-shadow .25s ease;
        }
        .discharge-redesign > .sticky > div:first-child button:last-child:hover { transform: translateY(-2px); box-shadow: 0 9px 26px color-mix(in srgb, var(--brand-accent) 50%, transparent); }
        .discharge-redesign > .sticky > div:nth-child(2) {
          max-width: 1600px; margin-inline: auto; padding: 0 24px 13px;
          gap: 8px; border-top: 0 !important;
        }
        .discharge-redesign > .sticky > div:nth-child(2) button {
          position: relative; min-height: 39px; border-radius: 11px !important;
          padding-inline: 16px; color: #9aa9c4 !important; background: transparent !important;
          font-size: 12px; font-weight: 750; transition: color .25s ease, background .25s ease, transform .25s ease;
        }
        .discharge-redesign > .sticky > div:nth-child(2) button:hover { color: #fff !important; background: rgba(255,255,255,.06) !important; }
        .discharge-redesign > .sticky > div:nth-child(2) button.dc-tab-active { color: #fff !important; background: rgba(255,255,255,.12) !important; box-shadow: none; }
          position: relative; isolation: isolate; overflow: hidden; display: flex; align-items: flex-end;
          justify-content: space-between; gap: 24px; min-height: 190px; padding: 30px 32px;
          margin-bottom: 22px; color: #fff; border-radius: 25px;
          background: radial-gradient(ellipse at 82% 0%,color-mix(in srgb, var(--brand-accent) 30%, transparent),transparent 34%),
                      radial-gradient(ellipse at 70% 100%,color-mix(in srgb, var(--brand-accent) 18%, transparent),transparent 38%),
                      linear-gradient(118deg,#0b142b 0%,#111f41 52%,#152e55 100%);
          box-shadow: 0 22px 55px rgba(18,38,77,.17);
          animation: dc-enter .65s cubic-bezier(.2,.75,.2,1) both;
        }
        .discharge-redesign .discharge-workspace > .mb-4.flex.gap-2 { gap:8px; margin-bottom:18px; }
        .discharge-redesign .discharge-workspace > .mb-4.flex.gap-2 button { min-height:43px; border-radius:12px !important; border-color:#dfe7f2; box-shadow:0 2px 5px rgba(20,35,59,.025); }
        .discharge-redesign .discharge-workspace select,.discharge-redesign .discharge-workspace input,.discharge-redesign .discharge-workspace textarea { min-height:43px; border-radius:11px !important; border-color:#dce4f0; box-shadow:none; }
        .discharge-redesign .discharge-workspace select:focus,.discharge-redesign .discharge-workspace input:focus,.discharge-redesign .discharge-workspace textarea:focus { border-color:var(--brand-accent); box-shadow:0 0 0 4px color-mix(in srgb, var(--brand-accent) 16%, transparent); }
        .discharge-redesign .discharge-workspace .rounded-\[16px\],.discharge-redesign .discharge-workspace .rounded-\[14px\] { border-radius:18px !important; }
        .discharge-redesign .discharge-workspace .shadow-sm,.discharge-redesign .discharge-workspace .shadow-lift { box-shadow:0 6px 22px rgba(18,38,77,.055) !important; }
        .discharge-redesign .discharge-workspace .divide-surface > :not([hidden]) ~ :not([hidden]),.discharge-redesign .discharge-workspace .border-surface { border-color:#edf1f7; }
        .discharge-redesign .discharge-workspace .bg-white { border-color:#e6ebf4; }
        .discharge-redesign .discharge-workspace .mono { font-variant-numeric:tabular-nums; letter-spacing:-.25px; }
        .discharge-redesign .discharge-workspace section[aria-label="Discharge date filters"] { position:relative; padding:20px; border:1px solid #e3eaf4; border-radius:19px !important; box-shadow:0 8px 24px rgba(20,35,59,.045); animation:dc-enter .5s ease both; }
        .discharge-redesign .discharge-workspace section[aria-label="Discharge date filters"] > div:first-child { align-items:center; }
        .discharge-redesign .discharge-workspace section[aria-label="Discharge date filters"] .rounded-full { transition:transform .2s ease, box-shadow .2s ease, background .2s ease; }
        .discharge-redesign .discharge-workspace section[aria-label="Discharge date filters"] .rounded-full:hover { transform:translateY(-2px); }
        .discharge-redesign .discharge-workspace section[aria-label="Discharge date filters"] button[class*="bg-brand-accent"] { box-shadow:0 5px 13px color-mix(in srgb, var(--brand-accent) 25%, transparent); }
        .discharge-redesign .discharge-workspace .space-y-3 > .overflow-hidden.rounded-\[14px\] { border:1px solid #e3eaf3; box-shadow:0 8px 24px rgba(20,35,59,.045); transition:box-shadow .22s ease; }
        .discharge-redesign .discharge-workspace .space-y-3 > .overflow-hidden.rounded-\[14px\]:hover { box-shadow:0 14px 32px rgba(20,35,59,.075); }
        .discharge-redesign .discharge-workspace .space-y-3 > .overflow-hidden.rounded-\[14px\] > .flex.items-center.gap-3 { min-height:70px; background:linear-gradient(110deg,#fff,#f8fbff); }
        .discharge-redesign .discharge-workspace .space-y-3 > .overflow-hidden.rounded-\[14px\] .bg-navy\/8 { background:var(--brand-accent-light) !important; }
        .discharge-redesign .discharge-workspace .bg-red-light,.discharge-redesign .discharge-workspace .bg-amber-light,.discharge-redesign .discharge-workspace .bg-green-light { border-radius:10px; }
        .discharge-redesign .discharge-workspace button { transition:background-color .18s ease,border-color .18s ease,box-shadow .18s ease,transform .18s ease; }
        .discharge-redesign .discharge-workspace button:active { transform:scale(.985); }
        .discharge-redesign .discharge-workspace button:focus-visible { outline:3px solid color-mix(in srgb, var(--brand-accent) 40%, transparent); outline-offset:2px; }
        .discharge-redesign .discharge-workspace > .overflow-hidden.rounded-\[16px\].bg-white { border:1px solid #e4eaf4; box-shadow:0 12px 35px rgba(20,35,59,.06); }
        .discharge-redesign .discharge-workspace label { min-width:0; }
        .discharge-redesign .discharge-workspace input[type="date"] { color-scheme:light; }
        @keyframes dc-enter { from { opacity:0; transform:translateY(12px); } to { opacity:1; transform:translateY(0); } }
        @media (min-width:1024px) { .discharge-redesign .discharge-workspace > .space-y-3 { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:16px; align-items:start; } .discharge-redesign .discharge-workspace > .space-y-3 > * { min-width:0; } .discharge-redesign .discharge-workspace > .space-y-3 > .overflow-hidden.rounded-\[14px\] { margin-top:0; } .discharge-redesign .discharge-workspace .grid.grid-cols-2.divide-x { grid-template-columns:repeat(4,minmax(0,1fr)); } .discharge-redesign .discharge-workspace .grid.grid-cols-2.divide-x > div { border-bottom:0; padding-top:10px; padding-bottom:10px; } }
        @media (max-width:640px) {
          .discharge-redesign > .sticky > div:first-child { padding-inline:14px; gap:10px; }
          .discharge-redesign > .sticky > div:nth-child(2) { padding-inline:12px; gap:5px; overflow-x:auto; scrollbar-width:none; }
          .discharge-redesign > .sticky > div:nth-child(2) button { flex:0 0 auto; padding-inline:12px; font-size:11px; }
          .discharge-redesign .discharge-workspace { padding:16px 13px 30px; }
          .discharge-redesign .discharge-workspace section[aria-label="Discharge date filters"] { padding:15px; }
          .discharge-redesign .discharge-workspace .mono { overflow-wrap:anywhere; }
          .discharge-redesign .discharge-workspace .grid.grid-cols-2.divide-x { grid-template-columns:repeat(2,minmax(0,1fr)); }
          .discharge-redesign .discharge-workspace .space-y-3 > .overflow-hidden.rounded-\[14px\] { margin-bottom:10px; }
        }
        @media (prefers-reduced-motion:reduce) { .discharge-redesign *, .discharge-redesign *:before, .discharge-redesign *:after { animation-duration:.01ms !important; animation-iteration-count:1 !important; scroll-behavior:auto !important; transition-duration:.01ms !important; } }
      `}</style>

      {/* Compact and sticky — always reachable, never eats permanent
          screen space the way the richer stat card below would if it
          stayed pinned too. */}
      <div className="sticky top-0 z-[200]" style={{ background: "linear-gradient(135deg,var(--brand-primary-dark),var(--brand-primary))", borderBottom: "3px solid var(--brand-accent)", paddingTop: "max(var(--sat),14px)" }}>
        <div className="flex items-center gap-3 px-4 pb-2.5">
          <button type="button" onClick={() => navigate(dashboardPathFor({ role: auth.role, station: auth.station }))}
            className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-[10px] border transition hover:bg-surface"
            style={{ borderColor: "var(--ftk-card-border)", color: "var(--ftk-ink-dim)" }}>
            <i className="bi bi-arrow-left" />
          </button>
          <div className="flex-1">
            <div className="text-[16px] font-extrabold tracking-tight">Discharge</div>
            <div className="text-[10.5px] font-medium">{getStation(activeStation()).name}</div>
          </div>
          <button type="button" onClick={() => navigate(`/discharge-report/${activeStation()}`)}
            className="flex flex-shrink-0 items-center gap-1.5 rounded-full px-3 py-2 text-[11.5px] font-bold text-white"
            style={{ background: "var(--ftk-ink)" }}>
            <i className="bi bi-printer" /> Report
          </button>
        </div>
        <div className="flex gap-1.5 border-t px-3 py-2" style={{ borderColor: "var(--ftk-card-border)" }}>
          {[
            ["records", "Deliveries", null],
            ...(isSupervisor ? [["record", "Record Discharge", null]] : []),
            ...(isGM ? [["pricing", pending.length > 0 ? `Price Discharge (${pending.length})` : "Price Discharge", null]] : []),
          ].map(([k, l]) => (
            <button key={k} type="button" onClick={() => { setTab(k); setFeedback(null) }}
              className={`relative flex-1 rounded-full py-1.5 text-[11.5px] font-bold transition ${tab === k ? "dc-tab-active" : ""}`}
              style={tab === k
                ? { background: "var(--ftk-ink)", color: "#fff" }
                : { background: "var(--ftk-bg)", color: "var(--ftk-ink-dim)" }}>
              {l}
              {tab === k && <motion.span layoutId="dc-tab-underline" transition={{ duration: 0.28, ease: EASE }}
                className="pointer-events-none absolute inset-x-3 bottom-0 h-[2px] rounded-full" style={{ background: "var(--brand-accent)" }} />}
            </button>
          ))}
        </div>
      </div>

      <div className="discharge-workspace mx-auto max-w-[1600px] px-4 py-5 md:px-6 xl:px-8">
        {/* Feedback */}
        <AnimatePresence initial={false}>
        {feedback && (
          <motion.div key="fb" initial={{ opacity: 0, y: -8, height: 0 }} animate={{ opacity: 1, y: 0, height: "auto" }} exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.22 }} style={{ overflow: "hidden" }}>
          <div className={`mb-4 flex items-start gap-2 rounded-[11px] border px-4 py-3 text-[13px] font-semibold ${feedback.ok ? "border-green/20 bg-green-light text-green" : "border-red/20 bg-red-light text-red"}`}>
            <i className={`bi mt-0.5 ${feedback.ok ? "bi-check-circle-fill" : "bi-exclamation-circle-fill"}`} />
            <div className="flex-1">{feedback.text}</div>
            <button type="button" onClick={() => setFeedback(null)}><i className="bi bi-x-lg text-[11px] opacity-40" /></button>
          </div>
          </motion.div>
        )}
        </AnimatePresence>

        {/* PMS/AGO/LPG toggle — never blended, same as the fuel-stock hero
            never combines PMS-on-hand with AGO-on-hand. Governs History,
            period totals, and Pricing below, whichever tab is active. */}
        {(tab === "records" || tab === "pricing") && (
          <div className="mb-4 flex gap-2">
            {["PMS", "AGO", "LPG"].map(p => (
              <button
                key={p} type="button" onClick={() => setProductFilter(p)}
                className={`flex-1 rounded-[12px] py-2.5 text-[13px] font-bold transition ${
                  productFilter === p ? "bg-brand text-white shadow-lift" : "border border-border bg-white text-ink-3"
                }`}
              >
                <i className={`bi ${p === "PMS" ? "bi-fuel-pump-fill" : p === "AGO" ? "bi-droplet-fill" : "bi-fire"} mr-1.5`} />{p}
                {isGMOrOwner && unpricedByProduct[p] > 0 && (
                  <span className="ml-1.5 inline-flex min-w-[18px] items-center justify-center rounded-full bg-red px-1 text-[10.5px] font-extrabold text-white">{unpricedByProduct[p]}</span>
                )}
              </button>
            ))}
          </div>
        )}

        {/* ── RECORDS TAB ── */}
        {tab === "records" && (
          <>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => setShowPriced(v => !v)} aria-pressed={showPriced}
                className={`flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-[12px] font-bold transition ${showPriced ? "border-brand bg-brand text-white" : "border-border bg-white text-ink-3"}`}>
                <i className={`bi ${showPriced ? "bi-eye-fill" : "bi-eye-slash"}`} /> {showPriced ? "Showing priced too" : "Priced hidden"}
              </button>
              {isGMOrOwner && !showPriced && lastPriced.length > 0 && (
                <button type="button" onClick={() => setShowPriced(true)} className="flex items-center gap-1.5 rounded-full border border-border bg-white px-3.5 py-2 text-[12px] font-bold text-ink-2">
                  <i className="bi bi-pencil-square" /> Change a price
                </button>
              )}
              <button type="button" onClick={() => setShowDates(v => !v)} aria-expanded={showDates}
                className={`flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-[12px] font-bold transition ${datePreset !== "all" ? "border-brand-accent bg-brand-accent-light text-brand-accent-dark" : "border-border bg-white text-ink-3"}`}>
                <i className="bi bi-calendar3" /> {datePreset === "all" ? "Dates" : periodLabel}
              </button>
              {allSuppliers.length > 1 && (
                <select value={supplierFilter} onChange={e => setSupplierFilter(e.target.value)} aria-label="Supplier"
                  className="min-w-0 flex-1 rounded-full border border-border bg-white px-3.5 py-2 text-[12px] font-bold text-ink-3 outline-none focus:border-brand-accent sm:flex-none">
                  <option value="all">All suppliers</option>
                  {allSuppliers.map(sp => <option key={sp} value={sp}>{sp}</option>)}
                </select>
              )}
            </div>
            <Collapse open={showDates}>
              <section className="mb-3 rounded-[14px] border border-border bg-white p-3.5" aria-label="Discharge date filters">
                <div className="flex flex-wrap gap-2">
                  {[["today", "Today"], ["yesterday", "Yesterday"], ["last7", "Last 7 days"], ["month", "This month"]].map(([key, label]) => (
                    <button key={key} type="button" onClick={() => applyDatePreset(key)}
                      className={`rounded-full border px-3 py-1.5 text-[11.5px] font-bold transition ${datePreset === key ? "border-brand bg-brand text-white" : "border-border bg-surface text-ink-3"}`}>{label}</button>
                  ))}
                  {datePreset !== "all" && <button type="button" onClick={() => { clearDateRange(); setShowDates(false) }} className="rounded-full px-3 py-1.5 text-[11.5px] font-bold text-red">Clear</button>}
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                  <label className="block text-[11px] font-bold text-ink-3">From
                    <input type="date" value={draftFrom} onChange={e => { setDraftFrom(e.target.value); setDatePreset("custom") }} className="mt-1 block w-full min-w-0 rounded-[9px] border border-border bg-white px-3 py-2 text-[12px] font-semibold text-ink outline-none focus:border-brand-accent" />
                  </label>
                  <label className="block text-[11px] font-bold text-ink-3">To
                    <input type="date" value={draftTo} min={draftFrom || undefined} onChange={e => { setDraftTo(e.target.value); setDatePreset("custom") }} className="mt-1 block w-full min-w-0 rounded-[9px] border border-border bg-white px-3 py-2 text-[12px] font-semibold text-ink outline-none focus:border-brand-accent" />
                  </label>
                  <button type="button" onClick={() => { applyCustomDateRange(); }} className="col-span-2 rounded-[9px] bg-brand-accent px-4 py-2.5 text-[12px] font-extrabold text-white sm:col-span-1">Apply</button>
                </div>
                {dateFilterError && <p role="alert" className="mt-2 text-[11.5px] font-semibold text-red">{dateFilterError}</p>}
              </section>
            </Collapse>

            {loading && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.25, delay: 0.1 }} className="flex flex-col items-center gap-2 py-16">
                <span className="h-6 w-6 animate-spin-fast rounded-full border-2" style={{ borderColor: "color-mix(in srgb, var(--brand-accent) 20%, transparent)", borderTopColor: "var(--brand-accent)" }} />
                <div className="text-[12px] text-ink-4">Loading records…</div>
              </motion.div>
            )}
            {!loading && visibleRecords.length === 0 && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }} className="flex flex-col items-center gap-2 rounded-[16px] bg-white py-14 text-center shadow-sm">
                <i className="bi bi-fuel-pump text-4xl text-ink-4" />
                <div className="text-[14px] font-bold text-ink">No deliveries found</div>
                {(appliedFrom || appliedTo) && <button type="button" onClick={clearDateRange} className="text-[12px] font-bold text-brand-accent-dark underline">Clear dates</button>}
              </motion.div>
            )}
            {!loading && visibleRecords.length > 0 && !showPriced && groupedRecords.length === 0 && (
              <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.3 }} className="flex flex-col items-center gap-3 rounded-[16px] bg-white py-12 text-center shadow-sm">
                <i className="bi bi-check2-circle text-5xl text-green" />
                <div className="text-[15px] font-extrabold text-ink">All {productFilter} deliveries are priced</div>
                <div className="flex flex-wrap justify-center gap-2">
                  <button type="button" onClick={() => navigate(`/discharge-report/${activeStation()}`)} className="flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-[12.5px] font-bold text-white"><i className="bi bi-printer" /> Open report</button>
                  <button type="button" onClick={() => setShowPriced(true)} className="rounded-full border border-border bg-white px-4 py-2 text-[12.5px] font-bold text-ink-3">Show priced</button>
                </div>
              </motion.div>
            )}
            {!loading && visibleRecords.length > 0 && (
              <Stagger key={`${productFilter}-${showPriced}-${supplierFilter}-${datePreset}`} gap={0.05} className="space-y-3">
                {groupedRecords.map((group, gi) => {
                  const allPriced = group.items.every(isPriced)
                  return (
                    <StaggerItem key={gi} whileHover={{ y: -2 }} transition={{ duration: 0.2 }} className="overflow-hidden rounded-[14px] bg-white shadow-sm">
                      {/* One card per day — the day's total is the headline,
                          not each tank buried in its own separate card. */}
                      <div className="flex items-center gap-3 border-b border-surface px-4 py-3.5">
                        <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full text-[16px] text-brand" style={{ background: "var(--brand-accent-light)" }}>
                          <i className="bi bi-calendar3" />
                        </div>
                        <div className="flex-1">
                          <div className="flex items-center gap-1.5 text-[12px] font-semibold text-ink-3">
                            {formatDateLabel(group.date)}
                            {isGMOrOwner && (
                              <span className={`ml-auto flex items-center gap-1 rounded-full px-2 py-[2px] text-[9.5px] font-bold ${allPriced ? "bg-green-light text-green" : "bg-amber-light text-amber"}`}>
                                <i className={`bi ${allPriced ? "bi-check-circle-fill" : "bi-hourglass-split"} text-[8px]`} />
                                {allPriced ? "Priced" : "Needs Price"}
                              </span>
                            )}
                          </div>
                          {/* No combined day total here anymore — confirmed
                              directly: a day's figures should read per
                              supplier, not blended into one number that
                              hides which company delivered what. Each
                              supplier group below carries its own total and
                              its own shortage/overage instead. */}
                        </div>
                      </div>

                      {/* Per-tank breakdown, grouped by SUPPLIER within the
                          day — not a flat list. Confirmed directly with a
                          real example: AITEO delivering to TK1/TK2/TK3 on
                          the same day should read as one supplier's
                          delivery run, not three disconnected rows that
                          happen to share a date. Same grouping now used
                          on the pricing tab. Supervisor sees litres/
                          variance only; GM/Owner also sees price and
                          amount. */}
                      <div className="divide-y divide-surface">
                        {(() => {
                          const bySupplier = group.items.reduce((acc, r) => {
                            const s = r[COL.SUPPLIER] || "No supplier recorded"
                            if (!acc[s]) acc[s] = []
                            acc[s].push(r)
                            return acc
                          }, {})
                          const multipleSuppliers = Object.keys(bySupplier).length > 1
                          return Object.entries(bySupplier).map(([supplier, supplierItems], si) => {
                          const supplierSum = sumRecords(supplierItems)
                          return (
                          <div key={si} className="px-4 py-2.5">
                            <div className="mb-1.5 flex items-baseline justify-between">
                              {multipleSuppliers ? (
                                <div className="text-[10.5px] font-extrabold uppercase tracking-[0.4px] text-ink-3">{supplier}</div>
                              ) : <div />}
                              {/* Each supplier carries its own total and its
                                  own shortage/overage now — no more single
                                  blended figure at the day level. Sign fix
                                  carried over from the old day-total logic:
                                  a positive shortageLitres is a real
                                  shortage (red, minus), negative is an
                                  overage (green, plus) — both now show,
                                  where the old check only ever fired for
                                  shortage. */}
                              <div className="mono text-[13px] font-extrabold text-ink">
                                {qty(supplierSum.litres)}
                                {supplierSum.shortageLitres !== 0 && (
                                  <span className={`ml-1.5 text-[11px] font-bold ${supplierSum.shortageLitres > 0 ? "text-red" : "text-green"}`}>
                                    {supplierSum.shortageLitres > 0 ? "−" : "+"}{qty(Math.abs(supplierSum.shortageLitres))}
                                  </span>
                                )}
                              </div>
                            </div>
                            {isGMOrOwner && supplierItems.some(r => Number(r[COL.PRICE]) > 0) && (
                              <button type="button" onClick={() => setChangePriceRows(supplierItems.filter(r => Number(r[COL.PRICE]) > 0))}
                                aria-label={`Change price for ${supplier}, ${formatDateLabel(group.date)}`}
                                className="mb-2 flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-[10px] border border-border bg-surface text-[12.5px] font-bold text-ink-2">
                                <i className="bi bi-pencil-square text-[12px]" /> Change price
                              </button>
                            )}
                            <div className="space-y-2">
                              {supplierItems.map((r, i) => (
                                <div key={i}>
                                  <div className="flex items-center gap-2.5">
                                    <i className={`bi ${productIcon(r[COL.PRODUCT])} flex-shrink-0 text-[13px] text-ink-4`} />
                                    <div className="min-w-0 flex-1">
                                      <div className="text-[12.5px] font-bold text-ink">{r[COL.PRODUCT]}</div>
                                      {(r[COL.SUPPLIER] || r[COL.DRIVER]) && (
                                        <div className="truncate text-[10px] text-ink-4">
                                          {r[COL.SUPPLIER]}{r[COL.SUPPLIER] && r[COL.DRIVER] && " · "}{r[COL.DRIVER] && `Driver: ${r[COL.DRIVER]}`}
                                        </div>
                                      )}
                                    </div>
                                    <div className="flex-shrink-0 text-right">
                                      <div className="mono text-[12.5px] font-bold text-navy">{qty(r[COL.ACTUAL])}</div>
                                      {Number(r[COL.SHORTAGE]) !== 0 && (
                                        <div className={`mono text-[10px] font-bold ${Number(r[COL.SHORTAGE]) > 0 ? "text-red" : "text-green"}`}>
                                          {Number(r[COL.SHORTAGE]) > 0 ? "−" : "+"}{qty(Math.abs(Number(r[COL.SHORTAGE])))}
                                        </div>
                                      )}
                                    </div>
                                    {isGMOrOwner && (
                                      <div className="flex-shrink-0 text-right">
                                        <div className="mono text-[12.5px] font-bold text-ink">{r[COL.TOTAL] ? naira(r[COL.TOTAL]) : "—"}</div>
                                        {r[COL.PRICE] && <div className="mono text-[9.5px] text-ink-4">@{naira(r[COL.PRICE])}</div>}
                                      </div>
                                    )}
                                    {/* Edit was previously supervisor-only here, with
                                        GM/CEO/Owner having Delete instead of both —
                                        changed so GM/CEO/Owner get Edit too, since a
                                        delete-then-recreate isn't always the right
                                        fix for a genuine mistake. The backend already
                                        allows this group to edit regardless of the
                                        toggle or any lock — this only needed the
                                        button to actually show. Litres alone stay
                                        blocked once priced (the backend enforces
                                        that specifically), but every other field —
                                        driver, supplier, waybill, notes — can still
                                        be corrected on a priced record. */}
                                    {isGMOrOwner && (
                                      <button
                                        type="button"
                                        onClick={() => openEditRecord(r)}
                                        className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-[6px] border border-border text-ink-3"
                                      >
                                        <i className="bi bi-pencil text-[10px]" />
                                      </button>
                                    )}
                                    {/* Edit is supervisor-only here — GM/CEO have
                                        Delete instead, not both. Unpriced only:
                                        once GM has priced it, the total is locked
                                        to that litres figure, so editing would
                                        silently make it wrong. */}
                                    {!isPriced(r) && !isGMOrOwner && dischargeEditEnabled && (
                                      <button
                                        type="button"
                                        onClick={() => openEditRecord(r)}
                                        className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-[6px] border border-border text-ink-3"
                                      >
                                        <i className="bi bi-pencil text-[10px]" />
                                      </button>
                                    )}
                                    {/* Toggle off, supervisor — same request/approve
                                        path as everywhere else, not just a dead
                                        end. Request once; the actual Edit attempt
                                        either succeeds once GM/CEO has approved it,
                                        or the backend explains it's still locked. */}
                                    {!isPriced(r) && !isGMOrOwner && !dischargeEditEnabled && (
                                      <button
                                        type="button"
                                        onClick={() => handleRequestDischargeEdit(r)}
                                        disabled={requestingDischargeEdit === r.rowIndex}
                                        className="flex h-6 items-center gap-1 rounded-[6px] border border-amber/30 bg-amber-light px-2 text-[9.5px] font-bold text-amber"
                                      >
                                        <i className="bi bi-hourglass-split text-[9px]" /> {requestingDischargeEdit === r.rowIndex ? "…" : "Request Edit"}
                                      </button>
                                    )}
                                    {!isPriced(r) && !isGMOrOwner && !dischargeEditEnabled && (
                                      <button
                                        type="button"
                                        onClick={() => openEditRecord(r)}
                                        title="Try editing — works once GM/CEO has approved your request"
                                        className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-[6px] border border-border text-ink-3"
                                      >
                                        <i className="bi bi-pencil text-[10px]" />
                                      </button>
                                    )}
                                    {/* Delete is CEO/GM/Owner-only here — a genuine
                                        mistake (wrong tank, test entry, duplicate),
                                        not something a supervisor removes
                                        themselves. No edit icon shown to this
                                        group here; they have Delete instead. */}
                                    {isGMOrOwner && (
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteDischarge(r)}
                                        className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-[6px] border border-red/25 bg-red-light text-red"
                                      >
                                        <i className="bi bi-trash3 text-[10px]" />
                                      </button>
                                    )}
                                  </div>
                                  <div className="pl-[23px]"><AddedBy r={r} priced={isGMOrOwner && Number(r[COL.PRICE]) > 0} /></div>
                                  {(r[COL.TRUCK] || r[COL.WAYBILL] || r[COL.NOTES]) && (
                                    <div className="mt-1 pl-[21px] text-[10px] text-ink-4">
                                      {r[COL.TRUCK] && <span className="mr-2"><i className="bi bi-truck mr-0.5 opacity-60" />{r[COL.TRUCK]}</span>}
                                      {r[COL.WAYBILL] && <span className="mr-2"><i className="bi bi-receipt mr-0.5 opacity-60" />{r[COL.WAYBILL]}</span>}
                                      {r[COL.NOTES] && <span><i className="bi bi-sticky mr-0.5 opacity-60" />{r[COL.NOTES]}</span>}
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        )})
                        })()}
                      </div>

                    </StaggerItem>
                  )
                })}
              </Stagger>
            )}
          </>
        )}

        {/* ── RECORD DISCHARGE TAB (Supervisor only) ── */}
        {tab === "record" && isSupervisor && (
          <div className="overflow-hidden rounded-[16px] bg-white shadow-sm">
            <div className="border-b border-surface px-5 py-4">
              <div className="text-[14.5px] font-extrabold text-ink">New Discharge Record</div>
              <div className="mt-0.5 text-[11.5px] text-ink-4">Log a fuel discharge as it's received at the station</div>
            </div>
            <div className="space-y-4 p-5">
              <div>
                <div className="mb-2.5 text-[10.5px] font-bold uppercase tracking-[0.5px] text-brand-accent-dark">Discharge Details</div>
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block">
                      <span className={labelCls}>Product / Tank</span>
                      <select value={form.product} onChange={e => setForm(f => ({...f, product: e.target.value}))} className={inputCls}>
                        <option value="">Select…</option>
                        {dischargeOptionsFor(activeStation()).map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                      </select>
                    </label>
                    <label className="block">
                      <span className={labelCls}>Date</span>
                      <input type="date" value={form.date} onChange={e => setForm(f => ({...f, date: e.target.value}))} className={inputCls} />
                    </label>
                  </div>
                  <label className="block">
                    <span className={labelCls}>Supplier</span>
                    <input type="text" placeholder="e.g. NNPC, Ardova, MRS…" value={form.supplier} onChange={e => setForm(f => ({...f, supplier: e.target.value}))} className={inputCls} />
                  </label>
                  <label className="block">
                    <span className={labelCls}>Driver Name</span>
                    <input type="text" placeholder="Driver's name" value={form.driverName} onChange={e => setForm(f => ({...f, driverName: e.target.value}))} className={inputCls} />
                  </label>
                </div>
              </div>

              <div className="border-t border-surface pt-4">
                <div className="mb-2.5 text-[10.5px] font-bold uppercase tracking-[0.5px] text-brand-accent-dark">Quantity</div>
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block">
                      <span className={labelCls}>Ordered <span className="normal-case text-ink-4">(optional)</span></span>
                      <input type="number" inputMode="decimal" placeholder="0" value={form.orderedLitres} onChange={e => setForm(f => ({...f, orderedLitres: e.target.value}))} className={inputCls} />
                    </label>
                    <label className="block">
                      <span className={labelCls}>Actual Received</span>
                      <input type="number" inputMode="decimal" placeholder="0" value={form.actualReceived} onChange={e => setForm(f => ({...f, actualReceived: e.target.value}))} className={inputCls + " font-bold"} />
                    </label>
                  </div>
                  <div className="rounded-[10px] border border-border bg-surface px-3.5 py-3">
                    {/* Auto-calculated only, never manually typed —
                        confirmed directly: a supervisor typing a positive
                        number meaning "this much extra" was silently
                        recorded as a shortage instead, since positive is
                        this system's shortage convention and there's no
                        intuitive reason a person would guess that without
                        being told. Removing the manual field removes the
                        chance of typing the sign wrong — Ordered and
                        Actual are already both entered, so this can always
                        be computed correctly instead of guessed at. */}
                    <span className={labelCls}>Variance (auto-calculated from Ordered − Actual)</span>
                    {form.orderedLitres && form.actualReceived ? (() => {
                      const v = Number(form.orderedLitres) - Number(form.actualReceived)
                      if (v === 0) return <div className="mono text-[15px] font-bold text-ink">Exact match</div>
                      return v > 0
                        ? <div className="mono text-[15px] font-bold text-red">{formQty(v)} short</div>
                        : <div className="mono text-[15px] font-bold text-green">{formQty(Math.abs(v))} over</div>
                    })() : (
                      <div className="text-[12.5px] text-ink-4">Enter Ordered and Actual Received above to see this</div>
                    )}
                  </div>
                </div>
              </div>

              <div className="border-t border-surface pt-4">
                <div className="mb-2.5 text-[10.5px] font-bold uppercase tracking-[0.5px] text-brand-accent-dark">Documentation</div>
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block">
                      <span className={labelCls}>Truck No. <span className="normal-case text-ink-4">(optional)</span></span>
                      <input type="text" placeholder="e.g. LAG-123-XY" value={form.truckNumber} onChange={e => setForm(f => ({...f, truckNumber: e.target.value}))} className={inputCls} />
                    </label>
                    <label className="block">
                      <span className={labelCls}>Waybill No. <span className="normal-case text-ink-4">(optional)</span></span>
                      <input type="text" placeholder="e.g. WB-0231" value={form.waybillNo} onChange={e => setForm(f => ({...f, waybillNo: e.target.value}))} className={inputCls} />
                    </label>
                  </div>
                  <label className="block">
                    <span className={labelCls}>Notes</span>
                    <textarea rows={2} placeholder="Any additional notes…" value={form.notes} onChange={e => setForm(f => ({...f, notes: e.target.value}))} className={inputCls + " resize-none"} />
                  </label>
                </div>
              </div>

              <button type="button" onClick={handleSubmitDischarge} disabled={saving || !form.product || !form.supplier || !form.actualReceived}
                className="flex w-full items-center justify-center gap-2 rounded-[12px] py-3.5 text-[14px] font-bold text-white shadow-lift transition disabled:opacity-40"
                style={{ background: "var(--brand-gradient-btn)" }}>
                {saving ? <><span className="h-4 w-4 animate-spin-fast rounded-full border-2 border-white/30 border-t-white" /> Saving…</> : <><i className="bi bi-fuel-pump" /> Record Discharge</>}
              </button>
            </div>
          </div>
        )}

        {/* ── ADD PRICE TAB (GM only) ── */}
        {tab === "pricing" && isGM && (
          <>
            <div className="mb-3 rounded-[12px] bg-navy px-4 py-3 text-white" data-testid="price-station">
              <div className="text-[12px] text-white/70">You are pricing deliveries for</div>
              <div className="text-[16px] font-extrabold">{getStation(activeStation()).name}</div>
            </div>
            {pending.length === 0 && (
              <div className="flex flex-col items-center gap-3 rounded-[16px] bg-white py-14 text-center shadow-sm">
                <i className="bi bi-check2-all text-4xl text-green" />
                <div className="text-[14px] font-bold text-ink">All {productFilter} priced</div>
                {["PMS", "AGO", "LPG"].filter(p => p !== productFilter && unpricedByProduct[p] > 0).map(p => (
                  <button key={p} type="button" onClick={() => setProductFilter(p)}
                    className="rounded-full bg-amber-light px-4 py-2 text-[12.5px] font-bold text-amber">
                    {unpricedByProduct[p]} {p} still need a price →
                  </button>
                ))}
                {unpricedTotal === 0 && (
                  <button type="button" onClick={() => navigate(`/discharge-report/${activeStation()}`)} className="flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-[12.5px] font-bold text-white"><i className="bi bi-printer" /> Open report</button>
                )}
              </div>
            )}
            <Stagger gap={0.06} className="space-y-3">
              {/* Grouped by day, then by SUPPLIER within the day — not by
                  individual tank delivery. Confirmed directly with a real
                  example: AITEO delivering to TK1/TK2/TK3 on the same day
                  is one group (49,100L across 3 tanks), one price, one
                  confirm action — not three separate price fields for one
                  company's single delivery run. */}
              {Object.entries(
                pending.reduce((groups, r) => {
                  const d = r[COL.DATE]
                  if (!groups[d]) groups[d] = []
                  groups[d].push(r)
                  return groups
                }, {})
              ).map(([date, items]) => {
                const stationTanks = tanksFor(activeStation())
                const productFor = (tankId) => stationTanks.find(t => t.id === tankId)?.product || tankId

                const bySupplier = items.reduce((groups, r) => {
                  const s = r[COL.SUPPLIER] || "No supplier recorded"
                  if (!groups[s]) groups[s] = []
                  groups[s].push(r)
                  return groups
                }, {})

                return (
                  <StaggerItem key={date} whileHover={{ y: -2 }} className="overflow-hidden rounded-[14px] bg-white shadow-sm">
                    <div className="flex items-center gap-3 border-b border-surface px-4 py-3.5">
                      <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full text-[16px]" style={{ background: "var(--brand-accent-light)", color: "var(--brand-accent-dark)" }}>
                        <i className="bi bi-calendar3" />
                      </div>
                      <div className="flex-1">
                        <div className="text-[12px] font-semibold text-ink-3">{formatDateLabel(date)} · {Object.keys(bySupplier).length} supplier{Object.keys(bySupplier).length !== 1 ? "s" : ""}</div>
                        {/* No combined day total here anymore — same fix
                            as the Records tab: figures should read per
                            supplier, not blended into one number that
                            hides which company delivered what. */}
                      </div>
                    </div>

                    {/* One block per SUPPLIER — every tank that company
                        delivered to that day, listed together, one shared
                        price input, one confirm button that prices every
                        row in the group at once. */}
                    <div className="divide-y divide-surface">
                      {Object.entries(bySupplier).map(([supplier, rows]) => {
                        const groupLitres = rows.reduce((s, r) => s + (Number(r[COL.ACTUAL]) || 0), 0)
                        const groupShortage = rows.reduce((s, r) => s + (Number(r[COL.SHORTAGE]) || 0), 0)
                        const groupKey = supplier + "|" + date
                        const priceVal = priceInputs[groupKey] || ""
                        const previewTotal = priceVal ? groupLitres * Number(priceVal) : null
                        /* Was only ever computed for a positive shortage —
                           confirmed directly: a negative groupShortage
                           (an excess/overage) produced no preview at all,
                           even though it's just as real a financial figure
                           as a shortage cost. Fixed to compute for either
                           sign; the label and color below distinguish
                           which one it actually is. */
                        const previewVarianceCost = priceVal && groupShortage !== 0 ? groupShortage * Number(priceVal) : null

                        return (
                          <div key={supplier} className="px-4 py-3.5">
                            <div className="mb-2.5">
                              <div className="text-[13.5px] font-extrabold text-ink">{supplier}</div>
                              {/* Bold and sized up — was reading as a small,
                                  secondary line, confirmed directly this
                                  needed more visual weight. Shortage/overage
                                  summary added here too, matching the
                                  per-supplier total already used on the
                                  Records tab. */}
                              <div className="mono text-[15px] font-extrabold text-ink">
                                {qty(groupLitres)} <span className="text-[11px] font-bold text-ink-4">total across {rows.length} tank{rows.length !== 1 ? "s" : ""}</span>
                                {groupShortage !== 0 && (
                                  <span className={`ml-1.5 text-[12px] font-bold ${groupShortage > 0 ? "text-red" : "text-green"}`}>
                                    {groupShortage > 0 ? "−" : "+"}{qty(Math.abs(groupShortage))}
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="mb-2.5 space-y-1.5">
                              {rows.map((r, i) => {
                                const product = productFor(r[COL.PRODUCT])
                                const shortageVal = Number(r[COL.SHORTAGE]) || 0
                                const orderedVal = Number(r[COL.ORDERED]) || 0
                                return (
                                  <div key={i} className="flex items-center gap-2.5 text-[12px]">
                                    <i className={`bi ${productIcon(r[COL.PRODUCT])} text-[12px] text-ink-4`} />
                                    <div className="flex-1">
                                      <div className="font-semibold text-ink">{r[COL.PRODUCT]} <span className="text-ink-4">({product})</span></div>
                                      {/* Was showing Actual Received only, with
                                          no way to see what was actually
                                          ordered in the first place — the
                                          shortage/overage badge implies a
                                          difference without showing either
                                          number it's derived from. */}
                                      {orderedVal > 0 && (
                                        <div className="text-[10px] text-ink-4">Expected {qty(orderedVal)}</div>
                                      )}
                                      <AddedBy r={r} />
                                    </div>
                                    <div className="mono font-bold text-navy">{qty(r[COL.ACTUAL])}</div>
                                    {shortageVal !== 0 && (
                                      <span className={`rounded-full px-2 py-[2px] text-[10px] font-bold ${shortageVal > 0 ? "bg-red-light text-red" : "bg-green-light text-green"}`}>
                                        {shortageVal > 0 ? "−" : "+"}{qty(Math.abs(shortageVal))}
                                      </span>
                                    )}
                                  </div>
                                )
                              })}
                            </div>
                            <label className="mb-2 block">
                              <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.5px] text-ink-4">Price Per Litre (₦) — applies to all {rows.length} tank{rows.length !== 1 ? "s" : ""} above</span>
                              <input type="number" inputMode="decimal" placeholder="e.g. 1229"
                                value={priceVal}
                                onChange={e => setPriceInputs(v => ({ ...v, [groupKey]: e.target.value }))}
                                className="mono w-full rounded-[10px] border-2 border-brand-accent bg-surface px-3.5 py-2.5 text-[15px] font-bold text-ink outline-none focus:bg-white" />
                            </label>
                            {previewTotal !== null && (
                              <div className="mb-2 space-y-1 rounded-[9px] bg-surface px-3 py-2 text-[12px] text-ink-4">
                                <div>{qty(groupLitres)} × {naira(Number(priceVal))} = <strong className="text-navy">{naira(previewTotal)}</strong></div>
                                {previewVarianceCost !== null && (
                                  <div>
                                    {qty(Math.abs(groupShortage))} {groupShortage > 0 ? "shortage" : "excess"} × {naira(Number(priceVal))} = <strong className={groupShortage > 0 ? "text-red" : "text-green"}>{naira(Math.abs(previewVarianceCost))}</strong> {groupShortage > 0 ? "shortage cost" : "excess value"}
                                  </div>
                                )}
                              </div>
                            )}
                            {priceErrors[groupKey] && <div role="alert" className="mb-2 rounded-[9px] bg-red-light px-3 py-2.5 text-[12.5px] font-semibold text-red">Not saved. {priceErrors[groupKey]}</div>}
                            <button type="button" onClick={() => handlePriceSupplierGroup(rows, priceVal, groupKey)} disabled={saving || !priceVal}
                              className="flex w-full items-center justify-center gap-2 rounded-[11px] bg-green py-2.5 text-[12.5px] font-bold text-white shadow-lift disabled:opacity-40">
                              {saving ? <span className="h-4 w-4 animate-spin-fast rounded-full border-2 border-white/30 border-t-white" /> : <><i className="bi bi-check2" /> Confirm Price for {supplier}</>}
                            </button>
                          </div>
                        )
                      })}
                    </div>
                  </StaggerItem>
                )
              })}
            </Stagger>
            {lastPriced.length > 0 && (
              <section className="mt-5" aria-label="Prices already entered" data-testid="priced-list">
                <h2 className="m-0 text-[14px] font-extrabold text-ink">Prices already entered, {productFilter}</h2>
                <p className="mb-2.5 mt-0.5 text-[12.5px] text-ink-3">Wrong price? Change it here. Profit and reports follow by themselves.</p>
                <div className="overflow-hidden rounded-[14px] border border-border bg-white">
                  {lastPriced.slice(0, 8).map(g => (
                    <div key={g.key} className="flex items-center gap-3 border-b border-surface px-4 py-3 last:border-b-0">
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13px] font-bold text-ink">{g.supplier}</div>
                        <div className="text-[12px] text-ink-3">{formatDateLabel(g.rows[0][COL.DATE])}, {qty(g.rows.reduce((t, r) => t + Number(r[COL.ACTUAL]), 0))}</div>
                      </div>
                      <div className="mono text-right text-[13px] font-extrabold text-ink">{[...new Set(g.rows.map(r => naira(r[COL.PRICE])))].join(" / ")}</div>
                      <button type="button" onClick={() => setChangePriceRows(g.rows)} aria-label={`Change price for ${g.supplier}, ${formatDateLabel(g.rows[0][COL.DATE])}`}
                        className="min-h-[44px] flex-shrink-0 rounded-[10px] border border-border bg-surface px-3.5 text-[12.5px] font-bold text-ink-2">Change</button>
                    </div>
                  ))}
                </div>
                {lastPriced.length > 8 && (
                  <button type="button" onClick={() => { setShowPriced(true); setTab("records") }} className="mt-2 min-h-[44px] w-full text-[12.5px] font-bold text-brand-accent-dark">Show all {lastPriced.length}</button>
                )}
              </section>
            )}
          </>
        )}
      </div>

      <ConfirmSubmitModal
        open={confirmOpen}
        title="Confirm Discharge Record"
        subtitle={`Review before saving — ${form.date}`}
        rows={dischargeReviewRows}
        warnings={dischargeWarnings}
        confirming={saving}
        onConfirm={doSubmitDischarge}
        onCancel={() => setConfirmOpen(false)}
      />

      {/* This tank's opening was already recorded today — asked right here,
          the moment it's actually decided, instead of leaving it for
          whoever next opens Dip entry. */}
      {dischargeResolutionPrompt && (
        <div className="fixed inset-0 z-[300] flex items-end justify-center bg-black/40 sm:items-center">
          <div className="w-full max-w-[440px] rounded-t-[20px] bg-white p-5 sm:rounded-[20px]">
            <div className="mb-1 text-[15px] font-extrabold text-ink">One more thing before this is done</div>
            <div className="mb-4 text-[12.5px] text-ink-3">
              {dischargeResolutionPrompt.length > 1 ? "These tanks already have" : "This tank already has"} an opening recorded today. Does {dischargeResolutionPrompt.length > 1 ? "each reading" : "that reading"} already include the delivery?
            </div>
            <div className="mb-4 space-y-3">
              {dischargeResolutionPrompt.map((p, i) => (
                <div key={p.tank} className="rounded-[12px] border border-border bg-surface p-3.5">
                  <div className="mb-2 text-[13px] font-bold text-ink">{p.tank} — {productForTankId(p.tank) === "LPG" ? `${litresValue(p.actual)}KG` : litres(p.actual)} delivered</div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setDischargeResolutionPrompt(prev => prev.map((x, xi) => xi === i ? { ...x, answer: "yes" } : x))}
                      className={`flex-1 rounded-[9px] border-[1.5px] py-2 text-[12.5px] font-bold ${
                        p.answer === "yes" ? "border-brand-accent bg-brand-accent-light text-brand-accent-dark" : "border-border bg-white text-ink-3"
                      }`}
                    >
                      Yes, already included
                    </button>
                    <button
                      type="button"
                      onClick={() => setDischargeResolutionPrompt(prev => prev.map((x, xi) => xi === i ? { ...x, answer: "no" } : x))}
                      className={`flex-1 rounded-[9px] border-[1.5px] py-2 text-[12.5px] font-bold ${
                        p.answer === "no" ? "border-brand-accent bg-brand-accent-light text-brand-accent-dark" : "border-border bg-white text-ink-3"
                      }`}
                    >
                      No, add it
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <button
              type="button"
              disabled={dischargeResolutionPrompt.some(p => p.answer === null) || saving}
              onClick={finishDischargeResolution}
              className="flex h-[48px] w-full items-center justify-center rounded-[12px] bg-green text-[14px] font-extrabold text-white disabled:opacity-50"
            >
              {saving ? "Saving…" : "Confirm"}
            </button>
          </div>
        </div>
      )}

      {editingRecord && (
        <div className="fixed inset-0 z-[300] flex items-end justify-center bg-black/40 sm:items-center" onClick={() => setEditingRecord(null)}>
          <div className="max-h-[85vh] w-full max-w-[440px] overflow-y-auto rounded-t-[20px] bg-white p-5 sm:rounded-[20px]" onClick={e => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <div className="text-[15px] font-extrabold text-ink">Edit Discharge — {editingRecord[COL.PRODUCT]}</div>
              <button type="button" onClick={() => setEditingRecord(null)} className="flex h-8 w-8 items-center justify-center rounded-full border border-border text-ink-3">
                <i className="bi bi-x-lg text-[12px]" />
              </button>
            </div>

            {[
              ["Supplier", "supplier", "text"],
              ["Driver Name", "driverName", "text"],
              ["Truck No.", "truckNo", "text"],
              ["Waybill No.", "waybillNo", "text"],
              ["Ordered Litres", "orderedLitres", "number"],
              ["Actual Received", "actualReceived", "number"],
              ["Notes", "notes", "text"],
            ].map(([label, key, type]) => (
              <label key={key} className="mb-3 block">
                <span className="mb-1 block text-[11px] font-semibold text-ink-3">{label}</span>
                <input
                  type={type} inputMode={type === "number" ? "decimal" : undefined}
                  value={editForm[key] ?? ""}
                  onChange={e => setEditForm(f => ({ ...f, [key]: e.target.value }))}
                  className="w-full rounded-[10px] border-[1.5px] border-border bg-surface px-3.5 py-2.5 text-[14px] font-medium text-ink outline-none focus:border-brand-accent focus:bg-white"
                />
              </label>
            ))}

            <div className="mt-2 flex gap-2">
              <button type="button" onClick={() => setEditingRecord(null)} className="flex-1 rounded-[10px] border border-border py-2.5 text-[13px] font-semibold text-ink-3">
                Cancel
              </button>
              <button type="button" onClick={saveEditRecord} disabled={savingEdit} className="flex-1 rounded-[10px] bg-green py-2.5 text-[13px] font-bold text-white disabled:opacity-50">
                {savingEdit ? "Saving…" : "Save Changes"}
              </button>
            </div>
          </div>
        </div>
      )}

      {changePriceRows && (
        <ChangePriceModal
          title={`${changePriceRows[0][COL.SUPPLIER] || "No supplier recorded"}, ${formatDateLabel(changePriceRows[0][COL.DATE])}`}
          rows={changePriceRows}
          unit={productForTankId(changePriceRows[0][COL.PRODUCT]) === "LPG" ? "KG" : "L"}
          onSave={handleChangePrice}
          onClose={() => setChangePriceRows(null)}
        />
      )}

      {confirmDeleteDischarge && (
        <div className="fixed inset-0 z-[300] flex items-end justify-center bg-black/40 sm:items-center" onClick={() => setConfirmDeleteDischarge(null)}>
          <div className="w-full max-w-[400px] rounded-t-[20px] bg-white p-5 sm:rounded-[20px]" onClick={e => e.stopPropagation()}>
            <div className="mb-1 text-[15px] font-extrabold text-ink">Delete this discharge record?</div>
            <div className="mb-4 text-[12.5px] text-ink-3">
              {confirmDeleteDischarge[COL.PRODUCT]} — {productForTankId(confirmDeleteDischarge[COL.PRODUCT]) === "LPG" ? `${litresValue(confirmDeleteDischarge[COL.ACTUAL])}KG` : litres(confirmDeleteDischarge[COL.ACTUAL])} on {formatDateLabel(confirmDeleteDischarge[COL.DATE])}. This can't be undone.
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => setConfirmDeleteDischarge(null)} className="flex-1 rounded-[10px] border border-border py-2.5 text-[13px] font-semibold text-ink-3">
                Cancel
              </button>
              <button type="button" onClick={handleDeleteDischarge} disabled={savingEdit} className="flex-1 rounded-[10px] bg-red py-2.5 text-[13px] font-bold text-white disabled:opacity-50">
                {savingEdit ? "Deleting…" : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
