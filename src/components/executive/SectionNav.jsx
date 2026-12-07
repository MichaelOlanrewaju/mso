import React, { useEffect, useState } from "react"
import { motion } from "../motion"

/* Sticky in-page menu: jumps to a section and highlights the one in view. */
export default function SectionNav({ items }) {
  const [active, setActive] = useState(items[0]?.id)
  useEffect(() => {
    const els = items.map(i => document.getElementById(i.id)).filter(Boolean)
    if (!els.length || typeof IntersectionObserver === "undefined") return
    const io = new IntersectionObserver(es => {
      const vis = es.filter(e => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0]
      if (vis) setActive(vis.target.id)
    }, { rootMargin: "-130px 0px -55% 0px", threshold: 0 })
    els.forEach(e => io.observe(e))
    return () => io.disconnect()
  }, [items])

  const go = id => {
    const el = document.getElementById(id)
    if (!el) return
    const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches
    el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" })
    setActive(id)
  }

  return (
    <nav aria-label="Dashboard sections" className="sticky top-[88px] z-30 md:top-[68px] -mx-3.5 mb-5 overflow-x-auto bg-pagebg px-3.5 py-2 md:-mx-0 md:px-0 [scrollbar-width:none]">
      <div className="relative flex w-max gap-1.5">
        {items.map(i => (
          <button key={i.id} type="button" onClick={() => go(i.id)}
            className={`relative min-h-[38px] whitespace-nowrap rounded-full px-4 text-[12px] font-bold transition-colors ${active === i.id ? "text-white" : "text-ink-2 hover:text-ink"}`}>
            {active === i.id && <motion.span layoutId="section-pill" className="absolute inset-0 rounded-full" style={{ background: "var(--brand-gradient-btn)" }} transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
            <span className="relative z-10">{i.label}</span>
          </button>
        ))}
      </div>
    </nav>
  )
}
