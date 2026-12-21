import React, { useEffect, useState } from "react"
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
  return new Date().toISOString().split("T")[0]
}

/* A separate, cashier-facing page for just the per-pump EOD proof photo —
   no meter readings, no sales entry, nothing a cashier doesn't need. It
   shares the exact same backend action ("savePhoto") and the exact same
   subject/session keys (pump.id, "Morning"/"Evening") as the supervisor's
   Pump Metres page, so a photo taken from either page shows up identically
   on the Daily Summary under "Pump 1 EOD", "Pump 2 EOD", etc. */
function PumpEodInner() {
  const auth = useAuth({ requireAuth: true })
  const toast = useToast()
  const navigate = useNavigate()
  usePageTitle(`Pump EOD Photos — ${getStation(activeStation()).name}`)

  const pumps = pumpsFor(activeStation())
  const [date] = useState(todayISO())
  const [session, setSession] = useState("Morning")
  const [localPhotos, setLocalPhotos] = useState({}) // just-captured, not yet confirmed saved
  const [uploadProgress, setUploadProgress] = useState({})

  const { status, existingPhotos, loadPhotos, savePhoto } = usePumpEodPhotos(auth.username)

  useEffect(() => {
    loadPhotos(date)
  }, [loadPhotos, date])

  if (auth.loading || !auth.user) {
    return <div className="min-h-screen bg-pagebg" />
  }

  const handlePhoto = (pumpKey) => (dataUrl, mimeType) => {
    setLocalPhotos(prev => ({ ...prev, [`${pumpKey}__${session}`]: { localUrl: dataUrl, saved: false } }))
    savePhoto(date, session, pumpKey, dataUrl, mimeType, pct => {
      setUploadProgress(prev => ({ ...prev, [`${pumpKey}__${session}`]: pct }))
    }).then(res => {
      setUploadProgress(prev => ({ ...prev, [`${pumpKey}__${session}`]: 100 }))
      if (res && res.ok) {
        setLocalPhotos(prev => ({ ...prev, [`${pumpKey}__${session}`]: { localUrl: dataUrl, saved: true } }))
        toast.showToast("Saved", "Pump EOD photo uploaded", "ok")
      } else {
        setLocalPhotos(prev => {
          const next = { ...prev }
          delete next[`${pumpKey}__${session}`]
          return next
        })
        toast.showToast("Could not save", (res && res.error) || "Please try again", "err")
      }
    })
  }

  return (
    <div className="min-h-screen bg-pagebg pb-10">
      <SafeAreaDebug />
      <main className="mso-mobile-page-space mx-auto w-full max-w-[860px] px-4 py-6 md:px-7 lg:py-8">
        <PageHeader
          eyebrow="Cash Control / EOD"
          title="Pump EOD Photos"
          description="One proof photo per pump, per session — shows up on the Daily Summary alongside the pump's readings."
          back
          onBack={() => navigate(dashboardPathFor({ role: auth.role, station: auth.station }))}
        />

        <div className="mb-5 flex items-center justify-between gap-3 rounded-[12px] border border-border bg-white p-3 shadow-sm">
          <div>
            <div className="mso-stat-label">Business date</div>
            <div className="mt-1 text-[13px] font-bold text-ink">{date}</div>
          </div>
          <div className="flex overflow-hidden rounded-[9px] border border-border">
            {["Morning", "Evening"].map(s => (
              <button
                key={s} type="button" onClick={() => setSession(s)}
                className={`px-3.5 py-2 text-[12px] font-bold transition-colors ${session === s ? "bg-cyan-dark text-white" : "bg-white text-ink-3"}`}
              >
                {s}
              </button>
            ))}
          </div>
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
                <div className="text-[13px] font-extrabold text-ink">{session} — Pump EOD Proof</div>
                <div className="text-[11px] text-ink-4">{status === "loading" ? "Loading…" : `${pumps.length} pump${pumps.length === 1 ? "" : "s"}`}</div>
              </div>
            </div>
            <div className="divide-y divide-surface px-4">
              {pumps.map(p => {
                const key = `${p.id}__${session}`
                const photo = localPhotos[key] || existingPhotos[key]
                return (
                  <div key={p.id} className="py-3">
                    <div className="mb-1 text-[12.5px] font-bold text-ink-2">Pump {p.pumpId || p.id} <span className="font-semibold text-ink-4">· {p.product}</span></div>
                    <PhotoCapture
                      photo={photo}
                      onCapture={handlePhoto(p.id)}
                      label={`Add Pump ${p.pumpId || p.id} EOD photo`}
                      sub="Camera only — take it with the phone camera"
                      progress={uploadProgress[key]}
                    />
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
