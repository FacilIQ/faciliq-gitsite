/*
 * Who the signed-in user may assign an action item to on a property: the classic "Assign to" list
 * (/b/notifications getEmails), which applies the unit heads' "Can send notes and action items to"
 * setting. The action item's post-save and the classic endpoints check again on save.
 */
export interface AssignablePerson {
  /** Personal Info entry id, as Assigned To holds it. */
  userId: string
  fullName: string
}

export async function assignablePeople(propertyId: string, linkedItemEntryId = 'actionItem'): Promise<AssignablePerson[]> {
  const res = await fetch('/b/notifications?' + new URLSearchParams({ action: 'getEmails', linkedItemEntryId, propertyId }), { credentials: 'same-origin' })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const list: unknown = await res.json()
  if (!Array.isArray(list)) throw new Error('Unexpected answer')
  return list.map(p => ({ userId: String(p.userId), fullName: String(p.fullName ?? '') }))
}
