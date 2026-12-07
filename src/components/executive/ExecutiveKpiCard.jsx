import React from "react"
import { StaggerItem, CountUp, Skeleton } from "../motion"
import Sparkline from "../dashboard/Sparkline"

const TONES = {
  default: { icon: "bg-brand-light text-brand", value: "text-ink" },
  good: { icon: "bg-[#E8F7EE] text-[#157A3E]", value: "text-ink" },
  bad: { icon: "bg-[#FDECEC] text-[#B42318]", value: "text-[#B42318]" },
  warn: { icon: "bg-[#FFF3DC] text-[#8A5300]", value: "text-ink" },
}

export default function ExecutiveKpiCard({ icon, label, value, sub, tone = "default", loading, spark, delta, onClick }) {
  const t = TONES[tone] || TONES.default
  const Tag = onClick ? "button" : "div"
  return (
    <StaggerItem
      as="div"
      className="min-w-0"
    >
      <Tag type={onClick ? "button" : undefined} onClick={onClick}
        className={`group relative flex h-full w-full min-w-0 flex-col gap-2.5 overflow-hidden rounded-[16px] border border-[#E3E9F1] bg-white p-4 text-left shadow-[0_1px_2px_rgba(15,23,42,.04),0_8px_24px_-14px_rgba(15,23,42,.12)] transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_28px_-14px_rgba(15,23,42,.22)] ${onClick ? "cursor-pointer" : ""}`}>
        <span aria-hidden className="absolute inset-x-0 top-0 h-[3px] opacity-80" style={{ background: "var(--brand-gradient-btn)" }} />
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-[11px] font-bold uppercase tracking-[0.07em] text-ink-3">{label}</span>
          <span className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-[10px] text-[14px] ${t.icon}`}><i className={`bi ${icon}`} /></span>
        </div>
        {loading ? (
          <Skeleton className="h-[26px] w-[70%] rounded-md" />
        ) : (
          <div className={`mono truncate text-[21px] font-extrabold leading-none tracking-[-0.02em] md:text-[22px] ${t.value}`}>
            <CountUp value={value} />
          </div>
        )}
        <div className="flex items-end justify-between gap-2">
          <div className="min-w-0 truncate text-[11px] font-medium text-ink-3">{loading ? <Skeleton className="h-3 w-24 rounded" /> : sub}</div>
          <div className="flex flex-shrink-0 items-center gap-2">
            {delta != null && !loading && (
              <span className={`text-[10.5px] font-extrabold ${delta >= 0 ? "text-[#157A3E]" : "text-[#B42318]"}`}>
                <i className={`bi ${delta >= 0 ? "bi-arrow-up-right" : "bi-arrow-down-right"} mr-0.5`} />{Math.abs(delta)}%
              </span>
            )}
            {spark && spark.length > 1 && !loading && <Sparkline values={spark} width={56} height={20} />}
          </div>
        </div>
      </Tag>
    </StaggerItem>
  )
}
