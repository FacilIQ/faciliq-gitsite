import { useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { closeWait, popupWait } from '../project-contracting/mount'
import { entryLink } from '../incident-reports/lib/spaLinks'
import { PROPERTY_ASSETS, fetchText, pickAsset, showError, swal } from '../incident-widgets/pickAsset'

/**
 * "Add R&M Project" on an action item (action-item-r-m-add): the classic confirm, the shared asset
 * picker, then /b/propertyAssets createRMFromActionItem with the classic parameters (the endpoint
 * also completes the action item). The new R&M item opens in the SPA editor.
 */
export default function AddRmProject({ propertyId, entryId, ticket, actionItem, actionItemDesc }: {
  propertyId: string
  entryId: string
  ticket: string
  actionItem: string
  actionItemDesc: string
}) {
  const navigate = useNavigate()
  const busy = useRef(false)

  const start = async () => {
    if (busy.current) return
    const answer = await swal().fire({
      title: 'Convert to R&M?',
      text: `Are you sure you want to convert ${ticket || 'this action item'} to an R&M Project? This will also mark this action item as complete.`,
      type: 'question',
      showCancelButton: true,
      confirmButtonText: 'Yes, convert it',
      cancelButtonText: 'Cancel',
    })
    if (!answer.value) return
    const assetId = await pickAsset(propertyId)
    if (!assetId) return
    busy.current = true
    const usp = new URLSearchParams()
    usp.append('action', 'createRMFromActionItem')
    usp.append('propertyId', propertyId)
    usp.append('assetId', assetId)
    usp.append('actionItemEntryId', entryId)
    // As classic: the texts and _dest are encoded once more inside the query.
    usp.append('actionItem', encodeURIComponent(actionItem))
    usp.append('actionItemDesc', encodeURIComponent(actionItemDesc))
    usp.append('dest', encodeURIComponent(window.location.href))
    popupWait('Please wait')
    try {
      const url = (await fetchText(`${PROPERTY_ASSETS}?${usp.toString()}`)).trim()
      if (!url.startsWith('/') && !url.startsWith('http')) throw new Error(url || 'Could not create the R&M project.')
      closeWait()
      const link = entryLink(url, 'maintenanceReq')
      if (link && link.spa) navigate(link.path)
      else window.open(link ? link.href : url, '_blank', 'noopener')
    } catch (err) {
      closeWait()
      showError(err instanceof Error ? err.message : String(err))
    } finally {
      busy.current = false
    }
  }

  return <button type="button" className="btn btn-default add-rm-project-btn" onClick={() => void start()}>Add R&amp;M Project</button>
}
