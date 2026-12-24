import React, { useMemo, useState } from "react"
import { naira } from "../../utils/format"
import { daysText, groupByRole, netOf } from "../../utils/payroll"

const field = "h-12 w-full rounded-[8px] border-[1.5px] border-[#CBD4E1] bg-white px-3 text-[16px] font-bold text-ink outline-none [font-variant-numeric:tabular-nums]"

/* Everyone on the payroll, by role with a subtotal for each. `edit` turns rows
   into entry; without it the list is a record. `before` maps name to last
   month's pay so an approver sees what moved. */
export default function PayList({ people, edit, is13, before, beforeLabel, action }) {
  const [open, setOpen] = useState(null)
  const [find, setFind] = useState("")
  const shown = useMemo(() => {
    const q = find.trim().toLowerCase()
    return q ? people.filter(p => p.staffName.toLowerCase().includes(q)) : people
  }, [people, find])
  const groups = groupByRole(shown)
  const order = groups.flatMap(g => g.members.map(p => p.staffName))
  const next = name => order[order.indexOf(name) + 1] || null

  return (
    <section aria-label="Staff pay" className="overflow-hidden rounded-[6px] bg-white shadow-[0_10px_28px_-22px_rgba(15,23,42,.5)]">
      {(people.length > 8 || action) && (
        <div className="flex flex-wrap items-center gap-2 border-b border-[#E3E8F0] px-4 py-3">
          {people.length > 8 && (
            <div className="relative min-w-[160px] flex-1">
              <i className="bi bi-search pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[13px] text-ink-3" />
              <input type="search" value={find} onChange={e => setFind(e.target.value)} placeholder="Find staff" aria-label="Find a staff member"
                className="h-11 w-full rounded-[8px] border border-[#DDE3EC] bg-[#F6F8FB] pr-3 text-[16px] text-ink outline-none" style={{ paddingLeft: 36 }} />
            </div>
          )}
          {action}
        </div>
      )}
      {!shown.length && <div className="px-5 py-10 text-center text-[13.5px] text-ink-3">No staff member called &ldquo;{find}&rdquo;.</div>}
      {groups.map(g => (
        <div key={g.title}>
          <div className="flex items-baseline justify-between gap-3 bg-[#F6F8FB] px-4 py-2 text-[12.5px] sm:px-5">
            <h3 className="m-0 text-[12.5px] font-bold text-ink-2">{g.title}</h3>
            <span className="font-bold text-ink-2 [font-variant-numeric:tabular-nums]">{naira(g.members.reduce((s, p) => s + p.net, 0))}</span>
          </div>
          <ul className="m-0 list-none p-0">
            {g.members.map(p => (
              <li key={p.staffName} className="border-b border-[#EDF0F5] last:border-b-0">
                {edit && is13
                  ? <BonusRow p={p} onChange={edit} />
                  : <Row p={p} before={before} beforeLabel={beforeLabel} open={open === p.staffName}
                      onToggle={edit && (() => setOpen(o => (o === p.staffName ? null : p.staffName)))} />}
                {edit && !is13 && open === p.staffName && (
                  <Editor p={p} onChange={edit} nextName={next(p.staffName)} onNext={() => setOpen(next(p.staffName))} />
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  )
}

function Row({ p, open, onToggle, before, beforeLabel }) {
  const bits = [daysText(p), Number(p.deductions) > 0 && `${naira(p.deductions)} shortage`].filter(Boolean)
  const was = before?.[p.staffName]
  const moved = before && (was === undefined ? p.net > 0 : was !== p.net)
  const Tag = onToggle ? "button" : "div"
  return (
    <Tag {...(onToggle ? { type: "button", onClick: onToggle, "aria-expanded": open } : {})}
      className={`flex min-h-[60px] w-full items-center gap-3 px-4 py-2.5 text-left sm:px-5 ${onToggle ? "hover:bg-[#F9FAFC]" : ""}`}>
      <div className="min-w-0 flex-1">
        <div className="text-[14px] font-semibold capitalize leading-snug text-ink">{p.staffName.toLowerCase()}</div>
        {bits.length > 0 && <div className="mt-0.5 text-[12px] text-ink-3">{bits.join(", ")}</div>}
        {moved && (
          <div className="mt-0.5 text-[12px] font-semibold text-[#8A5300]">
            {was === undefined ? `Not paid in ${beforeLabel}` : `${naira(was)} in ${beforeLabel}`}
          </div>
        )}
      </div>
      <div className={`text-[15px] font-extrabold [font-variant-numeric:tabular-nums] ${p.net < 0 ? "text-[#B42318]" : p.net ? "text-ink" : "text-ink-3"}`}>{naira(p.net)}</div>
      {onToggle && <i className={`bi bi-chevron-down text-[12px] text-ink-3 ${open ? "rotate-180" : ""}`} />}
    </Tag>
  )
}

function Num({ label, value, onChange, hint, autoFocus }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-[12.5px] font-semibold text-ink-2">{label}</span>
      <input type="number" inputMode="decimal" min="0" value={value} autoFocus={autoFocus} placeholder="0"
        onChange={e => onChange(e.target.value)} onFocus={e => e.target.select()} onWheel={e => e.target.blur()} className={field} />
      {hint && <span className="mt-1 block text-[11.5px] text-ink-3">{hint}</span>}
    </label>
  )
}

function Editor({ p, onChange, nextName, onNext }) {
  const set = f => v => onChange(p.staffName, f, v)
  const partial = Number(p.bonus) > 0
  return (
    <div className="bg-[#F6F8FB] px-4 pb-4 pt-3 sm:px-5">
      <div className="grid grid-cols-2 gap-3">
        <Num label="Basic salary (₦)" value={p.basicSalary} onChange={set("basicSalary")} />
        <Num label="Shortage to deduct (₦)" value={p.deductions} onChange={set("deductions")} />
        <Num label="Days worked" value={p.allowances} onChange={set("allowances")} />
        <Num label="Days expected" value={p.bonus} onChange={set("bonus")} />
      </div>
      <p className="mb-0 mt-2.5 text-[12.5px] text-ink-3">
        {partial ? `Paid for ${Number(p.allowances) || 0} of ${p.bonus} days, less any shortage: ${naira(netOf(p))}.` : "Leave both days at 0 for full pay."}
      </p>
      {nextName && (
        <button type="button" onClick={onNext} className="mt-3 h-11 w-full rounded-[8px] border-[1.5px] border-brand bg-white px-3 text-[13.5px] font-bold text-brand">
          <span className="block truncate">Next: <span className="capitalize">{nextName.toLowerCase()}</span></span>
        </button>
      )}
    </div>
  )
}

/* 13th month: one box per person, straight in the list. No opening rows. */
function BonusRow({ p, onChange }) {
  const [more, setMore] = useState(Number(p.deductions) > 0)
  return (
    <div className="px-4 py-3 sm:px-5">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="text-[14px] font-semibold capitalize leading-snug text-ink">{p.staffName.toLowerCase()}</div>
          <div className="mt-0.5 text-[12px] text-ink-3">{p.usual > 0 ? `Earns ${naira(p.usual)} a month` : "No monthly salary set"}</div>
        </div>
        <div className="relative w-[142px] flex-shrink-0">
          <span aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[15px] font-bold text-ink-3">₦</span>
          <input type="number" inputMode="decimal" min="0" value={p.basicSalary} placeholder="0" aria-label={`13th month for ${p.staffName}`}
            onChange={e => onChange(p.staffName, "basicSalary", e.target.value)} onFocus={e => e.target.select()} onWheel={e => e.target.blur()} className={`${field} text-right`} style={{ paddingLeft: 28 }} />
        </div>
      </div>
      {more ? (
        <div className="mt-2 flex items-center justify-end gap-3 text-[12.5px] text-ink-2">
          Shortage to deduct
          <input type="number" inputMode="decimal" min="0" value={p.deductions} aria-label={`Shortage for ${p.staffName}`}
            onChange={e => onChange(p.staffName, "deductions", e.target.value)} onFocus={e => e.target.select()} onWheel={e => e.target.blur()} className={`${field} text-right`} style={{ width: 142 }} />
        </div>
      ) : (
        <button type="button" onClick={() => setMore(true)} aria-label={`Deduct a shortage from ${p.staffName}`} className="-mb-2 ml-auto flex min-h-[36px] items-center text-[12px] font-semibold text-ink-3 underline underline-offset-2">Deduct a shortage</button>
      )}
    </div>
  )
}
