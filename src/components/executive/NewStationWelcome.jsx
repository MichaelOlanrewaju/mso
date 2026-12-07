import React, { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import { motion, useReducedMotion } from "../motion"
import { activeStation } from "../../utils/station"
import { getStation } from "../../config/stations"
import LaunchConfetti from "./LaunchConfetti"

/* A welcome card for a station that has just been added. It is shown only for stations flagged `isNew`
   in config/stations.js, and the CEO/GM can dismiss it (remembered on this device). Everything on it comes
   from the station's own config — the tanks, capacities and pumps are the real allocation, and nothing
   here is invented data. The three "get started" steps are the real first-day jobs, each a shortcut. */
const KEY = "mso.newStationWelcome.dismissed."
const playedThisLoad = new Set()   // survives the card remounting on data refreshes
const PLAYED = "mso.newStationWelcome.played."   // sessionStorage: the shower plays once per visit, not on every page change

const fmt = n => Number(n).toLocaleString("en-NG")
const STEP_ICONS = ["bi-tag", "bi-person-plus", "bi-droplet-half"]

export default function NewStationWelcome() {
  const reduce = useReducedMotion()
  const navigate = useNavigate()
  const key = activeStation()
  const st = getStation(key)
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem(KEY + key) === "1" } catch { return false } })
  /* The confetti: once when you arrive (per browser session), and again whenever you tap the replay button.
     Never for people who prefer reduced motion. */
  const [burst, setBurst] = useState(0)
  const [raining, setRaining] = useState(false)
  useEffect(() => {
    if (!st.isNew || hidden || reduce) return
    // Plays once per day per device: remembered in memory, sessionStorage AND localStorage,
    // so a remount, a refresh or a blocked storage can never make it loop.
    const today = new Date().toDateString()
    let seen = playedThisLoad.has(key)
    try { if (sessionStorage.getItem(PLAYED + key) === "1" || localStorage.getItem(PLAYED + key) === today) seen = true } catch { /* ignore */ }
    playedThisLoad.add(key)
    try { sessionStorage.setItem(PLAYED + key, "1"); localStorage.setItem(PLAYED + key, today) } catch { /* ignore */ }
    if (seen) return
    const t = setTimeout(() => { setBurst(b => b + 1); setRaining(true) }, 500)   // after the card has dropped in
    return () => clearTimeout(t)
  }, [key])   // eslint-disable-line react-hooks/exhaustive-deps
  if (!st.isNew || hidden) return null

  const litres = st.tanks.filter(t => t.unit !== "KG").reduce((a, t) => a + t.cap, 0)
  const lpg = st.tanks.filter(t => t.unit === "KG").reduce((a, t) => a + t.cap, 0)
  const pumpIds = new Set(st.pumps.map(p => p.pumpId || p.id))
  const stats = [
    { v: st.tanks.length, l: "Tanks" },
    { v: pumpIds.size, l: "Pumps" },
    { v: fmt(litres), l: "Litres capacity" },
    ...(lpg ? [{ v: fmt(lpg) + " kg", l: "LPG capacity" }] : []),
  ]
  const steps = [
    { t: "Set today's prices", d: "PMS, AGO and LPG", to: `/price/${key}` },
    { t: "Add your team", d: "Supervisors and cashiers", to: `/add-staff/${key}` },
    { t: "Enter opening dips", d: st.tanks.map(t => t.id).join(" · "), to: `/dip/${key}` },
  ]
  const dismiss = () => { try { localStorage.setItem(KEY + key, "1") } catch { /* storage blocked — hides for this visit only */ } setHidden(true) }

  return (
    <motion.section
      aria-label={`Welcome to ${st.name}`}
      initial={reduce ? false : { opacity: 0, y: -90, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: "spring", stiffness: 140, damping: 13, mass: 0.9 }}
      className="relative mb-5 overflow-hidden rounded-[24px] text-white shadow-lift"
      style={{ background: "linear-gradient(135deg, #3d0810 0%, #7A0F1A 46%, #B3121F 100%)" }}
    >
      {/* soft red glow + fine grid, same language as the command-centre header */}
      <div aria-hidden className="pointer-events-none absolute -right-24 -top-28 h-[340px] w-[340px] rounded-full opacity-60" style={{ background: "radial-gradient(circle, rgba(237,27,46,.75) 0%, rgba(237,27,46,0) 68%)" }} />
      <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.07]" style={{ backgroundImage: "linear-gradient(rgba(255,255,255,.9) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.9) 1px, transparent 1px)", backgroundSize: "34px 34px" }} />
      {/* a thin Mobil-red / white / blue-free accent edge */}
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-[4px]" style={{ background: "linear-gradient(90deg,#ED1B2E,#ff6a76 50%,#ED1B2E)" }} />

      {raining && !reduce && <LaunchConfetti burst={burst} onDone={() => setRaining(false)} />}

      {!reduce && (
        <button type="button" onClick={() => { setBurst(b => b + 1); setRaining(true) }} aria-label="Replay the celebration" className="absolute right-14 top-3.5 z-[2] flex h-8 items-center gap-1.5 rounded-full bg-white/10 px-3 text-[11px] font-bold text-white/80 transition-colors hover:bg-white/20 hover:text-white">
          <i className="bi bi-stars" /> Celebrate
        </button>
      )}

      <button type="button" onClick={dismiss} aria-label="Dismiss welcome card" className="absolute right-3.5 top-3.5 z-[2] flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-[13px] text-white/75 transition-colors hover:bg-white/20 hover:text-white">
        <i className="bi bi-x-lg" />
      </button>

      <div className="relative z-[1] grid gap-6 px-5 pb-7 pt-6 md:grid-cols-[1.15fr_1fr] md:gap-8 md:px-8 md:pt-8">
        <div className="min-w-0">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[10.5px] font-extrabold uppercase tracking-[1.2px] text-[#B3121F]">
            <i className="bi bi-stars" /> New station
          </span>
          <motion.h2 initial={reduce ? false : { opacity: 0, y: -40 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "spring", stiffness: 130, damping: 12, delay: 0.12 }} className="m-0 mt-3.5 text-[clamp(1.7rem,4.6vw,2.6rem)] font-black leading-[1.04] tracking-[-0.035em]">{st.name}</motion.h2>
          <p className="m-0 mt-1.5 text-[14px] font-semibold text-white/75">{st.address}</p>
          <p className="m-0 mt-4 max-w-[46ch] text-[13.5px] leading-relaxed text-white/70">
            {st.connected === false
              ? "Everything is built and waiting. Its records start the moment the station is connected."
              : "Welcome to the family. Here is what to do on day one."}
          </p>

          <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {stats.map((x, i) => (
              <motion.div key={x.l} initial={reduce ? false : { opacity: 0, y: -22 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "spring", stiffness: 160, damping: 14, delay: 0.25 + i * 0.09 }} className="rounded-[14px] bg-white/[0.11] px-3 py-2.5 ring-1 ring-white/15 backdrop-blur-[2px]">
                <div className="font-mono text-[18px] font-extrabold leading-none tracking-[-0.02em]">{x.v}</div>
                <div className="mt-1 text-[9.5px] font-bold uppercase tracking-[0.7px] text-white/60">{x.l}</div>
              </motion.div>
            ))}
          </div>
        </div>

        <div className="min-w-0 self-end">
          <div className="mb-2.5 text-[10.5px] font-extrabold uppercase tracking-[1.2px] text-white/60">Get started</div>
          <ol className="m-0 flex list-none flex-col gap-2 p-0">
            {steps.map((x, i) => (
              <motion.li key={x.t} initial={reduce ? false : { opacity: 0, y: -30 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "spring", stiffness: 150, damping: 14, delay: 0.45 + i * 0.12 }}>
                <button type="button" onClick={() => navigate(x.to)} className="group flex w-full items-center gap-3 rounded-[16px] bg-white px-3.5 py-3 text-left text-ink shadow-card transition-transform duration-150 hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0">
                  <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full text-[15px] text-white" style={{ background: "linear-gradient(135deg,#7A0F1A,#ED1B2E)" }}>
                    <i className={`bi ${STEP_ICONS[i]}`} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-extrabold">{i + 1}. {x.t}</span>
                    <span className="block truncate text-[11.5px] text-ink-3">{x.d}</span>
                  </span>
                  <i className="bi bi-arrow-right text-[13px] text-ink-4 transition-transform duration-150 group-hover:translate-x-[3px]" />
                </button>
              </motion.li>
            ))}
          </ol>
        </div>
      </div>
    </motion.section>
  )
}
