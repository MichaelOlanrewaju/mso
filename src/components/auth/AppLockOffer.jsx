import React, { useEffect, useState } from "react"
import { useLocation } from "react-router-dom"
import { lockIsOn, lockSupported, turnOnLock } from "../../utils/appLock"
import { useToast } from "../layout/ToastProvider"

const ASKED = "mso_app_lock_asked"

/* Offered once, on a dashboard only, never over data entry. */
export default function AppLockOffer() {
  const { pathname } = useLocation()
  const toast = useToast()
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const onDashboard = pathname.startsWith("/dashboard")

  useEffect(() => {
    let asked = true
    try { asked = localStorage.getItem(ASKED) === "1" } catch { /* storage blocked: don't nag */ }
    if (!onDashboard || asked || lockIsOn()) return
    let live = true, timer
    lockSupported().then(ok => {
      if (!ok || !live) return
      /* One question at a time: wait for the notifications prompt to be answered. */
      timer = setInterval(() => {
        if (document.querySelector("[data-startup-prompt]")) return
        clearInterval(timer); setShow(true)
      }, 900)
    })
    return () => { live = false; clearInterval(timer) }
  }, [onDashboard])

  if (!show || !onDashboard) return null
  const done = () => { try { localStorage.setItem(ASKED, "1") } catch { /* storage blocked */ } setShow(false) }
  const turnOn = async () => {
    setBusy(true)
    const d = await turnOnLock()
    setBusy(false)
    if (d.ok) toast.showToast("App lock is on", "The app will ask for your face, fingerprint or PIN when you open it.", "ok")
    else toast.showToast("Not turned on", `${d.error} You can do this later in Profile.`, "warn")
    done()
  }

  return (
    <div role="dialog" aria-label="Lock this app"
      className="fixed inset-x-3 z-[600] mx-auto max-w-[420px] rounded-[16px] border border-border bg-white p-4 shadow-lift"
      style={{ bottom: "calc(88px + env(safe-area-inset-bottom, 0px))" }}>
      <div className="flex items-start gap-3">
        <i className="bi bi-fingerprint text-[24px] text-cyan-dark" />
        <div>
          <div className="text-[14px] font-extrabold text-ink">Lock this app?</div>
          <div className="mt-1 text-[12px] leading-relaxed text-ink-3">Ask for Face ID, your fingerprint or your phone&rsquo;s PIN each time you open it. You stay logged in.</div>
        </div>
      </div>
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={done} disabled={busy} className="h-11 flex-1 rounded-[10px] border border-border text-[13px] font-bold text-ink-2">Not now</button>
        <button type="button" onClick={turnOn} disabled={busy} className="h-11 flex-1 rounded-[10px] bg-navy text-[13px] font-bold text-white disabled:opacity-60">{busy ? "Waiting…" : "Turn on"}</button>
      </div>
    </div>
  )
}
