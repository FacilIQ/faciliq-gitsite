import { Link } from 'react-router-dom'
import { Card, EmptyState, PageHeader } from '../ui'

export default function NotFound() {
  return (
    <>
      <PageHeader title="Page not found" />
      <Card>
        <EmptyState
          icon="search"
          title="We could not find that page"
          message="The link may be old, or the page may have moved."
          action={<Link className="btn btn--secondary" to="/">Go home</Link>}
        />
      </Card>
    </>
  )
}
