import React, { useEffect, useState } from "react"
import { useLocation } from "react-router-dom"
import { phoneLoginOnHere, phoneLoginSupported, setUpPhone, startSetup } from "../../utils/passkey"
import { useToast } from "../layout/ToastProvider"

const ASKED = "mso_phone_login_asked"

/* Offers phone login once, on a dashboard only, never over data entry. */
export default function PhoneLoginOffer() {
  const { pathname } = useLocation()
  const toast = useToast()
  const [start, setStart] = useState(null)
  const [busy, setBusy] = useState(false)
  const onDashboard = pathname.startsWith("/dashboard")

  useEffect(() => {
    let asked = true
    try { asked = localStorage.getItem(ASKED) === "1" } catch { /* storage blocked: don't nag */ }
    if (!onDashboard || start || asked || phoneLoginOnHere()) return
    let live = true
    phoneLoginSupported().then(async ok => {
      if (!ok || !live) return
      const s = await startSetup()
      if (live && s.ok && !(s.existing || []).length) setStart(s)
    })
    return () => { live = false }
  }, [onDashboard, start])

  /* One question at a time: wait for the notifications prompt to be answered. */
  const [clear, setClear] = useState(false)
  useEffect(() => {
    if (!start || clear) return
    const t = setInterval(() => { if (!document.querySelector("[data-startup-prompt]")) setClear(true) }, 700)
    return () => clearInterval(t)
  }, [start, clear])

  if (!start || !clear || !onDashboard) return null
  const done = () => { try { localStorage.setItem(ASKED, "1") } catch { /* storage blocked */ } setStart(null) }
  const turnOn = async () => {
    setBusy(true)
    const d = await setUpPhone(start)
    setBusy(false)
    if (d.ok) toast.showToast("Turned on", "Next time, log in with your face, fingerprint or phone PIN.", "ok")
    else toast.showToast("Not turned on", `${d.error} You can do this later in Profile.`, "warn")
    done()
  }

  return (
    <div role="dialog" aria-label="Log in without a password"
      className="fixed inset-x-3 z-[600] mx-auto max-w-[420px] rounded-[16px] border border-border bg-white p-4 shadow-lift"
      style={{ bottom: "calc(88px + env(safe-area-inset-bottom, 0px))" }}>
      <div className="flex items-start gap-3">
        <i className="bi bi-fingerprint text-[24px] text-cyan-dark" />
        <div>
          <div className="text-[14px] font-extrabold text-ink">Log in without a password?</div>
          <div className="mt-1 text-[12px] leading-relaxed text-ink-3">Use Face ID, your fingerprint or your phone&rsquo;s PIN. Only turn this on if it&rsquo;s your own phone.</div>
        </div>
      </div>
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={done} disabled={busy} className="h-11 flex-1 rounded-[10px] border border-border text-[13px] font-bold text-ink-2">Not now</button>
        <button type="button" onClick={turnOn} disabled={busy} className="h-11 flex-1 rounded-[10px] bg-navy text-[13px] font-bold text-white disabled:opacity-60">{busy ? "Waiting…" : "Turn on"}</button>
      </div>
    </div>
  )
}
