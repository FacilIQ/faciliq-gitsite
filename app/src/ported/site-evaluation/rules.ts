/*
 * Client rules of the classic Site Evaluation page (site-audit-merge static/script.js), as pure
 * functions: which sub-questions show, answer colours, required responses (static/requirements.js),
 * the budget variance, and the payload types the Maestro (action=siteEval) returns.
 */

export interface Option {
  value: string
  label: string
}

export interface Photo {
  id: string
  name: string
  url: string
  thumb: string
}

export type ReqItem = 'photo' | 'comment' | 'action'

/** Each item's setting ("positive" / "negative" / "any" answers; "" = not required), and whether the question has an action item. */
export type Requirements = Record<ReqItem, string> & { hasAction: boolean }

export interface Question {
  id: string
  parentEntryId: string
  /** The question text; may carry the template's financial-data markup. */
  text: string
  hint: string
  weight: number | null
  type: string
  answerKey: string
  input: 'radio' | 'select' | 'none'
  options: Option[]
  answer: string
  flag: boolean
  comments: string
  negativeOnly: boolean
  tags: string[]
  budget: { actual: number | null; budgetGoal: number | null; variance: number | null } | null
  photos: Photo[]
  /** Required responses; null when this question needs nothing (also once the evaluation is submitted). */
  required?: Requirements | null
  children: Question[]
}

export interface Section {
  id: string
  header: string
  subHeader: string
  correct: number
  possible: number
  freeform: boolean
  questions: Question[]
  subSections: Section[]
}

export interface Signed {
  signed: boolean
  by: string
  at: string
}

export interface SiteEvalPayload {
  id: string
  propertyId: string
  propertyName: string
  title: string
  reportCreatedBy: string
  location: string
  visitDate: string
  /** Evaluation month: the saved "yyyy-MM" with its choices, or its text once completed; null when the org has no such field. */
  month?: { value: string; text: string; choices: Option[] } | null
  siteStaffNames: string
  notes: string
  passFailTotals: string
  instructionUrl: string
  showInstructions: boolean
  mode: 'v3' | 'v2' | 'v1'
  nav: { index: number; total: number; sections: Array<{ index: number; header: string }> } | null
  sections: Section[]
  needsSection: boolean
  /** Section by section: a question in another section has a required response, so Submit is done from All Sections View. */
  requiredOffPage?: boolean
  allQuestionsGenerated: boolean
  complete: Signed
  submitted: Signed
  approvalMode: string
  canEdit: boolean
  canSubmit: boolean
  templateAuditId: string
  actionItems: { columns: string[]; rows: string[][]; ids?: string[] }
  actionItemGroups: Option[]
}

/** One question's unsaved edits. */
export interface AnswerEdit {
  answer?: string
  comments?: string
  flag?: boolean
  actual?: number | null
  budgetGoal?: number | null
  percentageVariance?: number | null
}

const POSITIVE = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'Yes', 'Good', 'Fair', 'Pass', 'Satisfactory']
const NEUTRAL = ['NA', 'N/A']

/**
 * The classic page's rule (applySubQuestionVisibility), by the chosen option's label: a positive
 * answer shows the sub-questions that are not negative-response questions, a negative one shows
 * only those, N/A shows none. With no answer the sub-questions stay hidden (v3.ts / versionTwo.ts).
 */
export function responseClass(label: string): 'positive' | 'negative' | 'neutral' | null {
  const t = label.trim()
  if (!t) return null
  if (POSITIVE.includes(t)) return 'positive'
  if (NEUTRAL.includes(t)) return 'neutral'
  return 'negative'
}

export function childVisible(parentClass: ReturnType<typeof responseClass>, child: Question): boolean {
  if (parentClass === null || parentClass === 'neutral') return false
  if (parentClass === 'positive') return !child.negativeOnly
  return child.negativeOnly
}

export function labelOf(q: Question, value: string): string {
  return q.options.find(o => o.value === value)?.label || ''
}

/** Answer colour classes (applyColorStyling), by label. */
export function answerTone(label: string): 'positive' | 'negative' | '' {
  if (['Yes', 'Pass', 'Good', 'Satisfactory'].includes(label)) return 'positive'
  if (['No', 'Fail', 'Poor', 'Unsatisfactory'].includes(label)) return 'negative'
  return ''
}

// ---- required responses (classic static/requirements.js; the Maestro checks Submit by the same rules)

export const REQ_MESSAGES: Record<ReqItem, string> = {
  photo: 'A photo is required for this answer.',
  comment: 'A comment is required for this answer.',
  action: 'An action item is required for this answer.',
}
const REQ_ITEMS: ReqItem[] = ['photo', 'comment', 'action']
const SCALE_MAX: Record<string, number> = { scaleOneFive: 5, scaleZeroFive: 5, scaleOneTen: 10, scaleZeroTen: 10 }
const REQ_POSITIVE = ['yes', 'pass', 'good', 'fair', 'satisfactory']
const REQ_NEGATIVE = ['no', 'fail', 'poor', 'unsatisfactory']

/** An answer for the required responses: scales split at half; N/A, Flag and no answer are neither (null). */
export function classifyAnswer(type: string, label: string): 'positive' | 'negative' | null {
  const t = label.trim().toLowerCase()
  if (!t || type === 'commentOnly') return null
  if (SCALE_MAX[type]) {
    const n = Number(t)
    if (!isFinite(n)) return null
    return n <= SCALE_MAX[type] / 2 ? 'negative' : 'positive'
  }
  if (REQ_POSITIVE.includes(t)) return 'positive'
  if (REQ_NEGATIVE.includes(t)) return 'negative'
  return null
}

/** What a question still needs, with its unsaved edits applied. */
export function missingItems(q: Question, edit: AnswerEdit | undefined): ReqItem[] {
  const req = q.required
  if (!req) return []
  const cls = classifyAnswer(q.type, labelOf(q, edit?.answer !== undefined ? edit.answer : q.answer))
  if (!cls) return []
  const comments = edit?.comments !== undefined ? edit.comments : q.comments
  const have: Record<ReqItem, boolean> = { photo: q.photos.length > 0, comment: comments.trim() !== '', action: req.hasAction }
  return REQ_ITEMS.filter(i => (req[i] === 'any' || req[i] === cls) && !have[i])
}

/** The showing questions still missing a required item, in page order. */
export function pendingRequirements(sections: Section[], edits: Record<string, AnswerEdit>): Array<{ q: Question; missing: ReqItem[] }> {
  const out: Array<{ q: Question; missing: ReqItem[] }> = []
  const walk = (q: Question) => {
    const edit = edits[q.id]
    const missing = missingItems(q, edit)
    if (missing.length) out.push({ q, missing })
    const cls = q.input === 'none' ? null : responseClass(labelOf(q, edit?.answer !== undefined ? edit.answer : q.answer))
    q.children.forEach(c => { if (childVisible(cls, c)) walk(c) })
  }
  const walkSection = (s: Section) => {
    s.questions.forEach(walk)
    s.subSections.forEach(walkSection)
  }
  sections.forEach(walkSection)
  return out
}

/** calculateBudgetVariance: ((actual − budget) / budget) × 100, two decimals; null when budget is 0. */
export function variance(actual: number | null, budget: number | null): number | null {
  const a = actual || 0
  const b = budget || 0
  if (b === 0) return null
  return Number((((a - b) / b) * 100).toFixed(2))
}

/** Visible questions without an answer (the classic completion check), with the edits applied. */
export function unansweredCount(sections: Section[], current: (q: Question) => string): number {
  let n = 0
  const walk = (qs: Question[], visible: boolean) => {
    for (const q of qs) {
      if (!visible) continue
      const value = current(q)
      if (q.input !== 'none' && !value) n++
      const cls = q.input === 'none' ? null : responseClass(labelOf(q, value))
      q.children.forEach(c => walk([c], childVisible(cls, c)))
    }
  }
  const walkSection = (s: Section) => {
    walk(s.questions, true)
    s.subSections.forEach(walkSection)
  }
  sections.forEach(walkSection)
  return n
}
