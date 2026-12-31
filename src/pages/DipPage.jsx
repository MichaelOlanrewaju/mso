import { toLocalISO } from "../utils/dateRange"
import React, { useEffect, useState } from "react"
import BootStall from "../components/ui/BootStall"
import { litres, litresValue } from "../utils/format"
import { useNavigate } from "react-router-dom"
import { ToastProvider, useToast } from "../components/layout/ToastProvider"
import SafeAreaDebug from "../components/ui/SafeAreaDebug"
import OpsContextStrip from "../components/ui/system/OpsContextStrip"
import DateRow from "../components/dip/DateRow"
import StatusStrip from "../components/dip/StatusStrip"
import ModeToggle from "../components/dip/ModeToggle"
import StepProgress from "../components/dip/StepProgress"
import WizardNav from "../components/dip/WizardNav"
import StepsDrawer from "../components/dip/StepsDrawer"
import PhotoCapture from "../components/dip/PhotoCapture"
import { TankStepPanel } from "../components/dip/StepPanels"
import ConfirmSubmitModal from "../components/ui/ConfirmSubmitModal"
import { useAuth, dashboardPathFor } from "../hooks/useAuth"
import { useDipData } from "../hooks/useDipData"
import { useSettings } from "../hooks/useSettings"
/* Tanks come from the station config now — M&M has no TK3, so a shared list
   would render a dip field for a tank that isn't there. */
import { tanksFor, getStation } from "../config/stations"
import { activeStation } from "../utils/station"
import { usePrices } from "../hooks/usePrices"
import StationNotSetUp from "../components/ui/StationNotSetUp"
import { usePageTitle } from "../hooks/usePageTitle"

function todayISO() {
  return toLocalISO(new Date())
}

function DipInner() {
  const auth = useAuth({ requireAuth: true })
  /* Was computed once at module load time, before this component even
     mounted — meaning STEPS permanently reflected whichever station
     happened to be active the first time this file was ever loaded, and
     never updated again for the rest of the session. Same bug found and
     fixed on the Sales/Pump page — confirmed directly there: worked fine
     for MSO (loaded first), silently kept showing MSO's tank list even
     after switching to M&M. Moved inside the component so it re-reads
     the current station on every render instead. */
  const STEPS = tanksFor(activeStation()).map(cfg => ({ type: "tank", cfg }))
  const [date, setDate] = useState(todayISO())

  const {
    status, tankState, hasOpening, hasClosing, hasCash, existingPhotos,
    dipOpeningLocked, dipClosingLocked, requestEdit, requestingEdit,
    updateTank, saveOpening, saveClosing, savePhoto, refresh,
    checkPendingDischarge, resolveDischargeTank,
  } = useDipData(auth.username, date)
  const { prices, loading: pricesLoading, refresh: refreshPrices } = usePrices()
  const { settings } = useSettings()
  const photoUploadEnabled = false   // camera only — gallery/file attach is no longer offered

  const navigate = useNavigate()
  const toast = useToast()
  usePageTitle(`Dip Entry — ${getStation(activeStation()).name}`)

  const [mode, setMode] = useState("open")
  const [current, setCurrent] = useState(0)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [photos, setPhotos] = useState({})
  const [uploadProgress, setUploadProgress] = useState({})
  const [editRequested, setEditRequested] = useState(false)
  const [dischargePrompt, setDischargePrompt] = useState(null) // [{tank, actual, supplier, answer}]

  // When data finishes loading for a date, jump mode to whichever stage
  // already has data — matches original setMode('close', true) on load.
  useEffect(() => {
    if (status === "ready") {
      if (hasOpening || hasClosing) setMode("close")
      else setMode("open")
      if (hasOpening || hasClosing) {
        toast.showToast("Data loaded", `Existing readings found for ${date}`, "ok")
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status])

  // Seed photo indicators from what's already saved on the backend —
  // previously this always started empty, so an already-captured photo
  // looked "missing" after any navigation or reload even though the
  // file itself was safely sitting in Drive the whole time. Re-runs when
  // mode flips between Opening/Closing since those are separate sessions.
  useEffect(() => {
    if (status !== "ready") return
    const sessionLabel = mode === "open" ? "Morning" : "Evening"
    const seeded = {}
    STEPS.forEach(s => {
      const key = `${s.cfg.id}__${sessionLabel}`
      if (existingPhotos[key]) seeded[s.cfg.id] = { saved: true, fileId: existingPhotos[key].fileId }
    })
    setPhotos(seeded)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, mode, existingPhotos])

  useEffect(() => {
    setTimeout(() => {
      const el = document.getElementById("mainInp")
      if (el) el.focus()
    }, 100)
  }, [current])

  if (auth.loading || !auth.user) {
    return <BootStall />
  }

  /* This is the actual fix, not just a submit-time guard rail — tracing
     a real incident confirmed the true problem was timing: prices
     start at { pms:0, ago:0, lpg:0 } until usePrices()'s fetch
     resolves, and closing out fast enough (right as the page opens)
     let someone submit before the real price ever loaded. A check at
     submit time catches that after the fact; this stops it from ever
     being possible — Closing mode simply doesn't render its
     interactive form at all until prices have genuinely finished
     loading, the same way the page already waits for auth. Opening
     mode is unaffected, since it never involves a price. */
  if (mode === "close" && pricesLoading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-pagebg">
        <span className="h-6 w-6 animate-spin-fast rounded-full border-2 border-cyan/20 border-t-cyan" />
        <div className="text-[13px] font-semibold text-ink-3">Loading today's price…</div>
      </div>
    )
  }

  const step = STEPS[current]
  const isLast = current === STEPS.length - 1
  const stepKey = step.cfg.id
  const isLocked = mode === "open" ? dipOpeningLocked : dipClosingLocked

  const handleRequestEdit = async () => {
    const result = await requestEdit(date, mode === "open" ? "dip_opening" : "dip_closing", auth.name || auth.username)
    if (!result.ok) {
      toast.showToast("Could not send request", result.error || "Please try again", "err")
      return
    }
    setEditRequested(true)
    toast.showToast("Edit requested", "Waiting for GM or Owner to approve", "ok")
  }

  const handleDateChange = newDate => {
    setDate(newDate)
    setCurrent(0)
    setPhotos({})
    setEditRequested(false)
  }

  const handlePhoto = (dataUrl, mimeType) => {
    // Shows the just-captured image immediately using the local data URI
    // — instant, no network dependency. This stays the source of truth
    // for "what I just took" even after upload; only a future page
    // visit (when only fileId is known) needs to fetch from Drive.
    setPhotos(prev => ({ ...prev, [stepKey]: { saved: false, localUrl: dataUrl } }))
    setUploadProgress(prev => ({ ...prev, [stepKey]: 0 }))
    savePhoto(date, mode === "open" ? "Morning" : "Evening", stepKey, dataUrl, mimeType, pct => {
      setUploadProgress(prev => ({ ...prev, [stepKey]: pct }))
    }).then(d => {
      setPhotos(prev => ({ ...prev, [stepKey]: { saved: true, localUrl: dataUrl } }))
      setUploadProgress(prev => {
        const next = { ...prev }
        delete next[stepKey]
        return next
      })
      toast.showToast(d.ok ? "Photo saved" : "Photo captured", d.ok ? "Uploaded to Drive" : "Will retry on next sync", d.ok ? "ok" : "warn")
    })
  }


  const doSubmit = async () => {
    /* Confirmed directly, tracing a real incident: MSO's 1 September
       readings were submitted with every pump at Price=0, cascading
       into Grand Total=0 and a false ~N22.4M variance — even though
       the real price (N1,265) had been sitting in the Pricing sheet
       since 28 August. The cause was a timing gap, not missing data:
       usePrices() starts at { pms:0, ago:0, lpg:0 } until its fetch
       resolves, and nothing here ever waited for that or checked the
       result before allowing submit. A supervisor closing out fast
       enough, right as the page opened, could submit before the real
       price loaded. This blocks exactly that gap — only for Closing,
       since Opening readings don't involve a price at all, and only
       for products this station's own tanks actually sell. */
    if (mode === "close") {
      /* Confirmed directly, tracing a real incident across MSO's 13-16
         September: the app already has a mechanism to detect a price
         change mid-session (usePriceWatch, polling every 30s) and shows
         a banner urging a cutover — but that banner's "Remind me later"
         button just hides it, and nothing forces the actual price used
         for submission to refresh. A dismissed or simply unseen banner
         left the stale price in place indefinitely; every pump closed
         out over the next four days kept using it. This fetches the
         price genuinely fresh, right here, at the actual moment of
         submission — not whatever was loaded whenever this page first
         opened, however long ago that was. */
      let freshPrices
      try {
        freshPrices = await refreshPrices()
      } catch (e) {
        freshPrices = prices // refresh itself failed — fall back to what's already loaded rather than blocking the whole submission
      }

      if (pricesLoading) {
        toast.showToast("Still loading today's price", "Wait a moment and try again.", "warn")
        return
      }
      /* Was checking "does this station have a tank for this product"
         (stationProducts.has(...)) — too broad. Confirmed directly: a
         station can have an LPG tank configured but genuinely not be
         selling it yet, and that tank correctly shows zero litres sold
         all day. Requiring a price for a product that sold nothing
         blocked closing out for no real reason. Now checks each
         tank's own actual diff (open − close) — only a tank that
         genuinely sold something today needs a price to close it out. */
      const missing = []
      tanksFor(activeStation()).forEach(t => {
        const st = tankState[t.id] || {}
        const diff = (Number(st.open) || 0) - (Number(st.close) || 0)
        if (diff <= 0) return // nothing sold on this tank today — no price needed
        const priceKey = t.product === "AGO" ? "ago" : t.product === "LPG" ? "lpg" : "pms"
        if (!(freshPrices[priceKey] > 0) && !missing.includes(t.product)) missing.push(t.product)
      })
      if (missing.length > 0) {
        toast.showToast("Price missing", `No price set for ${missing.join(", ")}. Ask GM/CEO to set it before closing out.`, "err")
        return
      }
    }
    setSaving(true)
    const result = mode === "open" ? await saveOpening(date) : await saveClosing(date)
    setSaving(false)
    setConfirmOpen(false)

    if (!result.ok) {
      toast.showToast("Could not save", result.error || "Please try again", "err")
      return
    }

    /* Only relevant for Opening — a delivery that arrived before this
       reading was taken needs the supervisor's direct answer before the
       final number is settled. Confirmed directly: skipping this caused
       a delivery to be counted twice on top of an already-complete
       reading. */
    if (mode === "open") {
      const pending = await checkPendingDischarge(date)
      if (pending.length > 0) {
        setDischargePrompt(pending.map(p => ({ ...p, answer: null })))
        return // hold off on the success toast/navigation until resolved
      }
    }

    if (navigator.vibrate) navigator.vibrate([50, 30, 80])

    /* The reading and its SalesLog entry now save together in a single
       backend call — confirmed directly as the actual fix for a real,
       recurring bug (21 July, 1 September on MSO, repeatedly on M&M's
       P1_AGO): two separate network calls used to make this possible
       to fail halfway. There's no longer a partial-failure state here
       to warn about. */
    toast.showToast("Saved", mode === "open" ? "Opening saved — return tonight for closing" : "All readings saved", "ok")
    refresh()
    setTimeout(() => navigate(dashboardPathFor({ role: auth.role, station: auth.station })), 1200)
  }

  const finishDischargeResolution = async () => {
    if (!dischargePrompt || dischargePrompt.some(p => p.answer === null)) return
    setSaving(true)
    for (const p of dischargePrompt) {
      const raw = Number(tankState[p.tank]?.open) || 0
      await resolveDischargeTank(date, p.tank, raw, p.answer === "yes")
    }
    setSaving(false)
    setDischargePrompt(null)
    if (navigator.vibrate) navigator.vibrate([50, 30, 80])
    toast.showToast("Saved", "Opening saved — return tonight for closing", "ok")
    refresh()
    setTimeout(() => navigate(dashboardPathFor({ role: auth.role, station: auth.station })), 1200)
  }

  const handleSubmit = () => {
    if (isLocked) {
      toast.showToast("This step is locked", "Use Request Edit above, then wait for approval", "warn")
      return
    }
    setConfirmOpen(true)
  }

  // What the review popup shows — every tank's value for whichever mode
  // (Opening/Closing) is being submitted right now, plus flags for
  // anything that looks like it might be a mistake rather than a hard
  // block, since a genuinely unusual reading can still be correct.
  /* A tank measured at 0 is a real reading — an empty tank. Only a BLANK box
     means nothing was entered. Treating 0 as "not entered" made an empty tank
     impossible to record and warned about a perfectly good measurement. */
  const entered = v => v !== "" && v !== null && v !== undefined && !Number.isNaN(Number(v))

  /* With two gas tanks, one may simply not be in use. Leaving it blank is fine. */
  const gasCount = tanksFor(activeStation()).filter(t => t.product === "LPG").length
  const canSkip = t => t.product === "LPG" && gasCount > 1

  const reviewRows = tanksFor(activeStation()).map(t => {
    const st = tankState[t.id] || {}
    const val = mode === "open" ? st.open : st.close
    const openVal = st.open
    const isSuspicious = mode === "close" && entered(val) && Number(val) > 0
      && openVal > 0 && Number(val) < openVal * 0.3
    return {
      label: `${t.name || t.id} — ${t.product} ${mode === "open" ? "Opening" : "Closing"}`,
      value: entered(val) ? litres(Number(val)) : canSkip(t) ? "Not used" : "Not entered",
      warn: (!entered(val) && !canSkip(t)) || isSuspicious,
    }
  })
  const reviewWarnings = []
  tanksFor(activeStation()).forEach(t => {
    const st = tankState[t.id] || {}
    const val = mode === "open" ? st.open : st.close
    const openVal = st.open
    if (!entered(val) && canSkip(t)) return
    if (!entered(val)) {
      reviewWarnings.push(`${t.id} has no ${mode === "open" ? "opening" : "closing"} reading entered.`)
    } else if (Number(val) === 0) {
      reviewWarnings.push(`${t.id} is recorded as empty (0${t.unit || "L"}) — confirm the tank is genuinely dry.`)
    }
    if (mode === "close" && entered(val) && Number(val) > 0 && openVal > 0 && Number(val) < openVal * 0.3) {
      reviewWarnings.push(`${t.id} closing (${litres(Number(val))}) is unusually far below opening (${litres(openVal)}) — double-check this reading.`)
    }
  })

  const goNext = () => {
    if (navigator.vibrate) navigator.vibrate(30)
    if (current < STEPS.length - 1) {
      setCurrent(c => c + 1)
      window.scrollTo(0, 0)
    } else {
      handleSubmit()
    }
  }

  const goPrev = () => {
    if (current > 0) {
      setCurrent(c => c - 1)
      window.scrollTo(0, 0)
    } else if (window.confirm("Leave without saving?")) {
      navigate(dashboardPathFor({ role: auth.role, station: auth.station }))
    }
  }

  return (
    <div className="mso-ops-page dip-redesign min-h-screen" style={{ background: "#F3F6FA" }}>
      <SafeAreaDebug />
      <div
        className="dip-page-header sticky top-0 z-[200] px-4 pb-3 text-white shadow-md"
        style={{ paddingTop: "max(var(--sat), 52px)", background: "var(--brand-gradient-btn)" }}
      >
        <div className="mx-auto max-w-5xl">
          <div className="mb-2 flex items-center justify-between gap-3">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-[1.3px] text-white/70">
                {getStation(activeStation()).name}
              </div>
              <div className="mt-0.5 text-[17px] font-extrabold leading-tight text-white sm:text-[19px]">
                Dip &amp; Pump
              </div>
              <div className="mt-1 text-[11px] text-white/75">{step.cfg.id} · {mode === "open" ? "Opening" : "Closing"} · {current + 1}/{STEPS.length}</div>
            </div>
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="View all tanks"
              className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-[10px] border border-white/20 bg-white/10 text-white transition-colors hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <i className="bi bi-list-ul" />
            </button>
          </div>
          <StepProgress total={STEPS.length} current={current} />
        </div>
      </div>

      <div className="dip-page-content px-3 py-4 pb-[108px] sm:px-5 lg:px-6">
        <div className="mx-auto max-w-6xl"><OpsContextStrip area="Tank Dip" step={`Step ${current + 1} / ${STEPS.length}`} /></div>
        <div className="dip-workspace mx-auto max-w-6xl">
          <section className="dip-workflow-column" aria-label="Dip reading workflow">
          <DateRow date={date} onChange={handleDateChange} supName={auth.name || auth.username} />
          <ModeToggle mode={mode} onChange={m => { setMode(m); setEditRequested(false) }} hasOpening={hasOpening} hasClosing={hasClosing} />
          <StatusStrip hasOpening={hasOpening} hasClosing={hasClosing} hasCash={hasCash} />

          <div className="dip-reading-card overflow-hidden rounded-[16px] border border-slate-200 bg-white shadow-[0_4px_18px_rgba(15,35,65,0.05)]">
            <div className="h-1.5 w-full" style={{ background: "linear-gradient(90deg, var(--brand-primary), var(--brand-accent))" }} />
            <div className="p-4 sm:p-5 lg:p-6">
              {status === "loading" ? (
                <div className="flex items-center justify-center py-10 text-[13px] text-ink-4">
                  <span className="mr-2 h-4 w-4 animate-spin-fast rounded-full border-2 border-cyan/20 border-t-cyan" />
                  Loading readings for {date}…
                </div>
              ) : isLocked ? (
                <div className="flex flex-col items-center gap-3 rounded-[14px] border border-red/25 bg-red-light px-5 py-8 text-center">
                  <i className="bi bi-lock-fill text-2xl text-red" />
                  <div>
                    <div className="text-[14px] font-bold text-ink">
                      {mode === "open" ? "Opening" : "Closing"} Stock already submitted
                    </div>
                    <div className="mt-1 text-[12.5px] text-ink-3">
                      This has already been saved for {date}. To change it, request an edit — GM or Owner needs to approve before you can resubmit.
                    </div>
                  </div>
                  {editRequested ? (
                    <div className="flex items-center gap-2 rounded-full border border-cyan/25 bg-cyan-light px-4 py-2 text-[12.5px] font-bold text-cyan-dark">
                      <span className="h-2 w-2 animate-pulse rounded-full bg-cyan-dark" />
                      Waiting for approval
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={handleRequestEdit}
                      disabled={requestingEdit}
                      className="flex items-center gap-2 rounded-[11px] bg-red px-5 py-2.5 text-[13px] font-bold text-white shadow-lift disabled:opacity-60"
                    >
                      {requestingEdit ? <span className="h-4 w-4 animate-spin-fast rounded-full border-2 border-white/30 border-t-white" /> : <i className="bi bi-pencil-square" />}
                      Request Edit
                    </button>
                  )}
                </div>
              ) : (
                <TankStepPanel
                  cfg={step.cfg}
                  tankState={tankState}
                  mode={mode}
                  onTankChange={updateTank}
                  price={step.cfg.product === "AGO" ? prices.ago : step.cfg.product === "LPG" ? prices.lpg : prices.pms}
                />
              )}

              {status !== "loading" && !isLocked && (
                <PhotoCapture
                  photo={photos[stepKey]}
                  onCapture={handlePhoto}
                  label={photoUploadEnabled ? `Add ${step.cfg.id} photo` : `Take ${step.cfg.id} photo`}
                  sub={photoUploadEnabled ? "Optional evidence photo" : "Camera only — take it with the phone camera"}
                  progress={uploadProgress[stepKey]}
                  cameraOnly={!photoUploadEnabled}
                />
              )}
            </div>
          </div>
          </section>

          <aside className="dip-context-column" aria-label="Operational reference">
          <div
            className="dip-price-panel mt-3 overflow-hidden rounded-[14px] px-4 py-4 text-white shadow-card"
            style={{ background: "var(--brand-gradient-btn)" }}
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.8px] text-white/85">
                <span className="h-2 w-2 flex-shrink-0 rounded-full bg-green" style={{ boxShadow: "0 0 6px rgba(34,197,94,.7)" }} />
                Price
              </div>
              <span className="text-[9.5px] font-semibold uppercase tracking-[0.5px] text-white/45">/ litre</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[
                { label: "PMS", value: prices.pms },
                { label: "AGO", value: prices.ago },
                { label: "LPG", value: prices.lpg },
              ].map(p => (
                <div key={p.label} className="flex flex-col items-center justify-center rounded-[12px] bg-white/10 px-1.5 py-2.5">
                  <div className="text-[9px] font-bold uppercase tracking-[0.8px] text-white/55">{p.label}</div>
                  <div className="mt-1 flex items-baseline gap-0.5">
                    <span className="text-[10px] font-semibold text-white/60">₦</span>
                    <span className="font-mono text-[15px] font-extrabold leading-none tracking-tight text-white">
                      {litresValue(p.value || 0)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="dip-tank-checklist mt-3 rounded-[14px] border border-slate-200 bg-white p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <div className="text-[12px] font-extrabold text-slate-800">Checklist</div>
              </div>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-bold text-slate-600">{STEPS.filter(s => {
                const value = tankState[s.cfg.id]?.[mode === "open" ? "open" : "close"]
                return value !== "" && value !== null && value !== undefined && !Number.isNaN(Number(value))
              }).length} / {STEPS.length}</span>
            </div>
            <div className="flex flex-col gap-1.5">
              {STEPS.map((s, i) => {
                const value = tankState[s.cfg.id]?.[mode === "open" ? "open" : "close"]
                const hasValue = value !== "" && value !== null && value !== undefined && !Number.isNaN(Number(value))
                const isCurrent = i === current
                return (
                  <button key={s.cfg.id} type="button" onClick={() => { setCurrent(i); window.scrollTo(0, 0) }}
                    aria-current={isCurrent ? "step" : undefined}
                    className={`flex min-h-[48px] items-center gap-2.5 rounded-[10px] border px-2.5 py-2 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-cyan ${isCurrent ? "border-cyan/40 bg-cyan/5" : "border-transparent hover:border-slate-200 hover:bg-slate-50"}`}>
                    <span className={`flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold ${hasValue ? "bg-emerald-100 text-emerald-700" : isCurrent ? "bg-slate-800 text-white" : "bg-slate-100 text-slate-500"}`}>
                      {hasValue ? <i className="bi bi-check2" aria-label="Entered" /> : i + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[11.5px] font-bold text-slate-800">{s.cfg.name || s.cfg.id} <span className="font-medium text-slate-500">· {s.cfg.product}</span></span>
                      
                    </span>
                    <span className={`flex-shrink-0 font-mono text-[11.5px] font-bold ${hasValue ? "text-slate-800" : "text-slate-400"}`}>{hasValue ? `${litresValue(Number(value))}${s.cfg.unit || "L"}` : "—"}</span>
                  </button>
                )
              })}
            </div>
          </div>
          </aside>
        </div>
      </div>

      <WizardNav onBack={goPrev} onNext={goNext} isLast={isLast} saving={saving} />

      <StepsDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        steps={STEPS}
        current={current}
        mode={mode}
        tankState={tankState}
        onJump={setCurrent}
      />

      <ConfirmSubmitModal
        open={confirmOpen}
        title={`Confirm ${mode === "open" ? "Opening" : "Closing"} Stock`}
        subtitle={`Review before saving — ${date}`}
        rows={reviewRows}
        warnings={reviewWarnings}
        confirming={saving}
        onConfirm={doSubmit}
        onCancel={() => setConfirmOpen(false)}
      />

      {/* A delivery arrived on one of these tanks before the opening was
          taken — asked directly instead of guessing, since the app
          genuinely cannot tell from data alone whether a reading was
          measured before or after the truck left. */}
      {dischargePrompt && (
        <div className="fixed inset-0 z-[300] flex items-end justify-center bg-black/40 sm:items-center" onClick={e => e.stopPropagation()}>
          <div className="w-full max-w-[440px] rounded-t-[20px] bg-white p-5 sm:rounded-[20px]">
            <div className="mb-1 text-[15px] font-extrabold text-ink">One more thing before this saves</div>
            <div className="mb-4 text-[12.5px] text-ink-3">
              A delivery landed on {dischargePrompt.length > 1 ? "these tanks" : "this tank"} today before the opening was taken. Does your reading already include it?
            </div>
            <div className="space-y-3">
              {dischargePrompt.map((p, i) => (
                <div key={p.tank} className="rounded-[12px] border border-border bg-surface p-3.5">
                  <div className="mb-2 text-[13px] font-bold text-ink">
                    {p.tank} — {p.actual.toLocaleString()}L delivered ({p.supplier})
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setDischargePrompt(prev => prev.map((x, xi) => xi === i ? { ...x, answer: "yes" } : x))}
                      className={`flex-1 rounded-[9px] border-[1.5px] py-2 text-[12.5px] font-bold ${
                        p.answer === "yes" ? "border-cyan bg-cyan-light text-cyan-dark" : "border-border bg-white text-ink-3"
                      }`}
                    >
                      Yes, already included
                    </button>
                    <button
                      type="button"
                      onClick={() => setDischargePrompt(prev => prev.map((x, xi) => xi === i ? { ...x, answer: "no" } : x))}
                      className={`flex-1 rounded-[9px] border-[1.5px] py-2 text-[12.5px] font-bold ${
                        p.answer === "no" ? "border-cyan bg-cyan-light text-cyan-dark" : "border-border bg-white text-ink-3"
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
              disabled={dischargePrompt.some(p => p.answer === null) || saving}
              onClick={finishDischargeResolution}
              className="mt-4 flex h-[48px] w-full items-center justify-center rounded-[12px] bg-green text-[14px] font-extrabold text-white disabled:opacity-50"
            >
              {saving ? "Saving…" : "Confirm & Save"}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export default function DipPage() {
  return (
    <ToastProvider>
      {tanksFor(activeStation()).length === 0 ? <StationNotSetUp what="Tanks" /> : <DipInner />}
    </ToastProvider>
  )
}
