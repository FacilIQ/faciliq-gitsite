import { lazy, Suspense, useEffect, type ComponentType } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { CLASSIC_ORIGIN } from '../lib/classic'
import { contractorProjectsPath, rememberCompany } from '../lib/contractorCompany'
import { useMaestro } from '../lib/useMaestro'
import { useSession } from '../session'
import { Button, Card, EmptyState, ErrorState, PageHeader } from '../ui'
import LegalGate from './LegalGate'
import './LegalGate.css'

/*
 * Home for a contractor contact. The Maestro runs the classic contractor homepage's server code
 * (GET /b/faciliqMaestro?action=contractorHome[&company=<id>] -> { html, redirectTo }):
 *   - redirectTo = the company's Projects tab (onboarded)  -> the SPA Projects route
 *   - redirectTo = a singleblock.jsp page (legal gate)     -> LegalGate (the classic acknowledgment,
 *                                                             ported); signed or not required -> classic card
 *   - html = the multi-company chooser                     -> ported chooser
 *   - neither, with `onboarding`                           -> packet not done: Company Info (fields +
 *                                                             vendor packet); else the "under review" home
 *   - neither, no company                                  -> a card that opens the classic Home
 */

interface ContractorHomePayload {
  html: string
  redirectTo: string
  /** Present when the classic page neither redirects nor renders: the company still onboarding. */
  onboarding?: { contractorId: string; name: string; packetComplete: boolean; underReview: boolean } | null
}

const Chooser = lazy(() =>
  import('../ported/contractor-home/ChooserRoute').then(m => ({
    default: m.ChooserRoute as unknown as ComponentType<{ html: string }>,
  })),
)

function classicHref(path: string): string {
  if (/^https?:\/\//i.test(path)) {
    try {
      const url = new URL(path)
      return CLASSIC_ORIGIN.replace(/\/$/, '') + url.pathname + url.search + url.hash
    } catch {
      return ''
    }
  }
  return CLASSIC_ORIGIN.replace(/\/$/, '') + (path.startsWith('/') ? path : `/${path}`)
}

function openClassic(path: string) {
  const href = classicHref(path)
  if (href) window.open(href, '_blank', 'noopener')
}

/** The company id of an all-contractor-projects redirect, else ''. */
function projectsCompany(redirectTo: string): string {
  try {
    const url = new URL(redirectTo, CLASSIC_ORIGIN)
    if (!/detailreportpage\.jsp$/i.test(url.pathname)) return ''
    if (!/FID_allContractorProjects$/.test(url.searchParams.get('_id2') || '')) return ''
    return url.searchParams.get('_id')?.trim() || ''
  } catch {
    return ''
  }
}

function Loading() {
  return <Card><EmptyState icon="list" title="Loading" message="Opening your home page." /></Card>
}

function ToProjects({ company }: { company: string }) {
  useEffect(() => { rememberCompany(company) }, [company])
  return <Navigate to={contractorProjectsPath(company)} replace />
}

function ToInfo({ company }: { company: string }) {
  useEffect(() => { rememberCompany(company) }, [company])
  return <Navigate to={`/contractor/${encodeURIComponent(company)}/info`} replace />
}

function Welcome({ title, subtitle }: { title?: string; subtitle?: string }) {
  const { session } = useSession()
  const firstName = (session?.name || '').trim().split(/\s+/)[0]
  return <PageHeader title={title || (firstName ? `Welcome, ${firstName}` : 'Welcome')} subtitle={subtitle} />
}

export default function ContractorHome() {
  const [params] = useSearchParams()
  const company = (params.get('company') || '').trim()
  const { data, error, loading, reload } = useMaestro<ContractorHomePayload>('contractorHome', company ? { company } : {})

  if (loading && !data) return <Loading />

  if (error || !data) {
    return (
      <>
        <Welcome />
        <Card><ErrorState title="Home did not load" message={error?.message} onRetry={reload} /></Card>
      </>
    )
  }

  const redirectTo = typeof data.redirectTo === 'string' ? data.redirectTo.trim() : ''
  const html = typeof data.html === 'string' ? data.html : ''

  if (redirectTo) {
    const projectsFor = projectsCompany(redirectTo)
    if (projectsFor) return <ToProjects company={projectsFor} />
    if (/singleblock\.jsp/i.test(redirectTo)) {
      const classicCard = (
        <>
          <Welcome subtitle="One step before you can see your projects." />
          <Card>
            <EmptyState
              icon="clipboard"
              title="Sign your vendor documents"
              message="Read and sign the vendor legal documents. They open on the FacilIQ site in a new tab. Come back here when you are done."
              action={<Button onClick={() => openClassic(redirectTo)}>Open the documents</Button>}
            />
          </Card>
        </>
      )
      return <LegalGate onDone={reload} fallback={classicCard} />
    }
    return (
      <>
        <Welcome />
        <Card>
          <EmptyState
            icon="home"
            title="Continue on the FacilIQ site"
            message="This page has not moved here yet. It opens in a new tab."
            action={<Button onClick={() => openClassic(redirectTo)}>Open the page</Button>}
          />
        </Card>
      </>
    )
  }

  if (html.trim()) {
    return (
      <Suspense fallback={<Loading />}>
        <Chooser html={html} />
      </Suspense>
    )
  }

  // A company still onboarding, as the classic homepage's gate: packet not done -> its
  // Vendor/Contractor Info (Company Info here, fields + vendor packet); done but not approved ->
  // "Your vendor packet is under review."
  const onb = data.onboarding
  if (onb && onb.contractorId) {
    if (!onb.packetComplete) return <ToInfo company={onb.contractorId} />
    if (onb.underReview) {
      return (
        <>
          <Welcome />
          <div className="ch__review" role="status">
            <strong>Your vendor packet is under review.</strong>
            <br />
            You'll be notified when your account is active.
          </div>
          <Card>
            <EmptyState
              icon="clipboard"
              title={onb.name || 'Your company'}
              message="Your company information and vendor packet."
              action={<Link className="btn btn--secondary" to={`/contractor/${encodeURIComponent(onb.contractorId)}/info`}>Company info</Link>}
            />
          </Card>
        </>
      )
    }
  }

  // Nothing to show here: the company could not be read, so the wording stays neutral.
  return (
    <>
      <Welcome />
      <Card>
        <EmptyState
          icon="clipboard"
          title="Continue on the FacilIQ site"
          message="Your company's home page, including any onboarding steps such as vendor information and the vendor packet, is on the FacilIQ site. It opens in a new tab. Your projects show here once your company is set up."
          action={<Button onClick={() => openClassic('/')}>Open FacilIQ</Button>}
        />
      </Card>
    </>
  )
}
