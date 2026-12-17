// What an unsaved edit becomes when the entry changed underneath it. Pure.
//
// A save sends the values the page loaded for the fields the user changed. The Maestro refuses it
// when one of those fields holds something else now, or can no longer be edited. The page then reads
// the entry again and sorts the user's changes against it: kept, clashing, or lost to a lock.

type Values = Record<string, unknown>

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

/** Refusals that mean the field is not the caller's to edit now. */
const LOCK_REASONS = ['read-only', 'hidden', 'calculated', 'locked', 'completed', 'cost-edit', 'workflow']

/** Refusals of the whole entry: nothing on it can be saved now. */
export const ENTRY_LOCK_CODES = ['COMPLETE', 'CANCELLED', 'READ_ONLY', 'CONVERTED']

/** `Could not set: a (locked), b (changed)` by key. */
export function refusals(detail: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const m of detail.matchAll(/([A-Za-z0-9_]+) \(([a-z-]+)\)/g)) out[m[1]] = m[2]
  return out
}

export function refusedFor(reasons: Record<string, string>): { changed: string[]; locked: string[] } {
  const keys = Object.keys(reasons)
  return { changed: keys.filter(k => reasons[k] === 'changed'), locked: keys.filter(k => LOCK_REASONS.includes(reasons[k])) }
}

export interface Rebased {
  /** The user's edits on top of the values stored now. */
  draft: Values
  /** Changed by the user and by someone else: the user picks. The draft holds the user's value. */
  clashes: string[]
  /** Changed by the user, locked since: the draft holds the stored value. */
  lost: string[]
}

/** `fresh`: the values stored now. `canEdit`: whether the user may still change a field. */
export function rebase(base: Values, draft: Values, fresh: Values, canEdit: (key: string) => boolean): Rebased {
  const out: Rebased = { draft: { ...fresh }, clashes: [], lost: [] }
  for (const key of Object.keys(draft)) {
    if (same(draft[key], base[key])) continue
    if (same(draft[key], fresh[key])) continue
    if (!canEdit(key)) out.lost.push(key)
    else {
      out.draft[key] = draft[key]
      if (!same(base[key], fresh[key])) out.clashes.push(key)
    }
  }
  return out
}

/** The saved values, keeping what the user typed while the save was running. */
export function keepTyping(saved: Values, sent: Values, now: Values): Values {
  const out = { ...saved }
  for (const key of Object.keys(now)) if (!same(now[key], sent[key])) out[key] = now[key]
  return out
}
