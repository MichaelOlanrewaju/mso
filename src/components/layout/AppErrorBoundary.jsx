import React from "react"

/* Without this, any error while rendering a page unmounts the whole React tree and the screen goes
   completely white until the app is closed and reopened. This catches it, reloads once automatically
   when the cause is a stale build (a page file that no longer exists after an update), and otherwise
   shows a way back. */
const isChunkError = e => /Loading chunk|dynamically imported module|Importing a module script failed|error loading dynamically/i.test(String(e && (e.message || e)))
const FLAG = "mso_chunk_reload"

export function reloadOnceForNewBuild() {
  try {
    if (sessionStorage.getItem(FLAG)) return false
    sessionStorage.setItem(FLAG, String(Date.now()))
  } catch { return false }
  window.location.reload()
  return true
}

export default class AppErrorBoundary extends React.Component {
  state = { error: null }
  static getDerivedStateFromError(error) { return { error } }
  componentDidCatch(error) {
    console.error("[MSO] page crashed:", error)
    if (isChunkError(error)) reloadOnceForNewBuild()
  }
  componentDidUpdate(prev) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null })
  }
  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="flex min-h-screen items-center justify-center bg-pagebg px-5">
        <div className="w-full max-w-[400px] rounded-[22px] border border-border bg-white p-7 text-center shadow-card">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-amber-light text-[20px] text-amber"><i className="bi bi-exclamation-triangle" /></div>
          <h1 className="m-0 text-[18px] font-extrabold text-ink">This page didn't load</h1>
          <p className="mt-2 text-[13px] leading-relaxed text-ink-3">Nothing has been lost. Reload to try again, or go back to your dashboard.</p>
          <div className="mt-5 flex justify-center gap-2.5">
            <button type="button" onClick={() => window.location.reload()} className="rounded-[11px] px-5 py-2.5 text-[13px] font-bold text-white" style={{ background: "var(--brand-gradient-btn)" }}>Reload</button>
            <button type="button" onClick={() => { window.location.href = "/select" }} className="rounded-[11px] border border-border px-5 py-2.5 text-[13px] font-bold text-ink-2">Home</button>
          </div>
        </div>
      </div>
    )
  }
}
