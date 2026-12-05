import { useEffect, useState } from 'react'

/*
 * The company a contractor contact last worked in, for the Projects link in the nav. Kept in
 * sessionStorage (per tab, gone at sign-out of the browser session) and announced to listeners,
 * because sessionStorage itself is not reactive. Presentation only: the Maestro re-checks that
 * the caller is a contact of the company on every call.
 */

const KEY = 'faciliq.contractor.company'
const EVENT = 'faciliq:contractor-company'

export function lastCompany(): string {
  try {
    return sessionStorage.getItem(KEY) || ''
  } catch {
    return ''
  }
}

export function rememberCompany(id: string): void {
  const value = id.trim()
  if (!value || value === lastCompany()) return
  try {
    sessionStorage.setItem(KEY, value)
  } catch {
    // storage blocked: the nav just will not show Projects
  }
  window.dispatchEvent(new Event(EVENT))
}

/** The remembered company id, kept current as it changes. */
export function useLastCompany(): string {
  const [id, setId] = useState(lastCompany)
  useEffect(() => {
    const update = () => setId(lastCompany())
    window.addEventListener(EVENT, update)
    return () => window.removeEventListener(EVENT, update)
  }, [])
  return id
}

/** SPA path of a company's Projects page. */
export function contractorProjectsPath(id: string): string {
  return `/contractor/${encodeURIComponent(id)}/projects`
}
