import React, { useEffect, useState } from "react"

/* Every page guards itself with "if (auth.loading || !auth.user) return <blank div>"
   while the session is being verified — normally invisible, since that
   resolves in well under a second. But on the stations' own flaky mobile
   data, that check can hang indefinitely, and a permanently blank screen
   gives no sign anything is even happening, let alone what to do about it.
   This renders the same blank div at first (so nothing changes for the
   normal, fast case) and only after a few seconds without resolving does it
   reveal a message and a Reload button — something to act on instead of an
   unexplained blank page. */
export default function BootStall({ className = "min-h-screen bg-pagebg", style, dark = false }) {
  const [stalled, setStalled] = useState(false)

  useEffect(() => {
    const id = setTimeout(() => setStalled(true), 6000)
    return () => clearTimeout(id)
  }, [])

  if (!stalled) return <div className={className} style={style} />

  const textMain = dark ? "text-white" : "text-ink"
  const textSub = dark ? "text-white/70" : "text-ink-3"
  const iconColor = dark ? "text-white/60" : "text-ink-4"

  return (
    <div className={`flex items-center justify-center px-6 text-center ${className}`} style={style}>
      <div>
        <i className={`bi bi-wifi-off mb-3 block text-[26px] ${iconColor}`} />
        <div className={`text-[13.5px] font-bold ${textMain}`}>This is taking longer than usual</div>
        <div className={`mt-1.5 max-w-[260px] text-[12px] ${textSub}`}>Could be a slow connection at the station. Try reloading the page.</div>
        <button
          type="button" onClick={() => window.location.reload()}
          className="mt-4 rounded-[11px] px-5 py-2.5 text-[13px] font-bold text-white"
          style={{ background: "var(--brand-gradient-btn)" }}
        >
          Reload
        </button>
      </div>
    </div>
  )
}
