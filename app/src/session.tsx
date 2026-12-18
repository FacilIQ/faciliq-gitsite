/*
 * The caller's session, fetched once and shared. Ported from the BlueStep GitSite pattern.
 *
 * It is also the gate: the app renders NOTHING but the sign-in screen until this says
 * the visitor is signed in, whether that is false on arrival or becomes false an hour
 * later. This is presentation, not security: the Maestro runs as the signed-in user
 * and the platform's permissions decide what comes back.
 */
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { ApiError, detectRefusal, getSession, logout, onSessionLost, type Session, type SessionRefusal } from './api'
import { setClassicOrigin } from './lib/classic'
import { setClassicSite } from './lib/platformPages'
import { loadManifests } from './lib/manifest'

interface SessionState {
  session: Session | null
  loading: boolean
  /** Set when the session could not be read at all, not the same as "signed out". */
  error: string
  signedOut: boolean
  /** Signed in, but the platform wants something first (usually: choose your own password). */
  refusal: SessionRefusal | null
  /** Re-probe the session. What the gates call once they have signed someone in. */
  reload: () => void
  /** End the session on the platform, then drop to the gate without a page load. */
  signOut: () => void
  setRefusal: (refusal: SessionRefusal | null) => void
}

const INITIAL: Omit<SessionState, 'reload' | 'signOut' | 'setRefusal'> = {
  session: null,
  loading: true,
  error: '',
  signedOut: false,
  refusal: null,
}

const Ctx = createContext<SessionState>({ ...INITIAL, reload: () => {}, signOut: () => {}, setRefusal: () => {} })

const RELOADED_KEY = 'faciliq.restoredTabReload'

async function signedInOnSecondLook(): Promise<boolean> {
  await new Promise(r => setTimeout(r, 300))
  try {
    return (await getSession()).loggedIn === true
  } catch {
    return false
  }
}

/** Reloads a duplicated / back-forward tab once (per 30 s); true when it did. */
function reloadRestoredTabOnce(): boolean {
  try {
    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
    if (nav?.type !== 'back_forward') return false
    const last = Number(sessionStorage.getItem(RELOADED_KEY) || 0)
    if (Date.now() - last < 30000) return false
    sessionStorage.setItem(RELOADED_KEY, String(Date.now()))
    location.reload()
    return true
  } catch {
    return false
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState(INITIAL)
  // Bumping this re-runs the probe, so every path through "load the session" is identical.
  const [attempt, setAttempt] = useState(0)

  const reload = useCallback(() => {
    setState(s => ({ ...s, loading: true, error: '', signedOut: false, refusal: null }))
    setAttempt(n => n + 1)
  }, [])

  // Ask the platform again after logout: ending a Temporary Login signs the super back in (as classic
  // does). Then reload the page, so nothing read as the temporary user stays in memory.
  const signOut = useCallback(() => {
    logout()
      .then(() => getSession())
      .then(s => {
        if (s.loggedIn) location.reload()
        else setState({ ...INITIAL, loading: false, signedOut: true })
      })
      .catch(() => setState({ ...INITIAL, loading: false, signedOut: true }))
  }, [])

  const setRefusal = useCallback((refusal: SessionRefusal | null) => {
    setState(s => ({ ...s, loading: false, refusal, signedOut: refusal ? false : s.signedOut }))
  }, [])

  /* Signed out, or refused? Both look signed out. Ask the platform which. */
  const settleSignedOut = useCallback(async (isCurrent: () => boolean) => {
    // A duplicated or restored tab is drawn from the browser's saved copy of the page, and its first
    // session check can come back signed out while the session is fine (a refresh then loads). Ask
    // once more; if a restored tab is still refused, reload it once before showing the sign-in screen.
    if (await signedInOnSecondLook()) {
      if (isCurrent()) setAttempt(n => n + 1)
      return
    }
    if (isCurrent() && reloadRestoredTabOnce()) return
    const refusal = await detectRefusal()
    if (!isCurrent()) return
    setState({ ...INITIAL, loading: false, signedOut: !refusal, refusal })
  }, [])

  useEffect(() => {
    let alive = true
    getSession()
      .then(async session => {
        if (!alive) return
        // The org's classic host and form manifests come from the Maestro: none are built in.
        setClassicOrigin(session.classicOrigin)
        setClassicSite(session.classicSite)
        if (!session.loggedIn) {
          void settleSignedOut(() => alive)
          return
        }
        await loadManifests(session.manifestVersion)
        if (!alive) return
        setState({ session, loading: false, error: '', signedOut: false, refusal: null })
      })
      .catch((e: unknown) => {
        if (!alive) return
        const err = e instanceof ApiError ? e : null
        if (err?.needsLogin) {
          void settleSignedOut(() => alive)
          return
        }
        setState({ ...INITIAL, loading: false, error: err?.message || 'Could not read your session.' })
      })
    return () => {
      alive = false
    }
  }, [attempt, settleSignedOut])

  /* A session can die mid-use; whichever call finds out announces it, and this shows the gate. */
  useEffect(() => {
    let checking = false
    return onSessionLost(() => {
      setState(s => (s.signedOut || s.refusal ? s : { ...INITIAL, loading: false, signedOut: true }))
      if (checking) return
      checking = true
      void detectRefusal().then(refusal => {
        checking = false
        if (refusal) setState(s => (s.signedOut ? { ...INITIAL, loading: false, refusal } : s))
      })
    })
  }, [])

  /*
   * Keep the session alive while the app is open, as the classic site's /b/sessionKeep script does:
   * ping /keep-alive every 10 minutes, when the tab becomes visible again, and when the page comes
   * back from the back/forward cache. A redirect (to the login page), 401 or 403 means the session
   * is gone: stop pinging. Only while signed in.
   */
  const signedIn = !!state.session && !state.signedOut && !state.refusal
  useEffect(() => {
    if (!signedIn) return
    let stopped = false
    const ping = () => {
      if (stopped) return
      fetch('/keep-alive', { credentials: 'same-origin', cache: 'no-store', redirect: 'manual' })
        .then(res => {
          const url = String(res.url || '')
          if (res.type === 'opaqueredirect' || url.includes('/shared/login/') || res.status === 401 || res.status === 403 || (res.status >= 300 && res.status < 400)) stopped = true
        })
        .catch(() => {})
    }
    const timer = window.setInterval(ping, 10 * 60 * 1000)
    const onVisible = () => { if (document.visibilityState === 'visible') ping() }
    const onShow = (e: PageTransitionEvent) => { if (e.persisted) ping() }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('pageshow', onShow)
    return () => {
      stopped = true
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('pageshow', onShow)
    }
  }, [signedIn])

  return <Ctx.Provider value={{ ...state, reload, signOut, setRefusal }}>{children}</Ctx.Provider>
}

export const useSession = () => useContext(Ctx)
