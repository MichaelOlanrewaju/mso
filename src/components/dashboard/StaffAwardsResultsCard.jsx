import React, { useState } from "react"
import { useAwardsStatus, useAwardsResults, startAwardsPoll, endAwardsPoll, useCountdown } from "../../hooks/useStaffAwards"
import { AWARD_CATEGORIES, nomineeName } from "../../config/staffAwards"

/* CEO-only. Nobody else in the app can reach results — getAwardsResults is
   rejected server-side for any role but owner/ceo, this card is simply the
   one place they're ever rendered. */
export default function StaffAwardsResultsCard({ username }) {
  const { info, refresh: refreshStatus } = useAwardsStatus(username)
  const started = !!(info && info.startedAt)
  const { results, refresh: refreshResults } = useAwardsResults(username, { enabled: started })
  const timeLeft = useCountdown(info && info.active && !info.closed ? info.deadline : null)
  const [busy, setBusy] = useState(false)

  if (!info) return null

  const refreshAll = () => { refreshStatus(); refreshResults() }

  const handleStart = async () => {
    setBusy(true)
    await startAwardsPoll(username)
    setBusy(false)
    refreshAll()
  }
  const handleEnd = async () => {
    if (!window.confirm("End voting now? Nobody will be able to submit a ballot after this.")) return
    setBusy(true)
    await endAwardsPoll(username)
    setBusy(false)
    refreshAll()
  }

  // Not started yet — just the launch control.
  if (!started) {
    return (
      <div className="rounded-[18px] border border-border bg-white p-5">
        <div className="flex items-center gap-2.5">
          <i className="bi bi-trophy-fill text-[18px]" style={{ color: "var(--brand-primary)" }} />
          <div className="text-[14px] font-extrabold text-ink">Staff Awards — not started</div>
        </div>
        <div className="mt-2 text-[12px] leading-relaxed text-ink-3">
          5 categories, 9 nominees (supervisors &amp; cashiers, both stations). Once you start it, every
          eligible person gets a Vote Now banner on their dashboard and has 24 hours to submit one
          ballot. Nobody but you ever sees the results.
        </div>
        <button
          type="button" onClick={handleStart} disabled={busy}
          className="mt-4 rounded-[11px] px-5 py-2.5 text-[13px] font-extrabold text-white disabled:opacity-50"
          style={{ background: "var(--brand-gradient-btn)" }}
        >
          {busy ? "Starting…" : "Start the vote — opens a 24h window"}
        </button>
      </div>
    )
  }

  const totalVotes = (results && results.totalVotes) || 0

  return (
    <div className="rounded-[18px] border border-border bg-white p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <i className="bi bi-trophy-fill text-[18px]" style={{ color: "var(--brand-primary)" }} />
          <div>
            <div className="text-[14px] font-extrabold text-ink">Staff Awards</div>
            <div className="text-[10.5px] text-ink-3">
              {info.closed ? "Voting closed" : `Open · ${timeLeft || "closing…"}`} · {totalVotes} ballot{totalVotes === 1 ? "" : "s"} cast
            </div>
          </div>
        </div>
        {!info.closed && (
          <button type="button" onClick={handleEnd} disabled={busy} className="rounded-[9px] border border-border px-3 py-1.5 text-[11px] font-bold text-ink-2 disabled:opacity-50">
            End now
          </button>
        )}
      </div>

      <div className="mt-4 space-y-4">
        {AWARD_CATEGORIES.map(cat => {
          const counts = (results && results.tally && results.tally[cat.id]) || {}
          const ranked = Object.entries(counts).sort((a, b) => b[1] - a[1])
          return (
            <div key={cat.id} className="border-t border-border pt-3 first:border-t-0 first:pt-0">
              <div className="text-[12.5px] font-extrabold text-ink">{cat.title}</div>
              {ranked.length === 0 ? (
                <div className="mt-1 text-[11.5px] text-ink-4">No votes yet</div>
              ) : (
                <div className="mt-1.5 space-y-1">
                  {ranked.map(([id, count], i) => (
                    <div key={id} className="flex items-center justify-between rounded-[9px] px-2.5 py-1.5" style={i < 2 ? { background: "color-mix(in srgb, var(--brand-accent) 10%, white)" } : {}}>
                      <div className="flex items-center gap-2 text-[12px] font-bold text-ink">
                        {i < 2 && <i className="bi bi-star-fill text-[10px]" style={{ color: "var(--brand-accent-dark, var(--brand-primary))" }} />}
                        {nomineeName(id)}
                      </div>
                      <div className="text-[11.5px] font-bold text-ink-3">{count} vote{count === 1 ? "" : "s"}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
