import { Suspense, lazy, type ComponentType } from 'react'
import useMaestro from '../../lib/useMaestro'
import { EmptyState, ErrorState, Spinner } from '../../ui'
import type { Training } from '../contractor-self/selfApi'
import type { SlPayload } from '../../ported/shared-links/types'

/*
 * Staff contractor Training tab: as classic, the contractor tile's Shared Links page in the classic
 * Shared Links app (ported/shared-links). Supers and top level admins edit it there (classic
 * allowEdit); everyone else reads. Maestro `staffContractorTraining`.
 */
const SharedLinksApp = lazy(() =>
  import('../../ported/shared-links/SharedLinksApp').then(m => ({
    default: m.SharedLinksApp as unknown as ComponentType<{ payload: SlPayload; hideTitle?: boolean }>,
  })))

export default function TrainingTab({ contractorId }: { contractorId: string }) {
  const { data, error, loading, reload } = useMaestro<Training & { pageId?: string; canManage?: boolean }>('staffContractorTraining', { contractorId })
  if (error) return <div className="tabpad"><ErrorState title="Training did not load" message={error.message} onRetry={reload} /></div>
  if (loading || !data) return <div className="dt__state"><Spinner /></div>
  if (!data.setUp || !data.pageId) return <div className="tabpad"><EmptyState title="No training page" message="No Shared Links page is set up for contractors." /></div>
  return (
    <div className="tabpad">
      <Suspense fallback={<div className="dt__state"><Spinner /></div>}>
        <SharedLinksApp hideTitle payload={{ pageId: data.pageId, pageName: data.pageName, allowEdit: !!data.canManage, folders: data.folders, filesByFolderId: data.filesByFolderId, error: null }} />
      </Suspense>
    </div>
  )
}
