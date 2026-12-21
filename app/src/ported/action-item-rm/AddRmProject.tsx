import { useNavigate } from 'react-router-dom'
import { convertToRm } from '../action-items-checklist/actions'

/**
 * "Add R&M Project" on an action item (action-item-r-m-add): the classic confirm, the shared asset
 * picker, then /b/propertyAssets createRMFromActionItem with the classic parameters (the endpoint
 * links the new R&M to the item and leaves the item open). The same flow as the Action Items page;
 * the new R&M item opens in the SPA editor.
 */
export default function AddRmProject({ propertyId, entryId, ticket, actionItem, actionItemDesc }: {
  propertyId: string
  entryId: string
  ticket: string
  actionItem: string
  actionItemDesc: string
}) {
  const navigate = useNavigate()
  return (
    <button
      type="button"
      className="btn btn-default add-rm-project-btn"
      onClick={() => void convertToRm({ propertyId, entryId, ticket, actionItem, actionItemDesc }, navigate)}
    >
      Add R&amp;M Project
    </button>
  )
}
