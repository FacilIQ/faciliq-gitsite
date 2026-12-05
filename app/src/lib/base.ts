// The platform serves the app only at "/" and under "/spa/" (no fallback for other root paths), so
// routes live under /spa/ in the built site and a reload or shared link keeps working. In dev the
// Vite base is "/" and there is no prefix.
export const BASENAME = import.meta.env.BASE_URL.replace(/\/$/, '')

/** A window.location pathname as the router sees it (basename removed). */
export function stripBase(pathname: string): string {
  if (BASENAME && (pathname === BASENAME || pathname.startsWith(BASENAME + '/'))) {
    return pathname.slice(BASENAME.length) || '/'
  }
  return pathname
}
