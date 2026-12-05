import { useEffect } from 'react'

/*
 * What the classic FacilIQ Home site script does on every page, for the signed-in SPA:
 *
 * - Login ping: GET /b/reportsEndpoint?action=trackLogin, at most once per tab every 10 minutes
 *   (same sessionStorage key and window as the classic snippet). The endpoint records the user's
 *   latest login for the Staff User Logins report and ignores a session it already has. A route
 *   change counts as a page view, as a page load does on classic.
 * - Bug report widget: the classic script tag (/b/faciliqBugReport), loaded once. The widget
 *   mounts its own button and posts to that endpoint; it holds no key.
 */

const PING_KEY = 'fiqLoginPing'
const PING_MS = 10 * 60 * 1000

function loginPing(): void {
  try {
    const last = Number(sessionStorage.getItem(PING_KEY) || 0)
    if (Date.now() - last < PING_MS) return
    sessionStorage.setItem(PING_KEY, String(Date.now()))
    fetch('/b/reportsEndpoint?action=trackLogin', { credentials: 'same-origin' }).catch(() => {})
  } catch {
    /* storage blocked: skip, as classic does */
  }
}

let bugReportLoaded = false

function loadBugReport(): void {
  if (bugReportLoaded) return
  bugReportLoaded = true
  const tag = document.createElement('script')
  tag.src = '/b/faciliqBugReport'
  tag.defer = true
  document.head.appendChild(tag)
}

/** Call from the signed-in frame with the current path. */
export function useShellPings(pathname: string): void {
  useEffect(() => {
    loadBugReport()
  }, [])
  useEffect(() => {
    loginPing()
  }, [pathname])
}
