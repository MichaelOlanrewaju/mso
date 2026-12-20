/**
 * Staff Awards — December 2026 end-of-year appreciation poll.
 *
 * Fixed, one-off list: the 9 real supervisors and cashiers across Mobil and
 * M&M, confirmed directly from each station's Staff + Payroll sheets.
 * Deliberately excludes attendants, GMs, the owner, and generic/placeholder
 * accounts (NPF, Developer, Mr Wale) — this award is for supervisors and
 * cashiers only. Keep this file's nominee `id`s in sync with AWARDS_NOMINEES
 * in the backend (StaffAwards.gs) — a vote is only accepted if its id
 * matches one on both sides.
 */

export const AWARD_CATEGORIES = [
  {
    id: "hardworking",
    title: "Most Hardworking Staff",
    sub: "Takes initiative without supervision",
    description: "Gets things done without being told. Spots what needs doing and handles it on their own, rather than waiting for instructions.",
  },
  {
    id: "dedicated",
    title: "Most Dedicated",
    description: "Shows up fully and consistently. Reliable attendance, full effort every shift, genuinely invested in the station doing well.",
  },
  {
    id: "organized",
    title: "Most Organized",
    description: "Keeps their work area, records and tasks in order. Accurate, tidy, easy to follow — no mix-ups or misplaced paperwork.",
  },
  {
    id: "appuser",
    title: "Best App User Without Error",
    description: "Uses the operations console correctly and consistently. Clean entries on dips, sales, discharge, etc. — few or no mistakes needing correction.",
  },
  {
    id: "committed",
    title: "Most Committed",
    description: "Goes above and beyond for the company. Sticks it out through tough shifts, represents MSO/M&M well — long-term loyalty, not just the minimum.",
  },
]

export const AWARD_NOMINEES = [
  { id: "joseph",   name: "Joseph",                  role: "supervisor", station: "mso" },
  { id: "olayinka", name: "Olayinka Olaniyi",         role: "supervisor", station: "mso" },
  { id: "ishola",   name: "Ishola Emmanuel Damilare", role: "supervisor", station: "mso" },
  { id: "harrison", name: "Harrison",                 role: "supervisor", station: "mso" },
  { id: "paul",     name: "Paul Aruwa",               role: "supervisor", station: "mrs" },
  { id: "isaiah",   name: "Isaiah Edet",              role: "supervisor", station: "mrs" },
  { id: "victoria", name: "Victoria Ogundare",        role: "cashier",    station: "mso" },
  { id: "kuburat",  name: "Kuburat",                  role: "cashier",    station: "mso" },
  { id: "ini",      name: "Ini Edet",                 role: "cashier",    station: "mrs" },
]

export function nomineeName(id) {
  const n = AWARD_NOMINEES.find(n => n.id === id)
  return n ? n.name : id
}
