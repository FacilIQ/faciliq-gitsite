import { lazy, Suspense, type ComponentType } from 'react'
import { Link } from 'react-router-dom'
import { navFor } from '../nav'
import { useSession } from '../session'
import { Card, EmptyState, PageHeader } from '../ui'
import Icon from '../components/Icon'
import { useMaestro } from '../lib/useMaestro'

interface HomePayload {
  html: string
  legacy: boolean
}

// The ported classic Home (Preact-typed; preact/compat at runtime), loaded on first visit.
const PortedHome = lazy(() =>
  import('../ported/home/HomeRoute').then(m => ({ default: m.HomeRoute as unknown as ComponentType<HomePayload> })),
)

function Loading() {
  return <Card><EmptyState icon="list" title="Loading" message="Opening your home page." /></Card>
}

/** Quick links to every section this user can see: the fallback when the classic Home cannot load (e.g. contractors, 403). */
function QuickLinks() {
  const { session } = useSession()
  const firstName = (session?.name || '').trim().split(/\s+/)[0]
  const sections = navFor(session).filter(item => item.path !== '/')

  return (
    <>
      <PageHeader
        title={firstName ? `Welcome back, ${firstName}` : 'Welcome'}
        subtitle="Your FacilIQ workspace. More of it moves here every week."
      />
      <Card title="Go to">
        <ul className="quicklinks">
          {sections.map(item => (
            <li key={item.id}>
              <Link className="quicklinks__item" to={item.path}>
                <Icon name={item.icon} />
                <span>{item.label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </Card>
    </>
  )
}

/** Home: the classic FacilIQ Home rendered by the Maestro (action=home), else quick links. */
export default function Home() {
  const { data, error, loading } = useMaestro<HomePayload>('home')
  if (loading && !data) return <Loading />
  if (error || !data || typeof data.html !== 'string' || !data.html.trim()) return <QuickLinks />
  return (
    <Suspense fallback={<Loading />}>
      <PortedHome html={data.html} legacy={!!data.legacy} />
    </Suspense>
  )
}
