import React, { useEffect, useRef, useState } from "react"

/* In-app camera — the ONLY way to attach a dip / pump photo. There is no file picker anywhere in
   this flow, so nothing can be chosen from the gallery or files. It opens the phone's rear camera
   live, takes the picture on the shutter button and hands back a JPEG data URI.

   If the camera can't be opened here (permission blocked, or an old browser), the fallback is the
   phone's own camera app via <input capture="environment">, which on a phone is also camera-only. */
const MAX_SIDE = 1600

export default function CameraCapture({ open, onClose, onCapture }) {
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const fallbackRef = useRef(null)
  const [state, setState] = useState("starting")   // starting | live | blocked
  const [shot, setShot] = useState(null)           // data URI being reviewed

  const stop = () => {
    const s = streamRef.current
    if (s) s.getTracks().forEach(t => t.stop())
    streamRef.current = null
  }

  useEffect(() => {
    if (!open) return undefined
    let cancelled = false
    setShot(null); setState("starting")
    const md = navigator.mediaDevices
    if (!md || !md.getUserMedia) { setState("blocked"); return undefined }
    md.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false })
      .then(stream => {
        if (cancelled) { stream.getTracks().forEach(t => t.stop()); return }
        streamRef.current = stream
        const v = videoRef.current
        if (v) { v.srcObject = stream; v.play().catch(() => {}) }
        setState("live")
      })
      .catch(() => { if (!cancelled) setState("blocked") })
    return () => { cancelled = true; stop() }
  }, [open])

  if (!open) return null

  const snap = () => {
    const v = videoRef.current
    if (!v || !v.videoWidth) return
    const scale = Math.min(1, MAX_SIDE / Math.max(v.videoWidth, v.videoHeight))
    const c = document.createElement("canvas")
    c.width = Math.round(v.videoWidth * scale); c.height = Math.round(v.videoHeight * scale)
    c.getContext("2d").drawImage(v, 0, 0, c.width, c.height)
    setShot(c.toDataURL("image/jpeg", 0.86))
  }

  const use = () => { const d = shot; stop(); onCapture(d, "image/jpeg"); onClose() }
  const close = () => { stop(); onClose() }

  const fromCameraApp = e => {
    const f = e.target.files && e.target.files[0]
    if (!f) return
    const r = new FileReader()
    r.onload = ev => { onCapture(ev.target.result, f.type || "image/jpeg"); onClose() }
    r.readAsDataURL(f)
  }

  return (
    <div className="fixed inset-0 z-[9999] flex flex-col bg-black" role="dialog" aria-modal="true">
      <button type="button" onClick={close} aria-label="Close camera"
        className="absolute right-4 top-[max(16px,var(--sat,0px))] z-10 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white">
        <i className="bi bi-x-lg" />
      </button>

      {state !== "blocked" && !shot && (
        <video ref={videoRef} playsInline muted autoPlay className="h-full w-full flex-1 object-cover" />
      )}
      {shot && <img src={shot} alt="Photo preview" className="h-full w-full flex-1 object-contain" />}

      {state === "blocked" && (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 px-8 text-center text-white">
          <i className="bi bi-camera-video-off text-[34px] text-white/70" />
          <div className="text-[15px] font-extrabold">The camera could not open</div>
          <div className="text-[12.5px] leading-snug text-white/70">
            Allow camera access for this app in your phone settings, then try again. Or use your phone's camera app below —
            photos can only be taken, not picked from the gallery.
          </div>
          <button type="button" onClick={() => fallbackRef.current && fallbackRef.current.click()}
            className="rounded-[12px] bg-white px-5 py-3 text-[14px] font-extrabold text-black">
            Open phone camera
          </button>
          <input ref={fallbackRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={fromCameraApp} />
        </div>
      )}

      {state === "live" && !shot && (
        <div className="absolute inset-x-0 bottom-0 flex items-center justify-center pb-[max(28px,env(safe-area-inset-bottom))] pt-6">
          <button type="button" onClick={snap} aria-label="Take photo"
            className="h-[74px] w-[74px] rounded-full border-[5px] border-white bg-white/30" />
        </div>
      )}

      {shot && (
        <div className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-3 px-6 pb-[max(28px,env(safe-area-inset-bottom))] pt-6">
          <button type="button" onClick={() => setShot(null)}
            className="flex-1 rounded-[12px] bg-white/15 py-3.5 text-[14px] font-extrabold text-white">Retake</button>
          <button type="button" onClick={use}
            className="flex-1 rounded-[12px] bg-white py-3.5 text-[14px] font-extrabold text-black">Use photo</button>
        </div>
      )}
    </div>
  )
}
