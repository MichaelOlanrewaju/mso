import React from "react"
import { useSettings } from "../../hooks/useSettings"
import { useToast } from "../layout/ToastProvider"

/* CEO/Owner-only switch: whether supervisors can edit a discharge record
   they've already submitted. GM/CEO/Owner can always edit their own tool
   regardless of this setting — it exists specifically to restrict
   supervisors, not to lock out the people who manage pricing. */
export default function DischargeEditToggleCard({ role, username }) {
  const { settings, saving, saveSetting } = useSettings()
  const toast = useToast()

  if (!["ceo", "owner"].includes(role)) return null

  const enabled = settings.dischargeEditEnabled !== "false"

  const handleToggle = async () => {
    const next = enabled ? "false" : "true"
    const res = await saveSetting("dischargeEditEnabled", next, username)
    if (res.ok) {
      toast.showToast(
        next === "true" ? "Discharge editing enabled" : "Discharge editing disabled",
        next === "true" ? "Supervisors can edit their discharge records again." : "Supervisors can no longer edit discharge records — GM/CEO still can.",
        next === "true" ? "ok" : "warn"
      )
    } else {
      toast.showToast("Couldn't save", res.error || "Please try again", "err")
    }
  }

  return (
    <div className="mb-3 flex items-center gap-3 rounded-card border border-border bg-white p-4 shadow-card">
      <div
        className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-[11px]"
        style={{ background: enabled ? "rgba(22,163,74,0.12)" : "rgba(220,38,38,0.12)" }}
      >
        <i className={`bi ${enabled ? "bi-pencil-fill" : "bi-pencil-slash"}`} style={{ color: enabled ? "#16A34A" : "#DC2626" }} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-[14px] font-bold text-ink">Supervisors can edit discharges</div>
        <div className="text-[12.5px] text-ink-3">
          {enabled ? "On. They can correct a discharge they already sent." : "Off. Only you and the GM can."}
        </div>
      </div>
      <button
        type="button"
        onClick={handleToggle}
        disabled={saving}
        role="switch"
        aria-checked={enabled}
        className={`relative !min-h-0 h-[28px] w-[48px] flex-shrink-0 rounded-full transition-colors disabled:opacity-50 ${enabled ? "bg-green" : "bg-border"}`}
      >
        <span
          className={`absolute left-0 top-[3px] h-[22px] w-[22px] rounded-full bg-white shadow-sm transition-transform ${enabled ? "translate-x-[22px]" : "translate-x-[3px]"}`}
        />
      </button>
    </div>
  )
}
