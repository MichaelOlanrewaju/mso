import React, { useEffect, useState } from "react"

/* Thank-you note after the staff end-of-year seminar (26 Dec 2026).
   Shows on every dashboard until Monday 28 December, 3:00 AM Nigerian time,
   then removes itself, even on a phone that has the app open at the time.
   After that date this file and its uses can be deleted. */
export const SHOW_UNTIL = Date.parse("2026-12-28T03:00:00+01:00")

export default function ThankYouNote() {
  const [show, setShow] = useState(() => Date.now() < SHOW_UNTIL)

  useEffect(() => {
    if (!show) return undefined
    const check = () => { if (Date.now() >= SHOW_UNTIL) setShow(false) }
    const timer = setInterval(check, 30000)
    // Phones pause timers while the app is in the background.
    document.addEventListener("visibilitychange", check)
    return () => {
      clearInterval(timer)
      document.removeEventListener("visibilitychange", check)
    }
  }, [show])

  if (!show) return null

  return (
    <div className="mb-4 flex items-start gap-3 rounded-[20px] border p-4" style={{ background: "#FFF6D6", borderColor: "#F3D67A" }}>
      <div className="flex h-[42px] w-[42px] flex-shrink-0 items-center justify-center rounded-full" style={{ background: "#F5C321" }}>
        <i aria-hidden="true" className="bi bi-heart-fill text-[19px]" style={{ color: "#050E58" }} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-[16px] font-extrabold" style={{ color: "#050E58" }}>Thank you, everyone!</div>
        <p className="mt-1 text-[13px] leading-[1.5] text-ink-2">
          Our Staff End-of-the-Year Seminar was a success because of you. Thank you for coming, and for all your hard work this year. Happy New Year in advance!
        </p>
        <div className="mt-1.5 text-[12px] font-bold" style={{ color: "#7A5B00" }}>From MSO Limpid Management</div>
      </div>
    </div>
  )
}
