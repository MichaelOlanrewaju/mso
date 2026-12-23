/* A random id for this phone, made by the app and kept on the phone. It says
   nothing about the person or the device; it only lets the server notice when
   two staff log in on the same one. */
const KEY = "mso_phone_id"

export function phoneId() {
  try {
    let id = localStorage.getItem(KEY)
    if (!id) {
      id = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, "0")).join("")
      localStorage.setItem(KEY, id)
    }
    return id
  } catch { return "" }
}

export function phoneName() {
  const ua = navigator.userAgent
  if (/iPhone/.test(ua)) return "iPhone"
  if (/iPad/.test(ua)) return "iPad"
  if (/Android/.test(ua)) return "Android phone"
  if (/Mac/.test(ua)) return "Mac"
  if (/Windows/.test(ua)) return "Windows computer"
  return "Phone"
}
