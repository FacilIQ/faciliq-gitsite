import { PageHeader } from '../ui'
import { LinkCard } from './LinkHub'

/** Financial: the classic Reports > Other financial pages, each its own route. */
export default function FinancialHub() {
  return (
    <>
      <PageHeader title="Financial" />
      <LinkCard
        title="Reports"
        links={[
          { label: 'Deposits', path: '/financial/deposits', icon: 'dollar' },
          { label: 'MIMO Graphs', path: '/financial/summaries', icon: 'chart' },
        ]}
      />
    </>
  )
}
