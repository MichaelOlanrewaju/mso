import React, { useEffect, useRef } from "react"
import { getStation } from "../../config/stations"
import { activeStation } from "../../utils/station"
import { naira } from "../../utils/format"
import { isThirteenth, monthLabel, payMonthOptions } from "../../utils/payMonth"
import { nairaInWords } from "../../utils/payroll"
import SafeAreaDebug from "../ui/SafeAreaDebug"

/* The band behind the pay sheet: always this station's own colour. */
export function PayrollFrame({ title, onBack, action, rail, children, footer }) {
  return (
    <div className="mso-ops-page min-h-screen bg-[#EEF1F6] print:hidden" style={{ paddingBottom: footer ? "calc(112px + var(--sab, 0px))" : 40 }}>
      <SafeAreaDebug />
      <div className="print:hidden">
        <header className="relative pb-[120px] text-white" style={{ background: "var(--brand-primary)", paddingTop: "max(var(--sat), 20px)" }}>
          <div className="mx-auto flex max-w-[1120px] items-center gap-3 px-4 pt-3 sm:px-6">
            <button type="button" onClick={onBack} aria-label="Back to dashboard"
              className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full text-[18px] text-white hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">
              <i className="bi bi-arrow-left" />
            </button>
            <div className="min-w-0 flex-1">
              <h1 className="m-0 truncate text-[20px] font-extrabold tracking-[-0.02em]">{title}</h1>
              <div className="truncate text-[12.5px] text-white/75">{getStation(activeStation()).legalName}</div>
            </div>
            {action}
          </div>
          {rail}
        </header>
        <main className="relative mx-auto -mt-[104px] max-w-[1120px] px-3 sm:px-6">{children}</main>
        {footer && (
          <div className="fixed inset-x-0 bottom-0 z-[300] border-t border-[#DDE3EC] bg-white" style={{ paddingBottom: "var(--sab, 0px)" }}>
            <div className="mx-auto max-w-[1120px] px-4 py-3 sm:px-6">{footer}</div>
          </div>
        )}
      </div>
    </div>
  )
}

const STATE = {
  PENDING: { mark: "bi-hourglass-split", say: "waiting for approval" },
  APPROVED: { mark: "bi-check2", say: "approved" },
  REJECTED: { mark: "bi-arrow-return-left", say: "sent back" },
}

/* Newest month first. The mark says where each payroll has got to. */
export function MonthRail({ book, value, onChange }) {
  const box = useRef(null)
  useEffect(() => {
    const el = box.current?.querySelector('[aria-pressed="true"]')
    if (el) box.current.scrollTo({ left: el.offsetLeft - 16 })
  }, [value])
  return (
    <div ref={box} role="group" aria-label="Pay period"
      className="relative mx-auto mt-4 flex max-w-[1120px] gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:px-6 [&::-webkit-scrollbar]:hidden">
      {payMonthOptions(value).map(m => {
        const on = m === value
        const st = STATE[book[m]?.[0]?.status]
        const [y, mo] = m.split("-")
        const short = isThirteenth(m) ? "13th" : new Date(Number(y), Number(mo) - 1, 1).toLocaleDateString("en-GB", { month: "short" })
        return (
          <button key={m} type="button" aria-pressed={on} onClick={() => onChange(m)}
            aria-label={`${monthLabel(m)}${st ? `, ${st.say}` : ", not prepared"}`}
            className={`flex min-h-[52px] min-w-[70px] flex-shrink-0 flex-col items-center justify-center rounded-[10px] px-2.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white ${on ? "bg-white text-brand" : "text-white hover:bg-white/10"}`}>
            <span className="flex items-center gap-1 text-[14.5px] font-extrabold">{short}{st && <i className={`bi ${st.mark} text-[12px]`} />}</span>
            <span className={`text-[11px] ${on ? "text-ink-3" : "text-white/70"}`}>{y}</span>
          </button>
        )
      })}
    </div>
  )
}

function SignLine({ role, name, note, done }) {
  return (
    <div className="min-w-0">
      <div className={`flex min-h-[30px] items-end gap-1.5 border-b pb-1 ${done ? "border-brand" : "border-dashed border-[#B8C2D0]"}`}>
        {done && <i className="bi bi-check-circle-fill text-[13px] text-brand" />}
        <span className={`truncate text-[13px] ${done ? "font-bold text-ink" : "text-ink-3"}`}>{name}</span>
      </div>
      <div className="mt-1 text-[11.5px] text-ink-3">{role}{note ? `, ${note}` : ""}</div>
    </div>
  )
}

const person = email => {
  const n = String(email || "").split("@")[0].replace(/[._]/g, " ")
  return n ? n.charAt(0).toUpperCase() + n.slice(1) : ""
}
const day = iso => { const d = new Date(iso); return iso && !isNaN(d) ? d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "" }

/* The pay sheet itself: total in figures and in words, then who has signed. */
export function PaySheet({ month, status, net, gross, deductions, count, record, change, note, children }) {
  const says = status === "APPROVED" ? "Approved" : status === "PENDING" ? "Waiting for approval" : status === "REJECTED" ? "Sent back for changes" : "Not submitted yet"
  const tone = status === "APPROVED" ? "text-[#136C36]" : status === "PENDING" ? "text-[#8A5300]" : status === "REJECTED" ? "text-[#B42318]" : "text-ink-3"
  return (
    <section aria-label={monthLabel(month)} className="overflow-hidden rounded-[6px] bg-white shadow-[0_18px_40px_-22px_rgba(15,23,42,.45)]" style={{ borderTop: "5px solid var(--brand-accent)" }}>
      <div className="px-5 pb-5 pt-4 sm:px-6">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <h2 className="m-0 text-[16px] font-extrabold tracking-[-0.01em] text-ink">{monthLabel(month)}</h2>
          <span className={`text-[13px] font-bold ${tone}`}>{says}</span>
        </div>
        <div className="mt-0.5 text-[12.5px] text-ink-3">{isThirteenth(month) ? "Extra pay, separate from December salary" : `For work done in ${monthLabel(month)}`}</div>

        <div className="mt-5 text-[clamp(34px,10.5vw,46px)] font-extrabold leading-none tracking-[-0.03em] text-brand [font-variant-numeric:tabular-nums]">{naira(net)}</div>
        <p className="mb-0 mt-2.5 max-w-[42ch] text-[13px] leading-snug text-ink-2">{nairaInWords(net)}</p>
        {change && <p className="mb-0 mt-2 text-[12.5px] font-semibold text-ink-2">{change}</p>}

        <dl className="mb-0 mt-5 grid grid-cols-3 border-y border-[#E3E8F0] py-3">
          {[["Staff", count], [isThirteenth(month) ? "13th month" : "Before shortages", naira(gross)], ["Shortages", naira(deductions)]].map(([k, v], i) => (
            <div key={k} className={i ? "border-l border-[#E3E8F0] pl-3" : ""}>
              <dt className="text-[11.5px] text-ink-3">{k}</dt>
              <dd className="m-0 mt-0.5 truncate text-[14px] font-bold text-ink [font-variant-numeric:tabular-nums]">{v}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-4 grid grid-cols-2 gap-5">
          <SignLine role="Prepared by" done={!!status && status !== "REJECTED"} name={status ? person(record?.preparedBy) || "GM" : "Being prepared"} note={status && day(record?.timestamp)} />
          <SignLine role="Approved by" done={status === "APPROVED"} name={status === "APPROVED" ? person(record?.approvedBy) || "CEO" : status === "PENDING" ? "Waiting for CEO" : "Not yet"} />
        </div>

        {note && (
          <div className="mt-5 border-l-[3px] pl-3 text-[13px] leading-relaxed text-ink-2" style={{ borderColor: "var(--brand-accent)" }}>
            <div className="text-[11.5px] text-ink-3">Note from {person(record?.preparedBy) || "the GM"}</div>
            <div className="whitespace-pre-wrap">{note}</div>
          </div>
        )}
        {record?.corrections && (
          <div className="mt-5 border-l-[3px] border-[#E0A030] pl-3 text-[13px] leading-relaxed text-ink-2">
            <div className="text-[11.5px] font-bold text-[#8A5300]">Corrected after it was sent</div>
            <div className="whitespace-pre-wrap break-words">{record.corrections}</div>
          </div>
        )}
        {children}
      </div>
    </section>
  )
}

export function Notice({ ok, children, onClose }) {
  return (
    <div role={ok ? "status" : "alert"} className={`mb-3 flex items-start gap-2.5 rounded-[6px] bg-white px-4 py-3 text-[13px] font-semibold shadow-sm ${ok ? "text-[#136C36]" : "text-[#B42318]"}`}>
      <i className={`bi mt-px ${ok ? "bi-check-circle-fill" : "bi-exclamation-circle-fill"}`} />
      <div className="flex-1 leading-snug">{children}</div>
      {onClose && <button type="button" onClick={onClose} aria-label="Close message" className="-my-2 -mr-2 flex h-9 w-9 items-center justify-center"><i className="bi bi-x-lg text-[12px]" /></button>}
    </div>
  )
}

export function Waiting({ failed, onRetry }) {
  return (
    <div className="rounded-[6px] bg-white px-6 py-16 text-center shadow-sm">
      {failed ? (
        <>
          <div className="text-[15px] font-bold text-ink">Payroll didn&rsquo;t load</div>
          <div className="mx-auto mt-1 max-w-[260px] text-[13px] text-ink-3">Check your internet connection, then try again.</div>
          <button type="button" onClick={onRetry} className="mt-4 h-11 rounded-[8px] bg-brand px-5 text-[13.5px] font-bold text-white">Try again</button>
        </>
      ) : <div role="status" className="text-[13.5px] text-ink-3">Loading payroll…</div>}
    </div>
  )
}
