import { Card, EmptyState, PageHeader } from '../ui'

/** Every route that is not built yet. */
export default function ComingSoon({ title }: { title: string }) {
  return (
    <>
      <PageHeader title={title} />
      <Card>
        <EmptyState
          icon="clipboard"
          title="Coming soon"
          message={`${title} is being rebuilt here. Until then, use the classic FacilIQ pages.`}
        />
      </Card>
    </>
  )
}
