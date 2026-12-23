import React, { useEffect, useState } from "react"
import { lockIsOn, lockSupported, turnOffLock, turnOnLock } from "../../utils/appLock"

export default function AppLockSection() {
  const [supported, setSupported] = useState(null)
  const [on, setOn] = useState(lockIsOn)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)
  useEffect(() => { lockSupported().then(setSupported) }, [])

  const toggle = async () => {
    setMsg(null)
    if (on) { turnOffLock(); setOn(false); setMsg({ ok: true, text: "Turned off. The app now opens straight away on this phone." }); return }
    setBusy(true)
    const d = await turnOnLock()
    setBusy(false); setOn(lockIsOn())
    setMsg({ ok: d.ok, text: d.ok ? "Turned on. The app will ask each time you open it." : d.error })
  }

  return (
    <div>
      <p className="mb-3 text-[12.5px] leading-relaxed text-ink-3">
        Ask for Face ID, your fingerprint or your phone&rsquo;s PIN every time the app is opened. You stay logged in. This setting is for this phone only.
      </p>
      {msg && <div role="status" className={`mb-3 rounded-[9px] px-3 py-2 text-[12px] font-semibold ${msg.ok ? "bg-green-light text-green" : "bg-red-light text-red"}`}>{msg.text}</div>}
      {supported === false && !on ? (
        <div className="text-[12px] text-ink-4">This device doesn&rsquo;t support it. Make sure the phone has a screen lock, and open the app in Safari or Chrome.</div>
      ) : (
        <button type="button" onClick={toggle} disabled={busy || (!on && !supported)}
          className={`flex h-11 w-full items-center justify-center gap-2 rounded-[9px] text-[13px] font-bold disabled:opacity-60 ${on ? "border border-border bg-white text-ink-2" : "bg-navy text-white"}`}>
          <i className={`bi ${on ? "bi-unlock" : "bi-fingerprint"}`} /> {busy ? "Waiting for your phone…" : on ? "Turn off app lock" : "Turn on app lock"}
        </button>
      )}
    </div>
  )
}
