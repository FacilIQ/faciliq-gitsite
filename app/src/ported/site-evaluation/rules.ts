/*
 * Client rules of the classic Site Evaluation page (site-audit-merge static/script.js), as pure
 * functions: which sub-questions show, answer colours, the photo-and-comment reminder, the budget
 * variance, and the payload types the Maestro (action=siteEval) returns.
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
  siteStaffNames: string
  notes: string
  passFailTotals: string
  instructionUrl: string
  showInstructions: boolean
  mode: 'v3' | 'v2' | 'v1'
  nav: { index: number; total: number; sections: Array<{ index: number; header: string }> } | null
  sections: Section[]
  needsSection: boolean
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

/** Question types the classic page watches for the "Include photo and brief comments" reminder. */
const REMINDER_TYPES = ['yesNoNa', 'passFailNa', 'yesNo', 'passFail', 'goodFairPoor', 'satisfactoryUnsatisfactoryNa']

/**
 * The classic reminder (checkPhotoRequirement): a negative answer on one of those types, no photos
 * yet, and no visible sub-question. It is a reminder only; the classic save block is switched off.
 */
export function needsPhotoReminder(q: Question, answerLabel: string, hasVisibleChild: boolean): boolean {
  if (!REMINDER_TYPES.includes(q.answerKey)) return false
  if (!['No', 'Fail', 'Poor', 'Unsatisfactory'].includes(answerLabel)) return false
  return q.photos.length === 0 && !hasVisibleChild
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
