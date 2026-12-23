import React, { useState } from "react"
import BootStall from "../components/ui/BootStall"
import CashupApprovalPreview from "../components/dashboard/CashupApprovalPreview"
import CashupRejectModal from "../components/dashboard/CashupRejectModal"
import CashAtHandCard from "../components/dashboard/CashAtHandCard"
import Sidebar from "../components/layout/Sidebar"
import Topbar from "../components/layout/Topbar"
import BottomNav from "../components/layout/BottomNav"
import { ToastProvider, useToast } from "../components/layout/ToastProvider"
import SafeAreaDebug from "../components/ui/SafeAreaDebug"
import OpsContextStrip from "../components/ui/system/OpsContextStrip"
import SectionLabel from "../components/dashboard/SectionLabel"
import DayHero from "../components/dashboard/DayHero"
import MorningReadingsCard from "../components/dashboard/MorningReadingsCard"
import OilCard from "../components/dashboard/OilCard"
import { TestNotificationButton } from "../components/pwa/PWABanners"
import PeriodTotalsCard from "../components/dashboard/PeriodTotalsCard"
import DipSummaryCard from "../components/dashboard/DipSummaryCard"
import AgoCard from "../components/dashboard/AgoCard"
import PaymentBreakdown from "../components/dashboard/PaymentBreakdown"
import TankLevelsCard from "../components/dashboard/TankLevelsCard"
import SalesTrendCard from "../components/dashboard/SalesTrendCard"
import TransactionsCard from "../components/dashboard/TransactionsCard"
import AlertsCard from "../components/dashboard/AlertsCard"
import StationSwitcherCard from "../components/dashboard/StationSwitcherCard"
import QuickActionsCard from "../components/dashboard/QuickActionsCard"
import { useAuth, dashboardPathFor } from "../hooks/useAuth"
import { usePWA, useLiveNotifications } from "../hooks/usePWA"
import { useEditRequests, useCashupApprovals } from "../hooks/useApprovals"
import { useDashboardData } from "../hooks/useDashboardData"
import { useShortages } from "../hooks/useShortages"
import { usePendingPayroll } from "../hooks/usePayroll"
import { usePageTitle } from "../hooks/usePageTitle"
import { initials, roleLabel, naira } from "../utils/format"
import ExecutiveHeader from "../components/executive/ExecutiveHeader"
import ExecutiveKpiCard from "../components/executive/ExecutiveKpiCard"
import PerformanceChart from "../components/executive/PerformanceChart"
import ApprovalQueue, { approvalCount } from "../components/executive/ApprovalQueue"
import OilLossOverview from "../components/executive/OilLossOverview"
import NewStationWelcome from "../components/executive/NewStationWelcome"
import StationSetupNotice from "../components/executive/StationSetupNotice"
import SectionNav from "../components/executive/SectionNav"
import { DashboardSection } from "../components/executive/ui"
import { Stagger } from "../components/motion"
/* The station comes from the signed-in user's session, not a build-time env
   var — one deployment serves both MSO and M&M. */
import { activeStation } from "../utils/station"

const SCRIPT_URL = import.meta.env.VITE_SCRIPT_URL

function delay(step) {
  return { animationDelay: `${Math.min(step * 60, 360)}ms` }
}

const SECTIONS_GM = [
  { id: "gm-today", label: "Today" },
  { id: "gm-approvals", label: "Approvals" },
  { id: "gm-actions", label: "Actions" },
  { id: "gm-oil", label: "Oil & stock" },
  { id: "gm-performance", label: "Performance" },
  { id: "gm-activity", label: "Activity" },
]

function scrollToId(id) {
  const el = document.getElementById(id)
  if (!el) return
  const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" })
}

function GMInner() {
  const auth = useAuth({ requireAuth: true, stationFilter: "mso" })
  const { notifPermission, requestNotifications } = usePWA()
  useLiveNotifications({ enabled: notifPermission === "granted", username: auth.username })
  const { status, data, loading, refresh, updatedAt } = useDashboardData(auth.username)
  const { requests: editRequests, review } = useEditRequests(auth.username)
  const { pending: pendingCashups, decide: decideCashup } = useCashupApprovals(auth.username)
  const { shortages, reviewShortage } = useShortages({ all: false })
  const { pending: pendingPayroll } = usePendingPayroll(auth.username)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const toast = useToast()
  /* Same fix as DashboardPage.jsx — must be declared unconditionally,
     before the early return below, or React sees a different hook count
     on the loading render vs. the resolved render and crashes. */
  const [cashupPreviewDate, setCashupPreviewDate] = useState(null)
  const [rejectingCashupDate, setRejectingCashupDate] = useState(null)

  usePageTitle("Dashboard — GM")

  if (auth.loading || !auth.user) {
    return <BootStall />
  }


  /* Every one of these must call refresh() on success. Without it the server
     approves/rejects correctly, but the "Needs your attention" panel keeps
     showing the item — it's built from dashboard data that was never reloaded.
     That's why a rejected item appeared stuck: the action worked, the panel just
     never updated. */
  const handleApprove = rowIndex =>
    review(rowIndex, "approve").then(d => {
      if (d.ok) { toast.showToast("Approved", d.note || "Supervisor can now edit that record", "ok"); refresh() }
      else toast.showToast("Could not process", d.error || "Try again", "err")
    })

  const handleReject = rowIndex =>
    review(rowIndex, "reject").then(d => {
      if (d.ok) { toast.showToast("Rejected", "Edit request rejected", "ok"); refresh() }
      else toast.showToast("Could not process", d.error || "Try again", "err")
    })

  /* Approve no longer fires immediately from the alert card — it opens this
     preview first, so the report is on screen at the moment the decision is
     actually made, not something you have to have separately remembered to
     check via "View". (State declared above, before the early return.) */

  const doApproveCashup = date =>
    decideCashup(date, "approve").then(d => {
      if (d.ok) { toast.showToast("Approved", `Cash reconciliation for ${date} approved`, "ok"); refresh() }
      else toast.showToast("Could not process", d.error || "Try again", "err")
      setCashupPreviewDate(null)
    })

  const handleApproveCashup = date => setCashupPreviewDate(date)

  /* Reject no longer fires immediately — the CEO/GM has to type a reason
     first, so the cashier isn't left guessing what to fix. Closes the
     approval preview (if it was open) and opens the reason prompt instead. */
  const handleRejectCashup = date => { setCashupPreviewDate(null); setRejectingCashupDate(date) }

  const confirmRejectCashup = reason => {
    const date = rejectingCashupDate
    return decideCashup(date, "reject", reason).then(d => {
      if (d.ok) { toast.showToast("Rejected", `Cashier can now correct and resubmit ${date}`, "ok"); refresh() }
      else toast.showToast("Could not process", d.error || "Try again", "err")
      setRejectingCashupDate(null)
    })
  }

  const handleReviewShortage = (rowIndex, decision) =>
    reviewShortage({ rowIndex, decision, username: auth.username }).then(d => {
      if (d.ok) { toast.showToast("Updated", "Shortage marked as reviewed", "ok"); refresh() }
      else toast.showToast("Could not process", d.error || "Try again", "err")
    })

  /* Do we have any real morning readings to show? Drives both the card and its
     section heading, so they appear and disappear together rather than leaving
     an orphaned label above empty space. */
  const hasMorningReadings =
    status === "loading" ||
    (data?.tankLevels || []).some(t => (t.vol || 0) > 0) ||
    Object.keys(data?.pumpMetres || {}).length > 0

  const approvalTotal = approvalCount({ pendingCashups, editRequests, shortages, pendingPayroll })
  const hasDay = status === "ready" && data
  const kpiLoading = status === "loading" || status === "idle"
  const totalSpark = data?.weekly?.days?.length > 1
    ? data.weekly.days.map((_, i) => (data.weekly.pms[i] || 0) + (data.weekly.ago[i] || 0))
    : null
  /* Same rule the existing alert uses: a PMS tank at or below 10%. */
  const lowTanks = (data?.tankLevels || []).filter(t => t.product === "PMS" && t.cap > 0 && Math.round((t.vol / t.cap) * 100) <= 10)

  return (
    <div className="mso-ops-page flex min-h-screen">
      <SafeAreaDebug />

      <Sidebar
        isOwner={false}
        isGM={true}
        name={auth.name || auth.username}
        role={roleLabel(auth.role)}
        avatarInitials={initials(auth.name || auth.username)}
        mobileOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onLogout={auth.logout}
        homePath={dashboardPathFor({ role: auth.role, station: auth.station })}
      />

      <div className="flex min-w-0 flex-1 flex-col lg:ml-sidebar">
        <Topbar
          sidebarOpen={sidebarOpen}
          onToggleSidebar={() => setSidebarOpen(o => !o)}
          loading={loading}
          onRefresh={refresh}
          title="GM Dashboard"
        />

        <div className="flex-1 p-3.5 pb-[100px] md:p-7 md:pb-8">
          <div className="mx-auto w-full max-w-[1320px]">
            <ExecutiveHeader
              variant="gm"
              name={auth.name || auth.username}
              roleText={roleLabel(auth.role)}
              updatedAt={updatedAt}
              loading={loading}
              onRefresh={refresh}
              approvals={approvalTotal}
              onBell={() => scrollToId("gm-approvals")}
            />

            {/* Only for people who oversee both sites. */}
            <StationSwitcherCard show={auth.station === "both" || auth.role === "gm" || auth.role === "owner" || auth.role === "ceo"} />


            {notifPermission === "granted" && (
              <div className="mb-3 flex justify-end"><TestNotificationButton /></div>
            )}

            {notifPermission === "default" && (
              <div className="mb-5 flex items-center gap-3 rounded-panel border border-brand-accent/30 bg-brand-accent-light px-4 py-3.5">
                <i className="bi bi-bell-fill text-[18px] text-brand" />
                <div className="flex-1">
                  <div className="text-[12.5px] font-bold text-ink">Get notified for pending approvals</div>
                  <div className="text-[11px] text-ink-3">While this dashboard is open, you'll get an alert the moment something needs your review.</div>
                </div>
                <button type="button" onClick={requestNotifications}
                  className="min-h-[40px] flex-shrink-0 rounded-[10px] px-4 text-[12px] font-bold text-white transition-all hover:brightness-110 active:scale-95"
                  style={{ background: "var(--brand-gradient-btn)" }}>
                  Enable
                </button>
              </div>
            )}

            <NewStationWelcome />
            <StationSetupNotice />

            <SectionNav items={SECTIONS_GM} />

            {/* ── Today first: the day's close-out and the numbers that move it ── */}
            <div id="gm-today" className="mb-8 scroll-mt-[150px] md:scroll-mt-[124px]">
              <div className="mb-4"><DayHero status={status} data={data} /></div>
              <Stagger className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <ExecutiveKpiCard icon="bi-currency-exchange" label="Today's sales" loading={kpiLoading} value={hasDay ? naira(data.grandTotal) : "—"} sub={hasDay ? (data.live ? "Today, so far" : "Latest recorded day") : "Awaiting readings"} delta={hasDay ? data.totalChange : null} spark={hasDay ? totalSpark : null} />
                <ExecutiveKpiCard icon="bi-bank" label="Cash to bank" loading={kpiLoading} value={hasDay ? naira(data.cashToBank) : "—"} sub={hasDay && data.expenses ? `${naira(data.expenses)} expenses` : "After expenses"} tone="good" />
                <ExecutiveKpiCard icon="bi-droplet-half" label="Tanks low" loading={kpiLoading} value={String(lowTanks.length)} sub={lowTanks.length ? lowTanks.map(t => t.id).join(", ") : "All tanks above 10%"} tone={lowTanks.length ? "bad" : "good"} onClick={() => scrollToId("gm-oil")} />
                <ExecutiveKpiCard icon="bi-check2-square" label="Pending actions" value={String(approvalTotal)} sub={approvalTotal ? "Waiting for review" : "All clear"} tone={approvalTotal ? "warn" : "good"} onClick={() => scrollToId("gm-approvals")} />
              </Stagger>
              <div className="mt-4"><CashAtHandCard /></div>
            </div>

            {/* ── Approvals and anything needing action ── */}
            <DashboardSection id="gm-approvals" title="Approvals & pending actions" description="Review cash-ups, edit requests and shortages" className="mb-8">
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="lg:col-span-4">
                  <ApprovalQueue
                    pendingCashups={pendingCashups} editRequests={editRequests} shortages={shortages} pendingPayroll={pendingPayroll} payrollReadOnly
                    onReviewCashup={handleApproveCashup} onOpenDetails={() => scrollToId("gm-alerts")}
                  />
                </div>
                <div id="gm-alerts" className="scroll-mt-[150px] md:scroll-mt-[124px] lg:col-span-8">
                  <AlertsCard
                    tankLevels={data?.tankLevels}
                    editRequests={editRequests}
                    onApproveEdit={handleApprove}
                    onRejectEdit={handleReject}
                    shortages={shortages}
                    onReviewShortage={handleReviewShortage}
                    pendingPayroll={pendingPayroll}
                    payrollReadOnly
                    pendingCashups={pendingCashups}
                    onApproveCashup={handleApproveCashup}
                    onRejectCashup={handleRejectCashup}
                  />
                </div>
              </div>
            </DashboardSection>

            <DashboardSection id="gm-actions" title="Quick actions" className="mb-8">
              <QuickActionsCard role={auth.role} username={auth.username} />
            </DashboardSection>

            {/* ── Oil & stock ── */}
            <DashboardSection id="gm-oil" title="Oil & stock monitoring" description="Tank levels, dips and loss against sales" className="mb-8">
              {hasMorningReadings && (
                <div className="mb-4">
                  <MorningReadingsCard status={status} tankLevels={data?.tankLevels} pumpMetres={data?.pumpMetres} submittedBy={data?.submittedBy} />
                </div>
              )}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="lg:col-span-5"><TankLevelsCard status={status} tankLevels={data?.tankLevels} /></div>
                <div className="lg:col-span-7"><OilLossOverview days={7} compact /></div>
              </div>
              <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="lg:col-span-8"><DipSummaryCard status={status} tanks={data?.tanks?.pms} pmsPrice={data?.pmsPrice} /></div>
                <div className="lg:col-span-4"><AgoCard status={status} ago={data?.tanks?.ago} agoPrice={data?.agoPrice} /></div>
              </div>
              <div className="mt-4"><OilCard /></div>
            </DashboardSection>

            {/* ── Performance ── */}
            <DashboardSection id="gm-performance" title="Performance" description="Sales trend, payments and period totals" className="mb-8">
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="lg:col-span-8"><PerformanceChart status={status} weekly={data?.weekly} /></div>
                <div className="lg:col-span-4"><PaymentBreakdown status={status} payments={data?.yesterdayPayments} date={data?.yesterdayDate} /></div>
              </div>
              <div className="mt-4"><PeriodTotalsCard /></div>
            </DashboardSection>

            <DashboardSection id="gm-activity" title="Recent transactions" className="mb-2">
              <TransactionsCard status={status} transactions={data?.recentTransactions} />
            </DashboardSection>
          </div>
        </div>
      </div>

      <BottomNav homePath={dashboardPathFor({ role: auth.role, station: auth.station })} />
      {cashupPreviewDate && (
        <CashupApprovalPreview
          date={cashupPreviewDate}
          onApprove={() => doApproveCashup(cashupPreviewDate)}
          onReject={() => handleRejectCashup(cashupPreviewDate)}
          onClose={() => setCashupPreviewDate(null)}
        />
      )}
      {rejectingCashupDate && (
        <CashupRejectModal
          date={rejectingCashupDate}
          onConfirm={confirmRejectCashup}
          onClose={() => setRejectingCashupDate(null)}
        />
      )}
    </div>
  )
}

export default function GMDashboardPage() {
  return (
    <ToastProvider>
      <GMInner />
    </ToastProvider>
  )
}
