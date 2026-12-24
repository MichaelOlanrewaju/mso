import React, { useEffect, useState } from "react"
import { useLocation } from "react-router-dom"
import { lockApplies, lockIsOn, lockSupported, turnOnLock } from "../../utils/appLock"
import { useToast } from "../layout/ToastProvider"

const LATER = "mso_app_lock_later"

/* App lock is compulsory for everyone except the GM (CEO's decision, 24 Dec 2026). Shown at
   the start points only, so it never interrupts a dip or a cash-up.
   "Skip" appears only after the phone has failed, and it asks again next time
   the app is opened: a phone problem must not stop a station from working. */
export default function AppLockSetup({ onLogout }) {
  const { pathname } = useLocation()
  const toast = useToast()
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const atStart = pathname.startsWith("/dashboard") || pathname === "/select"

  useEffect(() => {
    let later = false
    try { later = sessionStorage.getItem(LATER) === "1" } catch { /* storage blocked */ }
    if (!atStart || later || !lockApplies() || lockIsOn()) { setShow(false); return }
    let live = true
    lockSupported().then(ok => { if (live && ok) setShow(true) })
    return () => { live = false }
  }, [atStart, pathname])

  if (!show) return null

  const turnOn = async () => {
    setBusy(true); setError(null)
    const d = await turnOnLock()
    setBusy(false)
    if (!d.ok) { setError(d.error); return }
    setShow(false)
    toast.showToast("App lock is on", "The app will ask for your face, fingerprint or PIN when you open it.", "ok")
  }
  const skip = () => { try { sessionStorage.setItem(LATER, "1") } catch { /* storage blocked */ } setShow(false) }

  return (
    <div role="dialog" aria-modal="true" aria-label="Set up app lock"
      className="fixed inset-0 z-[15000] flex flex-col items-center justify-center px-7 text-center text-white" style={{ background: "#06091A" }}>
      <div className="w-full max-w-[320px]">
        <i className="bi bi-fingerprint text-[52px]" />
        <div className="mt-5 text-[21px] font-extrabold">Set up app lock</div>
        <div className="mt-2 text-[13.5px] leading-relaxed text-white/75">
          You need this to use the app. It will ask for your face, fingerprint or phone PIN each time you open it. You stay logged in.
        </div>
        {error && <div role="alert" className="mt-4 text-[12.5px] font-semibold text-[#FCA5A5]">{error}</div>}
        <button type="button" onClick={turnOn} disabled={busy}
          className="mt-7 h-[52px] w-full rounded-[13px] bg-white text-[15px] font-bold text-[#06091A] disabled:opacity-60">
          {busy ? "Waiting for your phone…" : error ? "Try again" : "Set up now"}
        </button>
        {error && <button type="button" onClick={skip} className="mt-3 min-h-[44px] px-4 text-[13px] font-semibold text-white/80">Skip for now, ask me next time</button>}
        <div className="mt-2"><button type="button" onClick={() => { setShow(false); onLogout() }} className="min-h-[44px] px-4 text-[13px] font-semibold text-white/60">Log out</button></div>
      </div>
    </div>
  )
}
