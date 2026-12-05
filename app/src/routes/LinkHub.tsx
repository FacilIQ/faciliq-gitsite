import { Link } from 'react-router-dom'
import Icon from '../components/Icon'
import { Card } from '../ui'

export interface HubLink {
  label: string
  /** SPA path (with search), opened in the router. */
  path: string
  icon: string
}

/** One card of links (the Financial and Reports hubs). Nothing when there are no links. */
export function LinkCard({ title, links }: { title: string; links: HubLink[] }) {
  if (links.length === 0) return null
  return (
    <Card title={title}>
      <ul className="quicklinks">
        {links.map(link => (
          <li key={link.path}>
            <Link className="quicklinks__item" to={link.path}>
              <Icon name={link.icon} />
              <span>{link.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  )
}
