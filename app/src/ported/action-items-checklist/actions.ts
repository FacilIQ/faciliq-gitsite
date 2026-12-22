// The Action Items page's writes (ActionItemsPage.tsx), and the R&M conversion the property record's
// action item row shares (action-item-rm/AddRmProject.tsx). Prompts keep the SPA's existing wording:
// - Mark complete: Maestro actionItemComplete (signs the item's Status signature).
// - Assign to me: Maestro actionItemAssign (puts the caller in Assigned To; the Action Items
//   Post-save then runs as for an assignment on the edit page).
// - Add R&M project: the classic confirm, the shared asset picker, then /b/propertyAssets
//   createRMFromActionItem with the classic parameters. That creates the R&M, moves the item's notes,
//   documents and photos to it and stores the item's id on it (sourceActionItemId); the item stays
//   open. The new R&M opens in the SPA editor.
// - New action item: Select Property, then /b/propertyAssets createAndNav form=actionItem (the
//   property pages' own create); the new item opens in the SPA editor.
import { createdRecordUrl } from '../../lib/createdUrl'
import { ApiError, maestroGet, maestroPost } from '../../lib/useMaestro'
import { closeWait, popupWait } from '../project-contracting/mount'
import { PROPERTY_ASSETS, fetchText, pickAsset, showError, swal } from '../incident-widgets/pickAsset'
import { entryLink } from '../incident-reports/lib/spaLinks'

type Navigate = (path: string) => void

// House dialog buttons (FacilIQ style, as the classic Action Items page): role color on confirm,
// muted cancel, Cancel first.
const PRIMARY = { confirmButtonColor: '#0664BA', cancelButtonColor: '#5B6B7C', reverseButtons: true }
const APPROVE = { ...PRIMARY, confirmButtonColor: '#16A34A' }

const errorText = (err: unknown, fallback: string): string =>
  (err instanceof ApiError || err instanceof Error) && err.message ? err.message : fallback

/** Runs one request behind the wait popup; a failure shows the server's message. True on success. */
async function withWait(run: () => Promise<unknown>, fallback: string): Promise<boolean> {
  popupWait('Please wait')
  try {
    await run()
    closeWait()
    return true
  } catch (err) {
    closeWait()
    showError(errorText(err, fallback))
    return false
  }
}

export async function completeItem(recordId: string, entryId: string): Promise<boolean> {
  const ok = await swal().fire({
    title: 'Mark as Complete?',
    text: 'Are you sure you want to mark this action item as complete?',
    type: 'question',
    showCancelButton: true,
    confirmButtonText: 'Yes, mark complete',
    ...APPROVE,
    cancelButtonText: 'Cancel',
    customClass: { popup: 'fq-pick-popup' },
  })
  if (!ok.value) return false
  return withWait(() => maestroPost('actionItemComplete', { recordId, entryId }), 'Could not complete the action item.')
}

export function assignToMe(recordId: string, entryId: string): Promise<boolean> {
  return withWait(() => maestroPost('actionItemAssign', { recordId, entryId }), 'Could not assign the action item.')
}

export interface RmFromActionItem {
  propertyId: string
  entryId: string
  ticket: string
  actionItem: string
  actionItemDesc: string
}

// One request per click: a double click would otherwise create two projects.
let converting = false

export async function convertToRm(data: RmFromActionItem, navigate: Navigate): Promise<void> {
  if (converting) return
  const ok = await swal().fire({
    title: 'Convert to R&M?',
    text: `Are you sure you want to convert ${data.ticket || 'this action item'} to an R&M Project?`,
    type: 'question',
    showCancelButton: true,
    confirmButtonText: 'Yes, convert it',
    ...PRIMARY,
    cancelButtonText: 'Cancel',
    customClass: { popup: 'fq-pick-popup' },
  })
  if (!ok.value) return
  const assetId = await pickAsset(data.propertyId)
  if (!assetId || converting) return
  converting = true
  // The classic body, encoding included (actionItem / actionItemDesc / dest are encoded once more).
  const usp = new URLSearchParams()
  usp.append('action', 'createRMFromActionItem')
  usp.append('propertyId', data.propertyId)
  usp.append('assetId', assetId)
  usp.append('actionItemEntryId', data.entryId)
  usp.append('actionItem', encodeURIComponent(data.actionItem))
  usp.append('actionItemDesc', encodeURIComponent(data.actionItemDesc))
  usp.append('dest', encodeURIComponent(window.location.href))
  popupWait('Please wait')
  try {
    const answer = (await fetchText(`${PROPERTY_ASSETS}?${usp.toString()}`)).trim()
    // Only a link on this site or the classic site is followed.
    const url = createdRecordUrl(answer)
    if (!url) throw new Error(/^(https?:|\/)/i.test(answer) || !answer ? 'No R&M link came back.' : answer)
    closeWait()
    const link = entryLink(url, 'maintenanceReq')
    if (link && link.spa) navigate(link.path)
    else window.open(link ? link.href : url, '_blank', 'noopener')
  } catch (err) {
    closeWait()
    showError(errorText(err, 'Could not create the R&M project.'))
  } finally {
    converting = false
  }
}

const esc = (s: string): string =>
  s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string)

interface PropertyRow {
  id: string
  fields: Record<string, { display?: string } | undefined>
}

/** Select Property: the caller's properties in the Select Asset dialog's look. The chosen id, or null. */
async function pickProperty(): Promise<string | null> {
  let rows: PropertyRow[]
  try {
    rows = (await maestroGet<{ rows: PropertyRow[] }>('properties')).rows || []
  } catch (err) {
    showError(`Properties could not load: ${errorText(err, 'request failed')}`)
    return null
  }
  const list = rows
    .map(r => {
      const name = (r.fields.propertyName?.display || '').trim()
      const num = (r.fields.propertyNumber?.display || r.fields.propNumber?.display || '').trim()
      return { id: r.id, label: num && !name.includes(num) ? `${name} (${num})` : name || num || r.id }
    })
    .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true, sensitivity: 'base' }))
  if (!list.length) {
    showError('No properties on your profile')
    return null
  }
  const html = `<div class="assetPicker">
    <div class="assetPickerBar"><input id="propertySearch" type="search" placeholder="Type a property name or number…" autocomplete="off" aria-label="Search properties" /></div>
    <div class="assetList" role="radiogroup" aria-label="Properties">${list
      .map(p => `<label class="rmAsset"><input type="radio" name="aiProperty" value="${esc(p.id)}" /><span>${esc(p.label)}</span></label>`)
      .join('')}<div class="assetPickerEmpty hide">No property matches</div></div></div>`
  const s = swal()
  const result = await s.fire({
    title: '<strong>Select Property</strong>',
    html,
    customClass: { popup: 'asset-picker fq-pick-popup' },
    showCloseButton: true,
    showCancelButton: true,
    confirmButtonText: 'Confirm',
    ...PRIMARY,
    cancelButtonText: 'Cancel',
    onOpen: () => {
      const popup = s.getPopup()
      const confirm = s.getConfirmButton()
      confirm.disabled = true
      const search = popup.querySelector<HTMLInputElement>('#propertySearch')
      const rowsEl = Array.from(popup.querySelectorAll<HTMLLabelElement>('.rmAsset'))
      const empty = popup.querySelector<HTMLElement>('.assetPickerEmpty')
      search?.addEventListener('input', () => {
        const q = search.value.trim().toLowerCase()
        let shown = 0
        for (const row of rowsEl) {
          const hit = !q || (row.textContent || '').toLowerCase().includes(q)
          row.classList.toggle('hide', !hit)
          if (hit) shown++
        }
        empty?.classList.toggle('hide', shown > 0)
      })
      popup.addEventListener('change', e => {
        const input = e.target as HTMLInputElement
        if (input.name !== 'aiProperty') return
        confirm.disabled = false
        for (const row of rowsEl) row.classList.toggle('is-selected', row.contains(input))
      })
      search?.focus()
    },
    preConfirm: () => {
      const picked = s.getPopup().querySelector<HTMLInputElement>('input[name="aiProperty"]:checked')
      if (!picked) {
        s.showValidationMessage('Please select a property')
        return false
      }
      return picked.value
    },
  })
  return result && result.value ? String(result.value) : null
}

let creating = false

export async function newActionItem(navigate: Navigate): Promise<void> {
  if (creating) return
  const propertyId = await pickProperty()
  if (!propertyId || creating) return
  creating = true
  const usp = new URLSearchParams()
  usp.append('action', 'createAndNav')
  usp.append('propertyId', propertyId)
  usp.append('form', 'actionItem')
  // Same double-encoding the property pages use, so `_dest` round-trips the same way.
  usp.append('dest', encodeURIComponent(window.location.href))
  popupWait('Please wait')
  try {
    const answer = (await fetchText(`${PROPERTY_ASSETS}?${usp.toString()}`)).trim()
    const url = createdRecordUrl(answer)
    if (!url) throw new Error(/^(https?:|\/)/i.test(answer) || !answer ? 'No record URL came back.' : answer)
    closeWait()
    const link = entryLink(url, 'actionItemsForm')
    if (link && link.spa) navigate(link.path)
    else window.open(link ? link.href : url, '_blank', 'noopener')
  } catch (err) {
    closeWait()
    showError(`Could not create it: ${errorText(err, 'request failed')}`)
  } finally {
    creating = false
  }
}
