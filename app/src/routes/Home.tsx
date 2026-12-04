import { Link } from 'react-router-dom'
import { navFor } from '../nav'
import { useSession } from '../session'
import { Card, PageHeader } from '../ui'
import Icon from '../components/Icon'

/** Placeholder home: a greeting and quick links to every section this user can see. */
export default function Home() {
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
