import React, { useState } from "react"
import Sidebar from "../components/layout/Sidebar"
import Topbar from "../components/layout/Topbar"
import BottomNav from "../components/layout/BottomNav"
import SafeAreaDebug from "../components/ui/SafeAreaDebug"
import DayHero from "../components/dashboard/DayHero"
import StationSwitcherCard from "../components/dashboard/StationSwitcherCard"
import QuickActionsCard from "../components/dashboard/QuickActionsCard"
import DayErrorsCard from "../components/dashboard/DayErrorsCard"
import ThankYouNote from "../components/dashboard/ThankYouNote"
import StationSetupNotice from "../components/executive/StationSetupNotice"
import { useAuth, dashboardPathFor } from "../hooks/useAuth"
import { useDashboardData } from "../hooks/useDashboardData"
import { usePageTitle } from "../hooks/usePageTitle"
import { initials, roleLabel } from "../utils/format"
import { Stagger } from "../components/motion"

/**
 * Dashboard for the office-admin role — a deliberately narrow slice of the
 * executive dashboards. She can enter discharge and today's prices, and work
 * records, debtors, stock orders, attendants, attendance and prepare payroll — but there is no
 * approvals queue, no P&L/Variance, and no Admin Dashboard/Audit
 * tools here. Those stay CEO/GM-only; Sidebar and QuickActionsCard already
 * filter to exactly this role's links, this page just doesn't fetch or show
 * anything beyond the day's operational status.
 */
export default function AdminRoleDashboardPage() {
  const auth = useAuth({ requireAuth: true })
  const { status, data, refresh } = useDashboardData(auth.username)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  usePageTitle("Admin Dashboard")

  const loading = status === "loading" && !data

  return (
    <div className="mso-ops-page flex min-h-screen">
      <SafeAreaDebug />

      <Sidebar
        isOwner={false}
        isGM={false}
        isAdmin
        name={auth.name || auth.username}
        role={roleLabel(auth.role)}
        avatarInitials={initials(auth.name || auth.username)}
        mobileOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onLogout={auth.logout}
        homePath={dashboardPathFor({ role: auth.role, station: auth.station })}
        canPickStation={auth.canPickStation}
      />

      <div className="flex min-w-0 flex-1 flex-col lg:ml-sidebar">
        <Topbar
          sidebarOpen={sidebarOpen}
          onToggleSidebar={() => setSidebarOpen(o => !o)}
          loading={loading}
          onRefresh={refresh}
          title="Admin Dashboard"
        />

        <div className="flex-1 p-3.5 pb-[100px] md:p-7 md:pb-8">
          <div className="mx-auto w-full max-w-[1100px]">
            <ThankYouNote />
            <div className="mb-5">
              <div className="text-[20px] font-extrabold tracking-[-.02em] text-ink">
                Welcome, {(auth.name || auth.username || "").split(" ")[0]}
              </div>
              <div className="text-[12.5px] text-ink-3">Here's today's status and what you can work on.</div>
            </div>

            <StationSwitcherCard show={auth.station === "both" || auth.canPickStation} />

            <StationSetupNotice />
            <DayErrorsCard username={auth.username} />

            <Stagger className="mb-6">
              <DayHero status={status} data={data} />
            </Stagger>

            <div className="mb-3 text-[11px] font-extrabold uppercase tracking-[.08em] text-ink-4">Quick actions</div>
            <QuickActionsCard role={auth.role} username={auth.username} />
          </div>
        </div>
      </div>

      <BottomNav homePath={dashboardPathFor({ role: auth.role, station: auth.station })} />
    </div>
  )
}
