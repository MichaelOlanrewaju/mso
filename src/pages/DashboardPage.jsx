import React, { useState } from "react"
import BootStall from "../components/ui/BootStall"
import CashupApprovalPreview from "../components/dashboard/CashupApprovalPreview"
import CashupRejectModal from "../components/dashboard/CashupRejectModal"
import CashAtHandCard from "../components/dashboard/CashAtHandCard"
import DischargeEditToggleCard from "../components/dashboard/DischargeEditToggleCard"
import { getStation } from "../config/stations"
import Sidebar from "../components/layout/Sidebar"
import Topbar from "../components/layout/Topbar"
import BottomNav from "../components/layout/BottomNav"
import { ToastProvider, useToast } from "../components/layout/ToastProvider"
import SafeAreaDebug from "../components/ui/SafeAreaDebug"
import OpsContextStrip from "../components/ui/system/OpsContextStrip"
import DayHero from "../components/dashboard/DayHero"
import MorningReadingsCard from "../components/dashboard/MorningReadingsCard"
import OilCard from "../components/dashboard/OilCard"
import SectionLabel from "../components/dashboard/SectionLabel"
import PeriodTotalsCard from "../components/dashboard/PeriodTotalsCard"
import DipSummaryCard from "../components/dashboard/DipSummaryCard"
import AgoCard from "../components/dashboard/AgoCard"
import PaymentBreakdown from "../components/dashboard/PaymentBreakdown"
import TankLevelsCard from "../components/dashboard/TankLevelsCard"
import SalesTrendCard from "../components/dashboard/SalesTrendCard"
import TransactionsCard from "../components/dashboard/TransactionsCard"
import ExpensesCard from "../components/dashboard/ExpensesCard"
import AlertsCard from "../components/dashboard/AlertsCard"
import StationSwitcherCard from "../components/dashboard/StationSwitcherCard"
import QuickActionsCard from "../components/dashboard/QuickActionsCard"
import PayrollApprovalCard from "../components/dashboard/PayrollApprovalCard"
import StaffAwardsResultsCard from "../components/dashboard/StaffAwardsResultsCard"
import { NotificationPrompt, TestNotificationButton } from "../components/pwa/PWABanners"
import { useAuth } from "../hooks/useAuth"
import { usePWA, useLiveNotifications } from "../hooks/usePWA"
import { useEditRequests, useCashupApprovals, useReviewedCashups } from "../hooks/useApprovals"
import ReviewedCashupsCard from "../components/dashboard/ReviewedCashupsCard"
import { useDashboardData } from "../hooks/useDashboardData"
import { useShortages } from "../hooks/useShortages"
import { usePendingPayroll } from "../hooks/usePayroll"
import { monthLabel } from "../utils/payMonth"
import { usePageTitle } from "../hooks/usePageTitle"
import { initials, roleLabel, naira, litres } from "../utils/format"
import ExecutiveHeader from "../components/executive/ExecutiveHeader"
import PerformanceChart from "../components/executive/PerformanceChart"
import ApprovalQueue, { approvalCount } from "../components/executive/ApprovalQueue"
import OilLossOverview from "../components/executive/OilLossOverview"
import NewStationWelcome from "../components/executive/NewStationWelcome"
import StationSetupNotice from "../components/executive/StationSetupNotice"
import SectionNav from "../components/executive/SectionNav"
import { DashboardSection } from "../components/executive/ui"
/* The station comes from the signed-in user's session, not a build-time env
   var — one deployment serves both MSO and M&M. */
import { activeStation } from "../utils/station"

const SCRIPT_URL = import.meta.env.VITE_SCRIPT_URL

// One orchestrated, capped stagger for the page-load sequence —
// each section ships 60ms later than the last, never feels sluggish.
function delay(step) {
  return { animationDelay: `${Math.min(step * 60, 360)}ms` }
}

const SECTIONS_CEO = [
  { id: "operations", label: "Operations" },
  { id: "staff-awards", label: "Staff Poll" },
  { id: "approvals", label: "Approvals" },
  { id: "actions", label: "Quick actions" },
  { id: "performance", label: "Performance" },
  { id: "oil", label: "Oil loss" },
  { id: "finance", label: "Finance" },
]

function scrollToId(id) {
  const el = document.getElementById(id)
  if (!el) return
  const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" })
}

function DashboardInner() {
  const auth = useAuth({ requireAuth: true })
  const { status, data, loading, refresh, updatedAt } = useDashboardData(auth.username)
  const { shortages, reviewShortage } = useShortages({ all: false })
  const { pending: pendingPayroll, approve: pendingPayrollApprove } = usePendingPayroll(auth.username)
  const { pending: pendingCashups, decide: decideCashup } = useCashupApprovals(auth.username)
  const { reviewed: reviewedCashups, disapprove: disapproveCashup, approveAgain: approveCashupAgain } = useReviewedCashups(auth.username, auth.role === "ceo" || auth.isOwner || auth.role === "owner")
  const { requests: editRequests, review: reviewEdit } = useEditRequests(auth.username)
  const { notifPermission } = usePWA()
  useLiveNotifications({ enabled: notifPermission === "granted", username: auth.username })
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [showNotifPrompt, setShowNotifPrompt] = useState(
    typeof Notification !== 'undefined' && Notification.permission === 'default'
  )
  const toast = useToast()
  /* Must be declared here, unconditionally, alongside every other hook —
     not after the early return below. A hook called only on SOME renders
     (skipped whenever auth is still loading, called once it resolves) breaks
     React's hook-count matching between renders and crashes with "Rendered
     more hooks than during the previous render." This used to sit right
     before its own comment further down, past the early return — that's
     exactly the bug. */
  const [cashupPreviewDate, setCashupPreviewDate] = useState(null)
  const [rejectingCashupDate, setRejectingCashupDate] = useState(null)

  usePageTitle(`Dashboard — ${getStation(activeStation()).name}`)

  if (auth.loading || !auth.user) {
    return <BootStall />
  }

  /* Each action refreshes the dashboard on success, so the acted-on item leaves
     the "Needs your attention" panel immediately instead of lingering until a
     manual page refresh. (Payroll approve/reject self-refreshes via its own
     hook, so it isn't repeated here.) */
  const handleReviewShortage = (rowIndex, decision) =>
    reviewShortage({ rowIndex, decision, username: auth.username }).then(d => {
      if (d.ok) { toast.showToast("Updated", "Shortage marked as reviewed", "ok"); refresh() }
      else toast.showToast("Could not process", d.error || "Try again", "err")
    })

  const handleApproveEdit = rowIndex =>
    reviewEdit(rowIndex, "approve").then(d => {
      if (d.ok) { toast.showToast("Approved", d.note || "Supervisor can now edit that record", "ok"); refresh() }
      else toast.showToast("Could not process", d.error || "Try again", "err")
    })

  const handleRejectEdit = rowIndex =>
    reviewEdit(rowIndex, "reject").then(d => {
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

  const handleApprovePayroll = month =>
    pendingPayroll.length && pendingPayrollApprove({ month, decision: "approve", username: auth.username }).then(d => {
      if (d.ok) toast.showToast("Approved", `${monthLabel(month)} payroll approved`, "ok")
      else toast.showToast("Could not approve", d.error || "Try again", "err")
    })

  const handleRejectPayroll = month =>
    pendingPayroll.length && pendingPayrollApprove({ month, decision: "reject", username: auth.username }).then(d => {
      if (d.ok) toast.showToast("Rejected", `${monthLabel(month)} payroll rejected — GM can revise`, "ok")
      else toast.showToast("Could not reject", d.error || "Try again", "err")
    })

  /* Do we have any real morning readings to show? Drives both the card and its
     section heading, so they appear and disappear together rather than leaving
     an orphaned label above empty space. */
  const hasMorningReadings =
    status === "loading" ||
    (data?.tankLevels || []).some(t => (t.vol || 0) > 0) ||
    Object.keys(data?.pumpMetres || {}).length > 0

  const approvalTotal = approvalCount({ pendingCashups, editRequests, shortages, pendingPayroll })

  return (
    <div className="mso-ops-page flex min-h-screen">
      <SafeAreaDebug />

      <Sidebar
        isOwner={auth.isOwner}
        isGM={auth.isGM}
        name={auth.name || auth.username}
        role={roleLabel(auth.role)}
        avatarInitials={initials(auth.name || auth.username)}
        mobileOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onLogout={auth.logout}
      />

      <div className="flex min-w-0 flex-1 flex-col lg:ml-sidebar">
        <Topbar
          sidebarOpen={sidebarOpen}
          onToggleSidebar={() => setSidebarOpen(o => !o)}
          loading={loading}
          onRefresh={refresh}
        />

        <main className="mso-mobile-page-space flex-1 p-3.5 pb-[calc(82px+var(--sab))] md:p-7 md:pb-8">
          <div className="mso-page-content mx-auto w-full max-w-[1320px]">
            <ExecutiveHeader
              variant="ceo"
              name={auth.name || auth.username}
              roleText={roleLabel(auth.role)}
              updatedAt={updatedAt}
              loading={loading}
              onRefresh={refresh}
              approvals={approvalTotal}
              onBell={() => scrollToId("approvals")}
            />

            {/* Only for people who oversee both sites. */}
            <StationSwitcherCard show={auth.station === "both" || auth.isOwner || auth.role === "ceo" || auth.role === "gm"} />


            {notifPermission === "granted" && (
              <div className="mb-3 flex justify-end"><TestNotificationButton /></div>
            )}

            <NewStationWelcome />
            <StationSetupNotice />

            <SectionNav items={SECTIONS_CEO} />

            <DashboardSection id="operations" title="Today's operations" className="mb-8">
              <div className="mb-4"><DayHero status={status} data={data} /></div>
              <div className="mb-4"><CashAtHandCard /></div>
              {hasMorningReadings && (
                <div className="mb-4">
                  <MorningReadingsCard status={status} tankLevels={data?.tankLevels} pumpMetres={data?.pumpMetres} submittedBy={data?.submittedBy} />
                </div>
              )}
              <div className="mb-4"><DipSummaryCard status={status} tanks={data?.tanks?.pms} pmsPrice={data?.pmsPrice} /></div>
              <AgoCard status={status} ago={data?.tanks?.ago} agoPrice={data?.agoPrice} />
            </DashboardSection>

            <DashboardSection id="staff-awards" title="Staff Poll" description="Supervisors & cashiers answer; only you see the results" className="mb-8">
              <StaffAwardsResultsCard username={auth.username} />
            </DashboardSection>

            <DashboardSection id="approvals" title="Approvals & alerts" description="Review, approve or send back" className="mb-8">
              <div className="grid grid-cols-1 gap-4">
                <PayrollApprovalCard pendingPayroll={pendingPayroll} onApprove={handleApprovePayroll} onReject={handleRejectPayroll} />
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                  <div className="lg:col-span-4">
                    <ApprovalQueue
                      pendingCashups={pendingCashups} editRequests={editRequests} shortages={shortages} pendingPayroll={pendingPayroll}
                      onReviewCashup={handleApproveCashup} onOpenDetails={() => scrollToId("approvals-alerts")}
                    />
                  </div>
                  <div id="approvals-alerts" className="scroll-mt-[150px] md:scroll-mt-[124px] lg:col-span-8">
                    <AlertsCard
                      tankLevels={data?.tankLevels}
                      editRequests={editRequests}
                      onApproveEdit={handleApproveEdit}
                      onRejectEdit={handleRejectEdit}
                      shortages={shortages}
                      onReviewShortage={handleReviewShortage}
                      pendingPayroll={pendingPayroll}
                      pendingCashups={pendingCashups}
                      onApproveCashup={handleApproveCashup}
                      onRejectCashup={handleRejectCashup}
                    />
                  </div>
                </div>
                <ReviewedCashupsCard
                  reviewed={reviewedCashups}
                  onDisapprove={(date, reason) =>
                    disapproveCashup(date, reason).then(d => {
                      if (d.ok) { toast.showToast("Disapproved", `${date} sent back to the cashier to correct`, "ok"); refresh() }
                      else toast.showToast("Could not disapprove", d.error || "Try again", "err")
                    })
                  }
                  onApproveAgain={date =>
                    approveCashupAgain(date).then(d => {
                      if (d.ok) { toast.showToast("Approved", `Cash reconciliation for ${date} approved`, "ok"); refresh() }
                      else toast.showToast("Could not approve", d.error || "Try again", "err")
                    })
                  }
                />
              </div>
            </DashboardSection>

            <DashboardSection id="actions" title="Quick actions" className="mb-8">
              <QuickActionsCard role={auth.role} username={auth.username} />
            </DashboardSection>

            <DashboardSection id="performance" title="Business performance" description="How sales are trending" className="mb-8">
              <PerformanceChart status={status} weekly={data?.weekly} />
              <div className="mt-4"><PeriodTotalsCard /></div>
            </DashboardSection>

            <DashboardSection id="oil" title="Oil loss intelligence" description="Where stock is going missing, tank by tank" className="mb-8">
              <OilLossOverview days={7} />
              <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="lg:col-span-7"><TankLevelsCard status={status} tankLevels={data?.tankLevels} /></div>
                <div className="lg:col-span-5"><OilCard /></div>
              </div>
            </DashboardSection>

            <DashboardSection id="finance" title="Financial overview" description="Cash, payments and spending" className="mb-8">
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="lg:col-span-7"><PaymentBreakdown status={status} payments={data?.yesterdayPayments} date={data?.yesterdayDate} /></div>
                <div className="lg:col-span-5"><ExpensesCard status={status} expensesTotal={data?.expenses} /></div>
              </div>
              <div className="mt-4"><TransactionsCard status={status} transactions={data?.recentTransactions} /></div>
            </DashboardSection>

            <DashboardSection title="Settings">
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <DischargeEditToggleCard role={auth.role} username={auth.username} />
              </div>
            </DashboardSection>
          </div>
        </main>
      </div>

      <BottomNav />
      {showNotifPrompt && <NotificationPrompt onDismiss={() => setShowNotifPrompt(false)} />}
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

export default function DashboardPage() {
  return (
    <ToastProvider>
      <DashboardInner />
    </ToastProvider>
  )
}
