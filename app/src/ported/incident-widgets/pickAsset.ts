// The asset step of the classic "create a project from …" flows (incident-r-m-add selectAsset, the
// checklist's Add R&M Project): load the property's asset tree from /b/propertyAssets
// getSummaryJsonLight, let the user pick one in the shared grouped picker (vendored in
// project-panels/vendor/assetPicker.ts), and create a default asset the property does not have yet
// (addAsset, editOnly) first. Same requests and parameters as the classic clients.
import { assetPickerHtml, bindAssetPicker, readPickedAsset } from '../project-panels/vendor/assetPicker'
import { contractingSwal } from '../project-contracting/mount'
import './pickAsset.css'

export const PROPERTY_ASSETS = '/b/propertyAssets'

type SwalLike = {
  fire: (p: object) => Promise<{ value?: unknown }>
  getPopup: () => HTMLElement
  getConfirmButton: () => HTMLButtonElement
  showValidationMessage: (m: string) => void
}

export const swal = (): SwalLike => contractingSwal() as SwalLike

/** fetch → text; a non-2xx answer throws with the endpoint's text (classic fetchText). */
export async function fetchText(url: string): Promise<string> {
  const resp = await fetch(url, { credentials: 'same-origin' })
  const text = await resp.text()
  if (!resp.ok) throw new Error(text.trim() || `HTTP ${resp.status}`)
  return text
}

export function showError(text: string): void {
  void swal().fire({ title: 'Error', text, type: 'error', customClass: { popup: 'fq-pick-popup' } })
}

/** Resolves the picked asset's id (after creating it when it is a default asset), or null on cancel. */
export async function pickAsset(propertyId: string): Promise<string | null> {
  let tree: { groups?: unknown[] } | null
  try {
    tree = JSON.parse(await fetchText(`${PROPERTY_ASSETS}?action=getSummaryJsonLight&propertyId=${encodeURIComponent(propertyId)}`))
    if (!tree || !tree.groups) throw new Error('no asset groups came back')
  } catch (err) {
    showError(`Assets could not load: ${err instanceof Error ? err.message : String(err)}`)
    return null
  }
  const s = swal()
  const result = await s.fire({
    title: '<strong>Select Asset</strong>',
    html: assetPickerHtml(tree),
    customClass: { popup: 'asset-picker fq-pick-popup' },
    showCloseButton: true,
    showCancelButton: true,
    confirmButtonText: 'Confirm',
    cancelButtonText: 'Cancel',
    onOpen: () => bindAssetPicker(s.getPopup(), s.getConfirmButton()),
    preConfirm: async () => {
      const picked = readPickedAsset(s.getPopup())
      if (!picked) {
        s.showValidationMessage('Please select an asset')
        return false
      }
      if (picked.assetId !== 'null') return picked.assetId
      try {
        return (
          await fetchText(
            `${PROPERTY_ASSETS}?action=addAsset&propertyId=${encodeURIComponent(propertyId)}&defaultAssetId=${encodeURIComponent(
              picked.defaultId,
            )}&buildingId=${encodeURIComponent(picked.buildingId)}&editOnly=true`,
          )
        ).trim()
      } catch (err) {
        s.showValidationMessage(`Failed to create asset: ${err instanceof Error ? err.message : String(err)}`)
        return false
      }
    },
  })
  const id = result && result.value ? String(result.value) : ''
  if (!id) return null
  if (id.indexOf('___') < 0) {
    showError('Could not read that asset. Please select it again.')
    return null
  }
  return id
}
