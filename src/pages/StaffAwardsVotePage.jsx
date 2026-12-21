import React, { useState } from "react"
import BootStall from "../components/ui/BootStall"
import { useNavigate } from "react-router-dom"
import { useAuth } from "../hooks/useAuth"
import { usePageTitle } from "../hooks/usePageTitle"
import { useAwardsStatus, submitAwardsVote, useCountdown } from "../hooks/useStaffAwards"
import { AWARD_CATEGORIES, AWARD_NOMINEES } from "../config/staffAwards"

function CategoryPicker({ category, value, onPick, voterUsername }) {
  // Nobody votes for themselves — removed from their own ballot entirely
  // rather than shown-but-disabled, so there's no confusion about why it's
  // there. The backend rejects a self-vote too, in case of a stale client.
  const self = String(voterUsername || "").trim().toLowerCase()
  const options = AWARD_NOMINEES.filter(n => n.id !== self)
  return (
    <div className="mb-5 rounded-[18px] border border-border bg-white p-4">
      <div className="text-[14px] font-extrabold text-ink">{category.title}</div>
      {category.sub && <div className="text-[11px] font-bold uppercase tracking-[0.4px] text-ink-3">{category.sub}</div>}
      <div className="mt-1.5 text-[12px] leading-relaxed text-ink-3">{category.description}</div>
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {options.map(n => {
          const selected = value === n.id
          return (
            <button
              key={n.id}
              type="button"
              onClick={() => onPick(category.id, n.id)}
              className="flex items-center gap-2.5 rounded-[12px] border px-3 py-2.5 text-left transition-colors"
              style={selected
                ? { borderColor: "var(--brand-accent)", background: "color-mix(in srgb, var(--brand-accent) 10%, white)" }
                : { borderColor: "var(--border, #E5E8F0)", background: "white" }}
            >
              <div
                className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full border-2"
                style={selected ? { borderColor: "var(--brand-accent)", background: "var(--brand-accent)" } : { borderColor: "#CBD2E0" }}
              >
                {selected && <i className="bi bi-check text-[13px] font-bold text-white" />}
              </div>
              <div className="min-w-0">
                <div className="truncate text-[12.5px] font-bold text-ink">{n.name}</div>
                <div className="text-[10px] uppercase tracking-[0.4px] text-ink-4">{n.role} · {n.station === "mrs" ? "M&M" : "Mobil"}</div>
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}

export default function StaffAwardsVotePage() {
  const auth = useAuth({ requireAuth: true })
  usePageTitle("Staff Poll")
  const navigate = useNavigate()
  const eligible = auth.role === "supervisor" || auth.role === "cashier"
  const { status, info, refresh } = useAwardsStatus(eligible ? auth.username : null)
  const timeLeft = useCountdown(info && info.active && !info.closed ? info.deadline : null)

  const [picks, setPicks] = useState({})
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState("")
  const [done, setDone] = useState(false)

  if (auth.loading || !auth.user) return <BootStall />

  if (!eligible) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-pagebg px-5 text-center">
        <i className="bi bi-shield-lock mb-3 text-[28px] text-ink-4" />
        <div className="text-[14px] font-bold text-ink">This poll isn't for your role.</div>
        <button type="button" onClick={() => navigate(-1)} className="mt-4 rounded-[11px] border border-border px-4 py-2 text-[12.5px] font-bold text-ink-2">Back</button>
      </div>
    )
  }

  if (status === "loading") return <div className="min-h-screen bg-pagebg" />

  if (done || (info && info.hasVoted)) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-pagebg px-5 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-green-light">
          <i className="bi bi-check-circle-fill text-[26px] text-green" />
        </div>
        <div className="mt-4 text-[16px] font-extrabold text-ink">Response recorded — thank you</div>
        <div className="mt-1.5 max-w-[280px] text-[12.5px] text-ink-3">Your answers are final and can't be changed. Results are for management only.</div>
        <button type="button" onClick={() => navigate(-1)} className="mt-6 rounded-[11px] px-5 py-2.5 text-[13px] font-bold text-white" style={{ background: "var(--brand-gradient-btn)" }}>Back to dashboard</button>
      </div>
    )
  }

  if (info && (!info.active || info.closed)) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-pagebg px-5 text-center">
        <i className="bi bi-hourglass-bottom mb-3 text-[28px] text-ink-4" />
        <div className="text-[14px] font-bold text-ink">{!info.active ? "Poll hasn't opened yet" : "Poll has closed"}</div>
        <div className="mt-1.5 max-w-[260px] text-[12px] text-ink-3">Check back on your dashboard — you'll see a banner the moment it's open.</div>
        <button type="button" onClick={() => navigate(-1)} className="mt-6 rounded-[11px] border border-border px-4 py-2 text-[12.5px] font-bold text-ink-2">Back</button>
      </div>
    )
  }

  const allPicked = AWARD_CATEGORIES.every(c => picks[c.id])

  const handleSubmit = async () => {
    if (!allPicked || submitting) return
    setSubmitting(true)
    setError("")
    const res = await submitAwardsVote(auth.username, picks)
    setSubmitting(false)
    if (res && res.ok) {
      setDone(true)
    } else {
      setError((res && res.error) || "Couldn't submit — try again.")
      refresh()
    }
  }

  return (
    <div className="min-h-screen bg-pagebg pb-28">
      <div className="sticky top-0 z-[50] border-b border-border bg-white px-5 pb-3" style={{ paddingTop: "max(var(--sat), 20px)" }}>
        <div className="flex items-center gap-2.5">
          <button type="button" onClick={() => navigate(-1)} className="flex h-8 w-8 items-center justify-center rounded-[9px] border border-border text-ink-3">
            <i className="bi bi-arrow-left" />
          </button>
          <div className="min-w-0">
            <div className="text-[15px] font-extrabold text-ink">Staff Poll</div>
            <div className="text-[10.5px] text-ink-3">{timeLeft ? `Poll closes in ${timeLeft}` : "Pick one person per category"}</div>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-[640px] px-5 pt-4">
        {AWARD_CATEGORIES.map(cat => (
          <CategoryPicker key={cat.id} category={cat} value={picks[cat.id]} onPick={(c, id) => setPicks(p => ({ ...p, [c]: id }))} voterUsername={auth.username} />
        ))}

        {error && <div className="mb-4 rounded-[12px] bg-red-light px-4 py-3 text-[12px] font-bold text-red">{error}</div>}

        <button
          type="button"
          onClick={handleSubmit}
          disabled={!allPicked || submitting}
          className="w-full rounded-[13px] py-3.5 text-[14px] font-extrabold text-white disabled:opacity-40"
          style={{ background: "var(--brand-gradient-btn)" }}
        >
          {submitting ? "Submitting…" : allPicked ? "Submit my answers" : `Pick someone for all ${AWARD_CATEGORIES.length} categories`}
        </button>
        <div className="mt-3 text-center text-[10.5px] text-ink-4">This can only be submitted once — double-check before you tap submit.</div>
      </div>
    </div>
  )
}
