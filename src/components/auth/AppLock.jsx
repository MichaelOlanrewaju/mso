import React, { useCallback, useEffect, useRef, useState } from "react"
import { flushSync } from "react-dom"
import { askPhone, lockIsOn, markLeft, markOpen, openWithPassword, sessionUser, shouldLock } from "../../utils/appLock"

/* Wraps the whole app. On a fresh start nothing behind the lock is loaded at
   all. When coming back to an app that was already open, the page stays alive
   underneath, so a half-typed dip or cash-up is still there after unlocking. */
export default function AppLock({ onLogout, children }) {
  const [locked, setLocked] = useState(() => {
    const l = shouldLock()
    if (!l) markOpen()
    return l
  })
  const [covered, setCovered] = useState(false)
  const opened = useRef(!locked)
  if (!locked) opened.current = true

  useEffect(() => {
    const change = () => {
      if (document.visibilityState === "hidden") {
        if (!locked) markLeft()
        /* Cover the figures before the phone takes its app-switcher picture. */
        if (lockIsOn()) flushSync(() => setCovered(true))
        return
      }
      if (!locked) { if (shouldLock()) setLocked(true); else markOpen() }
      setCovered(false)
    }
    const leaving = () => { if (!locked) markLeft() }
    document.addEventListener("visibilitychange", change)
    window.addEventListener("pagehide", leaving)
    return () => { document.removeEventListener("visibilitychange", change); window.removeEventListener("pagehide", leaving) }
  }, [locked])

  const unlock = useCallback(() => { markOpen(); setLocked(false) }, [])
  const hide = locked || covered

  return (
    <>
      {opened.current && (
        <div style={{ display: "contents", visibility: hide ? "hidden" : undefined }} {...(hide ? { inert: "" } : {})}>{children}</div>
      )}
      {hide && <LockScreen active={locked} onUnlock={unlock} onLogout={() => { onLogout(); unlock() }} />}
    </>
  )
}

function LockScreen({ active, onUnlock, onLogout }) {
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [usePassword, setUsePassword] = useState(false)
  const [password, setPassword] = useState("")
  const [error, setError] = useState(null)
  const user = sessionUser()

  const ask = useCallback(async auto => {
    setBusy(true); setFailed(false)
    const ok = await askPhone()
    setBusy(false)
    if (ok) onUnlock()
    else if (!auto) setFailed(true) // some phones refuse to ask until there's a tap: not the person's fault
  }, [onUnlock])

  useEffect(() => {
    if (!active) return
    const go = () => { if (document.visibilityState === "visible") ask(true) }
    const t = setTimeout(go, 250)
    return () => clearTimeout(t)
  }, [active, ask])

  const submit = async e => {
    e.preventDefault()
    if (!password || busy) return
    setBusy(true); setError(null)
    const d = await openWithPassword(password)
    setBusy(false)
    if (d.ok) onUnlock()
    else setError(d.error)
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="App locked"
      className="fixed inset-0 z-[20000] flex flex-col items-center justify-center px-7 text-center text-white" style={{ background: "#06091A" }}>
      <img src="/images/msolimpid-v2.png" alt="MSO" className="h-14 w-auto" />
      {active && (
        <div className="mt-9 w-full max-w-[320px]">
          <div className="text-[20px] font-extrabold">App locked</div>
          <div className="mt-1.5 text-[13px] text-white/60">{user?.name || user?.u}</div>

          {!usePassword ? (
            <>
              <button type="button" onClick={() => ask(false)}
                className="mt-8 flex h-[52px] w-full items-center justify-center gap-2.5 rounded-[13px] bg-white text-[15px] font-bold text-[#06091A]">
                <i className="bi bi-fingerprint text-[20px]" /> {busy ? "Waiting for your phone…" : "Unlock"}
              </button>
              <div role="status" className="mt-3 min-h-[18px] text-[12.5px] text-white/75">
                {failed ? "Not confirmed. Tap Unlock to try again." : "Use your face, fingerprint or phone PIN"}
              </div>
              <button type="button" onClick={() => setUsePassword(true)} className="mt-4 min-h-[44px] px-4 text-[13px] font-semibold text-white/80">Use my password instead</button>
            </>
          ) : (
            <form onSubmit={submit} className="mt-8">
              <input type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password"
                aria-label="Your password" placeholder="Your password"
                className="h-[52px] w-full rounded-[13px] border border-white/20 bg-white/10 px-4 text-[16px] text-white outline-none placeholder:text-white/50 focus:border-white/60" />
              {error && <div role="alert" className="mt-3 text-[12.5px] font-semibold text-[#FCA5A5]">{error}</div>}
              <button type="submit" disabled={busy} className="mt-3 h-[52px] w-full rounded-[13px] bg-white text-[15px] font-bold text-[#06091A] disabled:opacity-60">{busy ? "Checking…" : "Unlock"}</button>
              <button type="button" onClick={() => { setUsePassword(false); setError(null) }} className="mt-4 min-h-[44px] px-4 text-[13px] font-semibold text-white/80">Use face, fingerprint or PIN</button>
            </form>
          )}
          <div><button type="button" onClick={onLogout} className="min-h-[44px] px-4 text-[13px] font-semibold text-white/60">Log out</button></div>
        </div>
      )}
    </div>
  )
}
