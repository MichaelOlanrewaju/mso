/* App lock. Staff stay logged in, but opening the app asks for Face ID, a
   fingerprint or the phone's PIN.

   All of it happens on the phone: we ask the phone to confirm its owner and it
   says yes or no. Nothing goes to the server, so it works with no signal.
   It keeps other people out of an unlocked phone's app. It does not replace
   the login, which the server still checks. */
const KEY = "mso_app_locks"       // { username: id } on this phone
const OPEN = "mso_app_open"       // this run of the app has been unlocked
const LEFT = "mso_app_left_at"    // when the app was last put away
export const GRACE_MS = 30 * 1000 // a quick switch (camera, bank alert) doesn't lock

const read = (store, k) => { try { return store.getItem(k) } catch { return null } }
const write = (store, k, v) => { try { v === null ? store.removeItem(k) : store.setItem(k, v) } catch { /* storage blocked */ } }

export function sessionUser() {
  try { return JSON.parse(read(localStorage, "mso_session") || "null")?.user || null } catch { return null }
}
const nameOf = u => String(u?.u || u?.username || "").toLowerCase()

/* The GM is left out (CEO's decision, 24 Dec 2026). A lock she already set up
   on her phone is ignored too. */
export const lockApplies = () => { const u = sessionUser(); return !!u && String(u.role || "").toLowerCase() !== "gm" }

function locks() {
  try { return JSON.parse(read(localStorage, KEY) || "{}") || {} } catch { return {} }
}
/* One lock per person, so staff sharing a phone each set up their own and
   don't undo each other's. */
const myLock = () => { const me = nameOf(sessionUser()); return me && lockApplies() ? locks()[me] || null : null }
export const lockIsOn = () => !!myLock()

export const markOpen = () => { write(sessionStorage, OPEN, "1"); write(sessionStorage, LEFT, null) }
export const markLeft = () => write(sessionStorage, LEFT, String(Date.now()))
const awayTooLong = () => { const t = Number(read(sessionStorage, LEFT)); return !!t && Date.now() - t > GRACE_MS }
/* Closing the app wipes sessionStorage, so a fresh start always locks. */
export const shouldLock = () => lockIsOn() && (read(sessionStorage, OPEN) !== "1" || awayTooLong())

export async function lockSupported() {
  try {
    return !!(window.isSecureContext && window.PublicKeyCredential && navigator.credentials &&
      await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())
  } catch { return false }
}

const random = n => crypto.getRandomValues(new Uint8Array(n))
const toText = buf => btoa(String.fromCharCode(...new Uint8Array(buf)))
const toBytes = str => Uint8Array.from(atob(str), c => c.charCodeAt(0))
const verified = authData => (new Uint8Array(authData)[32] & 4) === 4 // face, finger or PIN really checked

export async function turnOnLock() {
  const user = sessionUser()
  if (!user) return { ok: false, error: "Please log in first." }
  try {
    const cred = await navigator.credentials.create({
      publicKey: {
        challenge: random(32),
        rp: { name: "MSO Digital" },
        user: { id: random(16), name: nameOf(user), displayName: `${user.name || nameOf(user)} (app lock)` },
        pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: "platform", residentKey: "discouraged", userVerification: "required" },
        attestation: "none",
        timeout: 60000,
      },
    })
    write(localStorage, KEY, JSON.stringify({ ...locks(), [nameOf(user)]: toText(cred.rawId) }))
    if (!lockIsOn()) return { ok: false, error: "This browser is blocking storage, so the lock can't be kept." }
    markOpen()
    return { ok: true }
  } catch (e) {
    if (e?.name === "NotAllowedError") return { ok: false, error: "Cancelled. Nothing was changed." }
    return { ok: false, error: "This phone couldn't be set up. Check that it has a screen lock, then try again." }
  }
}

let current = null
export async function askPhone() {
  current?.abort()
  const mine = current = new AbortController()
  try {
    const cred = await navigator.credentials.get({
      signal: mine.signal,
      publicKey: {
        challenge: random(32),
        allowCredentials: [{ type: "public-key", id: toBytes(myLock()), transports: ["internal"] }],
        userVerification: "required",
        timeout: 60000,
      },
    })
    return verified(cred.response.authenticatorData)
  } catch { return false }
  finally { if (current === mine) current = null }
}

/* For a phone whose face or finger check stops working. */
export async function openWithPassword(password) {
  try {
    const res = await fetch(import.meta.env.VITE_SCRIPT_URL, {
      method: "POST", redirect: "follow",
      body: JSON.stringify({ action: "login", username: nameOf(sessionUser()), password }),
    })
    const d = await res.json()
    if (!d.ok || !d.user) return { ok: false, error: d.error || "Incorrect password." }
    const rec = JSON.parse(read(localStorage, "mso_session"))
    rec.user = { ...rec.user, token: d.user.token || rec.user.token }
    write(localStorage, "mso_session", JSON.stringify(rec))
    return { ok: true }
  } catch {
    return { ok: false, error: navigator.onLine ? "Could not reach server. Try again." : "No internet. Use your face, finger or phone PIN instead." }
  }
}
