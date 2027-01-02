import { toLocalISO } from "../utils/dateRange"
import React, { useEffect, useRef, useState } from "react"
import BootStall from "../components/ui/BootStall"
import { litres, litresValue } from "../utils/format"
import { useNavigate, useSearchParams } from "react-router-dom"
import { ToastProvider, useToast } from "../components/layout/ToastProvider"
import SafeAreaDebug from "../components/ui/SafeAreaDebug"
import DateRow from "../components/dip/DateRow"
import StatusStrip from "../components/dip/StatusStrip"
import ModeToggle from "../components/dip/ModeToggle"
import StepProgress from "../components/dip/StepProgress"
import WizardNav from "../components/dip/WizardNav"
import { PumpStepPanel } from "../components/sales/PumpStepPanel"
import PumpStepsDrawer from "../components/sales/PumpStepsDrawer"
import PhotoCapture from "../components/dip/PhotoCapture"
import PriceCutoverModal from "../components/sales/PriceCutoverModal"
import ConfirmSubmitModal from "../components/ui/ConfirmSubmitModal"
import { WorkflowActionBar } from "../components/ui/system/DataTable"
import { useAuth, dashboardPathFor } from "../hooks/useAuth"
import { usePrices } from "../hooks/usePrices"
import { usePriceCutover } from "../hooks/usePriceCutover"
import { clearPendingCutover } from "../hooks/usePriceWatch"
import { useSalesEntry } from "../hooks/useSalesEntry"
import { useAttendants } from "../hooks/useAttendants"
import { useSettings } from "../hooks/useSettings"
import StationNotSetUp from "../components/ui/StationNotSetUp"
import { usePageTitle } from "../hooks/usePageTitle"
/* Tanks and pumps are per-station now — M&M has no TK3, and its pumps map
   to different tanks. Reading a shared config that assumed MSO's layout would
   have collected dips for a tank that does not exist. */
import { tanksFor, pumpsFor, getStation } from "../config/stations"
import { activeStation } from "../utils/station"

function todayISO() {
  return toLocalISO(new Date())
}

function SalesInner() {
  const auth = useAuth({ requireAuth: true })
  /* Was computed once at module load time, before this component even
     mounted — meaning STEPS permanently reflected whichever station
     happened to be active the first time this file was ever loaded, and
     never updated again for the rest of the session. Confirmed directly:
     this worked fine for MSO (loaded first) but silently kept showing
     MSO's pump list even after switching to M&M, since a plain
     module-level const like this only ever runs that one time. Moved
     inside the component so it re-reads the current station on every
     render instead. */
  const STEPS = pumpsFor(activeStation()).map(p => ({ pump: p }))
  const [date, setDate] = useState(todayISO())

  /* A price change sends the supervisor here with ?cutover=pms (or ago). That
     opens the cutover sheet for exactly those pumps — the ones whose price
     actually moved. */
  const [searchParams, setSearchParams] = useSearchParams()
  const cutoverProduct = (searchParams.get("cutover") || "").toUpperCase()
  const { runCutover, reopenPump, saving: cuttingOver } = usePriceCutover(auth.username)

  const {
    status, readings, hasOpening, hasClosing, existingPhotos,
    updateReading, submit, savePhoto, saving: submitting, refresh,
    saveStep, savingStep, pumpLocks, requestEditPump, requestingEdit,
    attendantId, setAttendantId, attendantName, setAttendantName,
    carried, refreshLocks,
  } = useSalesEntry(auth.username, auth.name, date)
  const { prices, refresh: refreshPrices } = usePrices()
  const { settings } = useSettings()
  const photoUploadEnabled = false   // camera only — gallery/file attach is no longer offered
  const { attendants } = useAttendants(auth.username)

  /* Run the cutover: one reading per pump closes the old-price session and
     opens the new-price one. On success we clear the ?cutover flag and reload,
     so the page reflects the freshly-opened session. */
  const handleCutover = async readings => {
    const res = await runCutover({
      date,
      product: cutoverProduct,
      newPrice: cutoverProduct === "AGO" ? prices.ago : prices.pms,
      readings,
    })
    if (res.ok) {
      toast.showToast("Pumps reopened", res.message || "Cutover complete", "ok")
      clearPendingCutover(cutoverProduct)
      searchParams.delete("cutover")
      setSearchParams(searchParams, { replace: true })
      refresh()
    } else {
      toast.showToast("Cutover failed", res.error || "Try again", "err")
    }
  }

  const navigate = useNavigate()
  const toast = useToast()
  usePageTitle(`Pump Metres — ${getStation(activeStation()).name}`)

  const [mode, setMode] = useState("open")
  const [current, setCurrent] = useState(0)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [notes] = useState("")
  const [photos, setPhotos] = useState({})
  const [uploadProgress, setUploadProgress] = useState({})
  const [editRequested, setEditRequested] = useState({}) // { [pumpKey]: true }
  /* Different from the normal edit-request flow above — that one is for
     correcting a mistake in an already-approved reading. This is for a
     genuinely new situation: the pump is correctly closed, but the price
     has changed again since, and there's more fuel to record at the new
     price. No approval needed here since nothing already-recorded gets
     touched — this only ever adds a new session on top. */
  const [reopenPromptOpen, setReopenPromptOpen] = useState(false)
  const [reopenNewPrice, setReopenNewPrice] = useState("")
  const [confirmOpen, setConfirmOpen] = useState(false)

  /* Opening or Closing is chosen for the person once per day, not again after every save. */
  const modeSetFor = useRef("")
  useEffect(() => {
    if (status === "ready" && modeSetFor.current !== date) {
      modeSetFor.current = date
      if (hasOpening || hasClosing) setMode("close")
      else setMode("open")
      if (hasOpening || hasClosing) {
        toast.showToast("Data loaded", `Existing pump readings found for ${date}`, "ok")
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status])

  // Seed photo indicators (with viewable thumbnails) from what's already
  // saved on the backend — previously this page had no photo-loading
  // logic at all, so an already-captured pump photo always looked
  // missing after navigating away and back, even though it was safely
  // uploaded. Mirrors the same fix already applied to Dip Entry.
  useEffect(() => {
    if (status !== "ready") return
    const sessionLabel = mode === "open" ? "Morning" : "Evening"
    const seeded = {}
    STEPS.forEach(s => {
      const key = `${s.pump.id}__${sessionLabel}`
      if (existingPhotos[key]) seeded[s.pump.id] = { saved: true, fileId: existingPhotos[key].fileId }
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

  const step = STEPS[current]
  const isLast = current === STEPS.length - 1
  const stepKey = step.pump.id
  const pumpLockState = pumpLocks[step.pump.id]
  const isLocked = mode === "open" ? !!pumpLockState?.openLocked : !!pumpLockState?.closeLocked

  const isApproved = mode === "open" ? !!pumpLockState?.openApproved : !!pumpLockState?.closeApproved
  const isPending = (mode === "open" ? !!pumpLockState?.openPending : !!pumpLockState?.closePending) || !!editRequested[`${step.pump.id}_${mode}`]
  const carriedHere = mode === "open" && !(pumpLockState && (pumpLockState.openLocked || pumpLockState.openApproved)) ? carried[step.pump.id] : null

  /* One approved reading, saved on its own. Going on through every other pump to the end used to be
     the only way, and the last step then reported pumps that were already saved as failed. */
  const handleSaveCorrection = async () => {
    const r = readings[step.pump.id] || {}
    if (!(Number(mode === "open" ? r.open : r.close) > 0)) {
      toast.showToast("Enter the reading", `Type the correct ${mode === "open" ? "opening" : "closing"} first`, "err")
      return
    }
    const result = await saveStep(step.pump, date, prices, notes, mode)
    if (!result.ok) {
      toast.showToast("Not saved", result.error || "Please try again", "err")
      return
    }
    setEditRequested(prev => ({ ...prev, [`${step.pump.id}_${mode}`]: false }))
    if (result.corrected) toast.showToast("Correction saved", result.nextDay || `Pump ${step.pump.pumpId || step.pump.id} and the day's sales are updated`, "ok")
    else toast.showToast("No change", "That is the reading already on file", "warn")
    refresh()
  }

  const handleRequestEdit = async () => {
    const result = await requestEditPump(date, step.pump.pumpId || step.pump.id, step.pump.id, mode)
    if (!result.ok) {
      toast.showToast("Could not send request", result.error || "Please try again", "err")
      return
    }
    setEditRequested(prev => ({ ...prev, [`${step.pump.id}_${mode}`]: true }))
    if (result.approved) {
      setEditRequested(prev => ({ ...prev, [`${step.pump.id}_${mode}`]: false }))
      refreshLocks(date)
      toast.showToast("Already approved", "You can correct it now", "ok")
      return
    }
    toast.showToast("Edit requested", "Waiting for GM or Owner to approve", "ok")
  }

  const handleReopenForNewPrice = async () => {
    const price = Number(reopenNewPrice)
    if (!price) {
      toast.showToast("Enter the new price", "Price is required", "err")
      return
    }
    const result = await reopenPump({ date, pumpId: step.pump.id, newPrice: price })
    if (!result.ok) {
      toast.showToast("Couldn't reopen", result.error || "Please try again", "err")
      return
    }
    toast.showToast("Reopened", result.message || `${step.pump.pumpId || step.pump.id} ready for the new price`, "ok")
    setReopenPromptOpen(false)
    setReopenNewPrice("")
    refresh()
  }

  const handleDateChange = newDate => {
    setDate(newDate)
    setCurrent(0)
    setPhotos({})
    setEditRequested({})
  }

  const handlePhoto = (dataUrl, mimeType) => {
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

  const handleSubmit = async () => {
    /* Confirmed directly, tracing a real incident across MSO's 13-16
       September: this used to submit with whatever `prices` already
       held in state — loaded once, whenever this page first opened,
       however long ago that was. The app has a mechanism to detect a
       price change mid-session (usePriceWatch) and shows a banner, but
       dismissing or missing that banner left the stale price in state
       indefinitely, with nothing forcing a refresh before the actual,
       money-affecting submission happened. Every pump closed out over
       four days kept using a price that had already changed days
       earlier. This fetches the price genuinely fresh, right here, at
       the actual moment of submission. */
    let freshPrices
    try {
      freshPrices = await refreshPrices()
    } catch (e) {
      freshPrices = prices // refresh itself failed — fall back rather than blocking the whole submission
    }
    const result = await submit(date, freshPrices, notes)
    if (!result.ok) {
      toast.showToast("Could not save", result.error || "Please try again", "err")
      return
    }
    if (navigator.vibrate) navigator.vibrate([50, 30, 80])
    if (result.warning) {
      // Meter readings are safe, but a sales record didn't save — surface it
      // rather than a plain "Saved" that hides the gap.
      toast.showToast("Saved with a warning", result.warning, "err")
    } else {
      toast.showToast("Saved", mode === "open" ? "Opening metres saved — return at shift end for closing" : "All pump readings saved", "ok")
    }
    refresh()
    setTimeout(() => navigate(dashboardPathFor({ role: auth.role, station: auth.station })), 1200)
  }

  const doGoNext = async () => {
    setConfirmOpen(false)
    if (navigator.vibrate) navigator.vibrate(30)
    // Save this pump's reading now, before moving on — so progress
    // survives even if the person closes the app mid-way through the
    // 7-pump wizard instead of losing everything back to the last full
    // submit. Skip entirely if this pump is locked — nothing to save,
    // and attempting it would just be rejected by the backend anyway.
    if (!isLocked) {
      const result = await saveStep(step.pump, date, prices, notes, mode)
      if (!result.ok && !result.skipped) {
        if (result.locked) {
          // The lock check caught this — our own pumpLocks state just
          // hadn't refreshed yet (e.g. it was approved/consumed
          // elsewhere, or this load happened before a lock kicked in).
          // Refresh so the UI catches up and shows the real locked state
          // instead of leaving the person stuck on a misleading error.
          toast.showToast("Already submitted", result.error || "This pump is locked. Refreshing…", "warn")
          refresh()
          return
        }
        toast.showToast("Couldn't save this pump", result.error || "Check your connection and try again", "err")
        return
      }
    }
    if (current < STEPS.length - 1) {
      setCurrent(c => c + 1)
      window.scrollTo(0, 0)
    } else {
      handleSubmit()
    }
  }

  const goNext = () => {
    // Nothing entered for this pump and it's not locked — no point
    // reviewing a blank step, just move on.
    const r = readings[step.pump.id] || {}
    const hasReading = Number(mode === "open" ? r.open : r.close) > 0
    if (!hasReading || isLocked) {
      doGoNext()
      return
    }
    setConfirmOpen(true)
  }

  const goPrev = () => {
    if (current > 0) {
      setCurrent(c => c - 1)
      window.scrollTo(0, 0)
    } else if (window.confirm("Leave without saving?")) {
      navigate(dashboardPathFor({ role: auth.role, station: auth.station }))
    }
  }

  // What the review popup shows for this one pump before it's saved.
  const currentReading = readings[step.pump.id] || {}
  const openVal = Number(currentReading.open) || 0
  const closeVal = Number(currentReading.close) || 0
  const diff = closeVal >= openVal ? closeVal - openVal : 0
  const reviewRows = [
    { label: "Product", value: step.pump.product },
    { label: "Tank", value: step.pump.tank },
    ...(mode === "open"
      ? [{ label: "Opening Reading", value: openVal > 0 ? `${litres(openVal)}` : "Not entered", warn: openVal === 0 }]
      : [
          { label: "Opening Reading", value: `${litres(openVal)}` },
          { label: "Closing Reading", value: closeVal > 0 ? `${litres(closeVal)}` : "Not entered", warn: closeVal === 0 },
          { label: "Litres Dispensed", value: `${litres(diff)}${diff === 0 ? " (no sales today)" : ""}` },
        ]),
  ]
  const reviewWarnings = []
  if (mode === "close" && closeVal > 0 && closeVal < openVal) {
    reviewWarnings.push("Closing is lower than Opening — pump meters only count up. Please check this reading.")
  }
  if (mode === "close" && closeVal > 0 && diff > 0 && openVal > 0 && diff > openVal * 3) {
    reviewWarnings.push(`This shows ${litres(diff)} dispensed — unusually large. Double-check the closing reading isn't mistyped.`)
  }
  if ((mode === "open" && openVal === 0) || (mode === "close" && closeVal === 0)) {
    reviewWarnings.push(`No ${mode === "open" ? "opening" : "closing"} reading entered for this pump.`)
  }

  return (
    <div className="mso-ops-page dip-redesign min-h-screen" style={{ background: "#F3F6FA" }}>
      <PriceCutoverModal
        open={cutoverProduct === "PMS" || cutoverProduct === "AGO"}
        product={cutoverProduct}
        newPrice={cutoverProduct === "AGO" ? prices.ago : prices.pms}
        oldPrice={0}
        saving={cuttingOver}
        onClose={() => { searchParams.delete("cutover"); setSearchParams(searchParams, { replace: true }) }}
        onConfirm={handleCutover}
      />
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
                Pump {step.pump.pumpId || step.pump.id}
              </div>
              <div className="mt-1 text-[11px] text-white/75">{step.pump.product} · {mode === "open" ? "Opening" : "Closing"} · {current + 1}/{STEPS.length}</div>
            </div>
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="View all pumps"
              className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-[10px] border border-white/20 bg-white/10 text-white transition-colors hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <i className="bi bi-list-ul" />
            </button>
          </div>
          <StepProgress total={STEPS.length} current={current} />
        </div>
      </div>

      <div className="dip-page-content px-3 py-4 pb-[108px] sm:px-5 lg:px-6">
        <div className="dip-workspace mx-auto max-w-6xl">
          <section className="dip-workflow-column" aria-label="Pump reading workflow">
          <DateRow date={date} onChange={handleDateChange} supName={auth.name || auth.username} />

          {/* Which real attendant worked this session — replaces the old
              silent behaviour where every sale was tagged with the
              supervisor's own name. Shown prominently since it applies to
              every pump saved in this session, not per-pump. */}
          <div className="mb-3 rounded-card border border-border bg-white p-3.5 shadow-card">
            <div className="mb-1.5 text-[10.5px] font-bold uppercase tracking-[0.5px] text-ink-4">
              <i className="bi bi-person-check mr-1" /> Attendant
            </div>
            <select
              value={attendantId}
              onChange={e => {
                const id = e.target.value
                setAttendantId(id)
                const found = attendants.find(a => a.attendantId === id)
                setAttendantName(found ? found.name : "")
              }}
              className="w-full rounded-[9px] border border-border bg-surface px-3 py-2.5 text-[13.5px] font-semibold text-ink outline-none focus:border-cyan"
            >
              <option value="">Not selected (uses your name)</option>
              {attendants.map(a => (
                <option key={a.attendantId} value={a.attendantId}>{a.name}</option>
              ))}
            </select>
          </div>

          <ModeToggle mode={mode} onChange={setMode} hasOpening={hasOpening} hasClosing={hasClosing} />
          <StatusStrip hasOpening={hasOpening} hasClosing={hasClosing} hasCash={false} />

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
                      Pump {step.pump.pumpId || step.pump.id} — {mode === "open" ? "Opening" : "Closing"} already submitted
                    </div>
                    <div className="mt-1 text-[12.5px] text-ink-3">
                      This {mode === "open" ? "opening" : "closing"} reading has already been saved for {date}. To change it, request an edit — GM or Owner needs to approve before you can resubmit.
                    </div>
                  </div>
                  {isPending ? (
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

                  {/* A genuinely different situation from a mistake needing
                      correction: the reading is correct, but the price has
                      changed again since it was saved, and there's more
                      fuel to record. No approval needed — nothing already
                      saved gets touched, this only adds a new session. */}
                  {mode === "close" && !reopenPromptOpen && (
                    <button
                      type="button"
                      onClick={() => setReopenPromptOpen(true)}
                      className="mt-1 flex items-center gap-2 rounded-[11px] border-2 border-cyan/30 bg-cyan-light px-5 py-2.5 text-[13px] font-bold text-cyan-dark"
                    >
                      <i className="bi bi-arrow-repeat" />
                      Price changed again — reopen for new price
                    </button>
                  )}
                  {mode === "close" && reopenPromptOpen && (
                    <div className="mt-1 w-full rounded-[12px] border border-cyan/25 bg-cyan-light p-3.5">
                      <div className="mb-2 text-[12px] font-semibold text-ink-2">
                        Starts a new session for {step.pump.pumpId || step.pump.id} from its saved closing reading — the already-saved session stays exactly as it is.
                      </div>
                      <input
                        type="number" inputMode="decimal" placeholder="New price per litre" value={reopenNewPrice}
                        onChange={e => setReopenNewPrice(e.target.value)}
                        className="mono mb-2 w-full rounded-[8px] border border-border bg-white px-2.5 py-2 text-[13px] font-bold text-ink outline-none"
                      />
                      <div className="flex gap-2">
                        <button type="button" onClick={() => { setReopenPromptOpen(false); setReopenNewPrice("") }}
                          className="flex-1 rounded-[9px] border border-border py-2 text-[12.5px] font-semibold text-ink-3">
                          Cancel
                        </button>
                        <button type="button" onClick={handleReopenForNewPrice} disabled={cuttingOver}
                          className="flex-1 rounded-[9px] bg-cyan-dark py-2 text-[12.5px] font-bold text-white disabled:opacity-60">
                          {cuttingOver ? "Reopening…" : "Reopen"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <>
                {isApproved && (
                  <div className="mb-4 rounded-[12px] bg-green-light px-4 py-3 text-[13px] font-semibold text-green">
                    Edit approved. Type the correct {mode === "open" ? "opening" : "closing"} reading, then tap Save correction.
                  </div>
                )}
                <PumpStepPanel
                  carried={carriedHere}
                  pump={step.pump}
                  readings={readings}
                  mode={mode}
                  onChange={updateReading}
                  price={step.pump.product === "AGO" ? prices.ago : step.pump.product === "LPG" ? (prices.lpg || 0) : prices.pms}
                />
                {isApproved && (
                  <button
                    type="button"
                    onClick={handleSaveCorrection}
                    disabled={savingStep}
                    className="mt-4 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[12px] bg-green px-5 py-3 text-[14px] font-bold text-white disabled:opacity-60"
                  >
                    {savingStep ? "Saving…" : "Save correction"}
                  </button>
                )}
                </>
              )}

              {status !== "loading" && !isLocked && (
                <PhotoCapture
                  photo={photos[stepKey]}
                  onCapture={handlePhoto}
                  label={photoUploadEnabled ? `Add Pump ${step.pump.pumpId || step.pump.id} photo` : `Take Pump ${step.pump.pumpId || step.pump.id} photo`}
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
              <div className="text-[12px] font-extrabold text-slate-800">Checklist</div>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-bold text-slate-600">{STEPS.filter(st => Number(readings[st.pump.id]?.[mode === "open" ? "open" : "close"]) > 0).length} / {STEPS.length}</span>
            </div>
            <div className="flex flex-col gap-1.5">
              {STEPS.map((st, i) => {
                const value = readings[st.pump.id]?.[mode === "open" ? "open" : "close"]
                const hasValue = Number(value) > 0
                const isCurrent = i === current
                return (
                  <button key={st.pump.id} type="button" onClick={() => { setCurrent(i); window.scrollTo(0, 0) }}
                    aria-current={isCurrent ? "step" : undefined}
                    className={`flex min-h-[48px] items-center gap-2.5 rounded-[10px] border px-2.5 py-2 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-cyan ${isCurrent ? "border-cyan/40 bg-cyan/5" : "border-transparent hover:border-slate-200 hover:bg-slate-50"}`}>
                    <span className={`flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold ${hasValue ? "bg-emerald-100 text-emerald-700" : isCurrent ? "bg-slate-800 text-white" : "bg-slate-100 text-slate-500"}`}>
                      {hasValue ? <i className="bi bi-check2" aria-label="Entered" /> : i + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[11.5px] font-bold text-slate-800">{st.pump.pumpId || st.pump.id} <span className="font-medium text-slate-500">· {st.pump.product}</span></span>
                    </span>
                    <span className={`flex-shrink-0 font-mono text-[11.5px] font-bold ${hasValue ? "text-slate-800" : "text-slate-400"}`}>{hasValue ? litresValue(Number(value)) : "—"}</span>
                  </button>
                )
              })}
            </div>
          </div>
          </aside>
        </div>
      </div>

      <WorkflowActionBar
        status={`${mode === "open" ? "Opening" : "Closing"} · ${current + 1}/${STEPS.length}`}
        primary={<WizardNav onBack={goPrev} onNext={goNext} isLast={isLast} saving={submitting || savingStep} />}
      />

      <PumpStepsDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        steps={STEPS}
        current={current}
        mode={mode}
        readings={readings}
        onJump={setCurrent}
      />

      <ConfirmSubmitModal
        open={confirmOpen}
        title={`Confirm Pump ${step.pump.pumpId || step.pump.id}`}
        subtitle={`${mode === "open" ? "Opening" : "Closing"} reading — ${date}`}
        rows={reviewRows}
        warnings={reviewWarnings}
        confirming={savingStep}
        onConfirm={doGoNext}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  )
}

export default function SalesPage() {
  return (
    <ToastProvider>
      {pumpsFor(activeStation()).length === 0 ? <StationNotSetUp what="Pumps" /> : <SalesInner />}
    </ToastProvider>
  )
}
