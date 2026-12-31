/**
 * Per-station configuration — the single source of truth for what physically
 * exists at each site.
 *
 * This replaces the old src/config/pumps.js, which hardcoded MSO's layout and
 * assumed every station looked the same. They don't: M&M has no Tank 3, its
 * pumps map to different tanks, and it trades under its own brand.
 *
 * The internal key stays `mrs` — that's what SHEET_ID_MRS, getSheet('mrs') and
 * every backend handler already use, and renaming it would mean touching the
 * whole API. Only the DISPLAY name changes.
 */

export const STATIONS = {
  mso: {
    key: "mso",
    /* Confirmed directly: this station is genuinely, physically branded
       Mobil — MSO Limpid is the parent company, but the pump signage and
       real-world identity here is Mobil. Only the DISPLAY changes; the
       key stays "mso" since that's what SHEET_ID_MSO, getSheet('mso') and
       every backend handler already use, and this station's own data is
       completely unaffected by the rename. */
    name: "Mobil",
    legalName: "Mobil Idowu Egba",
    short: "Mobil",
    theme: {
      /* Confirmed directly: no red at all — #00AAFB is Mobil's real
         color here, used prominently. Primary is a deep, dark shade of
         that SAME blue (for backgrounds/headers, where a theme needs
         depth and contrast) rather than a different hue entirely, so
         the two colors read as one cohesive blue identity, not two
         colors bolted together. */
      primary: "#003D5C",    // deep Mobil blue
      accent: "#00AAFB",     // Mobil light blue — the dominant, most-used color
      primaryDark: "#002639",
      accentDark: "#0088C9",
      accentLight: "#E6F7FF",
      primaryLight: "#E1F5FF",
      gradient: "linear-gradient(135deg,#003D5C 0%,#002639 100%)",
      gradientBtn: "linear-gradient(135deg,#003D5C,#00AAFB)",
    },
    tanks: [
      { id: "TK1", product: "PMS", cap: 45000, pumps: ["P5", "P6"] },
      { id: "TK2", product: "PMS", cap: 45000, pumps: ["P1", "P2"] },
      { id: "TK3", product: "PMS", cap: 45000, pumps: ["P3", "P4"] },
      { id: "TK4", product: "AGO", cap: 45000, pumps: ["P1"] },
      // LPG is tracked in KG throughout — 2.5 tonnes = 2,500 KG.
      { id: "TK5", product: "LPG", cap: 2500, unit: "KG", pumps: ["LPG1"] },
    ],
    pumps: [
      { id: "P5", tank: "TK1", product: "PMS" },
      { id: "P6", tank: "TK1", product: "PMS" },
      { id: "P1", tank: "TK2", product: "PMS" },
      { id: "P2", tank: "TK2", product: "PMS" },
      { id: "P3", tank: "TK3", product: "PMS" },
      { id: "P4", tank: "TK3", product: "PMS" },
      // The AGO nozzle sits on the same physical pump as P1, so it needs its
      // own id to avoid colliding with P1's PMS reading.
      { id: "P1_AGO", pumpId: "P1", tank: "TK4", product: "AGO" },
      { id: "LPG1", tank: "TK5", product: "LPG", unit: "KG" },
    ],
  },

  mrs: {
    key: "mrs",
    name: "M&M Oil and Gas",
    legalName: "M&M Oil and Gas Ltd",
    short: "M&M",
    mpRate: 0.0025,   // Moniepoint charge at M&M only (CEO, 23 Dec 2026)
    theme: {
      primary: "#5f1f33",   // wine
      accent: "#eaaa18",    // gold
      primaryDark: "#4A1828",
      accentDark: "#C88F0F",
      accentLight: "#FDF6E3",
      primaryLight: "#F5EBEF",
      /* Wine and gold are kept SEPARATE. Blending them (as the old gradient did)
         produced a muddy brown-orange where they met, dulling both. The primary
         gradient now stays entirely within the wine family — deep wine to a
         slightly lighter wine — so headers and buttons read as clean, rich wine.
         Gold lives on its own as the accent (highlights, active states, small
         touches), never mixed into the wine. */
      gradient: "linear-gradient(135deg,#5f1f33 0%,#7A2942 100%)",
      gradientBtn: "linear-gradient(135deg,#5f1f33,#6d2740)",
    },
    /* NOTE: there is deliberately no TK3 here. M&M has four tanks, numbered
       1, 2, 4 and 5 — the gap is real, not an oversight. Anything that loops
       tanks must read this list rather than assuming TK1..TK4, or it will
       report on a tank that doesn't exist. */
    tanks: [
      { id: "TK1", product: "PMS", cap: 45000, pumps: ["P1", "P4"] },
      { id: "TK2", product: "PMS", cap: 45000, pumps: ["P2", "P3"] },
      { id: "TK4", product: "AGO", cap: 45000, pumps: ["P1"] },
      { id: "TK5", product: "LPG", cap: 2500, unit: "KG", pumps: ["LPG1"] },
    ],
    pumps: [
      { id: "P1", tank: "TK1", product: "PMS" },
      { id: "P2", tank: "TK2", product: "PMS" },
      { id: "P3", tank: "TK2", product: "PMS" },
      { id: "P4", tank: "TK1", product: "PMS" },
      { id: "P1_AGO", pumpId: "P1", tank: "TK4", product: "AGO" },
      { id: "LPG1", tank: "TK5", product: "LPG", unit: "KG" },
    ],
  },

  mik: {
    key: "mik",
    /* Mobil Ikotun — Igando Road. A third Mobil-branded site. Its colour is the
       brand blue #00A3F0 chosen by the CEO (a lighter, brighter blue than Mobil Idowu Egba's deep
       navy), with M&M in wine and gold.

       `connected: false` means the front end is built and selectable, but there
       is no backend workbook for it yet. Anything that talks to the Apps Script
       API for this station is stopped in utils/stationFetchGuard.js, because the
       backend turns any unknown station key into "mso" and would otherwise write
       Ikotun's entries into Mobil Idowu Egba's books. Flip this to true once its
       workbook exists and the backend knows the key.

       Tanks and pumps are filled in below. */
    name: "Mobil Ikotun",
    legalName: "Mobil Ikotun – Igando Road",
    short: "Ikotun",
    mpRate: 0.002,    // Moniepoint charge at Mobil Ikotun only (CEO, 23 Dec 2026)
    switchLabel: "Mobil Ikotun",
    address: "Igando Road · Lagos",
    connected: false,
    isNew: false,          // welcome card switched off now the station is live (set true to show it again)
    theme: {
      primary: "#00758C",    // deep teal-blue base, distinct from Mobil Idowu Egba's navy (readable behind white text)
      accent: "#00A3F0",     // Mobil Ikotun brand blue — the dominant colour
      primaryDark: "#00566A",
      accentDark: "#0084C7",
      accentLight: "#E5F5FD",
      primaryLight: "#DFF3F7",
      gradient: "linear-gradient(135deg,#00758C 0%,#00566A 100%)",
      gradientBtn: "linear-gradient(135deg,#00758C,#00A3F0)",
    },
    /* Allocation supplied by the CEO, 7 Dec 2026. Tanks are numbered TK1..TK3 to match the other
       stations' naming. Products inferred from the pump names: TK1 and TK2 sell PMS, TK3 sells AGO
       through pump P1's diesel nozzle (same arrangement as M&M's TK4). LPG: tank TK5 + pump LPG1, numbered
       like the other two stations. Its 2,500 kg capacity is the same as theirs and is a PLACEHOLDER until the
       real figure is confirmed — change `cap` here and in Code.gs STATION_CONFIG.mik. */
    tanks: [
      { id: "TK1", product: "PMS", cap: 45500, pumps: ["P3", "P4"] },
      { id: "TK2", product: "PMS", cap: 46000, pumps: ["P1", "P2", "P5"] },
      { id: "TK3", product: "AGO", cap: 44500, pumps: ["P1"] },
      /* Two gas tanks, each with its own pump, both open for entry every day so either can be sold
         from at any time. The server has known both since 18 Dec 2026. */
      { id: "TK5", name: "Gas Tank 1", product: "LPG", cap: 2500, unit: "KG", pumps: ["LPG1"], note: "Enter the gas tank you are selling from. If both are selling, enter both. Leave a tank you did not use blank." },
      { id: "TK6", name: "Gas Tank 2", product: "LPG", cap: 2500, unit: "KG", pumps: ["LPG2"], note: "Enter the gas tank you are selling from. If both are selling, enter both. Leave a tank you did not use blank." },
    ],
    pumps: [
      { id: "P1", tank: "TK2", product: "PMS" },
      { id: "P2", tank: "TK2", product: "PMS" },
      { id: "P3", tank: "TK1", product: "PMS" },
      { id: "P4", tank: "TK1", product: "PMS" },
      { id: "P5", tank: "TK2", product: "PMS" },
      { id: "P1_AGO", pumpId: "P1", tank: "TK3", product: "AGO" },
      { id: "LPG1", tank: "TK5", product: "LPG", unit: "KG" },
      { id: "LPG2", tank: "TK6", product: "LPG", unit: "KG" },
    ],
  },
}

export const STATION_KEYS = Object.keys(STATIONS)

/* Stations that have a backend workbook. Anything that reads or writes real
   records (chat, bank deposits, assignments, comparisons) lists these. */
export const CONNECTED_KEYS = STATION_KEYS.filter(k => STATIONS[k].connected !== false)
export const isConnected = key => STATIONS[String(key || "").toLowerCase()]?.connected !== false

/* Terminal charges. Moniepoint is 0.3% unless a station sets its own mpRate. */
export const ZM_RATE = 0.003
export const mpRateFor = key => getStation(key).mpRate ?? 0.003
export const percent = rate => `${Number((rate * 100).toFixed(3))}%`

export function getStation(key) {
  return STATIONS[String(key || "").toLowerCase()] || STATIONS.mso
}

/* Does this station have a given tank? M&M has no TK3, and the DailySales sheet
   carries TK3_* columns regardless — so anything reading those columns has to
   ask first, or it will happily report a phantom tank sitting at zero. */
export function hasTank(stationKey, tankId) {
  return getStation(stationKey).tanks.some(t => t.id === tankId)
}

export function tanksFor(stationKey) {
  return getStation(stationKey).tanks
}

export function pumpsFor(stationKey) {
  return getStation(stationKey).pumps
}

export function themeFor(stationKey) {
  return getStation(stationKey).theme
}
