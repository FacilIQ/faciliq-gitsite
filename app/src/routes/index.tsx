import { Suspense, lazy, useCallback, useState, type ComponentType, type ReactNode } from 'react'
import { Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom'
import type { NavItem, Session } from '../api'
import { ADMIN_ONLY_IDS, STAFF_NAV, flattenNav, isAdmin, isContractor, navFor } from '../nav'
import { Card, EmptyState, PageHeader } from '../ui'
import ComingSoon from './ComingSoon'
import ContractorHome from './ContractorHome'
import Home from './Home'
import NotFound from './NotFound'
import EntryEditorPage, { EntryEditor } from './properties/EntryEditor'
import FinancialHub from './FinancialHub'
import ReportsHub from './ReportsHub'
import { IncidentReportsList, OtherReportsList } from './ClassicLinkList'
import PropertyDetail from './properties/PropertyDetail'
import { ContractorFrame } from '../components/RecordHeader'
import FormTools from '../components/FormTools'
import { pageTitle } from '../lib/fields'
import PropertyFrame from './properties/PropertyFrame'
import ContractorDetail, { contractorTabPath, StaffContractorTabs } from './contractors/ContractorDetail'
import VciPanels from './contractors/VciPanels'
import { SlotHost } from './properties/slots'
import { ContractorRecordNav, SelfContactEditPage, SelfContactsPage, SelfInfoPage, SelfTrainingPage } from './contractor-self/ContractorRecord'

// Ported apps are typed with Preact's JSX; at runtime React is preact/compat, so each is cast once.
// Each loads on first visit, so the shell stays small.
function ported<P>(load: () => Promise<{ default: unknown }>): ComponentType<P> {
  return lazy(load as () => Promise<{ default: ComponentType<P> }>) as unknown as ComponentType<P>
}
const ProjectsSearch = ported<{ source: 'capex' | 'rm' }>(() =>
  import('../ported/projects-search/ProjectsSearchRoute').then(m => ({ default: m.ProjectsSearchRoute })))
const PropertiesSearch = ported<object>(() =>
  import('../ported/properties-search/PropertiesSearchRoute').then(m => ({ default: m.PropertiesSearchRoute })))
const SiteEvaluations = ported<object>(() =>
  import('../ported/site-evaluations/SiteEvaluationsRoute').then(m => ({ default: m.SiteEvaluationsRoute })))
const Contractors = ported<object>(() =>
  import('../ported/contractors/ContractorsRoute').then(m => ({ default: m.ContractorsRoute })))
const ActionItems = ported<object>(() =>
  import('../ported/action-items/ActionItemsRoute').then(m => ({ default: m.ActionItemsRoute })))
// Action Items in the menu = the classic Checklist page (menu altId actionItemChecklistPage); the
// Action Items report is under Reports.
const ActionItemsChecklist = lazy(() => import("../ported/action-items-checklist/ChecklistRoute"))
const Claims = ported<object>(() =>
  import('../ported/claims/ClaimsRoute').then(m => ({ default: m.ClaimsRoute })))
const IncidentReports = ported<{ view: string }>(() =>
  import('../ported/incident-reports/IncidentReportsRoute').then(m => ({ default: m.IncidentReportsRoute })))

const CapexDashboard = ported<object>(() =>
  import('../ported/capex-dashboard/CapexDashboardRoute').then(m => ({ default: m.CapexDashboardRoute })))
const RmDashboard = ported<object>(() =>
  import('../ported/rm-dashboard/RmDashboardRoute').then(m => ({ default: m.RmDashboardRoute })))
const IncidentsDashboard = ported<object>(() =>
  import('../ported/ir-dashboard/IncidentsDashboardRoute').then(m => ({ default: m.IncidentsDashboardRoute })))
const EvaluationsDashboard = ported<object>(() =>
  import('../ported/evaluations-dashboard/EvaluationsDashboardRoute').then(m => ({ default: m.EvaluationsDashboardRoute })))

const Financial = ported<{ kind: 'deposits' | 'summaries' }>(() =>
  import('../ported/financial/FinancialRoute').then(m => ({ default: m.FinancialRoute })))

// Notifications is a React route (not a Preact port): the Maestro runs the classic page and the
// route reads the rows out of its markup.
const Notifications = lazy(() => import("../ported/notifications/NotificationsRoute"))

const OtherReportPage = lazy(() => import("../ported/other-reports/ReportPageRoute"))
const OtherReportModule = lazy(() => import("../ported/other-reports/ModuleRoute"))
const OtherProjectsExport = lazy(() => import("../ported/other-reports/ProjectsExportRoute"))

const StaffUserLogins = ported<object>(() =>
  import('../ported/staff-user-logins/StaffUserLoginsRoute').then(m => ({ default: m.StaffUserLoginsRoute })))

const ContractorProjects = ported<{ contractorId: string }>(() =>
  import('../ported/contractor-projects/ContractorProjectsRoute').then(m => ({ default: m.ContractorProjectsRoute })))

const SettingsHub = lazy(() => import('./settings/SettingsPages').then(m => ({ default: m.SettingsHub })))
const UserProfilesPage = lazy(() => import('./settings/SettingsPages').then(m => ({ default: m.UserProfilesPage })))
const UserProfileEditPage = lazy(() => import('./settings/SettingsPages').then(m => ({ default: m.UserProfileEditPage })))
const PropertySettingsPage = lazy(() => import('./settings/SettingsPages').then(m => ({ default: m.PropertySettingsPage })))
const DefaultAssetPage = lazy(() => import('./settings/SettingsPages').then(m => ({ default: m.DefaultAssetPage })))
const UnitHierarchyPage = lazy(() => import('./settings/SettingsPages').then(m => ({ default: m.UnitHierarchyPage })))
const HomepageLayoutsPage = lazy(() => import('./settings/SettingsPages').then(m => ({ default: m.HomepageLayoutsPage })))
const GlCodesPage = lazy(() => import('./settings/SettingsLists').then(m => ({ default: m.GlCodesPage })))
const BuildingSystemFieldsPage = lazy(() => import('./settings/SettingsLists').then(m => ({ default: m.BuildingSystemFieldsPage })))
const PropertyTypesPage = lazy(() => import('./settings/SettingsLists').then(m => ({ default: m.PropertyTypesPage })))
const OwnershipEntitiesPage = lazy(() => import('./settings/SettingsLists').then(m => ({ default: m.OwnershipEntitiesPage })))
const OwnershipEntityPage = lazy(() => import('./settings/SettingsLists').then(m => ({ default: m.OwnershipEntityPage })))
const ApprovalFlowPage = lazy(() => import('./settings/SettingsLists').then(m => ({ default: m.ApprovalFlowPage })))
const ApprovalWorkflowsPage = lazy(() => import('./settings/ApprovalWorkflows').then(m => ({ default: m.ApprovalWorkflowsPage })))
const ApprovalWorkflowPage = lazy(() => import('./settings/ApprovalWorkflows').then(m => ({ default: m.ApprovalWorkflowPage })))
const UnitHeadsPage = lazy(() => import('./settings/UnitHeads').then(m => ({ default: m.UnitHeadsPage })))
const UnitHeadPage = lazy(() => import('./settings/UnitHeads').then(m => ({ default: m.UnitHeadPage })))
const AddPropertyPage = lazy(() => import('./settings/AddProperty').then(m => ({ default: m.AddPropertyPage })))
const BillingPage = lazy(() => import('./settings/SettingsImports').then(m => ({ default: m.BillingPage })))
const ProjectImportsPage = lazy(() => import('./settings/SettingsImports').then(m => ({ default: m.ProjectImportsPage })))
const AgreementTemplatesPage = lazy(() => import('./settings/AgreementTemplates').then(m => ({ default: m.AgreementTemplatesPage })))
const AgreementTemplatePage = lazy(() => import('./settings/AgreementTemplates').then(m => ({ default: m.AgreementTemplatePage })))
const SiteEvaluationTypesPage = lazy(() => import('./settings/SiteEvaluationEditor').then(m => ({ default: m.SiteEvaluationTypesPage })))
const SiteEvaluationNodePage = lazy(() => import('./settings/SiteEvaluationEditor').then(m => ({ default: m.SiteEvaluationNodePage })))
const SharedLinksPagesPage = lazy(() => import('./settings/SharedLinks').then(m => ({ default: m.SharedLinksPagesPage })))
const SharedLinksPagePage = lazy(() => import('./settings/SharedLinks').then(m => ({ default: m.SharedLinksPagePage })))

const ClaimRecord = lazy(() => import('../ported/claim-record/ClaimRecordPage'))

/** One claim (the classic claim record page); key: another claim starts fresh. */
function ClaimRecordView() {
  const { id = '', entryId = '' } = useParams()
  return (
    <>
      <PropertyFrame recordId={id} tab="claims">
      <ClaimRecord key={id + '|' + entryId} propertyId={id} claimId={entryId} />
      </PropertyFrame>
    </>
  )
}

const SiteEvaluation = lazy(() => import('../ported/site-evaluation/SiteEvaluationPage'))

/** One site evaluation: the classic section wizard; key: another evaluation starts fresh. */
function SiteEvaluationView() {
  const { id = '', entryId = '' } = useParams()
  if (entryId === 'new') return <EntryEditorPage />
  return (
    <>
      <PropertyFrame recordId={id} tab="siteAuditForm">
      <SiteEvaluation key={id + '|' + entryId} propertyId={id} entryId={entryId} />
      </PropertyFrame>
    </>
  )
}

const ContractorRfp = lazy(() => import('../ported/contractor-rfp/ContractorRfpPage'))
const ContractorInvoice = lazy(() => import('../ported/contractor-rfp/ContractorInvoicePage'))
const ContractorDocument = lazy(() => import('../ported/contractor-rfp/ContractorInvoicePage').then(m => ({ default: m.ContractorDocument })))

const Approvals = ported<{ type: string }>(() =>
  import('../ported/approvals/ApprovalsRoute').then(m => ({ default: m.ApprovalsRoute })))

function ApprovalsView() {
  const { type = '' } = useParams()
  return <Approvals key={type} type={type} />
}

function Loading() {
  return <Card><EmptyState icon="list" title="Loading" message="Opening the page." /></Card>
}

function IncidentView() {
  const { view = '' } = useParams()
  return <IncidentReports key={view} view={view} />
}

/*
 * The route table. Built pages are listed in BUILT by path; every other path from the
 * navigation (the static staff list plus anything the server's nav adds) renders
 * ComingSoon with its label. Unknown paths render NotFound.
 */
const BUILT: Record<string, () => ReactNode> = {
  '/': () => <Home />,
  '/properties': () => <PropertiesSearch />,
  // key: /capex and /rm are separate mounts, so switching between them starts fresh.
  '/capex': () => <ProjectsSearch key="capex" source="capex" />,
  '/rm': () => <ProjectsSearch key="rm" source="rm" />,
  '/dashboards/capex': () => <CapexDashboard />,
  '/dashboards/rm': () => <RmDashboard />,
  '/dashboards/incidents': () => <IncidentsDashboard />,
  '/dashboards/evaluations': () => <EvaluationsDashboard />,
  '/site-evaluations': () => <SiteEvaluations />,
  '/contractors': () => <Contractors />,
  '/action-items': () => <ActionItemsChecklist />,
  '/claims': () => <Claims />,
  '/incidents': () => <IncidentReports key="" view="" />,
  '/approvals': () => <Approvals key="" type="" />,
  '/financial': () => <FinancialHub />,
  '/reports': () => <ReportsHub />,
  '/settings': () => <SettingsHub />,
}

function NotAllowed({ title }: { title: string }) {
  return (
    <>
      <PageHeader title={title} />
      <Card>
        <EmptyState icon="shield" title="Not available" message="Your account cannot open this page." />
      </Card>
    </>
  )
}

/** Paths are matched as-is; strip a trailing slash so '/rm/' and '/rm' are one route. */
function normalize(path: string): string {
  return path.length > 1 ? path.replace(/\/+$/, '') : path
}

/** key: opening another contractor starts fresh (tabs, loaded projects). */
function ContractorDetailView() {
  const { id = '' } = useParams()
  return <ContractorDetail key={id} />
}

/** A contractor record's own form (Vendor/Contractor Info) as the classic edit page draws it. */
function ContractorEntryView() {
  const { id = '', form = '', entryId } = useParams()
  const navigate = useNavigate()
  // A contact page returns to Contacts on Save or Cancel, as classic's.
  const toContacts = form === 'contractorContacts' ? () => navigate(contractorTabPath(id, 'contacts')) : undefined
  const [meta, setMeta] = useState({ id: '', modified: '' })
  const onModified = useCallback((modified: string, entry: string) => setMeta({ id: entry, modified }), [])
  return (
    <ContractorFrame contractorId={id} nav={<StaffContractorTabs contractorId={id} value={form === 'vendorContractorInfo' ? 'info' : form === 'contractorContacts' ? 'contacts' : ''} />}>
      <SlotHost key={id + '|' + form + '|' + (entryId || '')}>
        {entryId !== 'new' && meta.id && <div className="formtools__bar"><FormTools recordId={id} entryId={meta.id} title={pageTitle(form)} modified={meta.modified} /></div>}
        <EntryEditor kind="contractor" onModified={onModified} recordId={id} form={form} entryId={entryId} onCancel={toContacts} onSaved={toContacts} />
        {form === 'vendorContractorInfo' && <VciPanels contractorId={id} />}
      </SlotHost>
    </ContractorFrame>
  )
}

function ContractorProjectsView() {
  const { contractorId = '' } = useParams()
  return (
    <ContractorFrame contractorId={contractorId} nav={<ContractorRecordNav contractorId={contractorId} />}>
      <ContractorProjects key={contractorId} contractorId={contractorId} />
    </ContractorFrame>
  )
}

/** The contractor's own company tabs (classic record tabs); key: another company starts fresh. */
function ContractorSelfView({ tab }: { tab: 'info' | 'contacts' | 'training' }) {
  const { contractorId = '' } = useParams()
  if (tab === 'contacts') return <SelfContactsPage key={contractorId} contractorId={contractorId} />
  if (tab === 'training') return <SelfTrainingPage key={contractorId} contractorId={contractorId} />
  return <SelfInfoPage key={contractorId} contractorId={contractorId} />
}

/** A contact of the contractor's own company, on the classic edit form. */
function SelfContactEditView() {
  const { contractorId = '', entryId = '' } = useParams()
  return <SelfContactEditPage key={contractorId + '|' + entryId} contractorId={contractorId} entryId={entryId} />
}

/** One of a company's projects (an RFP or contract); key: another row starts fresh. */
function ContractorRfpView() {
  const { contractorId = '', entryId = '' } = useParams()
  return (
    <ContractorFrame contractorId={contractorId} nav={<ContractorRecordNav contractorId={contractorId} />}>
      <ContractorRfp key={contractorId + '|' + entryId} contractorId={contractorId} entryId={entryId} />
    </ContractorFrame>
  )
}

/** One of a company's invoices (classic: the contractor record's Invoices edit page). */
/** A document on one of a company's invoices (classic: All Documents on the contractor record). */
function ContractorDocumentView() {
  const { contractorId = '', docId = '' } = useParams()
  return (
    <ContractorFrame contractorId={contractorId} nav={<ContractorRecordNav contractorId={contractorId} />}>
      <ContractorDocument key={contractorId + docId} contractorId={contractorId} docId={docId} />
    </ContractorFrame>
  )
}

function ContractorInvoiceView() {
  const { contractorId = '', invoiceId = '' } = useParams()
  return (
    <ContractorFrame contractorId={contractorId} nav={<ContractorRecordNav contractorId={contractorId} />}>
      <ContractorInvoice key={contractorId + '|' + invoiceId} contractorId={contractorId} invoiceId={invoiceId} />
    </ContractorFrame>
  )
}

/** A contractor contact's routes: their Home, a company's record tabs and one project. Every staff path goes Home. */
function ContractorRoutes() {
  return (
    <Suspense fallback={<Loading />}>
      <Routes>
        <Route path="/" element={<ContractorHome />} />
        <Route path="/contractor/:contractorId/info" element={<ContractorSelfView tab="info" />} />
        <Route path="/contractor/:contractorId/contacts" element={<ContractorSelfView tab="contacts" />} />
        <Route path="/contractor/:contractorId/contacts/:entryId" element={<SelfContactEditView />} />
        <Route path="/contractor/:contractorId/training" element={<ContractorSelfView tab="training" />} />
        <Route path="/contractor/:contractorId/projects" element={<ContractorProjectsView />} />
        <Route path="/contractor/:contractorId/projects/:entryId" element={<ContractorRfpView />} />
        <Route path="/contractor/:contractorId/invoices/:invoiceId" element={<ContractorInvoiceView />} />
        <Route path="/contractor/:contractorId/documents/:docId" element={<ContractorDocumentView />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}

export default function AppRoutes({ session }: { session: Session | null }) {
  if (isContractor(session)) return <ContractorRoutes />
  return <StaffRoutes session={session} />
}

function StaffRoutes({ session }: { session: Session | null }) {
  const admin = isAdmin(session)
  const visible = navFor(session)

  // Every route we know: the visible nav first (so the server's labels win), then the
  // static list (so deep links work even when the server's nav omits one).
  const byPath = new Map<string, NavItem>()
  for (const item of [...flattenNav(visible), ...flattenNav(STAFF_NAV)]) {
    const p = normalize(item.path)
    if (!byPath.has(p)) byPath.set(p, item)
  }
  const visiblePaths = new Set(flattenNav(visible).map(i => normalize(i.path)))

  return (
    <Suspense fallback={<Loading />}>
    <Routes>
      {[...byPath.entries()].map(([path, item]) => {
        // Admin-only static items stay guarded unless the server's nav grants them.
        const guarded = ADMIN_ONLY_IDS.has(item.id) && !admin && !visiblePaths.has(path)
        const element = guarded
          ? <NotAllowed title={item.label} />
          : BUILT[path] ? BUILT[path]() : <ComingSoon title={item.label} />
        return <Route key={path} path={path} element={element} />
      })}
      {!byPath.has('/') && <Route path="/" element={<Home />} />}
      {!byPath.has('/properties') && <Route path="/properties" element={<PropertiesSearch />} />}
      <Route path="/properties/:id" element={<PropertyDetail />} />
      <Route path="/properties/:id/claims/:entryId" element={<ClaimRecordView />} />
      <Route path="/properties/:id/siteAuditForm/:entryId" element={<SiteEvaluationView />} />
      <Route path="/properties/:id/:form/:entryId" element={<EntryEditorPage />} />
      <Route path="/contractors/:id" element={<ContractorDetailView />} />
      <Route path="/contractors/:id/:form" element={<ContractorEntryView />} />
      <Route path="/contractors/:id/:form/:entryId" element={<ContractorEntryView />} />
      <Route path="/incidents/:view" element={<IncidentView />} />
      <Route path="/approvals/:type" element={<ApprovalsView />} />
      <Route path="/financial/deposits" element={<Financial key="deposits" kind="deposits" />} />
      <Route path="/reports/staff-user-logins" element={<StaffUserLogins />} />
      <Route path="/reports/action-items" element={<ActionItems />} />
      <Route path="/reports/other" element={<OtherReportsList />} />
      <Route path="/reports/incidents" element={<IncidentReportsList />} />
      <Route path="/reports/other/projectsExport" element={<OtherProjectsExport />} />
      <Route path="/reports/other/:name" element={<OtherReportPage />} />
      <Route path="/reports/module/:id" element={<OtherReportModule />} />
      <Route path="/notifications" element={<Notifications />} />
      <Route path="/settings/user-profiles" element={<UserProfilesPage />} />
      <Route path="/settings/user-profiles/:entryId" element={<UserProfileEditPage />} />
      <Route path="/settings/property-settings" element={<PropertySettingsPage />} />
      <Route path="/settings/unit-hierarchy" element={<UnitHierarchyPage />} />
      <Route path="/settings/gl-codes" element={<GlCodesPage />} />
      <Route path="/settings/default-assets/:entryId" element={<DefaultAssetPage />} />
      <Route path="/settings/building-system-fields" element={<BuildingSystemFieldsPage />} />
      <Route path="/settings/property-types" element={<PropertyTypesPage />} />
      <Route path="/settings/ownership-entities" element={<OwnershipEntitiesPage />} />
      <Route path="/settings/ownership-entities/:recordId" element={<OwnershipEntityPage />} />
      <Route path="/settings/approval-flow" element={<ApprovalFlowPage />} />
      <Route path="/settings/approval-workflows" element={<ApprovalWorkflowsPage />} />
      <Route path="/settings/approval-workflows/:entryId" element={<ApprovalWorkflowPage />} />
      <Route path="/settings/unit-heads" element={<UnitHeadsPage />} />
      <Route path="/settings/unit-heads/:entryId" element={<UnitHeadPage />} />
      <Route path="/settings/add-property" element={<AddPropertyPage />} />
      <Route path="/settings/billing" element={<BillingPage />} />
      <Route path="/settings/capex-imports" element={<ProjectImportsPage key="capex" kind="capex" />} />
      <Route path="/settings/rm-imports" element={<ProjectImportsPage key="rm" kind="rm" />} />
      <Route path="/settings/agreement-templates" element={<AgreementTemplatesPage />} />
      <Route path="/settings/agreement-templates/:entryId" element={<AgreementTemplatePage />} />
      <Route path="/settings/site-evaluation-editor" element={<SiteEvaluationTypesPage />} />
      <Route path="/settings/site-evaluation-editor/:entryId" element={<SiteEvaluationNodePage />} />
      <Route path="/settings/shared-links" element={<SharedLinksPagesPage />} />
      <Route path="/settings/shared-links/:pageId" element={<SharedLinksPagePage />} />
      {/* Settings > Homepage layouts: Home with configure=1 (the ported template drawer) for the callers the settings catalog lists it for. */}
      <Route path="/settings/homepage-layouts" element={<HomepageLayoutsPage />} />
      <Route path="/financial/summaries" element={<Financial key="summaries" kind="summaries" />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
    </Suspense>
  )
}
