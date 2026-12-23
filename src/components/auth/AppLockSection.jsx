import React, { useEffect, useState } from "react"
import { lockIsOn, lockSupported, turnOnLock } from "../../utils/appLock"

export default function AppLockSection() {
  const [supported, setSupported] = useState(null)
  const [on, setOn] = useState(lockIsOn)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)
  useEffect(() => { lockSupported().then(setSupported) }, [])

  const setUp = async () => {
    setMsg(null); setBusy(true)
    const d = await turnOnLock()
    setBusy(false); setOn(lockIsOn())
    setMsg({ ok: d.ok, text: d.ok ? "Done. The app will ask each time you open it." : d.error })
  }

  return (
    <div>
      <p className="mb-3 text-[12.5px] leading-relaxed text-ink-3">
        {on
          ? "On for this phone. The app asks for your face, fingerprint or phone PIN each time it is opened. This is required for all staff."
          : "Required for all staff. The app asks for your face, fingerprint or phone PIN each time it is opened. You stay logged in."}
      </p>
      {msg && <div role="status" className={`mb-3 rounded-[9px] px-3 py-2 text-[12px] font-semibold ${msg.ok ? "bg-green-light text-green" : "bg-red-light text-red"}`}>{msg.text}</div>}
      {supported === false ? (
        <div className="text-[12px] text-ink-4">This device can&rsquo;t do it yet. Turn on a screen lock in the phone&rsquo;s settings, and open the app in Safari or Chrome.</div>
      ) : (
        <button type="button" onClick={setUp} disabled={busy || !supported}
          className={`flex h-11 w-full items-center justify-center gap-2 rounded-[9px] text-[13px] font-bold disabled:opacity-60 ${on ? "border border-border bg-white text-ink-2" : "bg-navy text-white"}`}>
          <i className="bi bi-fingerprint" /> {busy ? "Waiting for your phone…" : on ? "Not working? Set it up again" : "Set up app lock"}
        </button>
      )}
    </div>
  )
}
