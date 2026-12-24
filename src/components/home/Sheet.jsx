import React from "react"

/* One white sheet, the same paper the payroll page uses. `lead` adds the
   station's accent edge and is kept for the two sheets that matter first. */
export function Sheet({ title, aside, lead, className = "", bodyClassName = "px-4 pb-5 pt-1 sm:px-6", children, ...rest }) {
  return (
    <section className={`min-w-0 overflow-hidden rounded-[6px] bg-white ${lead ? "shadow-[0_18px_40px_-22px_rgba(15,23,42,.45)]" : "shadow-[0_10px_28px_-22px_rgba(15,23,42,.5)]"} ${className}`}
      style={lead ? { borderTop: "5px solid var(--brand-accent)" } : undefined} {...rest}>
      {title && (
        <div className="flex min-h-[56px] flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2.5 sm:px-6">
          <h2 className="m-0 text-[16px] font-extrabold tracking-[-0.01em] text-ink">{title}</h2>
          {aside && <div className="min-w-0 text-[12.5px] text-ink-3">{aside}</div>}
        </div>
      )}
      <div className={bodyClassName}>{children}</div>
    </section>
  )
}

export const figure = "[font-variant-numeric:tabular-nums]"
export const quietButton = "inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-[8px] border border-[#CBD4E1] bg-white px-3.5 text-[13px] font-bold text-ink-2"
export const mainButton = "inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-[8px] bg-brand px-4 text-[13px] font-bold text-white disabled:opacity-50"

export function Bars({ rows = 3 }) {
  return <div role="status" aria-label="Loading" className="space-y-3 py-2">{Array.from({ length: rows }, (_, i) => <span key={i} className="skel block h-4 rounded" style={{ width: `${90 - i * 15}%` }} />)}</div>
}

/* Choose one of a few. Used for periods and products. */
export function Choice({ label, options, value, onChange }) {
  return (
    <div role="group" aria-label={label} className="flex rounded-[8px] bg-[#EEF1F6] p-0.5">
      {options.map(([k, text]) => (
        <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)}
          className={`min-h-[36px] rounded-[7px] px-2.5 text-[12.5px] font-bold sm:px-3 ${value === k ? "bg-white text-brand shadow-sm" : "text-ink-3"}`}>{text}</button>
      ))}
    </div>
  )
}
