// Unsaved edits of a site evaluation against what the page loaded and what is stored now. Pure.
//
// One flat key per value: a header field by its name, an answer as `<question id>.<key>`. The Maestro
// compares `seen` (the loaded values of the edited keys) and refuses a key that holds something else now.

import type { AnswerEdit, Question, Section, SiteEvalPayload } from './rules'

export interface HeaderEdit { visitDate?: string; evaluationMonth?: string; siteStaffNames?: string; notes?: string }
type Flat = Record<string, unknown>

const same = (a: unknown, b: unknown) => (a === null || a === undefined ? '' : a) === (b === null || b === undefined ? '' : b)

export function flatten(header: HeaderEdit, edits: Record<string, AnswerEdit>): Flat {
  const out: Flat = { ...header }
  for (const id of Object.keys(edits)) for (const k of Object.keys(edits[id])) out[id + '.' + k] = edits[id][k as keyof AnswerEdit]
  return out
}

export function unflatten(flat: Flat): { header: HeaderEdit; edits: Record<string, AnswerEdit> } {
  const header: Flat = {}
  const edits: Record<string, Flat> = {}
  for (const key of Object.keys(flat)) {
    const at = key.lastIndexOf('.')
    if (at < 0) header[key] = flat[key]
    else (edits[key.slice(0, at)] ||= {})[key.slice(at + 1)] = flat[key]
  }
  return { header: header as HeaderEdit, edits: edits as Record<string, AnswerEdit> }
}

export function questionById(data: SiteEvalPayload, id: string): Question | null {
  const inQuestions = (list: Question[]): Question | null => {
    for (const q of list) {
      const hit = q.id === id ? q : inQuestions(q.children)
      if (hit) return hit
    }
    return null
  }
  const inSections = (list: Section[]): Question | null => {
    for (const s of list) {
      const hit = inQuestions(s.questions) || inSections(s.subSections)
      if (hit) return hit
    }
    return null
  }
  return inSections(data.sections)
}

/** What the page loaded for `key`; undefined when the page does not hold it. */
export function loadedValue(data: SiteEvalPayload, key: string): unknown {
  const at = key.lastIndexOf('.')
  if (at < 0) return key === 'evaluationMonth' ? data.month?.value ?? '' : (data as unknown as Flat)[key] ?? ''
  const q = questionById(data, key.slice(0, at))
  if (!q) return undefined
  const k = key.slice(at + 1)
  if (k === 'actual' || k === 'budgetGoal') return q.budget?.[k] ?? null
  if (k === 'percentageVariance') return q.budget?.variance ?? null
  return (q as unknown as Flat)[k]
}

/** The page's data with `flat` as the stored values (a save that went through, before it is read again). */
export function withStored(data: SiteEvalPayload, flat: Flat): SiteEvalPayload {
  const { header, edits } = unflatten(flat)
  const question = (q: Question): Question => {
    const e = edits[q.id]
    const children = q.children.map(question)
    if (!e) return { ...q, children }
    const budget = q.budget && {
      actual: e.actual !== undefined ? e.actual : q.budget.actual,
      budgetGoal: e.budgetGoal !== undefined ? e.budgetGoal : q.budget.budgetGoal,
      variance: e.percentageVariance !== undefined ? e.percentageVariance : q.budget.variance,
    }
    return { ...q, children, budget, answer: e.answer ?? q.answer, comments: e.comments ?? q.comments, flag: e.flag ?? q.flag }
  }
  const section = (s: Section): Section => ({ ...s, questions: s.questions.map(question), subSections: s.subSections.map(section) })
  const { evaluationMonth, ...rest } = header
  return {
    ...data,
    ...rest,
    month: data.month && evaluationMonth !== undefined ? { ...data.month, value: evaluationMonth } : data.month,
    sections: data.sections.map(section),
  }
}

/** The edits worth sending (not back at what was loaded), and what was loaded for them. */
export function toSend(flat: Flat, base: Flat): { values: Flat; seen: Flat } {
  const values: Flat = {}
  const seen: Flat = {}
  for (const k of Object.keys(flat)) {
    if (k in base && same(flat[k], base[k])) continue
    values[k] = flat[k]
    if (k in base) seen[k] = base[k] ?? null
  }
  return { values, seen }
}

const BUDGET = ['actual', 'budgetGoal', 'percentageVariance']

/**
 * The percentage is worked out from Actual and Budget/Goal, so a change to one of the three sends and
 * compares all three: two people changing one number each would store a percentage neither saw.
 */
export function withBudget(send: { values: Flat; seen: Flat }, flat: Flat, base: Flat, loaded: (key: string) => unknown): { values: Flat; seen: Flat } {
  const out = { values: { ...send.values }, seen: { ...send.seen } }
  const ids = new Set(Object.keys(send.values).filter(k => BUDGET.some(b => k.endsWith('.' + b))).map(k => k.slice(0, k.lastIndexOf('.'))))
  ids.forEach(id => BUDGET.forEach(b => {
    const key = id + '.' + b
    if (key in out.values) return
    const was = key in base ? base[key] : loaded(key)
    if (was === undefined) return
    out.values[key] = key in flat ? flat[key] : was
    out.seen[key] = was ?? null
  }))
  return out
}

/** The refused keys the user chooses between: not the percentage, when a number it comes from is there too. */
export function choosable(now: Flat): string[] {
  return Object.keys(now).filter(k => !k.endsWith('.percentageVariance') || !BUDGET.slice(0, 2).some(b => k.slice(0, k.lastIndexOf('.')) + '.' + b in now))
}

/** Edits made while a save was running: what is in `now` and was not sent as it stands. */
export function stillUnsaved(now: Flat, sent: Flat): Flat {
  const out: Flat = {}
  for (const k of Object.keys(now)) if (!(k in sent) || !same(now[k], sent[k])) out[k] = now[k]
  return out
}
