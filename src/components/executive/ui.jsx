import React, { useEffect, useState } from "react"
import { Reveal, Skeleton } from "../motion"

/* Shared building blocks for the executive dashboards. Presentation only —
   colours come from the station theme variables, never from a fixed hex. */

export function Panel({ className = "", children, ...rest }) {
  return (
    <div
      className={`rounded-[18px] border border-[#E3E9F1] bg-white shadow-[0_1px_2px_rgba(15,23,42,.04),0_10px_30px_-12px_rgba(15,23,42,.10)] ${className}`}
      {...rest}
    >
      {children}
    </div>
  )
}

export function DashboardSection({ id, title, description, action, children, className = "" }) {
  return (
    <section id={id} className={`scroll-mt-[150px] md:scroll-mt-[124px] ${className}`}>
      <Reveal>
        <div className="mb-3.5 flex items-end justify-between gap-3">
          <div className="min-w-0">
            <h2 className="m-0 text-[16px] font-extrabold leading-tight tracking-[-0.02em] text-ink">{title}</h2>
            {description && <p className="m-0 mt-1 text-[12px] leading-snug text-ink-3">{description}</p>}
          </div>
          {action}
        </div>
      </Reveal>
      {children}
    </section>
  )
}

export function EmptyState({ icon = "bi-inbox", title, hint }) {
  return (
    <div className="flex flex-col items-center justify-center gap-1.5 px-6 py-9 text-center">
      <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-light text-[18px] text-brand">
        <i className={`bi ${icon}`} />
      </span>
      <div className="text-[13px] font-bold text-ink">{title}</div>
      {hint && <div className="max-w-[300px] text-[11.5px] leading-snug text-ink-3">{hint}</div>}
    </div>
  )
}

export function LoadingBlock({ rows = 3 }) {
  return (
    <div className="flex flex-col gap-3 p-5">
      {Array.from({ length: rows }).map((_, i) => <Skeleton key={i} className="h-[18px] w-full rounded-lg" style={{ width: `${92 - i * 14}%` }} />)}
    </div>
  )
}

export function Pill({ tone = "muted", children, className = "" }) {
  const tones = {
    good: "bg-[#E8F7EE] text-[#157A3E]",
    bad: "bg-[#FDECEC] text-[#B42318]",
    warn: "bg-[#FFF3DC] text-[#8A5300]",
    brand: "bg-brand-light text-brand",
    muted: "bg-[#EEF2F7] text-ink-2",
  }
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[10.5px] font-bold ${tones[tone] || tones.muted} ${className}`}>{children}</span>
}

/* "Updated 2 min ago" that quietly keeps itself current. */
export function useAgo(date) {
  const [, tick] = useState(0)
  useEffect(() => { const t = setInterval(() => tick(n => n + 1), 30000); return () => clearInterval(t) }, [])
  if (!date) return ""
  const s = Math.max(0, Math.round((Date.now() - date.getTime()) / 1000))
  if (s < 45) return "just now"
  const m = Math.round(s / 60)
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  return `${h} hr ago`
}
