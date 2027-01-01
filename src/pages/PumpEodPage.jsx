import { toLocalISO } from "../utils/dateRange"
import React, { useEffect, useState } from "react"
import BootStall from "../components/ui/BootStall"
import { useNavigate } from "react-router-dom"
import { ToastProvider, useToast } from "../components/layout/ToastProvider"
import SafeAreaDebug from "../components/ui/SafeAreaDebug"
import PhotoCapture from "../components/dip/PhotoCapture"
import { PageHeader } from "../components/ui/system/Ui"
import { useAuth, dashboardPathFor } from "../hooks/useAuth"
import { usePumpEodPhotos } from "../hooks/usePumpEodPhotos"
import { usePageTitle } from "../hooks/usePageTitle"
import { pumpsFor, getStation } from "../config/stations"
import { activeStation } from "../utils/station"
import StationNotSetUp from "../components/ui/StationNotSetUp"

function todayISO() {
  return toLocalISO(new Date())
}

/* One proof photo per pump, per DAY — not per session. EOD means end of
   day, so there's no morning/evening split here (that distinction belongs
   to the supervisor's own Pump Metres opening/closing readings, a
   different thing). The fixed "EOD" session label keeps this cleanly
   separate from the supervisor's "Morning"/"Evening" keys — same
   savePhoto action, same getPhotos lookup, just its own session value —
   and shows up on the Daily Summary under its own "EOD" group
   (see SummaryPage.jsx). */
const SESSION = "EOD"

/* A separate, cashier-facing page for just the per-pump EOD proof photo —
   no meter readings, no sales entry, nothing a cashier doesn't need. */
/* For a photo of the wrong pump, or one put on the wrong day. */
function DeleteRequest({ photo, onSend }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  if (photo.removal === "PENDING") {
    return <div className="mt-2 flex items-center gap-1.5 text-[12px] font-semibold text-amber"><i className="bi bi-hourglass-split" /> Delete requested, waiting for GM/CEO</div>
  }
  const send = async reason => { setBusy(true); await onSend(reason); setBusy(false); setOpen(false) }
  const btn = "h-11 flex-1 rounded-[9px] border border-border bg-white text-[12.5px] font-bold text-ink-2 disabled:opacity-50"
  return (
    <div className="mt-1">
      {photo.removal === "REJECTED" && !open && <div className="mt-1 text-[12px] font-semibold text-red">The last delete request was declined.</div>}
      {open ? (
        <div className="mt-2 rounded-[11px] bg-surface p-3">
          <div className="mb-2 text-[12.5px] font-bold text-ink">What is wrong with it?</div>
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={() => send("photo")} className={btn}>Wrong photo</button>
            <button type="button" disabled={busy} onClick={() => send("date")} className={btn}>Wrong date</button>
          </div>
          <button type="button" disabled={busy} onClick={() => setOpen(false)} className="mt-1 h-10 w-full text-[12.5px] font-semibold text-ink-4">{busy ? "Sending…" : "Cancel"}</button>
        </div>
      ) : (
        <button type="button" onClick={() => setOpen(true)} className="flex min-h-[40px] items-center gap-1.5 text-[12px] font-bold text-red"><i className="bi bi-trash3" /> Request delete</button>
      )}
    </div>
  )
}

function PumpEodInner() {
  const auth = useAuth({ requireAuth: true })
  const toast = useToast()
  const navigate = useNavigate()
  usePageTitle(`Pump EOD Photos — ${getStation(activeStation()).name}`)

  const pumps = pumpsFor(activeStation())
  const [date, setDate] = useState(todayISO())
  // { [pumpId]: { saved, fileId? (backend-loaded, viewable via lightbox),
  //               localUrl? (just captured this visit) } } — same shape
  // PhotoCapture expects, same seeding pattern Dip Entry and Pump Metres
  // already use, so a photo uploaded earlier (or on a previous visit) is
  // shown as done, with a working view/lightbox, not just "not uploaded".
  const [photos, setPhotos] = useState({})
  const [uploadProgress, setUploadProgress] = useState({})

  const { status, existingPhotos, loadPhotos, savePhoto, requestDelete } = usePumpEodPhotos(auth.username)

  useEffect(() => {
    loadPhotos(date)
  }, [loadPhotos, date])

  // Seed viewable thumbnails from what's already saved on the backend for
  // this date — without this, an already-uploaded photo looks identical
  // to a never-uploaded one after navigating away and back, or after
  // switching dates, with no way to open and check it.
  useEffect(() => {
    if (status !== "ready") return
    const seeded = {}
    pumps.forEach(p => {
      const existing = existingPhotos[`${p.id}__${SESSION}`]
      if (existing) seeded[p.id] = { saved: true, fileId: existing.fileId, removal: existing.removalStatus }
    })
    setPhotos(seeded)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, date, existingPhotos])

  if (auth.loading || !auth.user) {
    return <BootStall />
  }

  const handlePhoto = (pumpKey) => (dataUrl, mimeType) => {
    setPhotos(prev => ({ ...prev, [pumpKey]: { localUrl: dataUrl, saved: false } }))
    savePhoto(date, SESSION, pumpKey, dataUrl, mimeType, pct => {
      setUploadProgress(prev => ({ ...prev, [pumpKey]: pct }))
    }).then(res => {
      setUploadProgress(prev => ({ ...prev, [pumpKey]: 100 }))
      if (res && res.ok) {
        setPhotos(prev => ({ ...prev, [pumpKey]: { localUrl: dataUrl, saved: true, fileId: res.fileId } }))
        toast.showToast("Saved", "Pump EOD photo uploaded", "ok")
      } else {
        setPhotos(prev => {
          const next = { ...prev }
          delete next[pumpKey]
          return next
        })
        toast.showToast("Could not save", (res && res.error) || "Please try again", "err")
      }
    })
  }

  const askDelete = (pump, fileId) => async reason => {
    const res = await requestDelete(fileId, reason)
    if (res.ok) {
      setPhotos(prev => (prev[pump.id]?.fileId === fileId ? { ...prev, [pump.id]: { ...prev[pump.id], removal: "PENDING" } } : prev))
      toast.showToast("Request sent", "The GM or CEO will approve the delete", "ok")
    } else toast.showToast("Not sent", res.error || "Try again", "err")
  }

  return (
    <div className="min-h-screen bg-pagebg pb-10">
      <SafeAreaDebug />
      <main className="mso-mobile-page-space mx-auto w-full max-w-[860px] px-4 py-6 md:px-7 lg:py-8">
        <PageHeader
          eyebrow="Cash Control / EOD"
          title="Pump EOD Photos"
          description="One proof photo per pump for the day — shows up on the Daily Summary alongside the pump's readings."
          back
          onBack={() => navigate(dashboardPathFor({ role: auth.role, station: auth.station }))}
        />

        <div className="mb-5 flex items-center justify-between gap-3 rounded-[12px] border border-border bg-white p-3 shadow-sm">
          <div>
            <div className="mso-stat-label">Business date</div>
            <div className="mt-1 text-[13px] font-bold text-ink">{date}</div>
          </div>
          <input
            type="date" value={date} max={todayISO()}
            onChange={e => setDate(e.target.value)}
            className="h-10 rounded-[9px] border border-border bg-surface px-3 text-[12px] font-bold text-ink"
          />
        </div>

        {pumps.length === 0 ? (
          <StationNotSetUp what="Pumps" />
        ) : (
          <div className="overflow-hidden rounded-card border border-border bg-white shadow-card">
            <div className="flex items-center gap-2.5 border-b border-surface bg-surface px-4 py-3">
              <div className="flex h-[34px] w-[34px] flex-shrink-0 items-center justify-center rounded-[9px] bg-amber-light">
                <i className="bi bi-camera-fill text-amber" />
              </div>
              <div>
                <div className="text-[13px] font-extrabold text-ink">Pump EOD Proof — {date}</div>
                <div className="text-[11px] text-ink-4">{status === "loading" ? "Loading…" : `${pumps.length} pump${pumps.length === 1 ? "" : "s"}`}</div>
              </div>
            </div>
            <div className="divide-y divide-surface px-4">
              {pumps.map(p => {
                const photo = photos[p.id]
                return (
                  <div key={p.id} className="py-3">
                    <div className="mb-1 text-[12.5px] font-bold text-ink-2">Pump {p.pumpId || p.id} <span className="font-semibold text-ink-4">· {p.product}</span></div>
                    <PhotoCapture
                      photo={photo}
                      onCapture={handlePhoto(p.id)}
                      label={`Add Pump ${p.pumpId || p.id} EOD photo`}
                      sub="Camera only — take it with the phone camera"
                      progress={uploadProgress[p.id]}
                    />
                    {photo?.saved && photo.fileId && <DeleteRequest key={photo.fileId} photo={photo} onSend={askDelete(p, photo.fileId)} />}
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </main>
    </div>
  )
}

export default function PumpEodPage() {
  return (
    <ToastProvider>
      <PumpEodInner />
    </ToastProvider>
  )
}
