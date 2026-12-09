# BUILD NEXT — MSO Discharge Control Center V11

## V11 redesign — 25 October 2026
The Discharge page now has a substantially different visual direction rather than a light restyle:
- Replaced the plain page presentation with a dark, motion-led operations header and a dedicated **Discharge Control Center** hero.
- Added restrained animated grid/ring effects, a pulsing live indicator, staggered entrance motion, and hover feedback on summary metrics and controls.
- Added four date-aware overview metrics: delivery count, quantity received, deliveries awaiting pricing, and recorded net quantity variance. These are calculated from the existing in-memory records filtered by product, supplier, and the currently applied date range.
- Redesigned the sticky navigation as a dark glass-like header with a clearer active tab state and cyan report action.
- Reworked surfaces, date filter controls, record groups, form fields, focus states, and responsive spacing to use a cohesive navy/cyan/white operational design.
- Added purpose-built mobile styling for the hero, metrics, toolbar, and navigation, including a two-column metric layout at small widths.
- Respects `prefers-reduced-motion` for users who request reduced animation.

## Frontend-only preservation
The work was limited to `src/pages/DischargePage.jsx` and this document. No API endpoint, request method, request payload, response handling, authentication, routing, role permissions, business calculation, validation, submission, edit, delete, pricing, report, or print handler was intentionally changed. The existing date range filtering and date-aware summary logic remain in place.

## Validation status
- Static source review performed after the UI changes.
- Compared the source tree against the supplied project; intended changes are limited to `src/pages/DischargePage.jsx` and `BUILD_NEXT.md`.
- `npm install --no-audit --no-fund` timed out in this environment. As dependencies are not installed, `npm run build` could not be run successfully here.
- Browser testing at 320px, 375px, 430px, 768px, 1024px, 1366px, and 1440px has not been performed in a real browser. Role-specific workflow, live data, and report/print regression tests also remain outstanding.

## Recommended next step
In a network-enabled environment, run `npm install` followed by `npm run build`, then launch `npm run dev`. Verify the Records, Record Discharge, and Price Discharge tabs using each existing role. Test all date presets and custom ranges against real records, then check report/print output and responsive breakpoints before deploying.

## V12 Discharge page cleanup
- Priced discharges hidden by default (toggle "Show priced"); printable Discharge Report covers them.
- Removed hero, metric tiles and "Selected period summary" card.
- GM/CEO land on Price Discharge tab when anything is unpriced.

## V13 — station colours on Discharge + Framer Motion layer
- Discharge page uses the active station's brand tokens (Mobil blue / M&M wine+gold): header, tab underline, product pills, buttons, focus rings.
- Added `framer-motion` (only new dependency) and `src/components/motion/` (MotionRoot with reducedMotion="user", PageTransition, Stagger/StaggerItem, Collapse, StateSwap, ModalLayer, CountUp, Skeleton).
- Applied: page transitions, KPI count-up + hover/tap, sparkline draw-on, 7-day bar growth, sidebar scrim/active chevron/stagger, mobile drawer slide, bottom-nav entrance, confirm modal sheet, Discharge tabs/date panel/list stagger/empty states.
- Global CSS: table row hover, focus ring, press feedback, hero glow. No API/auth/permission/business logic touched.
- Run `npm install` once (framer-motion added to package.json).

## V14 — dashboard polish
- Payment Breakdown is now an animated donut (segments draw in, hover/tap highlights a segment or row, centre total counts up). Same data and Grand Total.
- 7-day Sales Trend: hover/tap a day for a tooltip with exact PMS/AGO litres; other days dim.
- KPI cards: coloured left edge (grows in), cursor spotlight glow.
- Tank Levels: bars fill in with a light shine, litres count up, critically-low tanks pulse red.
- Recent Transactions rows slide in one after another.

- Payment Breakdown now shows the PREVIOUS day (backend adds yesterdayPayments/yesterdayDate to getDashboard — deploy new Code.gs).

## V15 — Supervisor dashboard + Daily Summary
- Supervisor dashboard: station-brand hero (animated progress ring, step chips, Continue button), staggered sections, animated tank bars/pump rows/counters, skeletons, motion nav. All features, routes and handlers unchanged; no mock data.
- Both pages take station colours from the live brand tokens (Mobil blue / M&M wine+gold).
- Daily Summary: skeleton loading, animated state cards, count-up hero figures, staggered sections on each date change, short mobile date label.

- Shortage page: ignore out-of-order responses (fixes list flashing then showing empty); manager empty-state wording.

## V17 — Data Audit page
- New page `/audit/:station` (GM/CEO/owner): scans a date range, flags cash gaps, tank/pump meter breaks, duplicates,
  missing cash-ups, and bank deposits that don't match the day's to-bank. Sidebar + mobile drawer link "Data Audit".
- Backend: `getAudit` + `auditRange_` in Code.gs (read-only). Notes (INFO) = missing proof photos, dip-vs-meter.

## V18 — price-change cutover can no longer be dismissed
- A detected PMS/AGO price change is stored per station (localStorage) and stays pending until the pumps are closed
  via the cutover sheet. The alert is a blocking dialog with only "Close pumps now" (no "Remind me later").
- It steps aside on /sales/<station>?cutover=<product>, and clears when the cutover succeeds.
- Frontend-only: it cannot stop someone using a different device/browser that has not seen the change.

## V19 — server-forced price cutover ("today only")
- Backend: `requirePriceCutoverToday()` (run once from the editor) stores a requirement per station; `getCurrentPrices`
  returns `cutoverRequired`; `pumpPriceCutover` clears it on success; it expires after the day it was set for.
- App: supervisor devices show the blocking alert from the server flag (no device memory needed); clears on every device
  once the cutover is done.

## V20 — closing dip no longer misread as opening when TK1 is empty
- App now sends `isClosing` (false on opening save, true on closing save) to saveDailyReport.
- Backend fallback (old apps) now looks at ALL tanks' closing readings, not just TK1.
- Symptom fixed: Confirm & Save on Closing Stock did nothing / "Opening Dip already submitted" whenever TK1 closed at 0 L.

## V21 — Summary: a closing of 0 L is a real reading
- Once any tank's closing is entered, a 0 closing = tank sold out (sold = opening, margin computed), not "not entered".

## V22 — previous-day cash-up gate + automatic price-change requirement
- Backend `saveDailyReport`: a CASHIER cannot start a day's cash-up while the previous active day's cash-up is not APPROVED
  (blank, PENDING or REJECTED all block). Supervisor/GM/Owner are never held by it, so a supervisor can still enter
  the morning dip/pump readings. A cash-up already started (PENDING/REJECTED) can still be corrected.
  Kill switch: Script Property `gate_prev_cashup` = `off`.
- New `getCashupGate` endpoint + `useCashupGate` hook: red "Cash-up is locked for this day" banner on the Cash-up page.
- Backend `savePrice`: a PMS/AGO price change while a pump of that product has an unclosed session now sets the
  server-side cutover requirement automatically (no manual script), so every supervisor device shows the blocking alert
  until `pumpPriceCutover` is done.
- PriceChangeAlert: stronger look (red backdrop, pulsing icon, "Price changed — act now").

## V23 — price-change popup no longer repeats after it is done
- Server `cutoverRequired_` is self-healing: the requirement disappears as soon as no pump of that product has an
  unclosed session at the old price (closed by the app, a script, or from another phone).
- App no longer creates its own local "price changed" alert; it only shows the server's requirement, and purges old
  local ones on load. No more popup after the work is done or when no pump was running.

## V24 — CEO can disapprove an approved cash reconciliation
- Backend: `disapproveCashup` (CEO/Owner only; only works on APPROVED) -> status REJECTED so the cashier can correct and
  resubmit without an edit request; logs CASHUP_DISAPPROVED and notifies the submitter with the reason.
  `getReviewedCashups` (CEO/Owner) lists the last 14 days of APPROVED / REJECTED cash-ups.
- Dashboard (CEO/Owner): new "Reviewed cash reconciliations" segment under Alerts. Approved rows have "Disapprove"
  (inline confirm + optional reason); sent-back rows have "Approve again".

## V25 — Refresh app (all roles) + faster update check on reopen
- Profile page: new "Refresh app" button — unregisters the service worker, clears Cache Storage and reloads.
  Login / station / drafts (localStorage) are kept. Available to every role.
- main.jsx: the service worker is re-checked immediately whenever the installed app returns to the foreground
  (timers are paused in the background, so a reopened app used to show the old version for a while).

## V26 — GM (multi-station) lands on the start page on every app launch
- App.jsx: on the first load of a browser/app session (sessionStorage flag mso_launch_seen), a GM whose account can
  pick a station is sent to /select, like the CEO. A reload inside the same session does not repeat it.
  Single-station GMs and other roles are unchanged.
- SelectStationPage now opens the role's own dashboard after a station is chosen (a GM goes to /dashboard-gm/<station>,
  not the CEO dashboard).

## V27 — Camera-only photos (Dip / Pump)
- New components/dip/CameraCapture.jsx: in-app live camera (getUserMedia, rear camera), Retake / Use photo. No gallery or file picker anywhere.
- PhotoCapture.jsx uses it; SalesPage/DipPage hard-set photoUploadEnabled=false.
- Fallback only if camera permission is blocked: phone camera app via <input capture="environment">.
- Removed obsolete CEO "Dip / Pump Photo Upload" toggle card from DashboardPage.

## V28 — Expense items on Daily Summary
- Cash movement section (screen) and Cash & Reconciliation (print) now list each expense item (description + amount) under the Expenses total.

## V29 — Full rundown before approval
- New components/dashboard/CashupRundown.jsx used by CashupApprovalPreview (dashboard/GM) and ApprovalPreviewModal (alert card): fuel sales, per-pump litres, tanks, all payment channels + variance, LPG/lube, each expense, excess, cash-to-bank workings, proof photos, remarks, and a "Check before approving" box (shortage, to-bank mismatch, no pump data, expense total mismatch, duplicate expense).
- SummaryPage now exports tankRows/pumpRows/liveFuelData/liveMarginByTank/reconciliationFor (shared so numbers match the Summary).

## V30 — Executive dashboards (CEO + GM redesign, frontend only)
- New src/components/executive/: ExecutiveHeader, ExecutiveKpiCard, PerformanceChart, ApprovalQueue, OilLossOverview, StationComparison, SectionNav, ui (Panel, DashboardSection, EmptyState, LoadingBlock, Pill).
- New read-only hooks (existing endpoints, no API change): useVarianceSummary (getVariance), useStationSnapshots (getDashboard per live station).
- DashboardPage (CEO/Owner) = command centre: KPI band, performance + approvals queue, station comparison, oil-loss monitor, finance, approvals & alerts (unchanged behaviour), operations.
- GMDashboardPage = operations centre: today/close-out first, pending actions, oil & stock, performance.
- All colours come from the station theme variables (Mobil blue, M&M wine/gold, MSO navy/cyan). Motion uses the existing framer-motion helpers and respects reduced-motion.
- Untouched vs V29: utils/, config/, useAuth, useDashboardData, useApprovals, all backend/API code. Code.gs unchanged.

## V31
- CEO dashboard: Overview KPI band removed. Order is now Operations → Approvals (payroll, queue, alerts, reviewed cash-ups) → Quick actions → Performance → Stations → Oil loss → Finance → Settings. Section nav and bell follow the same order.
- Select station page simplified: welcome line, "Choose a station", Mobil and M&M cards (name, location, yesterday's sales), a quiet MSO Limpid coming-soon card, Sign out. Removed clock pill, snapshot tiles, pump/fuel lines, long copy, phase footer. selectStation logic unchanged.
- V31 select page: station cards keep live badge, address, yesterday's revenue, PMS/AGO/LPG and pumps, in a tidier layout.
- V31: Cash at hand moved directly under the PMS on hand day card; Station comparison section removed from CEO dashboard.
- V31: station switcher is now a slim pill toggle (Mobil | M&M) with 'All stations' link; Operations subtitle removed.
- V31: station switcher left as the original 'Viewing station' card, below the header.

## V32 — Mobil Ikotun (Igando Road)
- New third station, key `mik`, replaces the old `msoo` placeholder. Mobil red (#ED1B2E accent, #7A0F1A deep). Selectable on the select page and the Viewing-station switcher; every page opens (43/43 checked, no errors). Tanks and pumps empty until allocation is provided (config/stations.js `mik`).
- `connected: false` + utils/stationFetchGuard.js: the backend maps unknown stations to `mso`, so requests carrying station=mik are stopped in the browser (they would otherwise read/write Mobil Idowu Egba's sheet). Flip `connected` to true when its workbook and backend key exist.
- Dip and Sales show a "not set up yet" screen while there are no tanks/pumps. CEO/GM dashboards show a setup notice.
- Chat, bank deposits and station assignment list only connected stations.
- BACKEND STILL NEEDED: new workbook, SHEET_ID for `mik`, getSheet/_resolveSheetId/_memo* handling `mik`, users with station `mik`.
- V32: AppErrorBoundary around all routes + one-time auto reload on stale-build (missing page file) errors; fixes random white screens.
- V32: station switcher compacted to one row of three chips + grid icon for All stations.
- V32: Mobil Ikotun tanks/pumps added (TK1 PMS 45,500 L: P3,P4; TK2 PMS 46,000 L: P1,P2,P5; TK3 AGO 44,500 L: P1 AGO). Still connected:false until backend workbook exists.

## V33 — Mobil Ikotun backend
- Code.gs: station 'mik' added (stationList_, _normStation, STATION_CONFIG, sheet lookup via Script Property SHEET_ID_MIK, reminders, backups, ping, station summary). With no SHEET_ID_MIK it behaves exactly as with two stations.
- MobilIkotunSetup.gs: dry-run-first workbook creation. MOBIL_IKOTUN_GO_LIVE.md: steps.
- Front end: stationFetchGuard asks backend ping for connected stations; the Ikotun block lifts automatically. Select page shows Ikotun stats when connected.
- V33: Mobil Ikotun LPG added (TK5 + pump LPG1, 2,500 kg placeholder capacity — confirm).
- V33: Station Assignments tags use each station's own colours (Ikotun red).
- V33: cashier dashboard label follows the station (was hard-coded MSO).
- V33: NewStationWelcome card on CEO + GM dashboards for stations flagged isNew (Mobil Ikotun): red hero, real tank/pump/capacity stats, 3 get-started shortcuts, dismissible.

## V33 addendum — launch celebration (Mobil Ikotun)
- New `components/executive/LaunchConfetti.jsx`: canvas confetti/streamer rain from the top in Mobil red, white and gold; ends by itself (~7.5s).
- `NewStationWelcome.jsx`: card, title, stat tiles and steps drop in with springs; confetti plays once per browser session; "Celebrate" button replays; skipped entirely for reduced motion.
- Station Assignments: move switch now lists all stations incl. Mobil Ikotun (greyed until the backend ping reports it); stacked layout on phones.
- Mobil Ikotun colour changed from red to brand blue #00A3F0 (primary #0079B5, gradients, welcome card, confetti, select page).
- Mobil Ikotun base tone moved to deep teal-blue #00758C (accent stays #00A3F0) so it's distinct from Mobil's navy.
- Fix: slow first backend ping no longer leaves Mobil Ikotun blocked (guard waits for the real answer); welcome card 'Get started' steps removed.
- Welcome card switched off for Mobil Ikotun (isNew:false).

## New role — Admin
- New "admin" user role, scoped to: Discharge (enter), Pump Prices (set today's), Daily Summary, Records,
  Tank and Pump Analysis, Debtors, Stock Orders, Attendants, Attendance, Shortage (report only), Excess.
  Kept away from her: Discharge Report, P&L Report, Variance, cash-up/payroll/bank-deposit approvals,
  Correct Prices, Station Assignments, Add Staff, Audit, Activity Log, Clear Shortage, private CEO/GM notes.
- Covers all three stations (Mobil, M&M, Mobil Ikotun) via the station switcher.
- New page pages/AdminRoleDashboardPage.jsx at /dashboard-admin/:station; Sidebar filters its links for
  role==="admin"; QuickActionsCard roles updated; PricePage/DischargePage/AttendantsPage/DebtorsPage/
  OrdersPage/SummaryPage/ShortagePage role checks updated.
- Backend: Code.gs — 'admin' added to 19 requireRole() allowlists (see Code_before_admin_role.gs for the
  one-line-per-change diff). Nothing else touched.
- AddAdminStaff.gs creates her Staff row (dry-run first). ResetLanrePassword.gs can be reused as a template
  to reset any staff password.
