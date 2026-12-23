/* Log in with Face ID, a fingerprint or the phone's own PIN (passkeys).
   The phone does the checking; this only passes signed proof to the server. */
import { getToken } from "./session"

const SCRIPT_URL = import.meta.env.VITE_SCRIPT_URL
const FLAG = "mso_phone_login"

export const phoneLoginOnHere = () => { try { return localStorage.getItem(FLAG) === "1" } catch { return false } }
const setFlag = on => { try { on ? localStorage.setItem(FLAG, "1") : localStorage.removeItem(FLAG) } catch { /* storage blocked */ } }

export async function phoneLoginSupported() {
  try {
    return !!(window.isSecureContext && window.PublicKeyCredential && navigator.credentials &&
      await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())
  } catch { return false }
}

const toB64 = buf => {
  let s = ""
  new Uint8Array(buf).forEach(b => { s += String.fromCharCode(b) })
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}
const fromB64 = str => Uint8Array.from(atob(str.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0))

async function post(body) {
  try {
    const res = await fetch(SCRIPT_URL, { method: "POST", redirect: "follow", body: JSON.stringify(body) })
    return await res.json()
  } catch {
    return { ok: false, error: navigator.onLine ? "Could not reach server. Try again." : "No internet. Check your connection." }
  }
}

function deviceName() {
  const ua = navigator.userAgent
  if (/iPhone/.test(ua)) return "iPhone"
  if (/iPad/.test(ua)) return "iPad"
  if (/Android/.test(ua)) return "Android phone"
  if (/Mac/.test(ua)) return "Mac"
  if (/Windows/.test(ua)) return "Windows computer"
  return "Phone"
}

/* The start calls are made BEFORE the tap: iPhones only show Face ID straight
   after a tap, and waiting on a slow server in between can lose it. */
const FRESH_MS = 9 * 60 * 1000 // the server keeps a challenge for 10 minutes
export const isFresh = start => !!start?.ok && Date.now() - start.at < FRESH_MS
export const startLogin = async () => ({ ...(await post({ action: "passkeyLoginStart" })), at: Date.now() })
export const startSetup = async () => ({ ...(await post({ action: "passkeyRegisterStart", token: getToken() })), at: Date.now() })

export async function loginWithPhone(prepared) {
  const start = isFresh(prepared) ? prepared : await startLogin()
  if (!start.ok) return start
  let cred
  try {
    cred = await navigator.credentials.get({
      publicKey: { challenge: fromB64(start.challenge), rpId: start.rpId, userVerification: "required", timeout: 60000 },
    })
  } catch {
    return { ok: false, error: phoneLoginOnHere()
      ? "Cancelled. Try again, or use your password."
      : "Not set up on this phone yet. Log in with your password, then turn it on in Profile." }
  }
  const r = cred.response
  const d = await post({
    action: "passkeyLogin", id: toB64(cred.rawId), clientDataJSON: toB64(r.clientDataJSON),
    authenticatorData: toB64(r.authenticatorData), signature: toB64(r.signature),
  })
  if (d.ok) setFlag(true)
  else if (d.unknownKey) setFlag(false)
  return d
}

/* Older iPhones lack getAuthenticatorData(); dig it out of the wrapper. */
function authDataOf(r) {
  if (r.getAuthenticatorData) return r.getAuthenticatorData()
  const b = new Uint8Array(r.attestationObject)
  const key = [0x68, ...Array.from("authData", c => c.charCodeAt(0))]
  for (let i = 0; i < b.length - 12; i++) {
    if (!key.every((k, j) => b[i + j] === k)) continue
    const p = i + key.length
    if (b[p] === 0x58) return b.slice(p + 2, p + 2 + b[p + 1]).buffer
    if (b[p] === 0x59) return b.slice(p + 3, p + 3 + (b[p + 1] << 8 | b[p + 2])).buffer
  }
  throw new Error("no authData")
}

export async function setUpPhone(prepared) {
  const start = isFresh(prepared) ? prepared : await startSetup()
  if (!start.ok) return start
  try {
    const cred = await navigator.credentials.create({
      publicKey: {
        challenge: fromB64(start.challenge),
        rp: { id: start.rpId, name: "MSO Digital" },
        user: { id: fromB64(start.userId), name: start.username, displayName: start.name },
        pubKeyCredParams: [{ type: "public-key", alg: -7 }],
        authenticatorSelection: { authenticatorAttachment: "platform", residentKey: "required", requireResidentKey: true, userVerification: "required" },
        excludeCredentials: (start.existing || []).map(id => ({ type: "public-key", id: fromB64(id) })),
        attestation: "none",
        timeout: 60000,
      },
    })
    const d = await post({
      action: "passkeyRegister", token: getToken(), id: toB64(cred.rawId), device: deviceName(),
      clientDataJSON: toB64(cred.response.clientDataJSON), authenticatorData: toB64(authDataOf(cred.response)),
    })
    if (d.ok) setFlag(true)
    return d
  } catch (e) {
    if (e?.name === "InvalidStateError") { setFlag(true); return { ok: true, already: true } }
    if (e?.name === "NotAllowedError") return { ok: false, cancelled: true, error: "Cancelled. Nothing was changed." }
    return { ok: false, error: "This phone couldn't be set up. Check that it has a screen lock, then try again." }
  }
}

export const listPhones = () => post({ action: "getPasskeys", token: getToken() })
export async function removePhone(id, isLast) {
  const d = await post({ action: "removePasskey", token: getToken(), id })
  if (d.ok && isLast) setFlag(false)
  return d
}
