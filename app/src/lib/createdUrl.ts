import { CLASSIC_ORIGIN } from './classic'

/**
 * The record link a create request answers (a Relate path such as /shared/relate/…), checked
 * before the SPA opens it: a path on this site, or an absolute https URL on this site or the
 * classic site. Anything else (another host, a `//host` link, a scheme such as javascript:) is
 * refused with ''.
 */
export function createdRecordUrl(raw: string, here: string = window.location.origin): string {
  const s = (raw || '').trim()
  if (!s || /[\s\\]/.test(s)) return ''
  if (s.startsWith('/')) return s.startsWith('//') ? '' : s
  let u: URL
  try {
    u = new URL(s)
  } catch {
    return ''
  }
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && u.origin === here)) return ''
  if (u.username || u.password) return ''
  return u.origin === here || u.origin === CLASSIC_ORIGIN ? s : ''
}
