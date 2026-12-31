import React, { useEffect, useMemo, useRef, useState } from "react"
import { useNavigate, useSearchParams } from "react-router-dom"
import BootStall from "../components/ui/BootStall"
import ConfirmSubmitModal from "../components/ui/ConfirmSubmitModal"
import PayList from "../components/payroll/PayList"
import PrintSheet from "../components/payroll/PrintSheet"
import { MonthRail, Notice, PayrollFrame, PaySheet, Waiting } from "../components/payroll/PaySheet"
import { getStation } from "../config/stations"
import { useAuth, dashboardPathFor } from "../hooks/useAuth"
import { usePageTitle } from "../hooks/usePageTitle"
import { usePayrollBook, useStaff } from "../hooks/usePayroll"
import { activeStation } from "../utils/station"
import { naira } from "../utils/format"
import { defaultPayMonth, isThirteenth, monthLabel, normaliseMonth } from "../utils/payMonth"
import { netOf, previousRun } from "../utils/payroll"

const sum = (list, f) => list.reduce((s, x) => s + (Number(f(x)) || 0), 0)
/* A saved payroll shows the net that was saved, which is what was paid. */
const asRecord = lines => lines.map(l => ({ ...l, net: Number(l.netPay) || 0 }))
const primaryBtn = "flex h-12 items-center justify-center gap-2 rounded-[8px] bg-brand px-5 text-[14.5px] font-bold text-white disabled:opacity-50"
const quietBtn = "flex h-11 items-center justify-center gap-2 rounded-[8px] border border-[#CBD4E1] bg-white px-4 text-[13.5px] font-bold text-ink-2 disabled:opacity-50"

function PrintButton() {
  return <button type="button" onClick={() => window.print()} className={`${quietBtn} mt-5 w-full`}><i className="bi bi-printer" /> Print for signing</button>
}

/* What the GM or admin has typed but not sent, kept on this phone for a week so a
   closed app or lost signal doesn't cost an evening's work. */
function useTyped(username) {
  const key = `mso_pay_draft_${activeStation()}_${username}`
  const [typed, setTyped] = useState(() => {
    try {
      const d = JSON.parse(localStorage.getItem(key) || "null")
      return d && Date.now() - d.at < 7 * 864e5 ? d.months : {}
    } catch { return {} }
  })
  useEffect(() => {
    try {
      if (Object.keys(typed).length) localStorage.setItem(key, JSON.stringify({ at: Date.now(), months: typed }))
      else localStorage.removeItem(key)
    } catch { /* storage blocked: still works until the app closes */ }
  }, [typed, key])
  return [typed, setTyped]
}

/* ── GM and admin: prepare ─────────────────────────────────────────── */
function PrepareView({ auth, navigate }) {
  const [params] = useSearchParams()
  const [month, setMonth] = useState(normaliseMonth(params.get("month")) || defaultPayMonth())
  const [tab, setTab] = useState("pay")
  const { status: staffStatus, staff, syncAttendants, refresh: reloadStaff } = useStaff(auth.username)
  const { status, book, busy, save, retry } = usePayrollBook(auth.username)
  const [typed, setTyped] = useTyped(auth.username)
  const [msg, setMsg] = useState(null)
  const [confirming, setConfirming] = useState(false)
  const [syncing, setSyncing] = useState(false)

  const is13 = isThirteenth(month)
  const lines = book[month] || []
  const run = lines[0]?.status || null
  /* A payroll waiting for the CEO can still be corrected. What is typed belongs to
     the copy it was opened from: if that copy has changed since, it is left alone. */
  const stamp = String(lines[0]?.timestamp || "")
  const fixing = run === "PENDING" && !!stamp && typed[month]?.from === stamp
  const locked = run === "APPROVED" || (run === "PENDING" && !fixing)
  const reopened = run === "REJECTED" || fixing // starts from the figures already sent
  const mine = (run !== "PENDING" || fixing) && typed[month] || {}

  /* Start from the figures already sent, or the staff list, and lay what was typed
     on top. Nobody can drop off the payroll because someone else was edited. */
  const people = useMemo(() => {
    if (locked) return asRecord(lines)
    const usual = Object.fromEntries(staff.map(s => [s.name, Number(s.basicSalary) || 0]))
    const fromStaff = s => ({ staffName: s.name, role: s.role, basicSalary: is13 ? "" : Number(s.basicSalary) || 0, allowances: 0, deductions: 0, bonus: 0 })
    // One line per name: the payroll is saved by name, so a repeat would pay twice
    const named = [...new Map(staff.filter(s => s.name && s.name.trim()).map(s => [s.name, s])).values()]
    const start = reopened
      ? lines.filter(l => !mine.removed?.includes(l.staffName)).map(l => ({ staffName: l.staffName, role: l.role, basicSalary: l.basicSalary, allowances: l.allowances, deductions: l.deductions, bonus: l.bonus }))
        .concat(named.filter(s => mine.added?.includes(s.name) && !lines.some(l => l.staffName === s.name)).map(fromStaff))
      : named.map(fromStaff)
    return start.map(p => {
      const now = { ...p, ...(mine.lines?.[p.staffName] || {}), usual: usual[p.staffName] || 0 }
      return { ...now, net: netOf(now) }
    })
  }, [lines, staff, mine, reopened, locked, is13])

  /* A reopened payroll keeps the names it was sent with. If staff were added or
     removed since, say so and let one tap bring the sheet in line. */
  const onSheet = people.map(p => p.staffName), onRoll = staff.map(s => s.name).filter(n => n && n.trim())
  const listChanged = reopened && staffStatus === "ready" && onRoll.length > 0
  const joined = listChanged ? [...new Set(onRoll)].filter(n => !onSheet.includes(n)) : []
  const left = listChanged ? onSheet.filter(n => !onRoll.includes(n)) : []
  const matchList = () => setTyped(t => {
    const m = t[month] || {}
    return { ...t, [month]: { ...m, added: [...(m.added || []), ...joined], removed: [...(m.removed || []).filter(n => !joined.includes(n)), ...left] } }
  })

  const edit = (name, f, v) => setTyped(t => {
    const m = t[month] || {}
    return { ...t, [month]: { ...m, lines: { ...m.lines, [name]: { ...m.lines?.[name], [f]: v } } } }
  })
  const setNote = v => setTyped(t => ({ ...t, [month]: { ...t[month], note: v } }))
  const note = mine.note ?? (reopened ? lines[0]?.remarks || "" : "")

  const net = sum(people, p => p.net)
  const deductions = sum(people, p => p.deductions)
  const unpaid = people.filter(p => !p.net)
  const warnings = [
    people.some(p => p.net < 0) && `Shortages are more than the pay for ${people.filter(p => p.net < 0).map(p => p.staffName).join(", ")}.`,
    people.some(p => Number(p.bonus) > 0 && Number(p.allowances) > Number(p.bonus)) && "Someone has more days worked than days expected.",
    unpaid.length > 0 && `${unpaid.length} staff will get nothing: ${unpaid.slice(0, 5).map(p => p.staffName).join(", ")}${unpaid.length > 5 ? " and others" : ""}.`,
  ].filter(Boolean)

  const submit = async () => {
    setConfirming(false)
    const d = await save({
      month, remarks: note, seen: fixing ? stamp : "",
      lines: people.map(p => ({ staffName: p.staffName, role: p.role, basicSalary: Number(p.basicSalary) || 0, allowances: Number(p.allowances) || 0, deductions: Number(p.deductions) || 0, bonus: Number(p.bonus) || 0 })),
    })
    if (d.ok) setTyped(t => { const n = { ...t }; delete n[month]; return n })
    setMsg({ ok: !!d.ok, text: d.ok ? (fixing ? `${monthLabel(month)} corrected. The CEO will see the new figures.` : `${monthLabel(month)} sent to the CEO for approval.`) : d.error || "It wasn't sent. Try again." })
    window.scrollTo({ top: 0 })
  }
  const addAttendants = async () => {
    setSyncing(true)
    const d = await syncAttendants()
    setSyncing(false)
    const names = (d.added || []).map(a => a?.name || a)
    const n = names.length
    // A reopened payroll keeps its own list, so newcomers have to be added to it
    if (n && reopened) setTyped(t => ({ ...t, [month]: { ...t[month], added: [...(t[month]?.added || []), ...names] } }))
    setMsg({ ok: !!d.ok, text: !d.ok ? d.error || "Couldn't add the attendants. Try again." : n ? `${n} attendant${n > 1 ? "s" : ""} added. Enter their pay below.` : "Every active attendant is already here." })
  }

  const startFixing = () => { setMsg(null); setTyped(t => ({ ...t, [month]: { from: stamp } })) }
  const stopFixing = () => setTyped(t => { const n = { ...t }; delete n[month]; return n })
  const sentNet = sum(lines, l => l.netPay)
  const pay = l => [l.basicSalary, l.allowances, l.deductions, l.bonus].map(v => Number(v) || 0).join()
  const changed = !fixing || people.length !== lines.length || note !== (lines[0]?.remarks || "")
    || people.some(p => { const l = lines.find(x => x.staffName === p.staffName); return !l || pay(l) !== pay(p) })

  const ready = status === "ready" && staffStatus !== "loading"
  const prev = previousRun(book, month)
  const switchTab = <button type="button" onClick={() => setTab(t => (t === "pay" ? "staff" : "pay"))} className="h-11 flex-shrink-0 rounded-[8px] border border-white/35 px-3.5 text-[13px] font-bold text-white hover:bg-white/10">{tab === "pay" ? "Staff salaries" : "Pay sheet"}</button>

  return (
    <>
      <PayrollFrame title="Payroll" onBack={() => navigate(dashboardPathFor({ role: auth.role, station: auth.station }))} action={switchTab}
        rail={tab === "pay" ? <MonthRail book={book} value={month} onChange={m => { setMonth(m); setMsg(null) }} /> : <div className="h-[72px]" />}
        footer={tab === "pay" && ready && !locked && people.length > 0 && (
          <div className="flex items-center gap-4">
            <div className="min-w-0 flex-1">
              <div className="text-[12px] text-ink-3">{is13 ? `${people.length - unpaid.length} of ${people.length} staff entered` : `${people.length} staff`}</div>
              <div className="truncate text-[19px] font-extrabold tracking-[-0.02em] text-ink [font-variant-numeric:tabular-nums]">{naira(net)}</div>
            </div>
            {fixing && <button type="button" onClick={stopFixing} disabled={!!busy} className={quietBtn} style={{ height: 48 }}>Cancel</button>}
            <button type="button" onClick={() => setConfirming(true)} disabled={!!busy || net <= 0 || !changed} className={primaryBtn}>{busy ? (fixing ? "Saving…" : "Sending…") : fixing ? "Save" : run === "REJECTED" ? "Send again" : "Send to CEO"}</button>
          </div>
        )}>
        {tab === "staff" ? <StaffSalaries staff={staff} status={staffStatus} onRetry={reloadStaff} onManage={() => navigate(`/add-staff/${activeStation()}`)} />
          : !ready ? <Waiting failed={status === "error"} onRetry={retry} />
          : (
            <div className="grid items-start gap-3 lg:grid-cols-[400px_1fr] lg:gap-5">
              <div className="lg:sticky lg:top-4">
                {msg && <Notice ok={msg.ok} onClose={() => setMsg(null)}>{msg.text}</Notice>}
                {(joined.length > 0 || left.length > 0) && (
                  <div className="mb-3 rounded-[6px] bg-[#FFF3DC] px-4 py-3 text-[13px] text-[#8A5300] shadow-sm">
                    <div className="font-bold">The staff list has changed since this was sent</div>
                    {joined.length > 0 && <div className="mt-1">Not on this payroll: <span className="capitalize">{joined.join(", ").toLowerCase()}</span></div>}
                    {left.length > 0 && <div className="mt-1">No longer on the staff list: <span className="capitalize">{left.join(", ").toLowerCase()}</span></div>}
                    <button type="button" onClick={matchList} className={`${quietBtn} mt-2.5 w-full`}>Update this payroll to match</button>
                  </div>
                )}
                <PaySheet month={month} status={run} net={net} gross={net + deductions} deductions={deductions} count={people.length} record={lines[0]}
                  change={locked && changeText(net, prev)} note={locked && lines[0]?.remarks}>
                  {run === "REJECTED" && <p className="mb-0 mt-4 text-[13px] font-semibold text-[#B42318]">The CEO sent this back. Correct the figures, then send it again.</p>}
                  {run === "PENDING" && !fixing && (
                    <button type="button" onClick={startFixing} disabled={!!busy} className={`${quietBtn} mt-5 w-full`}><i className="bi bi-pencil-square" /> Correct this payroll</button>
                  )}
                  {fixing && <p className="mb-0 mt-4 text-[13px] font-semibold text-[#8A5300]">Tap a name to correct it, then tap Save. Until then the CEO still sees the figures you sent.</p>}
                  {run === "APPROVED" && <PrintButton />}
                  {!locked && (
                    <label className="mt-5 block">
                      <span className="mb-1 block text-[12.5px] font-semibold text-ink-2">Note for the CEO (optional)</span>
                      <textarea rows={2} value={note} onChange={e => setNote(e.target.value)} placeholder="Who missed shifts, or whose shortage was deducted"
                        className="w-full resize-none rounded-[8px] border-[1.5px] border-[#CBD4E1] px-3 py-2.5 text-[16px] text-ink outline-none sm:text-[14px]" />
                    </label>
                  )}
                </PaySheet>
              </div>
              {people.length ? (
                <PayList key={month} people={people} is13={is13} edit={locked ? null : edit}
                  action={!locked && <button type="button" onClick={addAttendants} disabled={syncing} className={`${quietBtn} flex-shrink-0`}><i className="bi bi-person-plus" /> {syncing ? "Adding…" : "Add attendants"}</button>} />
              ) : (
                <div className="rounded-[6px] bg-white px-6 py-14 text-center shadow-sm">
                  <div className="text-[15px] font-bold text-ink">No staff on the payroll</div>
                  <div className="mt-1 text-[13px] text-ink-3">Add staff and their salaries first.</div>
                  <button type="button" onClick={() => navigate(`/add-staff/${activeStation()}`)} className={`${primaryBtn} mx-auto mt-4`}>Add staff</button>
                </div>
              )}
            </div>
          )}
      </PayrollFrame>
      <PrintSheet month={month} status={run} people={people} net={net} record={lines[0]} />
      <ConfirmSubmitModal open={confirming} title={fixing ? `Save the correction to ${monthLabel(month)}?` : `Send ${monthLabel(month)} to the CEO?`} subtitle={fixing ? "The CEO will be told, and will see what changed." : "You can still correct it until the CEO approves it."}
        rows={[
          { label: "Staff", value: String(people.length) },
          { label: is13 ? "13th month" : "Before shortages", value: naira(net + deductions) },
          { label: "Shortages", value: naira(deductions) },
          ...(fixing ? [{ label: "Total you sent", value: naira(sentNet) }] : []),
          { label: fixing ? "New total to pay" : "Total to pay", value: naira(net) },
        ]}
        warnings={warnings} confirming={busy === "save"} confirmLabel={fixing ? "Save correction" : "Send to CEO"} busyLabel={fixing ? "Saving…" : "Sending…"} onConfirm={submit} onCancel={() => setConfirming(false)} />
    </>
  )
}

function changeText(net, prev) {
  if (!prev) return null
  const was = sum(prev.lines, l => l.netPay), d = net - was
  return d ? `${naira(Math.abs(d))} ${d > 0 ? "more" : "less"} than ${monthLabel(prev.month)}` : `Same total as ${monthLabel(prev.month)}`
}

function StaffSalaries({ staff, status, onRetry, onManage }) {
  if (status !== "ready") return <Waiting failed={status === "error"} onRetry={onRetry} />
  const people = staff.map(s => ({ staffName: s.name || "No name", role: s.role, net: Number(s.basicSalary) || 0 }))
  return (
    <div className="mx-auto max-w-[720px]">
      <div className="mb-3 rounded-[6px] bg-white px-5 py-4 shadow-sm" style={{ borderTop: "5px solid var(--brand-accent)" }}>
        <div className="text-[13px] text-ink-3">{staff.length} staff, monthly basic salaries</div>
        <div className="mt-1 text-[30px] font-extrabold leading-none tracking-[-0.04em] text-brand [font-variant-numeric:tabular-nums]">{naira(sum(people, p => p.net))}</div>
      </div>
      <PayList people={people} action={onManage && <button type="button" onClick={onManage} className={`${quietBtn} flex-shrink-0`}><i className="bi bi-person-gear" /> Add or remove staff</button>} />
    </div>
  )
}

/* ── CEO: approves ────────────────────────────────────────── */
function OwnerView({ auth, navigate }) {
  const [params] = useSearchParams()
  const asked = normaliseMonth(params.get("month"))
  const [month, setMonth] = useState(asked || defaultPayMonth())
  const { status, book, busy, decide, retry } = usePayrollBook(auth.username)
  const [asking, setAsking] = useState(null) // "approve" | "reject"
  const [msg, setMsg] = useState(null)

  const waiting = Object.keys(book).filter(m => book[m][0].status === "PENDING").sort()
  /* Open on whatever is waiting, otherwise on the latest payroll there is. */
  const placed = useRef(!!asked)
  useEffect(() => {
    if (placed.current || status !== "ready") return
    placed.current = true
    const latest = Object.keys(book).sort().pop()
    if (waiting.length) setMonth(waiting[0])
    else if (!book[month] && latest) setMonth(latest)
  }, [status]) // eslint-disable-line react-hooks/exhaustive-deps

  const lines = book[month] || []
  const run = lines[0]?.status || null
  const people = useMemo(() => asRecord(lines), [lines])
  const net = sum(people, p => p.net), deductions = sum(people, p => p.deductions)
  const prev = previousRun(book, month)
  const before = prev && Object.fromEntries(prev.lines.map(l => [l.staffName, Number(l.netPay) || 0]))
  const gone = prev && prev.lines.filter(l => Number(l.netPay) > 0 && !people.some(p => p.staffName === l.staffName))
  const others = waiting.filter(m => m !== month)

  const confirm = async () => {
    const decision = asking
    const d = await decide({ month, decision, seen: lines[0]?.timestamp })
    setAsking(null)
    setMsg({ ok: !!d.ok, text: !d.ok ? d.error || "It didn't go through. Try again." : decision === "approve" ? `${monthLabel(month)} approved.` : `${monthLabel(month)} sent back for changes.` })
    window.scrollTo({ top: 0 })
  }

  return (
    <>
      <PayrollFrame title="Payroll" onBack={() => navigate(dashboardPathFor({ role: auth.role, station: auth.station }))}
        rail={<MonthRail book={book} value={month} onChange={m => { setMonth(m); setMsg(null) }} />}
        footer={run === "PENDING" && (
          <div className="flex gap-3 sm:justify-end">
            <button type="button" onClick={() => setAsking("reject")} disabled={!!busy} className="h-12 flex-1 rounded-[8px] border-[1.5px] border-[#B42318] bg-white px-5 text-[14.5px] font-bold text-[#B42318] disabled:opacity-50 sm:flex-none">Send back</button>
            <button type="button" onClick={() => setAsking("approve")} disabled={!!busy} className={`${primaryBtn} flex-[1.6] sm:flex-none sm:px-10`}>{busy === "approve" ? "Approving…" : "Approve payroll"}</button>
          </div>
        )}>
        {status !== "ready" ? <Waiting failed={status === "error"} onRetry={retry} /> : (
          <div className="grid items-start gap-3 lg:grid-cols-[400px_1fr] lg:gap-5">
            <div className="lg:sticky lg:top-4">
              {msg && <Notice ok={msg.ok} onClose={() => setMsg(null)}>{msg.text}</Notice>}
              {others.map(m => (
                <button key={m} type="button" onClick={() => { setMonth(m); setMsg(null) }} className="mb-3 flex min-h-[48px] w-full items-center gap-2.5 rounded-[6px] bg-[#FFF3DC] px-4 py-2.5 text-left text-[13px] font-bold text-[#8A5300] shadow-sm">
                  <i className="bi bi-hourglass-split" /><span className="flex-1">{monthLabel(m)} is also waiting for you</span><i className="bi bi-chevron-right text-[12px]" />
                </button>
              ))}
              <PaySheet month={month} status={run} net={net} gross={net + deductions} deductions={deductions} count={people.length} record={lines[0]} change={run && changeText(net, prev)} note={lines[0]?.remarks}>
                {gone?.length > 0 && run === "PENDING" && <p className="mb-0 mt-4 text-[12.5px] text-ink-2">Paid in {monthLabel(prev.month)} but not on this one: <span className="font-semibold capitalize">{gone.map(l => l.staffName.toLowerCase()).join(", ")}</span>.</p>}
                {run === "APPROVED" && <PrintButton />}
              </PaySheet>
            </div>
            {people.length ? <PayList key={month} people={people} is13={isThirteenth(month)} before={run === "PENDING" ? before : null} beforeLabel={prev && monthLabel(prev.month)} />
              : (
                <div className="rounded-[6px] bg-white px-6 py-14 text-center shadow-sm">
                  <div className="text-[15px] font-bold text-ink">Nothing sent yet</div>
                  <div className="mx-auto mt-1 max-w-[270px] text-[13px] text-ink-3">{monthLabel(month)} hasn&rsquo;t been sent to you. You&rsquo;ll be notified when it&rsquo;s ready.</div>
                </div>
              )}
          </div>
        )}
      </PayrollFrame>
      <PrintSheet month={month} status={run} people={people} net={net} record={lines[0]} />
      <ConfirmSubmitModal open={!!asking} title={asking === "approve" ? `Approve ${monthLabel(month)}?` : `Send ${monthLabel(month)} back?`}
        subtitle={asking === "approve" ? "It's final once approved and can't be changed." : "The GM or admin can correct it and send it again."}
        rows={[{ label: "Staff", value: String(people.length) }, { label: "Total to pay", value: naira(net) }, { label: "Prepared by", value: lines[0]?.preparedBy || "GM" }]}
        warnings={asking === "approve" && people.some(p => p.net < 0) ? ["Someone's shortages are more than their pay."] : []}
        confirming={!!busy} danger={asking === "reject"} confirmLabel={asking === "approve" ? "Approve payroll" : "Send back"} busyLabel={asking === "approve" ? "Approving…" : "Sending back…"} onConfirm={confirm} onCancel={() => setAsking(null)} />
    </>
  )
}

export default function PayrollPage() {
  const auth = useAuth({ requireAuth: true })
  const navigate = useNavigate()
  usePageTitle(`Payroll — ${getStation(activeStation()).name}`)
  if (auth.loading || !auth.user) return <BootStall />
  if (auth.isGM || auth.isAdmin) return <PrepareView auth={auth} navigate={navigate} />
  if (auth.isOwner) return <OwnerView auth={auth} navigate={navigate} />
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-2 bg-pagebg px-6 text-center">
      <div className="text-[16px] font-bold text-ink">Only the CEO, GM and admin can open payroll</div>
      <button type="button" onClick={() => navigate(dashboardPathFor({ role: auth.role, station: auth.station }))} className={`${quietBtn} mt-2`}>Back to dashboard</button>
    </div>
  )
}
