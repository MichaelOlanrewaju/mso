import React, { useEffect, useRef } from "react"

/* A celebration that pours down from the top of the screen — confetti in the station's own colours,
   plus a few long streamers and tiny sparks. Drawn on one transparent canvas laid over the page
   (pointer-events: none, so nothing underneath is blocked), and it removes itself when the last piece
   has fallen. Pure canvas, no library. The parent decides when to mount it; it never runs for people
   who prefer reduced motion. Changing `burst` replays it. */
const PALETTE = ["#00A3F0", "#5CC8F7", "#0079B5", "#FFFFFF", "#FFD166", "#BFE8FB"]

export default function LaunchConfetti({ burst = 0, onDone }) {
  const ref = useRef(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    let W = window.innerWidth, H = window.innerHeight
    const size = () => { W = window.innerWidth; H = window.innerHeight; canvas.width = W * dpr; canvas.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0) }
    size()
    window.addEventListener("resize", size)

    const rnd = (a, b) => a + Math.random() * (b - a)
    const small = W < 600
    const pieces = []
    const COUNT = small ? 120 : 220
    for (let i = 0; i < COUNT; i++) {
      const kind = i % 9 === 0 ? "streamer" : i % 5 === 0 ? "dot" : "paper"
      pieces.push({
        kind,
        x: rnd(0, W), y: rnd(-H * 0.9, -20),            // staggered above the top edge so it rains, not bursts
        vx: rnd(-0.6, 0.6), vy: rnd(1.6, 3.6),
        w: kind === "streamer" ? rnd(3, 5) : rnd(6, 11), h: kind === "streamer" ? rnd(26, 46) : rnd(8, 15),
        rot: rnd(0, Math.PI * 2), vr: rnd(-0.12, 0.12),
        sway: rnd(0.4, 1.4), swayF: rnd(0.012, 0.03), phase: rnd(0, 6.28),
        flip: rnd(0, 6.28), vf: rnd(0.05, 0.14),
        color: PALETTE[(Math.random() * PALETTE.length) | 0],
      })
    }
    let raf, t = 0, last = performance.now()
    const START = last
    const MAX_MS = 7500

    const frame = now => {
      const dt = Math.min(2, (now - last) / 16.67); last = now; t += dt
      ctx.clearRect(0, 0, W, H)
      const age = now - START
      const fade = age > MAX_MS - 1500 ? Math.max(0, (MAX_MS - age) / 1500) : 1
      let alive = 0
      for (const p of pieces) {
        p.vy += 0.012 * dt                                  // gentle gravity
        p.vy = Math.min(p.vy, 4.4)
        p.x += (p.vx + Math.sin(t * p.swayF + p.phase) * p.sway) * dt
        p.y += p.vy * dt
        p.rot += p.vr * dt; p.flip += p.vf * dt
        if (p.y < H + 60) alive++
        if (p.y < -60) continue
        ctx.save()
        ctx.globalAlpha = fade
        ctx.translate(p.x, p.y); ctx.rotate(p.rot)
        ctx.fillStyle = p.color
        if (p.kind === "dot") {
          ctx.beginPath(); ctx.arc(0, 0, p.w * 0.38, 0, 6.283); ctx.fill()
        } else if (p.kind === "streamer") {
          ctx.scale(1, Math.cos(p.flip) * 0.6 + 0.4)
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h)
        } else {
          ctx.scale(1, Math.cos(p.flip))                    // the paper tumbling edge-on and back
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h)
        }
        ctx.restore()
      }
      if (alive > 0 && age < MAX_MS) raf = requestAnimationFrame(frame)
      else { ctx.clearRect(0, 0, W, H); onDone && onDone() }
    }
    raf = requestAnimationFrame(frame)
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", size) }
  }, [burst])   // eslint-disable-line react-hooks/exhaustive-deps

  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none fixed inset-0 z-[90] h-full w-full" />
}
