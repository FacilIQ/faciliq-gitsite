/**
 * Origin of the classic Relate site, for pages that have no SPA route yet (opened in a new tab).
 *
 * No host is built in: the Maestro's session answer names the org's classic origin
 * (`session.classicOrigin`), and SessionProvider sets it here before any screen renders. Until
 * then the guess is the GitSite host without its leading "git" (the platform names a GitSite
 * host "git" + the classic host under bluestep.net), else this page's own origin.
 *
 * A live binding: read it when building a link, never copy it into a module-level constant.
 */
export let CLASSIC_ORIGIN = guessClassicOrigin(typeof location === 'undefined' ? '' : location.hostname)

export function guessClassicOrigin(hostname: string): string {
  const host = (hostname || '').toLowerCase()
  if (/^git[a-z0-9-]+\.bluestep\.net$/.test(host)) return 'https://' + host.slice(3)
  return typeof location === 'undefined' ? '' : location.origin
}

/** Use the Maestro's answer. Only an https origin with a host and nothing else is taken. */
export function setClassicOrigin(origin: unknown): void {
  if (typeof origin !== 'string') return
  const m = /^https:\/\/[a-z0-9.-]+(:\d+)?$/i.exec(origin.trim())
  if (m) CLASSIC_ORIGIN = m[0]
}
