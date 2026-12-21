import re, sys, os

ROOT = sys.argv[1] if len(sys.argv) > 1 else "."
PAGES_DIR = os.path.join(ROOT, "src", "pages")

# Each entry: (filename, old_div_literal, new_bootstall_literal)
# old_div_literal must match EXACTLY one occurrence of the div/style the
# page currently returns while auth.loading || !auth.user. Verified by hand
# against a full grep of the pattern before writing this list.
REPLACEMENTS = [
    ("NotesPage.jsx",
     '<div className="min-h-screen bg-surface" />',
     '<BootStall className="min-h-screen bg-surface" />'),
    ("DischargeReportPage.jsx",
     '<div className="min-h-screen bg-pagebg" />',
     '<BootStall />'),
    ("CashupPage.jsx",
     '<div className="min-h-screen bg-pagebg" />',
     '<BootStall />'),
    ("SummaryPage.jsx",
     '<div className="fintech-dark min-h-screen" style={{ ...themeVars }} />',
     '<BootStall className="fintech-dark min-h-screen" style={{ ...themeVars }} dark />'),
    ("SupervisorDashboardPage.jsx",
     '<div className="fintech-dark min-h-screen" />',
     '<BootStall className="fintech-dark min-h-screen" dark />'),
    ("RecordsPage.jsx",
     '<div className="min-h-screen bg-pagebg" />',
     '<BootStall />'),
    ("SalesPage.jsx",
     '<div className="min-h-screen bg-pagebg" />',
     '<BootStall />'),
    ("DipPage.jsx",
     '<div className="min-h-screen bg-pagebg" />',
     '<BootStall />'),
    ("DashboardPage.jsx",
     '<div className="min-h-screen bg-pagebg" />',
     '<BootStall />'),
    ("ChatPage.jsx",
     '<div className="min-h-screen bg-pagebg" />',
     '<BootStall />'),
    ("ActivityLogPage.jsx",
     '<div className="min-h-screen bg-pagebg" />',
     '<BootStall />'),
    ("StationAssignmentPage.jsx",
     '<div className="min-h-screen bg-pagebg" />',
     '<BootStall />'),
    ("LubricantPage.jsx",
     '<div className="mso-ops-page min-h-screen bg-pagebg" />',
     '<BootStall className="mso-ops-page min-h-screen bg-pagebg" />'),
    ("PnLPage.jsx",
     '<div className="min-h-screen bg-pagebg" />',
     '<BootStall />'),
    ("ShortagePage.jsx",
     '<div className="min-h-screen bg-pagebg" />',
     '<BootStall />'),
    ("SelectStationPage.jsx",
     '<div className="min-h-screen bg-[#0A0E1A]" />',
     '<BootStall className="min-h-screen bg-[#0A0E1A]" dark />'),
    ("PriceCorrectionPage.jsx",
     '<div className="min-h-screen bg-pagebg" />',
     '<BootStall />'),
    ("GMDashboardPage.jsx",
     '<div className="min-h-screen bg-pagebg" />',
     '<BootStall />'),
    ("StaffAwardsVotePage.jsx",
     '<div className="min-h-screen bg-pagebg" />',
     '<BootStall />'),
    ("PricePage.jsx",
     '<div className="min-h-screen bg-pagebg" />',
     '<BootStall />'),
    ("ShiftsPage.jsx",
     '<div className="min-h-screen bg-pagebg" />',
     '<BootStall />'),
    ("AdminDashboardPage.jsx",
     '<div className="min-h-screen bg-pagebg" />',
     '<BootStall />'),
    ("StaffBankDetailsPage.jsx",
     '<div className="min-h-screen bg-pagebg" />',
     '<BootStall />'),
    ("ExpensesPage.jsx",
     '<div className="min-h-screen bg-pagebg" />',
     '<BootStall />'),
    ("VariancePage.jsx",
     '<div className="min-h-screen bg-pagebg" />',
     '<BootStall />'),
    ("AddStaffPage.jsx",
     '<div className="min-h-screen bg-pagebg" />',
     '<BootStall />'),
    ("DischargePage.jsx",
     '<div className="min-h-screen bg-pagebg" />',
     '<BootStall />'),
    ("OrdersPage.jsx",
     '<div className="min-h-screen bg-pagebg" />',
     '<BootStall />'),
    ("PumpEodPage.jsx",
     '<div className="min-h-screen bg-pagebg" />',
     '<BootStall />'),
    ("StockPLPage.jsx",
     '<div className="min-h-screen bg-surface" />',
     '<BootStall className="min-h-screen bg-surface" />'),
    ("CashierDashboardPage.jsx",
     '<div className="min-h-screen bg-pagebg" />',
     '<BootStall />'),
    ("DebtorsPage.jsx",
     '<div className="min-h-screen bg-pagebg" />',
     '<BootStall />'),
    ("PayrollPage.jsx",
     '<div className="min-h-screen bg-pagebg" />',
     '<BootStall />'),
    ("StockBatchesPage.jsx",
     '<div className="min-h-screen bg-surface" />',
     '<BootStall className="min-h-screen bg-surface" />'),
    ("ProfilePage.jsx",
     '<div className="min-h-screen bg-pagebg" />',
     '<BootStall />'),
]

IMPORT_LINE = 'import BootStall from "../components/ui/BootStall"\n'

GUARD_RE = re.compile(r'if \(auth\.loading \|\| !auth\.user\)')

changed, skipped, errors = [], [], []

for fname, old_div, new_div in REPLACEMENTS:
    path = os.path.join(PAGES_DIR, fname)
    if not os.path.isfile(path):
        errors.append((fname, "file not found"))
        continue
    with open(path, "r", encoding="utf-8") as f:
        content = f.read()

    # Find the auth guard occurrence(s) and only touch the div within ~80
    # chars after a guard match, so a div with the exact same literal
    # elsewhere in the file (e.g. StockPLPage's unrelated useEffect guard
    # with no div at all) is never touched by accident.
    guard_matches = list(GUARD_RE.finditer(content))
    if not guard_matches:
        errors.append((fname, "no auth guard found"))
        continue

    replaced_once = False
    new_content = content
    for m in guard_matches:
        window_start = m.end()
        window_end = min(window_start + 120, len(content))
        window = content[window_start:window_end]
        if old_div in window:
            # Replace just this one occurrence, located via the window offset.
            idx_in_window = window.index(old_div)
            abs_idx = window_start + idx_in_window
            new_content = new_content[:abs_idx] + new_div + new_content[abs_idx + len(old_div):]
            replaced_once = True
            break  # only one per file in this list

    if not replaced_once:
        errors.append((fname, "div literal not found near a guard"))
        continue

    if 'components/ui/BootStall"' not in new_content:
        lines = new_content.split("\n", 1)
        if lines[0].startswith("import React"):
            new_content = lines[0] + "\n" + IMPORT_LINE + (lines[1] if len(lines) > 1 else "")
        else:
            new_content = IMPORT_LINE + new_content

    with open(path, "w", encoding="utf-8") as f:
        f.write(new_content)
    changed.append(fname)

print("Changed:", len(changed))
for f in changed:
    print("  ", f)
if skipped:
    print("Skipped:", skipped)
if errors:
    print("ERRORS:", len(errors))
    for f, reason in errors:
        print("  ", f, "-", reason)
