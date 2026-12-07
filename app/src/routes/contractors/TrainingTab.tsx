import { Link } from 'react-router-dom'
import useMaestro from '../../lib/useMaestro'
import { ErrorState, Spinner } from '../../ui'
import { TrainingTree } from '../contractor-self/ContractorRecord'
import type { Training } from '../contractor-self/selfApi'

/*
 * Staff contractor Training tab: the classic contractor Training tab shows the org's contractor
 * Training Shared Links page, read-only (Maestro `staffContractorTraining`). Supers and top level
 * admins edit that page under Settings > Shared Links Pages, as on classic.
 */
export default function TrainingTab({ contractorId }: { contractorId: string }) {
  const { data, error, loading, reload } = useMaestro<Training & { canManage?: boolean }>('staffContractorTraining', { contractorId })
  if (error) return <div className="tabpad"><ErrorState title="Training did not load" message={error.message} onRetry={reload} /></div>
  if (loading || !data) return <div className="dt__state"><Spinner /></div>
  return (
    <div className="tabpad">
      {data.canManage && (
        <div className="tabtools">
          <Link className="btn btn--secondary btn--sm" to="/settings/shared-links">Edit in Settings: Shared Links Pages</Link>
        </div>
      )}
      <TrainingTree data={data} />
    </div>
  )
}
