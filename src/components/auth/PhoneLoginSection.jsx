import React, { useCallback, useEffect, useState } from "react"
import { listPhones, phoneLoginSupported, removePhone, setUpPhone, startSetup } from "../../utils/passkey"

const day = iso => {
  const d = new Date(iso)
  return isNaN(d) ? "" : d.toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })
}

/* Profile: turn phone login on for this phone, see and remove the others. */
export default function PhoneLoginSection() {
  const [supported, setSupported] = useState(null)
  const [phones, setPhones] = useState(null)
  const [start, setStart] = useState(null)
  const [busy, setBusy] = useState(false)
  const [confirmId, setConfirmId] = useState(null)
  const [msg, setMsg] = useState(null)

  const load = useCallback(async () => {
    const [list, s] = await Promise.all([listPhones(), startSetup()])
    if (list.ok) setPhones(list.passkeys)
    else setMsg({ ok: false, text: /Unknown action/i.test(list.error || "") ? "Not available yet." : list.error })
    setStart(s)
  }, [])

  useEffect(() => {
    phoneLoginSupported().then(setSupported)
    load()
  }, [load])

  const turnOn = async () => {
    setBusy(true); setMsg(null)
    const d = await setUpPhone(start)
    setBusy(false)
    setMsg({ ok: !!d.ok, text: d.ok ? (d.already ? "This phone is already set up." : "Done. Next time, tap “Use Face ID or phone lock” on the login page.") : d.error })
    load()
  }
  const remove = async id => {
    setBusy(true); setMsg(null)
    const d = await removePhone(id, phones.length === 1)
    setBusy(false); setConfirmId(null)
    setMsg({ ok: !!d.ok, text: d.ok ? "Removed. That phone now needs the password." : d.error })
    load()
  }

  return (
    <div>
      <p className="mb-3 text-[12.5px] leading-relaxed text-ink-3">
        Log in with Face ID, your fingerprint or your phone&rsquo;s PIN instead of typing a password.
        Anyone who can unlock this phone will be able to log in as you, so only turn it on for your own phone.
      </p>
      {(phones || []).map(p => (
        <div key={p.id} className="mb-2 rounded-[9px] border border-border px-3 py-2.5">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[13px] font-semibold text-ink">{p.device}</div>
              <div className="text-[11px] text-ink-4">Added {day(p.created)}{p.lastUsed ? ` · last used ${day(p.lastUsed)}` : ""}</div>
            </div>
            {confirmId !== p.id && (
              <button type="button" onClick={() => setConfirmId(p.id)} className="min-h-[44px] flex-shrink-0 px-2 text-[12px] font-bold text-red">Remove</button>
            )}
          </div>
          {confirmId === p.id && (
            <div className="mt-2 flex gap-2">
              <button type="button" onClick={() => setConfirmId(null)} className="h-11 flex-1 rounded-[9px] border border-border text-[12.5px] font-bold text-ink-2">Keep</button>
              <button type="button" onClick={() => remove(p.id)} disabled={busy} className="h-11 flex-1 rounded-[9px] bg-red text-[12.5px] font-bold text-white disabled:opacity-60">Remove this phone</button>
            </div>
          )}
        </div>
      ))}
      {msg && (
        <div role="status" className={`mb-3 rounded-[9px] px-3 py-2 text-[12px] font-semibold ${msg.ok ? "bg-green-light text-green" : "bg-red-light text-red"}`}>{msg.text}</div>
      )}
      {supported === false ? (
        <div className="text-[12px] text-ink-4">This device or browser doesn&rsquo;t support it. Make sure the phone has a screen lock, and open the app in Safari or Chrome.</div>
      ) : start?.ok && (
        <button type="button" onClick={turnOn} disabled={busy || !supported}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-[9px] bg-navy text-[13px] font-bold text-white disabled:opacity-60">
          <i className="bi bi-fingerprint" /> {busy ? "Waiting for your phone…" : "Turn on for this phone"}
        </button>
      )}
    </div>
  )
}
