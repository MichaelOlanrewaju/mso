import React, { Suspense, lazy, useEffect } from "react"
import UpdateBanner from "./components/layout/UpdateBanner"
import { Routes, Route, useLocation, useNavigate } from "react-router-dom"
import { PageTransition, motion } from "./components/motion"
import { OfflineBanner } from "./components/pwa/PWABanners"
import StationGuard from "./components/layout/StationGuard"
import { useAuth } from "./hooks/useAuth"
import AppLockSetup from "./components/auth/AppLockSetup"
import AppLock from "./components/auth/AppLock"
import { useStation } from "./hooks/useStation"
import { usePriceWatch } from "./hooks/usePriceWatch"
import { usePushNotifications } from "./hooks/usePushNotifications"
import PriceChangeAlert from "./components/layout/PriceChangeAlert"

import AppErrorBoundary from "./components/layout/AppErrorBoundary"
const LandingPage            = lazy(() => import("./pages/LandingPage"))
const LoginPage              = lazy(() => import("./pages/LoginPage"))
const SelectStationPage      = lazy(() => import("./pages/SelectStationPage"))
const DashboardPage          = lazy(() => import("./pages/DashboardPage"))
const GMDashboardPage        = lazy(() => import("./pages/GMDashboardPage"))
const BankDepositPage        = lazy(() => import("./pages/BankDepositPage"))
const SupervisorDashboardPage= lazy(() => import("./pages/SupervisorDashboardPage"))
const CashierDashboardPage   = lazy(() => import("./pages/CashierDashboardPage"))
const RecordsPage            = lazy(() => import("./pages/RecordsPage"))
const CashupPage             = lazy(() => import("./pages/CashupPage"))
const ExpensesPage           = lazy(() => import("./pages/ExpensesPage"))
const SummaryPage            = lazy(() => import("./pages/SummaryPage"))
const DipPage                = lazy(() => import("./pages/DipPage"))
const SalesPage              = lazy(() => import("./pages/SalesPage"))
const PumpEodPage            = lazy(() => import("./pages/PumpEodPage"))
const PricePage              = lazy(() => import("./pages/PricePage"))
const LubricantPage = lazy(() => import("./pages/LubricantPage"))
const ShortagePage           = lazy(() => import("./pages/ShortagePage"))
const ActivityLogPage        = lazy(() => import("./pages/ActivityLogPage"))
const PayrollPage            = lazy(() => import("./pages/PayrollPage"))
const AddStaffPage           = lazy(() => import("./pages/AddStaffPage"))
const AttendantsPage         = lazy(() => import("./pages/AttendantsPage"))
const AttendantProfilePage   = lazy(() => import("./pages/AttendantProfilePage"))
const ClearShortagePage      = lazy(() => import("./pages/ClearShortagePage"))
const AttendantPerformancePage = lazy(() => import("./pages/AttendantPerformancePage"))
const PhotoDownloadPage      = lazy(() => import("./pages/PhotoDownloadPage"))
const ExcessPage             = lazy(() => import("./pages/ExcessPage"))
const AttendancePage         = lazy(() => import("./pages/AttendancePage"))
const ChatPage               = lazy(() => import("./pages/ChatPage"))
const ProfilePage            = lazy(() => import("./pages/ProfilePage"))
const StationAssignmentPage  = lazy(() => import("./pages/StationAssignmentPage"))
const PriceCorrectionPage    = lazy(() => import("./pages/PriceCorrectionPage"))
const ForgotPasswordPage     = lazy(() => import("./pages/ForgotPasswordPage"))
const ResetPasswordPage      = lazy(() => import("./pages/ResetPasswordPage"))
const DischargePage          = lazy(() => import("./pages/DischargePage"))
const DischargeReportPage    = lazy(() => import("./pages/DischargeReportPage"))
const AdminDashboardPage     = lazy(() => import("./pages/AdminDashboardPage"))
const AdminRoleDashboardPage = lazy(() => import("./pages/AdminRoleDashboardPage"))
const StaffBankDetailsPage   = lazy(() => import("./pages/StaffBankDetailsPage"))
const ShiftsPage             = lazy(() => import("./pages/ShiftsPage"))
const DebtorsPage            = lazy(() => import("./pages/DebtorsPage"))
const OrdersPage             = lazy(() => import("./pages/OrdersPage"))
const AuditPage              = lazy(() => import("./pages/AuditPage"))
const VariancePage           = lazy(() => import("./pages/VariancePage"))
const PnLPage                = lazy(() => import("./pages/PnLPage"))
const DailyProfitPage        = lazy(() => import("./pages/DailyProfitPage"))
const LitresMarginPage       = lazy(() => import("./pages/LitresMarginPage"))
const StockPLPage            = lazy(() => import("./pages/StockPLPage"))
const StockBatchesPage       = lazy(() => import("./pages/StockBatchesPage"))
const NotesPage              = lazy(() => import("./pages/NotesPage"))
const NotFoundPage           = lazy(() => import("./pages/NotFoundPage"))

function RouteLoading() {
  return (
    <motion.div className="flex min-h-screen items-center justify-center bg-pagebg"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2, delay: 0.12 }}>
      <span className="h-6 w-6 animate-spin-fast rounded-full border-2" style={{ borderColor: "color-mix(in srgb, var(--brand-accent) 20%, transparent)", borderTopColor: "var(--brand-accent)" }} />
    </motion.div>
  )
}

export default function App() {
  const auth = useAuth()
  const location = useLocation()
  const pageKey = location.pathname.split("/")[1] || "home"

  /* Resolve the station from the signed-in user and paint its brand onto the
     document. Everything downstream — colours, tank layout, which spreadsheet
     gets written to — follows from this one call. */
  useStation(auth)

  // Initialize OneSignal web push once, app-wide, and keep the push
  // identity in sync with whoever is logged in. Doing it here (rather
  // than per-dashboard) means every role is covered uniformly and the
  // subscription is correctly attached/cleared across login and logout.
  // Passing null when logged out triggers clearPushUser inside the hook.
  usePushNotifications(
    !auth.loading && auth.user
      ? { username: auth.username, role: auth.role, station: auth.station }
      : null
  )

  // Only supervisors need the live cutover alert — they're the ones who
  // close pumps. GM/Owner already see price changes reflected wherever
  // they look; cashiers don't touch pump metres.
  /* Fresh start for multi-station GMs: every time the app is launched (a new browser/app session —
     not a reload inside it), a GM who can pick a station lands on the start page, exactly like the CEO,
     instead of silently resuming wherever they were. Gives them a clear starting point and a chance to
     refresh. A notification that opens a particular page still goes to that page. A reload inside the same session does not trigger it again (sessionStorage flag). */
  const navigate = useNavigate()
  useEffect(() => {
    if (auth.loading || !auth.user) return
    let seen = true
    try { seen = sessionStorage.getItem("mso_launch_seen") === "1" } catch (e) { seen = true }
    if (seen) return
    try { sessionStorage.setItem("mso_launch_seen", "1") } catch (e) { return }
    if ((auth.role === "gm" || auth.role === "admin") && auth.canPickStation && /^\/(dashboard|login|$)/.test(location.pathname)) navigate("/select", { replace: true })
  }, [auth.loading, auth.user]) // eslint-disable-line react-hooks/exhaustive-deps

  const isSupervisor = !auth.loading && auth.user && auth.role === "supervisor"
  const { pendingChange } = usePriceWatch({ enabled: isSupervisor })

  return (
    <>
      <OfflineBanner />
      <UpdateBanner />
      {isSupervisor && <PriceChangeAlert change={pendingChange} />}
      <AppLock onLogout={auth.logout}>
      <AppLockSetup onLogout={auth.logout} />
      <AppErrorBoundary resetKey={pageKey}>
      <Suspense fallback={<RouteLoading />}>
        <PageTransition routeKey={pageKey}>
        <Routes location={location}>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/select" element={<SelectStationPage />} />
          <Route path="/dashboard/:station" element={<StationGuard><DashboardPage /></StationGuard>} />
          <Route path="/dashboard-supervisor/:station" element={<StationGuard><SupervisorDashboardPage /></StationGuard>} />
          <Route path="/dashboard-gm/:station" element={<StationGuard><GMDashboardPage /></StationGuard>} />
          <Route path="/dashboard-admin/:station" element={<StationGuard><AdminRoleDashboardPage /></StationGuard>} />
          <Route path="/bank-deposits/:station" element={<StationGuard><BankDepositPage /></StationGuard>} />
          <Route path="/records/:station" element={<StationGuard><RecordsPage /></StationGuard>} />
          <Route path="/dashboard-cashier/:station" element={<StationGuard><CashierDashboardPage /></StationGuard>} />
          <Route path="/cashup/:station" element={<StationGuard><CashupPage /></StationGuard>} />
          <Route path="/expenses/:station" element={<StationGuard><ExpensesPage /></StationGuard>} />
          <Route path="/summary/:station" element={<StationGuard><SummaryPage /></StationGuard>} />
          <Route path="/dip/:station" element={<StationGuard><DipPage /></StationGuard>} />
          <Route path="/sales/:station" element={<StationGuard><SalesPage /></StationGuard>} />
          <Route path="/pump-eod/:station" element={<StationGuard><PumpEodPage /></StationGuard>} />
          <Route path="/price/:station" element={<StationGuard><PricePage /></StationGuard>} />
          <Route path="/lubricant/:station" element={<StationGuard><LubricantPage /></StationGuard>} />
          <Route path="/shortage/:station" element={<StationGuard><ShortagePage /></StationGuard>} />
          <Route path="/activity/:station" element={<StationGuard><ActivityLogPage /></StationGuard>} />
          <Route path="/discharge/:station" element={<StationGuard><DischargePage /></StationGuard>} />
          <Route path="/discharge-report/:station" element={<StationGuard><DischargeReportPage /></StationGuard>} />
          <Route path="/admin/:station" element={<StationGuard><AdminDashboardPage /></StationGuard>} />
          <Route path="/staff-bank-details/:station" element={<StationGuard><StaffBankDetailsPage /></StationGuard>} />
          <Route path="/shifts/:station" element={<StationGuard><ShiftsPage /></StationGuard>} />
          <Route path="/debtors/:station" element={<StationGuard><DebtorsPage /></StationGuard>} />
          <Route path="/orders/:station" element={<StationGuard><OrdersPage /></StationGuard>} />
          <Route path="/audit/:station" element={<StationGuard><AuditPage /></StationGuard>} />
          <Route path="/variance/:station" element={<StationGuard><VariancePage /></StationGuard>} />
          <Route path="/pnl/:station" element={<StationGuard><PnLPage /></StationGuard>} />
          <Route path="/daily-profit/:station" element={<StationGuard><DailyProfitPage /></StationGuard>} />
          <Route path="/margins/:station" element={<StationGuard><LitresMarginPage /></StationGuard>} />
          <Route path="/stock-pl/:station" element={<StationGuard><StockPLPage /></StationGuard>} />
          <Route path="/stock-pl/:station/batches" element={<StationGuard><StockBatchesPage /></StationGuard>} />
          <Route path="/payroll/:station" element={<StationGuard><PayrollPage /></StationGuard>} />
          <Route path="/add-staff/:station" element={<StationGuard><AddStaffPage /></StationGuard>} />
          <Route path="/attendants/:station" element={<StationGuard><AttendantsPage /></StationGuard>} />
          <Route path="/attendant/:station/:attendantId" element={<StationGuard><AttendantProfilePage /></StationGuard>} />
          <Route path="/clear-shortage/:station" element={<StationGuard><ClearShortagePage /></StationGuard>} />
          <Route path="/attendant-performance/:station" element={<StationGuard><AttendantPerformancePage /></StationGuard>} />
          <Route path="/photos/:station" element={<StationGuard><PhotoDownloadPage /></StationGuard>} />
          <Route path="/excess/:station" element={<StationGuard><ExcessPage /></StationGuard>} />
          <Route path="/attendance/:station" element={<StationGuard><AttendancePage /></StationGuard>} />
          <Route path="/chat/:station" element={<StationGuard><ChatPage /></StationGuard>} />
          {/* Private notes (CEO/GM) — not tied to a station, so no station guard; the page itself checks the role. */}
          <Route path="/notes" element={<NotesPage />} />
          <Route path="/notes/:noteId" element={<NotesPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/station-assignments" element={<StationAssignmentPage />} />
          <Route path="/correct-prices" element={<PriceCorrectionPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
        </PageTransition>
      </Suspense>
      </AppErrorBoundary>
      </AppLock>
    </>
  )
}
