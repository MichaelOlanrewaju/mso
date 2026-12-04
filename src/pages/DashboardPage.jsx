import React, { useState } from "react"
import CashupApprovalPreview from "../components/dashboard/CashupApprovalPreview"
import CashAtHandCard from "../components/dashboard/CashAtHandCard"
import PhotoUploadToggleCard from "../components/dashboard/PhotoUploadToggleCard"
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
import { NotificationPrompt, TestNotificationButton } from "../components/pwa/PWABanners"
import { useAuth } from "../hooks/useAuth"
import { usePWA, useLiveNotifications } from "../hooks/usePWA"
import { useEditRequests, useCashupApprovals, useReviewedCashups } from "../hooks/useApprovals"
import ReviewedCashupsCard from "../components/dashboard/ReviewedCashupsCard"
import { useDashboardData } from "../hooks/useDashboardData"
import { useShortages } from "../hooks/useShortages"
import { usePendingPayroll } from "../hooks/usePayroll"
import { usePageTitle } from "../hooks/usePageTitle"
import { initials, roleLabel } from "../utils/format"
/* The station comes from the signed-in user's session, not a build-time env
   var — one deployment serves both MSO and M&M. */
import { activeStation } from "../utils/station"

const SCRIPT_URL = import.meta.env.VITE_SCRIPT_URL

// One orchestrated, capped stagger for the page-load sequence —
// each section ships 60ms later than the last, never feels sluggish.
function delay(step) {
  return { animationDelay: `${Math.min(step * 60, 360)}ms` }
}

function DashboardInner() {
  const auth = useAuth({ requireAuth: true })
  const { status, data, loading, refresh } = useDashboardData(auth.username)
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

  usePageTitle(`Dashboard — ${getStation(activeStation()).name}`)

  if (auth.loading || !auth.user) {
    return <div className="min-h-screen bg-pagebg" />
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
      if (d.ok) { toast.showToast("Approved", "Supervisor can now edit that record", "ok"); refresh() }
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

  const handleRejectCashup = date =>
    decideCashup(date, "reject").then(d => {
      if (d.ok) { toast.showToast("Rejected", `Cashier can now correct and resubmit ${date}`, "ok"); refresh() }
      else toast.showToast("Could not process", d.error || "Try again", "err")
      setCashupPreviewDate(null)
    })

  const handleApprovePayroll = month =>
    pendingPayroll.length && pendingPayrollApprove({ month, decision: "approve", username: auth.username }).then(d => {
      if (d.ok) toast.showToast("Approved", `${month} payroll approved`, "ok")
      else toast.showToast("Could not approve", d.error || "Try again", "err")
    })

  const handleRejectPayroll = month =>
    pendingPayroll.length && pendingPayrollApprove({ month, decision: "reject", username: auth.username }).then(d => {
      if (d.ok) toast.showToast("Rejected", `${month} payroll rejected — GM can revise`, "ok")
      else toast.showToast("Could not reject", d.error || "Try again", "err")
    })

  /* Do we have any real morning readings to show? Drives both the card and its
     section heading, so they appear and disappear together rather than leaving
     an orphaned label above empty space. */
  const hasMorningReadings =
    status === "loading" ||
    (data?.tankLevels || []).some(t => (t.vol || 0) > 0) ||
    Object.keys(data?.pumpMetres || {}).length > 0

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
          <div className="mso-page-content">
            <OpsContextStrip area="Command Center" />
            <div className="enter" style={delay(0)}>
            </div>

            {/* Only for people who actually oversee both sites. A single-station
                user has nothing to switch to, so they never see it. */}
            <div className="enter" style={delay(0)}>
              <StationSwitcherCard show={auth.station === "both" || auth.isOwner || auth.role === "ceo" || auth.role === "gm"} />
            </div>

            {notifPermission === "granted" && (
              <div className="enter mb-3 flex justify-end" style={delay(0)}>
                <TestNotificationButton />
              </div>
            )}

            {/* ── The answer first ──────────────────────────────────────
                An owner opens this at 7am with one question: how did we do,
                and is anything wrong? Previously they had to scroll past
                three status pills, a totals card and a section label before
                reaching a number. Now the takings lead, the day's close-out
                sits beside them as context, and anything needing a decision
                is the very next thing on the page — not the fourth. */}
            <div className="enter mb-5" style={delay(1)}>
              <DayHero status={status} data={data} />
            </div>

            {/* Cash At Hand sits right under the PMS-on-hand hero — both are
                "what's actually sitting at the station right now" figures,
                fuel and cash, so they read naturally as a pair. */}
            <div className="enter mb-5" style={delay(1)}>
              <CashAtHandCard />
            </div>

            {/* ── Needs attention ───────────────────────────────────────
                No SectionLabel here — AlertsCard already has its own
                header that does this better: state-aware (switches to a
                green "All clear" with a check icon when nothing's
                pending), not a static label repeating the same words
                right above it. Confirmed directly: the two were stacking
                as "Needs your attention / Needs your attention / 3 items
                waiting on you" — the exact same phrase twice in a row. */}
            <div className="enter mb-6" style={delay(2)}>
              <div className="grid grid-cols-1 gap-4">
                <PayrollApprovalCard
                  pendingPayroll={pendingPayroll}
                  onApprove={handleApprovePayroll}
                  onReject={handleRejectPayroll}
                />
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
            </div>

            {/* Quick Actions — deliberately its own full-width section, not
                squeezed into a narrow side column. Confirmed directly: it
                was confined to a 4/12 slice next to Alerts, capped at 3
                columns even on desktop despite having far more space
                available if given the room. */}
            <div className="enter mb-6" style={delay(2)}>
              <QuickActionsCard role={auth.role} username={auth.username} />
            </div>

            {/* ── Today's Operations ────────────────────────────────────
                Previously five separate stops — Morning Readings its own
                section, then Dip Summary/AGO/Payments in one row, then Tank
                Levels paired with the sales chart in a different section
                entirely. All of it answers the same question — what
                happened today, tank by tank and payment by payment — so it
                reads as one section now instead of three. Dip Summary and
                Tank Levels sit side by side deliberately: one is today's
                transaction (opening/closing/diff), the other is right-now
                stock as a capacity gauge — different lenses on the same
                tanks, meant to be read together. */}
            <div className="enter mb-6" style={delay(2)}>
              <SectionLabel>Today's operations</SectionLabel>
              {/* Only this one card is conditional — DayHero already covers
                  the "waiting on the opening dip" state, so repeating it
                  here would just say the same sentence twice. The rest of
                  the section (dip summary, tank levels, AGO, payments)
                  still renders regardless, same as it always did — each
                  shows its own empty/loading state rather than the whole
                  section vanishing until morning readings exist. */}
              {hasMorningReadings && (
                <div className="mb-4">
                  <MorningReadingsCard
                    status={status}
                    tankLevels={data?.tankLevels}
                    pumpMetres={data?.pumpMetres}
                    submittedBy={data?.submittedBy}
                  />
                </div>
              )}
              <div className="mb-4">
                <DipSummaryCard status={status} tanks={data?.tanks?.pms} pmsPrice={data?.pmsPrice} />
              </div>
              <div className="mb-4">
                <TankLevelsCard status={status} tankLevels={data?.tankLevels} />
              </div>
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="lg:col-span-4">
                  <AgoCard status={status} ago={data?.tanks?.ago} agoPrice={data?.agoPrice} />
                </div>
                <div className="lg:col-span-8">
                  <PaymentBreakdown status={status} payments={data?.yesterdayPayments} date={data?.yesterdayDate} />
                </div>
              </div>
            </div>

            {/* ── Trends ─────────────────────────────────────────────────
                Period totals and the sales chart both answer "how are we
                doing over time," rather than a single day — grouped
                together now instead of Period Totals standing alone above
                Needs Attention and the trend chart sitting two sections
                further down next to Tank Levels. Stacked full-width
                rather than side by side — the trend chart plots 7 days ×
                2 products, 14 bars needing real horizontal room, and a
                7/12-column slot left them too compressed to read
                comfortably, same issue as the dip summary table earlier. */}
            <div className="enter mb-6" style={delay(3)}>
              <SectionLabel>Trends</SectionLabel>
              <div className="mb-4">
                <PeriodTotalsCard />
              </div>
              <SalesTrendCard
                status={status}
                weekly={data?.weekly}
                pmsRevenue={data?.pmsRevenue}
                agoRevenue={data?.agoRevenue}
              />
            </div>

            {/* ── Activity & Costs ──────────────────────────────────────
                Oil previously got a full top-level section to itself, for
                one card — every other section this size had two or three.
                It's genuinely a cost/activity line like Expenses, so it
                folds in here instead of standing alone. */}
            <div className="enter mb-6" style={delay(4)}>
              <SectionLabel>Activity &amp; costs</SectionLabel>
              <div className="mb-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="lg:col-span-8">
                  <TransactionsCard status={status} transactions={data?.recentTransactions} />
                </div>
                <div className="lg:col-span-4">
                  <ExpensesCard status={status} expensesTotal={data?.expenses} />
                </div>
              </div>
              <OilCard />
            </div>

            {/* ── Settings ───────────────────────────────────────────────
                Previously two bare cards floating between Cash At Hand and
                Morning Readings, with no label and no explanation —
                interrupting the day's data with configuration toggles.
                Given a proper, clearly-labeled home at the end instead. */}
            <div className="enter" style={delay(5)}>
              <SectionLabel>Settings</SectionLabel>
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <PhotoUploadToggleCard role={auth.role} username={auth.username} />
                <DischargeEditToggleCard role={auth.role} username={auth.username} />
              </div>
            </div>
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
