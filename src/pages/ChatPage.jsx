import { toLocalISO } from "../utils/dateRange"
import React, { useEffect, useRef, useState, useCallback } from "react"
import BootStall from "../components/ui/BootStall"
import { canViewBankDeposits } from "../hooks/useBankDeposits"
import { getStation } from "../config/stations"
import { useNavigate } from "react-router-dom"
import SafeAreaDebug from "../components/ui/SafeAreaDebug"
import { ToastProvider, useToast } from "../components/layout/ToastProvider"
import { useAuth, dashboardPathFor } from "../hooks/useAuth"
import { usePageTitle } from "../hooks/usePageTitle"
import { useConversations, useChat, useChatPresence } from "../hooks/useChat"
import { useStaff } from "../hooks/usePayroll"
import { useDriveImage } from "../hooks/useDriveImage"
import { compressImage } from "../utils/compressImage"
import ChatSidebar from "../components/chat/ChatSidebar"
/* The station comes from the signed-in user's session, not a build-time env
   var — one deployment serves both MSO and M&M. */
import { activeStation } from "../utils/station"

/* Bold @mentions in message text so a call-out stands out. */
function renderWithMentions(text, isMine) {
  if (!text) return text
  const parts = text.split(/(@[\w.\-@]+)/g)
  return parts.map((part, i) =>
    part.startsWith("@")
      ? <span key={i} className="font-extrabold" style={{ color: isMine ? "#fff" : "var(--brand-accent)" }}>{part}</span>
      : part
  )
}

const SCRIPT_URL = import.meta.env.VITE_SCRIPT_URL

// The app's signature navy→violet gradient, reused here from Dip/Sales/
// Payroll so Chat reads as part of the same product instead of a bolted-on
// generic messenger.

function timeLabel(iso) {
  if (!iso) return ""
  const d = new Date(iso)
  const now = new Date()
  if (d.toDateString() === now.toDateString())
    return d.toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit", hour12: true })
  return d.toLocaleDateString("en-NG", { day: "numeric", month: "short" })
}

const AVATAR_COLORS = ["var(--brand-accent)","var(--brand-primary)","#16A34A","var(--brand-accent)","#DC2626","#7C3AED"]
function avatarColor(name) { return AVATAR_COLORS[(name||" ").charCodeAt(0) % AVATAR_COLORS.length] }
function initials(name) { return (name||"?").trim().split(" ").map(w=>w[0]).slice(0,2).join("").toUpperCase() }

function Avatar({ name, size = 38, ring = false, rounded }) {
  return (
    <div className="flex flex-shrink-0 items-center justify-center text-white"
      style={{
        width:size, height:size, background:avatarColor(name), fontSize:size*0.36, fontWeight:700,
        borderRadius: rounded || "50%",
        boxShadow: ring ? `0 0 0 2.5px #fff, 0 0 0 4px ${avatarColor(name)}33` : "none",
      }}>
      {initials(name)}
    </div>
  )
}

/* Image bubble — fetches bytes via useDriveImage */
function ImageBubble({ fileId, isMine }) {
  const { dataUri, status } = useDriveImage(fileId)
  const [lightbox, setLightbox] = useState(false)
  return (
    <>
      <div
        className={`overflow-hidden rounded-[16px] border ${isMine ? "border-white/25" : "border-border"}`}
        style={{ width:204, height:204, background:"#eef1f6", cursor:"pointer" }}
        onClick={() => dataUri && setLightbox(true)}
      >
        {dataUri
          ? <img src={dataUri} alt="" className="h-full w-full object-cover" />
          : <div className="flex h-full items-center justify-center">
              {status === "error"
                ? <i className="bi bi-image text-2xl text-ink-4" />
                : <span className="h-5 w-5 animate-spin-fast rounded-full border-2 border-cyan/20 border-t-cyan" />
              }
            </div>
        }
      </div>
      {lightbox && dataUri && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/85 p-4"
          onClick={() => setLightbox(false)}>
          <img src={dataUri} alt="" className="max-h-[85vh] max-w-full rounded-[16px] object-contain" />
        </div>
      )}
    </>
  )
}

/* Message bubble with long-press actions */
function Bubble({ msg, isMine, onEdit, onDelete, onDeleteForAll, onReply, onReact, onJumpTo, onPin, quoted, myUsername, canModerate, station }) {
  const [showActions, setShowActions] = useState(false)
  const pressTimer = useRef(null)

  const startPress = () => {
    pressTimer.current = setTimeout(() => setShowActions(true), 500)
  }
  const endPress = () => {
    if (pressTimer.current) clearTimeout(pressTimer.current)
  }

  return (
    <>
      <div className={`flex w-full min-w-0 items-end gap-2 ${isMine ? "flex-row-reverse" : "flex-row"}`}
        onMouseDown={startPress} onMouseUp={endPress} onMouseLeave={endPress}
        onTouchStart={startPress} onTouchEnd={endPress}>
        {!isMine && <Avatar name={msg.senderName} size={30} />}
        <div style={{ maxWidth:"78vw", background: isMine ? getStation(station).theme.gradientBtn : "#fff", boxShadow: isMine ? "0 3px 10px rgba(19,6,86,.22)" : "0 1px 3px rgba(19,6,86,.06)" }}
          className={`min-w-0 flex-shrink rounded-[18px] ${isMine ? "text-white" : "text-ink"}`}>
          {msg.deletedForEveryone ? (
            <div className="flex items-center gap-2 px-4 py-3">
              <i className={`bi bi-slash-circle text-[13px] ${isMine ? "text-white/60" : "text-ink-4"}`} />
              <span className={`text-[13.5px] italic ${isMine ? "text-white/70" : "text-ink-4"}`}>This message was deleted</span>
            </div>
          ) : (
          <>
          {/* Image */}
          {msg.imageFileId && (
            <div className="overflow-hidden rounded-[18px] p-1">
              <ImageBubble fileId={msg.imageFileId} isMine={isMine} />
            </div>
          )}
          {/* Quoted message being replied to */}
          {quoted && (
            <div onClick={() => onJumpTo && onJumpTo(quoted.messageId)}
              className={`mx-1 mt-1 max-w-full cursor-pointer overflow-hidden rounded-[13px] px-3 py-2 ${isMine ? "bg-white/15" : "bg-surface"}`}
              style={{ borderLeft: `3px solid ${isMine ? "rgba(255,255,255,0.6)" : avatarColor(quoted.senderName)}` }}>
              <div className="truncate text-[10.5px] font-extrabold" style={{ color: isMine ? "rgba(255,255,255,0.9)" : avatarColor(quoted.senderName) }}>
                {quoted.senderName}
              </div>
              <div className={`truncate text-[12px] ${isMine ? "text-white/70" : "text-ink-4"}`}>
                {quoted.text || (quoted.imageFileId ? "Photo" : "")}
              </div>
            </div>
          )}
          {/* Text */}
          {msg.text && (
            <div className="px-4 py-3">
              {!isMine && (
                <div className="mb-1 text-[11px] font-extrabold" style={{ color: avatarColor(msg.senderName) }}>
                  {msg.senderName}
                </div>
              )}
              <div className="whitespace-pre-wrap text-[14.5px] leading-relaxed" style={{ wordBreak:"break-word", overflowWrap:"anywhere" }}>{renderWithMentions(msg.text, isMine)}</div>
            </div>
          )}
          {/* Reaction chips */}
          {msg.reactions && Object.keys(msg.reactions).length > 0 && (
            <div className="flex flex-wrap gap-1 px-3 pb-2">
              {Object.entries(msg.reactions).map(([emo, users]) => (
                <button key={emo} type="button" onClick={() => onReact(msg.messageId, emo)}
                  className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-[12px] ${users.includes(myUsername) ? (isMine ? "bg-white/30" : "bg-cyan/15") : (isMine ? "bg-white/12" : "bg-surface")}`}>
                  <span>{emo}</span>
                  <span className={`text-[10.5px] font-bold ${isMine ? "text-white/80" : "text-ink-4"}`}>{users.length}</span>
                </button>
              ))}
            </div>
          )}
          {/* Footer */}
          <div className={`flex items-center justify-end gap-1.5 px-4 pb-2.5 text-[10px] ${isMine ? "text-white/60" : "text-ink-4"}`}>
            {msg.editedAt && <span className="italic">edited</span>}
            {timeLabel(msg.timestamp)}
            {isMine && (msg.pending
              ? <i className="bi bi-clock" />
              : msg.failed ? <i className="bi bi-exclamation-circle" style={{ color:"#fca5a5" }} />
              : <i className="bi bi-check2-all" style={{ color: "#7fd4ff" }} />
            )}
          </div>
          </>
          )}
        </div>
      </div>

      {/* Action sheet on long-press */}
      {showActions && (
        <div className="fixed inset-0 z-[500] flex items-end justify-center bg-black/30 p-4"
          onClick={() => setShowActions(false)}>
          <div className="w-full max-w-sm overflow-hidden rounded-[20px] bg-white shadow-xl"
            onClick={e => e.stopPropagation()}>
            <div className="border-b border-surface px-4 py-3 text-center text-[11.5px] text-ink-4 truncate">
              {msg.text || "Image"}
            </div>
            {/* Quick reactions */}
            <div className="flex items-center justify-around border-b border-surface px-3 py-2.5">
              {["👍","❤️","😂","😮","🙏","✅"].map(emo => (
                <button key={emo} type="button" className="rounded-full px-2 py-1 text-[22px] active:bg-surface"
                  onClick={() => { setShowActions(false); onReact(msg.messageId, emo) }}>
                  {emo}
                </button>
              ))}
            </div>
            <button type="button" className="flex w-full items-center gap-3 px-5 py-4 text-[14.5px] font-medium text-ink active:bg-surface"
              onClick={() => { setShowActions(false); onReply(msg) }}>
              <i className="bi bi-reply text-ink-4 w-5" /> Reply
            </button>
            {isMine && (
              <button type="button" className="flex w-full items-center gap-3 border-t border-surface px-5 py-4 text-[14.5px] font-medium text-ink active:bg-surface"
                onClick={() => { setShowActions(false); onEdit(msg) }}>
                <i className="bi bi-pencil text-ink-4 w-5" /> Edit Message
              </button>
            )}
            <button type="button"
              className="flex w-full items-center gap-3 border-t border-surface px-5 py-4 text-[14.5px] font-medium text-ink active:bg-surface"
              onClick={() => { setShowActions(false); onPin(msg.messageId, !msg.pinned) }}>
              <i className={`bi ${msg.pinned ? "bi-pin-angle-fill" : "bi-pin-angle"} text-ink-4 w-5`} />
              {msg.pinned ? "Unpin message" : "Pin message"}
            </button>
            {(isMine || canModerate) && (
              <button type="button"
                className="flex w-full items-center gap-3 border-t border-surface px-5 py-4 text-[14.5px] font-medium text-red active:bg-red-light"
                onClick={() => {
                  setShowActions(false)
                  if (window.confirm("Delete this message for everyone? This can't be undone.")) onDeleteForAll(msg.messageId)
                }}>
                <i className="bi bi-trash-fill text-red w-5" />
                Delete for everyone
              </button>
            )}
            <button type="button"
              className="flex w-full items-center gap-3 border-t border-surface px-5 py-4 text-[14.5px] font-medium text-red active:bg-red-light"
              onClick={() => { setShowActions(false); onDelete(msg.messageId) }}>
              <i className="bi bi-trash text-red w-5" />
              Delete for me
            </button>
            <button type="button"
              className="flex w-full items-center justify-center border-t border-surface py-4 text-[14.5px] font-semibold text-ink-4"
              onClick={() => setShowActions(false)}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </>
  )
}

function DateSep({ iso }) {
  const d = new Date(iso)
  const now = new Date()
  const diff = Math.floor((now - d) / 86400000)
  const label = diff === 0 ? "Today" : diff === 1 ? "Yesterday"
    : d.toLocaleDateString("en-NG", { weekday:"long", day:"numeric", month:"long" })
  return (
    <div className="my-4 flex items-center justify-center">
      <span className="rounded-full px-3.5 py-1 text-[10.5px] font-bold text-cyan-dark" style={{ background: "rgba(23,157,208,0.10)" }}>{label}</span>
    </div>
  )
}

/* ── Edit modal ─────────────────────────────────────────── */
function EditModal({ message, onSave, onClose, station }) {
  const [text, setText] = useState(message.text)
  return (
    <div className="fixed inset-0 z-[600] flex items-end justify-center bg-black/40 p-4"
      onClick={onClose}>
      <div className="w-full max-w-sm overflow-hidden rounded-[20px] bg-white shadow-xl"
        onClick={e => e.stopPropagation()}>
        <div className="border-b border-surface px-4 py-3.5 text-[13.5px] font-bold text-ink">Edit message</div>
        <div className="p-4">
          <textarea
            autoFocus rows={3}
            value={text} onChange={e => setText(e.target.value)}
            className="w-full resize-none rounded-[12px] border border-border px-3.5 py-3 text-[14px] text-ink outline-none focus:border-cyan"
          />
        </div>
        <div className="flex gap-2.5 border-t border-surface px-4 pb-4">
          <button type="button" onClick={onClose}
            className="flex-1 rounded-[11px] border border-border py-3 text-[13.5px] font-semibold text-ink-4">
            Cancel
          </button>
          <button type="button" onClick={() => onSave(text.trim())} disabled={!text.trim()}
            className="flex-1 rounded-[11px] py-3 text-[13.5px] font-bold text-white disabled:opacity-50" style={{ background: getStation(station).theme.gradientBtn }}>
            Save
          </button>
        </div>
      </div>
    </div>
  )
}

/* ── Conversation window ────────────────────────────────── */
function ConversationView({ auth, station, conversationId, conversationName, isGeneral, onBack, onConversationDeleted }) {
  const toast = useToast()
  const { status, messages, sending, sendMessage, editMessage, deleteMessage, deleteMessageForEveryone, reactToMessage, pinMessage, hideConversation } = useChat({
    username: auth.username, name: auth.name, conversationId, station,
  })
  const [draft, setDraft] = useState("")
  const [replyTo, setReplyTo] = useState(null)   // the message being replied to
  const [editingMsg, setEditingMsg] = useState(null)
  const [uploading, setUploading] = useState(false)
  const [showDeleteConv, setShowDeleteConv] = useState(false)
  const bottomRef = useRef(null)
  const inputRef = useRef(null)
  const imageInputRef = useRef(null)
  const prevLenRef = useRef(0)

  useEffect(() => {
    if (messages.length !== prevLenRef.current) {
      prevLenRef.current = messages.length
      bottomRef.current?.scrollIntoView({ behavior: messages.length <= 10 ? "auto" : "smooth" })
    }
  }, [messages])

  const handleSend = async () => {
    const text = draft.trim()
    if (!text || sending) return
    setDraft("")
    const replyToId = replyTo?.messageId || ""
    setReplyTo(null)
    await sendMessage({ text, replyToId })
    inputRef.current?.focus()
  }

  const msgRefs = useRef({})
  const handleJumpTo = messageId => {
    const el = msgRefs.current[messageId]
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" })
      /* brief highlight so the eye lands on it */
      el.style.transition = "background 0.3s"
      el.style.background = "rgba(23,157,208,0.12)"
      setTimeout(() => { el.style.background = "" }, 1200)
    }
  }
  const handleReact = (messageId, emoji) => reactToMessage(messageId, emoji)
  const handlePin = (messageId, pin) => pinMessage(messageId, pin)
  const handleDeleteForAll = messageId => deleteMessageForEveryone(messageId)
  const canModerate = ["supervisor", "gm", "owner", "ceo"].includes(String(auth.role || "").toLowerCase())

  const handleReply = msg => {
    setReplyTo(msg)
    inputRef.current?.focus()
  }

  const handleKey = e => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend() }
  }

  const handleImageChange = async e => {
    const file = e.target.files && e.target.files[0]
    if (!file) return
    setUploading(true)
    try {
      const reader = new FileReader()
      reader.onload = async ev => {
        try {
          const rawDataUrl = ev.target.result
          // compressImage takes (dataUrl, { maxDimension, quality }) and
          // resolves to { dataUrl, mimeType } — a previous version of this
          // called it with the wrong argument shape and sent the wrong
          // field name to the backend, so every image send silently failed.
          const { dataUrl: compressedDataUrl, mimeType } = await compressImage(rawDataUrl, { quality: 0.7, maxDimension: 1200 })
          const base64 = compressedDataUrl.split(",")[1]
          const now = toLocalISO(new Date())
          const res = await fetch(SCRIPT_URL, {
            method: "POST",
            headers: { "Content-Type": "text/plain" },
            body: JSON.stringify({
              action: "savePhoto", station,
              date: now, session: "Chat", subject: `chat__${Date.now()}`,
              base64, mimeType,
              username: auth.username,
            }),
          })
          const d = await res.json()
          if (d.ok && d.fileId) {
            await sendMessage({ imageFileId: d.fileId })
          } else {
            toast.showToast("Couldn't send image", d.error || "Please try again", "err")
          }
        } catch {
          toast.showToast("Couldn't send image", "Please try again", "err")
        } finally {
          setUploading(false)
        }
      }
      reader.readAsDataURL(file)
    } catch {
      setUploading(false)
      toast.showToast("Couldn't send image", "Please try again", "err")
    }
    e.target.value = ""
  }

  const handleEdit = msg => setEditingMsg(msg)
  const handleSaveEdit = async newText => {
    if (editingMsg) await editMessage(editingMsg.messageId, newText)
    setEditingMsg(null)
  }
  const handleDeleteMsg = async msgId => { await deleteMessage(msgId) }
  const handleDeleteConv = async () => {
    await hideConversation()
    onConversationDeleted()
  }

  /* Remember where the user was when they opened this chat, so we can draw a
     "new messages" divider. Captured once per mount from the last message that
     already existed; messages arriving afterwards fall below the divider. */
  const lastSeenRef = useRef(null)
  if (lastSeenRef.current === null && messages.length > 0) {
    /* the newest message that isn't mine and existed at open time */
    const theirs = messages.filter(m => m.senderUsername !== auth.username)
    lastSeenRef.current = theirs.length ? theirs[theirs.length - 1].timestamp : ""
  }

  const grouped = []
  let lastDay = ""
  let unreadDrawn = false
  messages.forEach(m => {
    const day = m.timestamp ? m.timestamp.slice(0,10) : ""
    if (day && day !== lastDay) { grouped.push({ type:"sep", day }); lastDay = day }
    /* First message newer than last-seen, from someone else → divider. */
    if (!unreadDrawn && lastSeenRef.current && m.timestamp > lastSeenRef.current
        && m.senderUsername !== auth.username) {
      grouped.push({ type:"unread" })
      unreadDrawn = true
    }
    grouped.push({ type:"msg", msg:m })
  })

  return (
    <div className="flex h-full w-full max-w-full flex-col overflow-hidden rounded-t-[22px] md:rounded-[22px]" style={{ boxShadow: "0 8px 30px rgba(15,23,42,.10)", maxWidth: "100vw" }}>
      {/* Header — brand gradient with a rounded lower edge, so Chat reads as
          part of the same product as the rest of the console. Uses the
          TOGGLED station's own colors, not the viewer's real session color —
          otherwise a GM viewing M&M chat would see it rendered in MSO's navy,
          which is exactly backwards. */}
      <div className="flex flex-shrink-0 items-center gap-3 rounded-b-[22px] px-4 pb-4" style={{ paddingTop: "max(var(--sat), 52px)", background: getStation(station).theme.gradientBtn }}>
        <button type="button" onClick={onBack}
          className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white active:bg-white/20">
          <i className="bi bi-arrow-left text-[15px]" />
        </button>
        {isGeneral
          ? <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-[14px] border border-white/20 bg-white/10 text-white">
              <i className="bi bi-people-fill text-[17px]" />
            </div>
          : <Avatar name={conversationName} size={44} ring />
        }
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <div className="truncate text-[16.5px] font-extrabold text-white">{conversationName}</div>
            {/* Persistent station badge — stays visible even deep inside a
                conversation, so switching back to the inbox isn't the only
                way to remember which station's chat this is. */}
            <span className="flex-shrink-0 rounded-full border border-white/25 bg-white/10 px-2 py-[1px] text-[9.5px] font-bold uppercase tracking-[0.4px] text-white/80">
              {getStation(station).short}
            </span>
          </div>
          <div className="text-[11.5px] text-white/55">{isGeneral ? `Everyone at ${getStation(station).name}` : "Direct message"}</div>
        </div>
        {!isGeneral && (
          <button type="button" onClick={() => setShowDeleteConv(true)}
            className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white/70 active:bg-white/20">
            <i className="bi bi-trash text-[13px]" />
          </button>
        )}
      </div>

      {/* Messages */}
      {(() => {
        const pinned = messages.filter(m => m.pinned)
        if (!pinned.length) return null
        const p = pinned[pinned.length - 1]
        return (
          <div onClick={() => handleJumpTo(p.messageId)}
            className="flex flex-shrink-0 cursor-pointer items-center gap-2 border-b border-surface bg-white px-4 py-2.5"
            style={{ borderLeft: "3px solid var(--brand-accent)" }}>
            <i className="bi bi-pin-angle-fill text-[13px]" style={{ color: "var(--brand-accent)" }} />
            <div className="min-w-0 flex-1">
              <div className="text-[10.5px] font-extrabold" style={{ color: "var(--brand-accent)" }}>
                Pinned{pinned.length > 1 ? ` · ${pinned.length}` : ""}
              </div>
              <div className="truncate text-[12.5px] text-ink-3">{p.text || (p.imageFileId ? "📷 Photo" : "")}</div>
            </div>
            <i className="bi bi-chevron-right text-ink-4 text-[12px]" />
          </div>
        )
      })()}
      <div className="min-w-0 flex-1 overflow-y-auto overflow-x-hidden px-4 py-5" style={{ background:"#F4F7FC", width:"100%", maxWidth:"100%" }}>
        {status === "loading" && (
          <div className="flex justify-center py-10">
            <span className="h-5 w-5 animate-spin-fast rounded-full border-2 border-cyan/20 border-t-cyan" />
          </div>
        )}
        {status === "ready" && messages.length === 0 && (
          <div className="mx-auto mt-10 max-w-[280px] rounded-[20px] bg-white p-6 text-center shadow-sm">
            <div className="mb-2.5 text-3xl">{isGeneral ? "👋" : "💬"}</div>
            <div className="text-[14px] font-bold text-ink">
              {isGeneral ? "Welcome to General" : `Chat with ${conversationName}`}
            </div>
            <div className="mt-1.5 text-[12.5px] leading-relaxed text-ink-4">
              {isGeneral ? "Station-wide group — everyone can see messages here." : "This is a private conversation."}
            </div>
          </div>
        )}
        <div className="flex w-full max-w-full flex-col gap-3 overflow-hidden">
          {grouped.map((item, i) => item.type === "sep"
            ? <DateSep key={`sep-${item.day}`} iso={item.day} />
            : item.type === "unread"
            ? <div key="unread" className="my-2 flex items-center gap-2">
                <div className="h-px flex-1" style={{ background: "var(--brand-accent)" }} />
                <span className="rounded-full px-3 py-0.5 text-[10.5px] font-bold text-white" style={{ background: "var(--brand-accent)" }}>New messages</span>
                <div className="h-px flex-1" style={{ background: "var(--brand-accent)" }} />
              </div>
            : <div key={item.msg.messageId || i} ref={el => { if (el) msgRefs.current[item.msg.messageId] = el }} className="w-full min-w-0 rounded-[18px]">
                <Bubble msg={item.msg}
                  isMine={item.msg.senderUsername === auth.username}
                  myUsername={auth.username}
                  station={station}
                  onEdit={handleEdit} onDelete={handleDeleteMsg} onReply={handleReply}
                  onReact={handleReact} onJumpTo={handleJumpTo} onPin={handlePin}
                  onDeleteForAll={handleDeleteForAll} canModerate={canModerate}
                  quoted={item.msg.replyToId ? messages.find(mm => mm.messageId === item.msg.replyToId) : null} />
              </div>
          )}
        </div>
        <div ref={bottomRef} />
      </div>

      {/* Composer — floating pill, elevated off the message background */}
      <div className="w-full flex-shrink-0 overflow-hidden px-3.5 pt-3" style={{ background:"#F4F7FC", paddingBottom:"max(14px, env(safe-area-inset-bottom))", maxWidth:"100vw" }}>
        <input ref={imageInputRef} type="file" accept="image/*" className="hidden" onChange={handleImageChange} />
        {replyTo && (
          <div className="mb-2 flex w-full items-center gap-2 overflow-hidden rounded-[13px] bg-white px-3 py-2" style={{ boxShadow: "0 2px 10px rgba(19,6,86,.07)", borderLeft: `3px solid ${avatarColor(replyTo.senderName)}` }}>
            <i className="bi bi-reply text-ink-4 text-[14px] flex-shrink-0" />
            <div className="min-w-0 flex-1 overflow-hidden">
              <div className="truncate text-[11px] font-extrabold" style={{ color: avatarColor(replyTo.senderName) }}>
                Replying to {replyTo.senderName}
              </div>
              <div className="truncate text-[12px] text-ink-4">{replyTo.text || (replyTo.imageFileId ? "Photo" : "")}</div>
            </div>
            <button type="button" onClick={() => setReplyTo(null)} className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full text-ink-4 active:bg-surface">
              <i className="bi bi-x-lg text-[12px]" />
            </button>
          </div>
        )}
        <div className="flex w-full items-end gap-2 overflow-hidden rounded-[18px] bg-white p-2 pl-3" style={{ boxShadow: "0 4px 18px rgba(19,6,86,.09)", minHeight: "56px" }}>
          {/* Image button */}
          <button type="button" onClick={() => imageInputRef.current?.click()} disabled={uploading}
            className="mb-0.5 flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-[12px] text-ink-4 disabled:opacity-50 active:bg-surface" style={{ background: "#F0F4F8" }}>
            {uploading
              ? <span className="h-4 w-4 animate-spin-fast rounded-full border-2 border-cyan/20 border-t-cyan" />
              : <i className="bi bi-image text-[16px]" />
            }
          </button>
          {/* Text input */}
          <textarea ref={inputRef} rows={1} value={draft}
            onChange={e => setDraft(e.target.value)} onKeyDown={handleKey}
            placeholder="Type a message…"
            className="max-h-32 min-w-0 flex-1 resize-none bg-transparent px-1 py-2.5 text-[14.5px] text-ink outline-none placeholder:text-ink-4"
            style={{ lineHeight:"1.5", wordBreak:"break-word", overflowWrap:"anywhere" }} />
          {/* Send button */}
          <button type="button" onClick={handleSend} disabled={!draft.trim() || sending}
            className="mb-0.5 flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-[12px] text-white disabled:opacity-30"
            style={{ background: getStation(station).theme.gradientBtn }}>
            <i className="bi bi-send-fill text-[14px]" />
          </button>
        </div>
      </div>

      {/* Edit modal */}
      {editingMsg && (
        <EditModal message={editingMsg} onSave={handleSaveEdit} onClose={() => setEditingMsg(null)} station={station} />
      )}

      {/* Delete conversation confirm */}
      {showDeleteConv && (
        <div className="fixed inset-0 z-[600] flex items-end justify-center bg-black/30 p-4"
          onClick={() => setShowDeleteConv(false)}>
          <div className="w-full max-w-sm overflow-hidden rounded-[20px] bg-white shadow-xl"
            onClick={e => e.stopPropagation()}>
            <div className="px-5 py-5">
              <div className="mb-1 text-[15.5px] font-bold text-ink">Delete this chat?</div>
              <div className="text-[13px] leading-relaxed text-ink-4">This will clear the conversation from your view only. {conversationName} will still have the messages.</div>
            </div>
            <div className="flex gap-2.5 border-t border-surface px-4 pb-5">
              <button type="button" onClick={() => setShowDeleteConv(false)}
                className="flex-1 rounded-[11px] border border-border py-3 text-[13.5px] font-semibold text-ink-4">
                Cancel
              </button>
              <button type="button" onClick={() => { setShowDeleteConv(false); handleDeleteConv() }}
                className="flex-1 rounded-[11px] bg-red py-3 text-[13.5px] font-bold text-white">
                Delete for me
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

/* ── Main page ───────────────────────────────────────────── */
function ChatInner() {
  const auth = useAuth({ requireAuth: true })
  const navigate = useNavigate()
  const toast = useToast()

  /* Which station THIS PAGE is viewing — local to Chat only, same pattern as
     Bank Deposits. Lets CEO/owner/GM (and Lanre specifically, by name) read
     either station's chat without touching their real assigned station
     anywhere else in the app. Everyone else just sees their own station,
     with no toggle. */
  /* Remembers the last station chosen, per person, so reopening Chat later
     doesn't silently reset back to their own assigned station every time —
     that felt like the toggle wasn't "sticking." */
  const stationMemoryKey = `chat_last_station_${auth.username || ""}`
  const [station, setStation] = useState(() => {
    try {
      const remembered = sessionStorage.getItem(stationMemoryKey)
      if (remembered === "mso" || remembered === "mrs") return remembered
    } catch {}
    return auth.station && auth.station !== "both" ? auth.station : "mso"
  })
  /* True only during the brief window between tapping the toggle and the
     new station's data arriving — used to show a clear loading state
     instead of the old station's conversations sitting there stale for a
     moment before being replaced. */
  const [switching, setSwitching] = useState(false)
  /* canViewBankDeposits already covers exactly this set: GM by role,
     CEO/owner, or a specifically named user (Lanre) regardless of their
     account role — reused here rather than duplicating the same logic. */
  const canSwitchStation = canViewBankDeposits(auth.username, auth.role)

  const handleStationSwitch = key => {
    if (key === station) return
    setSwitching(true)
    setStation(key)
    setActiveConv(null)
    try { sessionStorage.setItem(stationMemoryKey, key) } catch {}
    toast.showToast(`Switched to ${getStation(key).name}`, "Loading conversations…", "ok")
  }

  const { status: convStatus, conversations, onlineUsernames, refresh } = useConversations({ username: auth.username, station })
  const { staff } = useStaff(auth.username, station)
  /* Tell the backend we're here, so colleagues see our presence dot. */
  useChatPresence({ username: auth.username, active: Boolean(auth.user), station })

  // Once the new station's conversation list actually arrives, the
  // "switching" window is over — whatever state it lands in (ready or
  // error) is real data now, not stale leftovers from the prior station.
  useEffect(() => {
    if (switching && convStatus !== "loading") setSwitching(false)
  }, [switching, convStatus])
  const [activeConv, setActiveConv] = useState(null)
  /* Conversations opened this session — used to zero their badge optimistically
     until the backend's own count catches up on the next inbox refresh. */
  const [readLocally, setReadLocally] = useState(() => new Set())
  usePageTitle(`Chat — ${getStation(station).name}`)

  useEffect(() => {
    if (convStatus === "ready" && !activeConv && window.innerWidth >= 768) {
      setActiveConv({ conversationId:"general", name:"General", isGeneral:true })
    }
  }, [convStatus, activeConv])

  /* Once the server reports 0 unread for a conversation, drop our local
     override — from then on the backend is the single source of truth. */
  const conversationsForList = conversations.map(c =>
    readLocally.has(c.conversationId) ? { ...c, unread: 0 } : c
  )

  if (auth.loading || !auth.user) return <BootStall />

  /* Opening a chat clears its badge on the spot. The read cursor is written
     server-side by useChat, but the inbox only re-polls every 20s — without
     this the badge would linger on a chat you're actively reading. */
  const handleSelect = conv => {
    setActiveConv(conv)
    setReadLocally(prev => new Set(prev).add(conv.conversationId))
    refresh()
  }
  const handleConversationDeleted = () => { setActiveConv(null); refresh() }
  const mobileShowChat = Boolean(activeConv)

  return (
    // A real top margin instead of the interface running edge-to-edge —
    // the whole panel floats with rounded corners and a shadow, like a
    // card sitting on the app's background, rather than flat full-bleed
    // chrome. Bottom stays flush since the composer needs to sit right
    // above the OS home-indicator area, same as every other page.
    <div className="flex overflow-hidden bg-pagebg" style={{ height:"100dvh", paddingTop: "10px" }}>
      <SafeAreaDebug />
      {/* Inbox */}
      <div className={`flex-shrink-0 md:w-[320px] md:pl-3 ${mobileShowChat ? "hidden md:flex md:flex-col" : "flex w-full flex-col px-2.5"}`}
        style={{ height:"100%" }}>
        <ChatSidebar auth={auth} conversations={conversationsForList} convStatus={convStatus}
          staff={staff} onlineUsernames={onlineUsernames} activeConvId={activeConv?.conversationId}
          onSelect={handleSelect}
          onDashboard={() => navigate(dashboardPathFor({ role: auth.role, station: auth.station }))}
          stationToggle={canSwitchStation ? { station, onSwitch: handleStationSwitch } : null}
          switching={switching} />
      </div>
      {/* Chat window */}
      <div className={`flex-1 flex-col md:pr-3 ${mobileShowChat ? "flex px-2.5" : "hidden md:flex"}`} style={{ height:"100%" }}>
        {activeConv
          ? <ConversationView auth={auth} station={station} conversationId={activeConv.conversationId}
              conversationName={activeConv.name} isGeneral={activeConv.isGeneral}
              onBack={() => setActiveConv(null)} onConversationDeleted={handleConversationDeleted} />
          : <div className="flex flex-1 flex-col items-center justify-center gap-3 overflow-hidden rounded-[22px] bg-white text-center" style={{ boxShadow: "0 8px 30px rgba(15,23,42,.10)" }}>
              <div className="flex h-16 w-16 items-center justify-center rounded-[18px] text-white" style={{ background: getStation(station).theme.gradientBtn }}>
                <span className="text-[18px] font-extrabold">{getStation(station).short}</span>
              </div>
              <div className="text-[15px] font-bold text-ink">Staff Chat</div>
              <div className="text-[12.5px] text-ink-4">Select a conversation or tap a person to message</div>
            </div>
        }
      </div>
    </div>
  )
}

export default function ChatPage() {
  return (
    <ToastProvider>
      <ChatInner />
    </ToastProvider>
  )
}
