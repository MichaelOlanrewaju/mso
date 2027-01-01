import { useCallback, useEffect, useRef, useState } from "react"
import { activeStation } from "../utils/station"
import { compressImage } from "../utils/compressImage"
import { getToken } from "../utils/session"
import { postWithProgress } from "../utils/postWithProgress"

const SCRIPT_URL = import.meta.env.VITE_SCRIPT_URL

/* A lean, read/write-only sibling of useSalesEntry's photo handling — same
   "savePhoto" action, same "getPhotos" lookup, same subject/session keying
   (subject = pump.id, session = "Morning"/"Evening") — so a photo captured
   here shows up on the Daily Summary exactly like one captured from the
   Pump Metres wizard. Deliberately does NOT pull in readings, submit,
   pumpLocks, attendants, or price-cutover handling: this page only takes
   and shows photos, nothing else, so none of that machinery is needed
   (or risked) here. */
export function usePumpEodPhotos(username) {
  const [status, setStatus] = useState("loading")
  const [existingPhotos, setExistingPhotos] = useState({}) // { [pumpId__session]: { session, fileId, submittedBy } }
  const isMounted = useRef(true)

  useEffect(() => {
    isMounted.current = true
    return () => {
      isMounted.current = false
    }
  }, [])

  const loadPhotos = useCallback(date => {
    if (!SCRIPT_URL) return
    setStatus("loading")
    const url = new URL(SCRIPT_URL)
    url.searchParams.set("action", "getPhotos")
    url.searchParams.set("station", activeStation())
    url.searchParams.set("date", date)
    fetch(url.toString(), { method: "GET", redirect: "follow" })
      .then(res => res.json())
      .then(d => {
        if (!isMounted.current) return
        if (!d.ok) {
          setStatus("error")
          return
        }
        const map = {}
        ;(d.photos || []).forEach(p => {
          map[`${p.subject}__${p.session}`] = { session: p.session, fileId: p.fileId, submittedBy: p.submittedBy, removalStatus: p.removalStatus || "" }
        })
        setExistingPhotos(map)
        setStatus("ready")
      })
      .catch(() => {
        if (isMounted.current) setStatus("error")
      })
  }, [])

  const savePhoto = useCallback(
    async (date, session, subject, dataUrl, mimeType, onProgress) => {
      let toSend = dataUrl
      let sendMime = mimeType || "image/jpeg"
      try {
        const compressed = await compressImage(dataUrl)
        toSend = compressed.dataUrl
        sendMime = compressed.mimeType
      } catch (e) {
        // fall back to the original image if compression fails for any reason
      }

      const base64 = toSend.split(",")[1]
      try {
        return await postWithProgress(
          SCRIPT_URL,
          { action: "savePhoto", station: activeStation(), username, date, session, subject, mimeType: sendMime, base64 },
          onProgress
        )
      } catch (e) {
        return { ok: false }
      }
    },
    [username]
  )

  /* Asks the GM or CEO to delete one uploaded photo. Approving it is the deletion. */
  const requestDelete = useCallback(async (fileId, reason) => {
    try {
      const res = await fetch(SCRIPT_URL, {
        method: "POST", headers: { "Content-Type": "text/plain" },
        body: JSON.stringify({ action: "saveEditRequest", station: activeStation(), username, token: getToken(), type: "eod_photo", targetId: fileId, reason }),
      })
      return await res.json()
    } catch {
      return { ok: false, error: navigator.onLine ? "Could not reach the server. Try again." : "No internet. Try again when you are connected." }
    }
  }, [username])

  return { status, existingPhotos, loadPhotos, savePhoto, requestDelete }
}
