import { toLocalISO } from "../utils/dateRange"
import { useCallback, useEffect, useRef, useState } from "react"
import { getCurrentCoords } from "../utils/geolocation"

const SCRIPT_URL = import.meta.env.VITE_SCRIPT_URL
/* The station now comes from the signed-in user's session, not from a
   build-time env var — one deployment serves both MSO and M&M. */
import { activeStation } from "../utils/station"
import { mpRateFor, ZM_RATE } from "../config/stations"

function todayISO() {
  return toLocalISO(new Date())
}

/* Retries a genuinely retryable failure (dropped connection, timeout,
   5xx) up to twice more before giving up — same pattern as pump/dip
   submission, since cash-up is entering real money figures and is at
   least as critical to protect from a brief signal drop at the
   station. Safe to retry because saveDailyReport shares the same
   duplicate-check and now-fixed, genuinely-blocking withLock as
   savePumpMetre (see Code.gs) — a retried save that actually
   succeeded the first time is correctly recognized, not
   double-written. */
async function postSaveDailyReport(body) {
  const backoffMs = [600, 1400]
  for (let attempt = 0; attempt < 3; attempt++) {
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), 25000)
    let networkFailed = false
    try {
      const res = await fetch(SCRIPT_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: JSON.stringify(body),
        redirect: "follow",
        signal: controller.signal,
      })
      if (res.ok) return await res.json()
      if (res.status < 500) return await res.json()
      networkFailed = true
    } catch (e) {
      networkFailed = true
    } finally {
      clearTimeout(timeoutId)
    }

    if (networkFailed && attempt < 2) {
      await new Promise(resolve => setTimeout(resolve, backoffMs[attempt]))
      continue
    }
    if (networkFailed) {
      return { ok: false, error: "This is taking too long — check your connection and try again. Nothing was saved.", networkFailure: true }
    }
  }
  return { ok: false, error: "Network error — check your connection and try again.", networkFailure: true }
}

export function useCashupData(username, name, initialDate) {
  const [date, setDate] = useState(initialDate || todayISO())
  const [expected, setExpected] = useState({
    grandTotal: 0, pmsLitres: 0, agoLitres: 0,
    /* 0, not a made-up price. A fabricated default here doesn't just show a
       wrong number — it gets SUBMITTED into DailySales at cash-up and becomes
       stored "real" data that the Summary and Records pages then report. */
    pmsPrice: 0, agoPrice: 0, pmsRevenue: 0, agoRevenue: 0,
    lpgKg: 0, lpgPrice: 0, lpgRevenue: 0,
    hasData: false, closingDipDone: false,
  })
  const [loadingExpected, setLoadingExpected] = useState(true)
  const [posMP, setPosMP] = useState("")
  const [posZM, setPosZM] = useState("")
  const [cashAmt, setCashAmt] = useState("")
  // Bank transfers — separate from POS card payments, no processing fee
  const [trfMP, setTrfMP] = useState("")
  const [trfZBAmelia, setTrfZBAmelia] = useState("")
  const [trfFCMBTruck, setTrfFCMBTruck] = useState("")
  const [trfFCMBMD, setTrfFCMBMD] = useState("")
  // EMTL — Electronic Money Transfer Levy, a flat regulatory charge per
  // qualifying bank transfer
  const [emtlCount, setEmtlCount] = useState("")
  /* Real expenses already logged for this date via the standalone Expenses
     page — fetched, not typed. Cash-up no longer has its own expense entry;
     everything gets logged in exactly one place, and this is what Cash to
     Bank actually subtracts. */
  const [existingExpenses, setExistingExpenses] = useState([])
  // Lubricant/oil — itemized product sales, same pattern as expenses
  /* No unitPrice here on purpose. The price is not the cashier's to hold —
     it comes from the LubricantProducts catalogue, is displayed read-only in
     the UI, and is stamped server-side by saveLubricant when the sale saves. */
  const [lubricantItems, setLubricantItems] = useState([{ product: "", qty: "" }])
  /* Catalogue prices, keyed by product, so lubricantTotal can be computed for
     the on-screen reconciliation without ever trusting a client-held price. */
  const [lubPrices, setLubPrices] = useState({})
  // LPG kg/price are no longer entered here — Sales page now owns them
  // (real pump-metered figures), same as PMS/AGO. Cash-up only handles
  // how much was actually remitted, for reconciliation.
  const [lpgRemitted, setLpgRemitted] = useState("")
  const [remarks, setRemarks] = useState("")
  const [saving, setSaving] = useState(false)
  const [cashupStatus, setCashupStatus] = useState("")
  const [cashupLocked, setCashupLocked] = useState(false)
  const [rejectReason, setRejectReason] = useState("")
  const [requestingEdit, setRequestingEdit] = useState(false)

  /* Oil already recorded for this date: quantity and the price it sold at. */
  const [savedLub, setSavedLub] = useState({})
  /* The form belongs to ONE date. formReady says that date's saved figures have
     arrived; saving before then could replace real figures with blanks. */
  const [formReady, setFormReady] = useState(false)
  const formDateRef = useRef(null)
  const loadSeq = useRef(0)

  const fillForm = useCallback(r => {
    const n = v => (Number(v) ? String(Number(v)) : "")
    setPosMP(n(r?.pos_mp))
    setPosZM(n(r?.pos_zm))
    setCashAmt(n(r?.cash))
    setTrfMP(n(r?.trf_mp))
    setTrfZBAmelia(n(r?.trf_zb_amelia))
    setTrfFCMBTruck(n(r?.trf_fcmb_truck))
    setTrfFCMBMD(n(r?.trf_fcmb_md))
    setEmtlCount(n(Math.round((Number(r?.emtl_amount) || 0) / 50)))
    setLpgRemitted(n(r?.lpg_remitted))
    setRemarks(r?.remarks || "")
    const lub = {}
    ;(r?.lubricantItems || []).forEach(it => {
      if (!it.product) return
      const cur = lub[it.product] || { qty: 0, unitPrice: Number(it.unitPrice) || 0 }
      cur.qty += Number(it.qty) || 0
      lub[it.product] = cur
    })
    setSavedLub(lub)
    const rows = Object.entries(lub).map(([product, v]) => ({ product, qty: String(v.qty) }))
    setLubricantItems(rows.length ? rows : [{ product: "", qty: "" }])
  }, [])

  const loadExpected = useCallback(() => {
    const seq = ++loadSeq.current
    /* First load for this date. Clearing here stops one day's figures being
       carried into, and saved against, another. A manual refresh of the same
       date leaves what the cashier has typed alone. */
    const firstLoad = formDateRef.current !== date
    if (firstLoad) {
      setFormReady(false)
      fillForm(null)
      setCashupStatus("")
      setCashupLocked(false)
      setRejectReason("")
    }
    if (!SCRIPT_URL) {
      setLoadingExpected(false)
      return
    }
    setLoadingExpected(true)
    const url = new URL(SCRIPT_URL)
    url.searchParams.set("action", "getDailyReport")
    url.searchParams.set("station", activeStation())
    url.searchParams.set("date", date)

    fetch(url.toString(), { method: "GET", redirect: "follow" })
      .then(res => res.json())
      .then(d => {
        if (seq !== loadSeq.current) return // an older date answering late
        const r = d.ok ? d.report : null
        if (firstLoad && (d.ok || /No report found/i.test(d.error || ""))) {
          if (r) fillForm(r.cashup_status ? r : { lubricantItems: r.lubricantItems })
          formDateRef.current = date
          setFormReady(true)
        }
        const closingDipDone = !!r?.hasClosing
        // Set regardless of which branch runs below — expenses can exist
        // for a date even before dip/pump data does.
        setExistingExpenses(r?.expense_items || [])
        if (!r || !r.grand_total) {
          setExpected(prev => ({ ...prev, hasData: false, closingDipDone }))
          setLoadingExpected(false)
          return
        }
        /* Same fix as Records/Summary: r.pms_revenue/ago_revenue are stored
           fields that only get written at specific save moments and can sit
           stale at 0 even when real pump readings exist (confirmed directly
           on 23 July — full pump sessions existed while these fields read
           zero). Derive litres LIVE from the real pump sessions when they
           exist; only fall back to the stored fields for older records with
           no PumpMetres rows at all. */
        const map = r.pumpMetres || {}
        let pmsLitresLive = 0, agoLitresLive = 0, hasLive = false
        Object.keys(map).forEach(pump => {
          const sessions = map[pump].sessions || []
          const diff = sessions.length
            ? sessions.reduce((sum, s) => sum + Number(s.diff || 0), 0)
            : Number(map[pump].litres || 0)
          if (sessions.some(s => Number(s.open) > 0 || Number(s.close) > 0) || diff > 0) hasLive = true
          const upperPump = pump.toUpperCase()
          const product = map[pump].product
          /* Same LPG-into-PMS bug found and fixed on the Summary and
             Records pages — this only ever checked for AGO, so an LPG
             pump fell into the PMS bucket by default, inflating the
             cashier's expected reconciliation total by LPG's amount.
             LPG stays fully separate from fuel Variance. */
          if (upperPump.includes("LPG") || product === "LPG") return
          const isAgo = upperPump.includes("AGO") || product === "AGO"
          if (isAgo) agoLitresLive += diff
          else pmsLitresLive += diff
        })
        const pmsLitres = hasLive ? pmsLitresLive : (Number(r.pms_litres) || 0)
        const agoLitres = hasLive ? agoLitresLive : (Number(r.ago_litres) || 0)
        const pmsPrice = Number(r.pms_price) || 0
        const agoPrice = Number(r.ago_price) || 0
        const pmsRevenue = Math.round(pmsLitres * pmsPrice * 100) / 100
        const agoRevenue = Math.round(agoLitres * agoPrice * 100) / 100

        setExpected({
          grandTotal: hasLive ? Math.round((pmsRevenue + agoRevenue) * 100) / 100 : (Number(r.grand_total) || 0),
          pmsLitres, agoLitres, pmsPrice, agoPrice, pmsRevenue, agoRevenue,
          lpgKg: Number(r.lpg_kg) || 0,
          lpgPrice: Number(r.lpg_price) || 0,
          lpgRevenue: Number(r.lpg_revenue) || 0,
          hasData: true,
          closingDipDone,
        })
        setLoadingExpected(false)
      })
      .catch(() => { if (seq === loadSeq.current) setLoadingExpected(false) })

    const lockUrl = new URL(SCRIPT_URL)
    lockUrl.searchParams.set("action", "getEditLockStatus")
    lockUrl.searchParams.set("station", activeStation())
    lockUrl.searchParams.set("date", date)
    fetch(lockUrl.toString(), { method: "GET", redirect: "follow" })
      .then(res => res.json())
      .then(d => {
        if (!d.ok || seq !== loadSeq.current) return
        setCashupStatus(d.cashupStatus || "")
        setCashupLocked(!!d.cashupLocked)
        setRejectReason(d.cashupRejectReason || "")
      })
      .catch(() => {})
  }, [date, fillForm])

  useEffect(() => {
    loadExpected()
  }, [loadExpected])

  /* The page owns the catalogue fetch (useLubricantProducts); it hands the
     prices down here so the running total stays correct. */
  const setLubricantPrices = useCallback(map => setLubPrices(map || {}), [])

  const addLubricant = useCallback(() => {
    setLubricantItems(prev => [...prev, { product: "", qty: "" }])
  }, [])

  const updateLubricant = useCallback((i, field, value) => {
    setLubricantItems(prev => prev.map((it, idx) => (idx === i ? { ...it, [field]: value } : it)))
  }, [])

  const removeLubricant = useCallback(i => {
    setLubricantItems(prev => {
      const next = prev.filter((_, idx) => idx !== i)
      return next.length ? next : [{ product: "", qty: "" }]
    })
  }, [])

  const mp = Number(posMP) || 0
  const zm = Number(posZM) || 0
  const cash = Number(cashAmt) || 0
  const trfMPNum = Number(trfMP) || 0
  const trfZBNum = Number(trfZBAmelia) || 0
  const trfTruckNum = Number(trfFCMBTruck) || 0
  const trfMDNum = Number(trfFCMBMD) || 0
  const trfTotal = trfMPNum + trfZBNum + trfTruckNum + trfMDNum

  const emtlCountNum = Number(emtlCount) || 0
  const EMTL_RATE = 50 // Nigeria's standard flat EMTL charge per qualifying transfer
  const emtlAmount = emtlCountNum * EMTL_RATE

  /* Expenses come from the standalone Expenses page now, not typed here —
     this is the real total already logged for this date, fetched via
     getDailyReport. Cash-up can't create or lose an expense; it can only
     see what's actually on record. */
  const totalExpenses = existingExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0)
  const mpRate = mpRateFor(activeStation())
  const mpCharge = Math.round(mp * mpRate)
  const zmCharge = Math.round(zm * ZM_RATE)
  // TRF (M.P) carries the same charge as the MP terminal itself —
  // both are M.P-linked, so this rolls into the same "POS charges (MP)"
  // total rather than being tracked as a separate transfer fee.
  const trfMPCharge = Math.round(trfMPNum * mpRate)
  const mpNet = mp - mpCharge
  const zmNet = zm - zmCharge
  const trfMPNet = trfMPNum - trfMPCharge
  const totalCharges = mpCharge + zmCharge + trfMPCharge

  // All payment channels together — POS, bank transfers, and cash
  const grossTotal = mp + zm + trfTotal + cash

  /* Priced from the catalogue, not from the row. This figure feeds the day's
     cash reconciliation, so it has to match what the server will actually
     record — anything else and the cashier balances against a number that
     doesn't exist. Moved earlier — cashToBank now needs it below, to match
     the server's own computedToBank formula exactly. */
  // Oil already recorded keeps its original price, exactly as the server does.
  const lubUnitPrice = product => Number(savedLub[product]?.unitPrice ?? lubPrices[product]) || 0
  const lubricantTotal = lubricantItems.reduce(
    (s, it) => s + (Number(it.qty) || 0) * lubUnitPrice(it.product),
    0
  )

  // LPG kg/price/revenue now come from real Sales pump readings (via
  // `expected`, loaded from getDailyReport) instead of being typed here
  // a second time — this section previously sent its own guessed
  // lpg_kg/lpg_price/lpg_revenue on every save, silently overwriting
  // whatever Sales had just correctly computed from actual pump data.
  // Moved earlier — cashToBank now needs lpgSales below.
  const lpgSales = expected.lpgRevenue || 0
  const lpgRemittedNum = Number(lpgRemitted) || 0
  const lpgVariance = lpgSales > 0 ? lpgRemittedNum - lpgSales : null

  /* Confirmed directly: TRF to Z.B Amelia, TRF to FCMB Truck, and TRF to
     FCMB M.D are all expenses — money paid OUT of what was collected, not
     separate collection channels, whatever the "TRF" naming and their
     spot under "Bank Transfers" on the entry screen might suggest. This
     used to ADD all three into both cashToBank and the live variance
     preview, the opposite of correct, and the opposite of what the server's
     own computedToBank formula has done all along — the server always
     recomputes and saves its own figure regardless of what this sends, so
     stored data was never actually wrong, but the live preview a
     supervisor sees while entering cashup was actively misleading,
     showing a different number than what would actually be saved.
     Now matches the server's formula exactly:
       To Bank = Cash − Expenses + LPG + Lubricant − TRF_Truck − Amelia − Cash_to_MD */
  const cashToBank = Math.max(0, cash - totalExpenses + lpgSales + lubricantTotal - trfZBNum - trfTruckNum - trfMDNum)
  /* Confirmed directly, catching a mistake in an earlier fix today:
     Variance must match the server's OWN Collected formula exactly —
     posMp + posZm + cash + trfMp, confirmed by reading the backend
     directly. It never subtracts TRF_Truck/Amelia/CashToMD at all,
     because Cash is entered as the full GROSS figure — the money later
     spent on those items is already inside it. Subtracting them here
     too (which an earlier change today did) would double-count the
     deduction and manufacture a false shortage on this screen exactly
     equal to whatever was spent on Amelia/Truck/M.D that day, even on
     a genuinely balanced day. That subtraction belongs to Cash to Bank
     only (below) — never to Variance. */
  const collectedForVariance = mpNet + zmNet + trfMPNet + cash
  const variance = expected.hasData ? collectedForVariance - expected.grandTotal : null

  // Sales Cash Summary — PMS / AGO / OIL / GAS split, matching the station's
  // paper daily report. Cash to Bank is one lump figure (payments aren't
  // tagged by product at the point of sale — a customer just pays), so an
  // exact split isn't possible. It's split proportionally by each product's
  // share of the day's fuel REVENUE, which we do know from dip/pump readings.
  // Previously the whole fuel total was labelled "PMS" even when a real
  // chunk of it was AGO — this splits it out honestly instead of hiding it.
  const fuelRevenue = (expected.pmsRevenue || 0) + (expected.agoRevenue || 0)
  const pmsShare = fuelRevenue > 0 ? (expected.pmsRevenue || 0) / fuelRevenue : 1
  const agoShare = fuelRevenue > 0 ? (expected.agoRevenue || 0) / fuelRevenue : 0
  const cashSummary = {
    pms: Math.round(cashToBank * pmsShare * 100) / 100,
    ago: Math.round(cashToBank * agoShare * 100) / 100,
    oil: Math.round(lubricantTotal * 100) / 100,
    gas: Math.round(lpgRemittedNum * 100) / 100,
  }
  cashSummary.total = Math.round((cashSummary.pms + cashSummary.ago + cashSummary.oil + cashSummary.gas) * 100) / 100

  let reconStatus = "pending"
  if (variance !== null && expected.grandTotal > 0) {
    if (Math.abs(variance) <= 500) reconStatus = "balanced"
    else if (variance < 0) reconStatus = "short"
    else reconStatus = "over"
  }

  const requestEdit = useCallback(
    message => {
      setRequestingEdit(true)
      return fetch(SCRIPT_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: JSON.stringify({
          action: "saveEditRequest", station: activeStation(), username, name,
          date, type: "cashup",
          message: message || "Requesting permission to correct the cash reconciliation",
        }),
      })
        .then(res => res.json())
        .then(d => {
          setRequestingEdit(false)
          return d
        })
        .catch(() => {
          setRequestingEdit(false)
          return { ok: false, error: "Network error — check connection" }
        })
    },
    [username, name, date]
  )

  const submit = useCallback(async () => {
    if (!formReady) {
      return { ok: false, error: "This day's saved figures haven't loaded yet. Check your connection and tap refresh." }
    }
    if (mp === 0 && zm === 0 && cash === 0 && trfTotal === 0) {
      return Promise.resolve({ ok: false, error: "Enter at least one payment amount" })
    }
    /* Unlocked for both stations. The real bug was the expected-revenue
       calculation trusting a stale stored field — fixed by deriving it live
       from actual pump sessions. With that fixed, there's no remaining
       reason to hold up the save for either station; the comparison
       completes itself once dip data lands. */
    if (cashupLocked) {
      return Promise.resolve({ ok: false, error: `Cash Reconciliation for ${date} has already been approved. Request an edit and wait for GM/Owner approval before resubmitting.`, locked: true })
    }
    const data = {
      pos_mp: mp, pos_zm: zm, cash: cash,
      trf_mp: trfMPNum, trf_zb_amelia: trfZBNum, trf_fcmb_truck: trfTruckNum, trf_fcmb_md: trfMDNum,
      total_expenses: totalExpenses, to_bank: Math.round(cashToBank),
      pos_mp_charge: mpCharge + trfMPCharge, pos_zm_charge: zmCharge,
      emtl_counts: emtlAmount,
      grand_total: expected.grandTotal || 0,
      pms_litres: expected.pmsLitres || 0, pms_price: expected.pmsPrice || 0, pms_revenue: expected.pmsRevenue || 0,
      ago_litres: expected.agoLitres || 0, ago_price: expected.agoPrice || 0, ago_revenue: expected.agoRevenue || 0,
      lpg_remitted: lpgRemittedNum,
      lubricant_rev: Math.round(lubricantTotal),
      lubricant_items: lubricantItems
        .filter(it => it.product && Number(it.qty) > 0)
        .map(it => ({ product: it.product, qty: Number(it.qty) })),
      pms_cash_summary: cashSummary.pms, ago_cash_summary: cashSummary.ago, oil_cash_summary: cashSummary.oil,
      gas_cash_summary: cashSummary.gas, total_cash_summary: cashSummary.total,
      remarks: remarks || "",
    }

    setSaving(true)
    /* Attach GPS coordinates — cash-up must happen on-site per CEO policy,
       and the backend verifies this before accepting the save. A stalled
       network here used to hang indefinitely with no error and no way to
       know whether real money figures actually saved — the same gap
       confirmed on pump/dip submission, fixed here too since cash-up is
       at least as critical. Now also retried on a genuine network failure
       — see postSaveDailyReport above. */
    const coords = await getCurrentCoords()
    const d = await postSaveDailyReport({
      action: "saveDailyReport", station: activeStation(), username, date, data,
      lat: coords?.lat, lng: coords?.lng,
    })

    if (!d.ok) {
      setSaving(false)
      return d
    }

    /* The server saves the oil together with the cash-up. If it is still on the
       older version it won't say so; then send only what isn't recorded yet. */
    const wanted = {}
    data.lubricant_items.forEach(it => { wanted[it.product] = (wanted[it.product] || 0) + it.qty })
    const lubSaves = d.lubricantHandled ? [] : Object.entries(wanted)
      .map(([product, qty]) => ({ product, qty: qty - (savedLub[product]?.qty || 0) }))
      .filter(it => it.qty > 0)
      .map(it =>
        fetch(SCRIPT_URL, {
          method: "POST",
          headers: { "Content-Type": "text/plain" },
          body: JSON.stringify({ action: "saveLubricant", station: activeStation(), username, date, product: it.product, qty: it.qty }),
          redirect: "follow",
        })
      )
    await Promise.all(lubSaves)
    const nowSaved = {}
    data.lubricant_items.forEach(it => {
      nowSaved[it.product] = { qty: (nowSaved[it.product]?.qty || 0) + it.qty, unitPrice: lubUnitPrice(it.product) }
    })
    setSavedLub(nowSaved)
    setSaving(false)
    return d
  }, [formReady, savedLub, lubPrices, mp, zm, cash, trfTotal, trfMPNum, trfZBNum, trfTruckNum, trfMDNum, totalExpenses, cashToBank, mpCharge, zmCharge, trfMPCharge, emtlAmount, expected, lubricantItems, lubricantTotal, username, lpgRemittedNum, cashSummary, date, cashupLocked, remarks])

  return {
    date, setDate,
    expected, loadingExpected, refreshExpected: loadExpected,
    posMP, setPosMP, posZM, setPosZM, cashAmt, setCashAmt,
    trfMP, setTrfMP, trfZBAmelia, setTrfZBAmelia, trfFCMBTruck, setTrfFCMBTruck, trfFCMBMD, setTrfFCMBMD, trfTotal,
    emtlCount, setEmtlCount, emtlAmount,
    existingExpenses,
    lubricantItems, addLubricant, updateLubricant, removeLubricant, lubricantTotal, setLubricantPrices, lubUnitPrice,
    mpCharge, zmCharge, trfMPCharge, mpNet, zmNet, trfMPNet, totalCharges, totalExpenses,
    grossTotal, collected: collectedForVariance, cashToBank, variance, reconStatus, cashSummary,
    lpgRemitted, setLpgRemitted, lpgSales, lpgVariance,
    remarks, setRemarks,
    cashupStatus, cashupLocked, rejectReason, requestEdit, requestingEdit,
    submit, saving, formReady,
  }
}
