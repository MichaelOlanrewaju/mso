import React, { useState } from "react"
import BootStall from "../ui/BootStall"
import SafeAreaDebug from "../ui/SafeAreaDebug"
import Sidebar from "../layout/Sidebar"
import BottomNav from "../layout/BottomNav"
import { ToastProvider, useToast } from "../layout/ToastProvider"
import { TestNotificationButton } from "../pwa/PWABanners"
import NewStationWelcome from "../executive/NewStationWelcome"
import StationSetupNotice from "../executive/StationSetupNotice"
import CashupApprovalPreview from "../dashboard/CashupApprovalPreview"
import CashupRejectModal from "../dashboard/CashupRejectModal"
import DischargeEditToggleCard from "../dashboard/DischargeEditToggleCard"
import ReviewedCashupsCard from "../dashboard/ReviewedCashupsCard"
import StaffAwardsResultsCard from "../dashboard/StaffAwardsResultsCard"
import TransactionsCard from "../dashboard/TransactionsCard"
import { getStation } from "../../config/stations"
import { useAuth, dashboardPathFor } from "../../hooks/useAuth"
import { usePWA, useLiveNotifications } from "../../hooks/usePWA"
import { useCashupApprovals, useEditRequests, useReviewedCashups } from "../../hooks/useApprovals"
import { useDashboardData } from "../../hooks/useDashboardData"
import { usePageTitle } from "../../hooks/usePageTitle"
import { usePendingPayroll } from "../../hooks/usePayroll"
import { useSharedPhones } from "../../hooks/useSharedPhones"
import { useShortages } from "../../hooks/useShortages"
import { activeStation } from "../../utils/station"
import { initials, roleLabel } from "../../utils/format"
import DaySheet from "./DaySheet"
import FuelLoss from "./FuelLoss"
import HomeHeader from "./HomeHeader"
import { CashAtHand, Lubricants, Payments } from "./Money"
import Pages from "./Pages"
import SalesWeek from "./SalesWeek"
import { mainButton } from "./Sheet"
import Statement from "./Statement"
import Tanks from "./Tanks"
import Waiting from "./Waiting"

/* Home for the CEO and the GM. One page for both, so a fix reaches both; what
   differs is decided by role: only the CEO approves payroll, reopens reviewed
   cash-ups, sees the staff poll and changes settings. */
function Home() {
  const auth = useAuth({ requireAuth: true })
  const gm = auth.isGM
  const { notifPermission, requestNotifications } = usePWA()
  useLiveNotifications({ enabled: notifPermission === "granted", username: auth.username })
  const { status, data, loading, refresh, updatedAt } = useDashboardData(auth.username)
  const { shortages, reviewShortage } = useShortages({ all: false })
  const { pending: payrolls } = usePendingPayroll(auth.username)
  const { pending: cashups, decide } = useCashupApprovals(auth.username)
  const { reviewed, disapprove, approveAgain } = useReviewedCashups(auth.username, auth.isOwner)
  const { requests: edits, review } = useEditRequests(auth.username)
  const { phones, markSeen } = useSharedPhones()
  const [menu, setMenu] = useState(false)
  const [previewing, setPreviewing] = useState(null)
  const [rejecting, setRejecting] = useState(null)
  const toast = useToast()
  usePageTitle(`Home — ${getStation(activeStation()).name}`)

  if (auth.loading || !auth.user) return <BootStall />

  /* Reload after every decision, so the item leaves the list at once. */
  const act = (promise, title, text) => promise
    .then(d => {
      if (d.ok) { toast.showToast(title, d.note || text, "ok"); refresh() }
      else toast.showToast("That didn’t go through", d.error || "Try again", "err")
    })
    .catch(() => toast.showToast("That didn’t go through", "Check your internet connection and try again", "err"))

  const onEdit = (row, decision) => act(review(row, decision), decision === "approve" ? "Approved" : "Rejected", decision === "approve" ? "They can change that record now" : "The record stays as it is")
  const onShortage = (rowIndex, decision) => act(reviewShortage({ rowIndex, decision, username: auth.username }), "Reviewed", "Shortage marked as reviewed")
  const approveCashup = date => act(decide(date, "approve"), "Approved", `Cash-up for ${date} approved`).then(() => setPreviewing(null))
  const rejectCashup = reason => { const date = rejecting; return act(decide(date, "reject", reason), "Rejected", `The cashier can correct ${date} and send it again`).then(() => setRejecting(null)) }
  const startReject = date => { setPreviewing(null); setRejecting(date) }
  const waiting = cashups.length + edits.length + shortages.length + phones.length + (gm ? 0 : payrolls.length)
  const homePath = dashboardPathFor({ role: auth.role, station: activeStation() })

  return (
    <div className="mso-ops-page mso-home flex min-h-screen">
      <SafeAreaDebug />
      <Sidebar isOwner={!gm && auth.isOwner} isGM={gm} name={auth.name || auth.username} role={roleLabel(auth.role)} avatarInitials={initials(auth.name || auth.username)}
        mobileOpen={menu} onClose={() => setMenu(false)} onLogout={auth.logout} homePath={gm ? homePath : undefined} />

      <div className="flex min-w-0 flex-1 flex-col lg:ml-sidebar">
        <HomeHeader name={auth.name || auth.username} role={auth.role} menuOpen={menu} onMenu={() => setMenu(o => !o)} loading={loading} updatedAt={updatedAt} onRefresh={refresh}
          waiting={waiting} onBell={() => document.getElementById("waiting")?.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })} />

        <main className="mx-auto -mt-[88px] w-full max-w-[1240px] space-y-3 px-3 pb-[calc(96px+var(--sab,0px))] sm:px-6 lg:space-y-5 lg:pb-12">
          <NewStationWelcome />
          <StationSetupNotice />
          <div className="grid items-start gap-3 lg:grid-cols-[1.25fr_1fr] lg:gap-5">
            <div className="min-w-0 space-y-3 lg:space-y-5">
              <DaySheet status={status} data={data} />
              <div className="hidden lg:block"><CashAtHand /></div>
            </div>
            <Waiting gm={gm} cashups={cashups} edits={edits} shortages={shortages} payrolls={payrolls} phones={phones}
              onReviewCashup={setPreviewing} onRejectCashup={startReject} onEdit={onEdit} onShortage={onShortage} onSeen={markSeen} />
          </div>
          <div className="lg:hidden"><CashAtHand /></div>
          {notifPermission === "default" && (
            <div className="flex items-center gap-3 rounded-[6px] bg-white px-4 py-3 sm:px-6">
              <p className="m-0 min-w-0 flex-1 text-[13px] leading-snug text-ink-2">Get an alert on this device when something needs you.</p>
              <button type="button" onClick={requestNotifications} className={mainButton}>Turn on alerts</button>
            </div>
          )}
          <Tanks status={status} data={data} />
          <Pages role={auth.role} username={auth.username} />
          <div className="grid items-start gap-3 lg:grid-cols-[1.25fr_1fr] lg:gap-5">
            <div className="min-w-0 space-y-3 lg:space-y-5"><Statement /><Lubricants /></div>
            <div className="min-w-0 space-y-3 lg:space-y-5">
              <SalesWeek status={status} weekly={data?.weekly} todayIn={!!data && !data.noData && !data.live} />
              <Payments status={status} payments={data?.yesterdayPayments} date={data?.yesterdayDate} />
            </div>
          </div>
          <FuelLoss />
          {data?.recentTransactions?.length > 0 && <TransactionsCard status={status} transactions={data.recentTransactions} />}
          {!gm && (
            <ReviewedCashupsCard reviewed={reviewed}
              onDisapprove={(date, reason) => act(disapprove(date, reason), "Sent back", `The cashier can correct ${date}`)}
              onApproveAgain={date => act(approveAgain(date), "Approved", `Cash-up for ${date} approved`)} />
          )}
          {!gm && <StaffAwardsResultsCard username={auth.username} />}
          <DischargeEditToggleCard role={auth.role} username={auth.username} />
          {notifPermission === "granted" && <div className="flex justify-center"><TestNotificationButton /></div>}
        </main>
      </div>

      <BottomNav homePath={homePath} />
      {previewing && <CashupApprovalPreview date={previewing} onApprove={() => approveCashup(previewing)} onReject={() => startReject(previewing)} onClose={() => setPreviewing(null)} />}
      {rejecting && <CashupRejectModal date={rejecting} onConfirm={rejectCashup} onClose={() => setRejecting(null)} />}
    </div>
  )
}

export default function ExecutiveHome() {
  return <ToastProvider><Home /></ToastProvider>
}
