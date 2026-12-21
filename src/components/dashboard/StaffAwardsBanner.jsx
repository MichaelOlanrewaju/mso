import React from "react"
import { useNavigate } from "react-router-dom"
import { useAwardsStatus, useCountdown } from "../../hooks/useStaffAwards"

/* Voting prompt for supervisors and cashiers — the only two roles this
   award is for. Shows nothing until the CEO starts the poll, nothing once
   it's closed and this person never voted, and a quiet confirmation once
   they have. Nobody who votes can see results — that's enforced on the
   server (getAwardsResults is owner/CEO only), this banner just never
   tries to show any numbers. */
export default function StaffAwardsBanner({ username, role }) {
  const eligible = role === "supervisor" || role === "cashier"
  const { info } = useAwardsStatus(eligible ? username : null)
  const timeLeft = useCountdown(info && info.active && !info.closed ? info.deadline : null)
  const navigate = useNavigate()

  if (!eligible || !info) return null

  if (info.hasVoted) {
    return (
      <div className="mb-4 flex w-full items-center gap-3 rounded-[16px] border border-border bg-surface px-4 py-3.5">
        <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-green-light">
          <i className="bi bi-check-circle-fill text-[18px] text-green" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[13.5px] font-extrabold text-ink">Staff Poll — response recorded</div>
          <div className="text-[11.5px] text-ink-3">Thanks for your input. Responses are for management only.</div>
        </div>
      </div>
    )
  }

  if (!info.active || info.closed) return null

  return (
    <button
      type="button"
      onClick={() => navigate("/staff-awards/vote")}
      className="mb-4 flex w-full items-center gap-3 rounded-[16px] border px-4 py-3.5 text-left"
      style={{ borderColor: "color-mix(in srgb, var(--brand-accent) 35%, transparent)", background: "color-mix(in srgb, var(--brand-accent) 8%, white)" }}
    >
      <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full" style={{ background: "color-mix(in srgb, var(--brand-accent) 18%, white)" }}>
        <i className="bi bi-clipboard-check-fill text-[18px]" style={{ color: "var(--brand-primary)" }} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-[13.5px] font-extrabold text-ink">Staff Poll</div>
        <div className="text-[11.5px] text-ink-3">A few quick questions about the team{timeLeft ? ` · ${timeLeft}` : ""}</div>
      </div>
      <i className="bi bi-chevron-right" style={{ color: "var(--brand-primary)" }} />
    </button>
  )
}
