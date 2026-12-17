import { displayText, formLabel, type Entry, type PropertyTabRules, type RecordForm } from '../../lib/fields'
import type { TabItem } from '../../ui'

/** The classic Information tab: the Property Information entry (view, and Edit for those who may). */
export const OVERVIEW = 'overview'
/** The classic Property Summary page: Budget Summary, the KPI cards and the budget table. */
export const SUMMARY_TAB = 'summary'
/** The classic Property Summary's asset tree and Property Actions: no tab of its own, opened from the Summary tab's Property Actions. */
export const ASSETS_TAB = 'asset-summary'
/** The classic property Building Systems page. */
export const SYSTEMS_TAB = 'building-systems'
/** The Maestro's `record.info` is the Property Information entry. */
export const INFO_FORM = 'propertyInformation'

/*
 * Tabs in the classic property tab bar's order (Summary, Information, Capex Details, R&M Details,
 * Site Visits, Incident Reports, Ops Budget, Action Items, Building Systems, Site Evaluations,
 * Notes, Documents, Photos, Contracts menu, EOM menu), with the classic names. What classic has no
 * tab for (the asset tree, part of its Summary page, and other forms) opens by address but is not in
 * the bar (`hidden`).
 */
const CLASSIC_TABS: Array<[string, string]> = [
  [SUMMARY_TAB, 'Summary'],
  [ASSETS_TAB, 'Assets & buildings'],
  [OVERVIEW, 'Information'],
  ['projects', 'Capex Details'],
  ['maintenanceReq', 'R&M Details'],
  ['site-visits', 'Site Visits'],
  ['incidentReport', 'Incident Reports'],
  ['ops-budget', 'Ops Budget'],
  ['actionItemsForm', 'Action Items'],
  [SYSTEMS_TAB, 'Building Systems'],
  ['siteAuditForm', 'Site Evaluations'],
  ['globalNotes', 'Notes'],
  ['globalDocuments', 'Documents'],
  ['globalPhotos', 'Photos'],
  // Classic's Contracts and EOM menus.
  ['agreements', 'Agreements'],
  ['externalAgreements', 'External agreements'],
  ['eom-deposit', 'Deposit'],
  ['eom-mimo', 'MIMO Graphs'],
]
const CLASSIC_RANK = new Map(CLASSIC_TABS.map(([id], i) => [id, i]))
const CLASSIC_LABEL = new Map(CLASSIC_TABS)
/** Menu of each tab that classic files under a tab-bar folder. */
const TAB_GROUP: Record<string, string> = { agreements: 'Contracts', externalAgreements: 'Contracts', 'eom-deposit': 'EOM', 'eom-mimo': 'EOM' }
/** A property tab; `hidden` ones open by address (?tab=) and are left out of the bar, as on classic. */
export interface PropertyTab extends TabItem { hidden?: boolean }

/** Classic list tabs the Maestro serves as rows (`recordList`), with the rule that shows each. */
export const LIST_TABS: Record<string, { list: string; rule: keyof PropertyTabRules; label: string; noun: string; form?: string; addLabel?: string; create?: { path: string; params: Record<string, string> }; select?: boolean }> = {
  'site-visits': { list: 'siteVisits', rule: 'siteVisits', label: 'Site Visits', noun: 'site visits', form: 'siteVisits', addLabel: 'Add Site Visit', create: { path: '/b/propertyAssets', params: { form: 'siteVisits' } } },
  'ops-budget': { list: 'opsBudget', rule: 'opsBudget', label: 'Ops Budget', noun: 'budgets', form: 'opsBudget', addLabel: '+ Budget' },
  agreements: { list: 'agreements', rule: 'agreements', label: 'Agreements', noun: 'agreements' },
  'eom-deposit': { list: 'deposits', rule: 'eom', label: 'Deposit', noun: 'deposits', form: 'deposits', addLabel: '+ Deposit', create: { path: '/b/eomDeposits', params: {} }, select: true },
  'eom-mimo': { list: 'mimoGraphs', rule: 'eom', label: 'MIMO Graphs', noun: 'MIMO graphs', form: 'financialSummaries', addLabel: '+ Summary', create: { path: '/b/eomFinancialSummaries', params: {} }, select: true },
}
/** Forms the EOM lists replace as tabs (their rows open from EOM > Deposit and MIMO Graphs). */
const REPLACED_FORMS = new Set(['deposits', 'financialSummaries'])
/** Forms classic leaves out of the tab bar when CapEx and R&M are both No Access. */
const NOTES_DOCUMENTS = new Set(['globalNotes', 'globalDocuments'])

/** Old ?tab= values that now open another tab. */
export const TAB_ALIASES: Record<string, string> = {
  [INFO_FORM]: OVERVIEW,
  deposits: 'eom-deposit',
  financialSummaries: 'eom-mimo',
}

/** The record's tabs in the classic order: visible forms, and the classic list tabs the rules allow. */
export function propertyTabs(forms: RecordForm[], rules?: PropertyTabRules): PropertyTab[] {
  const fixed = [SUMMARY_TAB, ASSETS_TAB, OVERVIEW, SYSTEMS_TAB].map(id => ({ id, label: CLASSIC_LABEL.get(id) || id }))
  const lists = Object.entries(LIST_TABS)
    .filter(([, t]) => rules?.[t.rule] === true)
    .map(([id]) => ({ id, label: CLASSIC_LABEL.get(id) || id }))
  const formTabs = forms
    .filter(f => f.name !== INFO_FORM && !REPLACED_FORMS.has(f.name))
    .filter(f => !(NOTES_DOCUMENTS.has(f.name) && rules?.notesDocuments === false))
    .map(f => ({ id: f.name, label: CLASSIC_LABEL.get(f.name) || formLabel(f.name), count: f.multi ? f.count : undefined }))
  const all: PropertyTab[] = [...fixed, ...lists, ...formTabs]
  const rank = (id: string, i: number) => CLASSIC_RANK.has(id) ? CLASSIC_RANK.get(id)! : CLASSIC_TABS.length + i
  return all
    .map((t, i) => ({ t, r: rank(t.id, i) }))
    .sort((a, b) => a.r - b.r)
    .map(x => (TAB_GROUP[x.t.id] ? { ...x.t, group: TAB_GROUP[x.t.id] } : CLASSIC_RANK.has(x.t.id) && x.t.id !== ASSETS_TAB ? x.t : { ...x.t, hidden: true }))
}

/** The tab bar, as classic draws it. */
export function tabBar(tabs: PropertyTab[]): TabItem[] {
  return tabs.filter(t => !t.hidden)
}

/** The tab for a classic navigation item's name (View Full Nav), '' when this site has no tab for it. */
export function tabForLabel(tabs: PropertyTab[], label: string): string {
  const want = label.trim().toLowerCase()
  return tabs.find(t => !t.hidden && typeof t.label === 'string' && t.label.toLowerCase() === want)?.id ?? ''
}

/** The property record name bar text: the Property name, or its id when it has none. */
export function propertyTitle(info: Entry | null, id: string): string {
  const name = displayText(info?.fields.propertyName)
  return name || `Property ${id}`
}
