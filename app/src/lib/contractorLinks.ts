import { BASENAME } from './base'

/*
 * Staff links to a contractor record in the SPA (/contractors/<recordId>), built from the record id
 * a payload already carries (a Contractors list row, a vendor row, an approval card, a pending
 * item's decision key), never from the shape of a classic URL.
 */

/** Router path for a contractor record, or "" without an id. */
export function contractorPath(id: string | null | undefined): string {
  const v = String(id ?? '').trim()
  return v ? `/contractors/${encodeURIComponent(v)}` : ''
}

/** Full href (with the /spa basename) so new-tab and copied links keep working. */
export function contractorHref(id: string | null | undefined): string {
  const path = contractorPath(id)
  return path ? BASENAME + path : ''
}

/** The contractor record id in a pending vendor approval's decision key (`contractor|<id>|<sig>|`). */
export function contractorIdFromDecisionKey(key: string | null | undefined): string {
  const parts = String(key ?? '').split('|')
  return parts[0] === 'contractor' && parts[1] ? parts[1].trim() : ''
}
