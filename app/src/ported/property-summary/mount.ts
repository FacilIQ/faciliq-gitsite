import { withClassicSite } from '../../lib/classicSiteLinks'
// Mounts the classic Property Summary budget table (the property page's Property Summary tab) in the
// SPA. The Maestro runs the classic report's own server code (action=propertySummary) and returns its
// HTML: the Budget Summary header, the KPI cards, the toolbar and the budget table. This injects it
// and runs the page's client behaviour, ported from faciliq-relate-apps
// apps/merge-reports/vanilla/property-summary-merge/static/script.js:
// - group and section headers fold (All Buildings starts folded, as classic); the open headers are
//   kept for the session, as classic sessionStorage downCarets (here per property);
// - Expand All / Collapse All;
// - the asset search (asset name or GL code): a hit opens its group and section, scrolls to the row
//   and flashes it;
// - the KPI card Project type filter switches both cards of that kind;
// - the Legend dropdown;
// - + Capex Project / + R&M Project: the shared asset picker, then /b/propertyAssets createAndNav
//   (capexProj / repairMaint), the classic request; the new entry opens in the SPA editor;
// - + Action Item: /b/propertyAssets createAndNav (actionItem), the classic request; the new item
//   opens in the SPA editor (classic opened it in a new tab).
// Port changes:
// - Property Actions opens the property's asset page (edit assets, add building, mark as…, move); the
//   asset edit / remove / add-to-section buttons live there.
// - Asset and project links open SPA routes (the asset / project editor); classic opened the Relate
//   pages.
import { BASENAME } from '../../lib/base'
import { setSafeHtml } from '../../lib/safeHtml'
import { createdRecordUrl } from '../../lib/createdUrl'
import { closeWait, popupWait } from '../project-contracting/mount'
import { PROPERTY_ASSETS, fetchText, pickAsset, showError } from '../incident-widgets/pickAsset'
import { classicUrl, entryLink, isPlainClick } from '../incident-reports/lib/spaLinks'

export interface PropertySummaryOptions {
  recordId: string
  navigate: (path: string) => void
  /** Property Actions: one of PROPERTY_ACTIONS, done on the asset page. */
  propertyAction: (action: string) => void
  canAddCapex: boolean
  canAddRm: boolean
  /**
   * The R&M-only summary (classic test-prop-summ, for callers with R&M but no CapEx access): its
   * description links are R&M items, and a default asset the property lacks links to the classic
   * add-asset request, which creates the asset; that link opens on the classic site in a new tab.
   */
  rmOnly?: boolean
}

/** Classic's Property Actions items, by their icon class. */
const PROPERTY_ACTIONS: Record<string, string> = {
  editPropertyAssets: 'edit',
  addNewBuilding: 'building',
  currentProperty: 'current',
  acquisitionProperty: 'acquisition',
  dispositionProperty: 'disposition',
  deadDealProperty: 'deadDeal',
  moveProperty: 'move',
  propCategoryHistory: 'history',
}

type CreateForm = 'capexProj' | 'repairMaint' | 'actionItem'

/** The property form a new entry is on, for its SPA editor route. */
const CREATED_FORM: Record<CreateForm, string> = {
  capexProj: 'projects',
  repairMaint: 'maintenanceReq',
  actionItem: 'actionItemsForm',
}

/** Points an anchor at an SPA path (href keeps the basename so a new tab works). */
function toSpa(a: HTMLAnchorElement, path: string): void {
  a.setAttribute('href', BASENAME + path)
  a.dataset.spaPath = path
  a.removeAttribute('target')
}

function mapLinks(host: HTMLElement, rmOnly: boolean): void {
  host.querySelectorAll<HTMLAnchorElement>('a[href]').forEach(a => {
    const href = a.getAttribute('href') || ''
    if (rmOnly && href.startsWith('/b/propertyAssets?action=addAsset&')) {
      a.setAttribute('href', classicUrl(href))
      a.setAttribute('target', '_blank')
      a.setAttribute('rel', 'noopener noreferrer')
      return
    }
    if (href === '#' || !href.includes('editdatarecord.jsp')) return
    const cell = a.closest('.flex-cell')
    const form = cell?.classList.contains('asset') ? 'assets' : cell?.classList.contains('dow') ? (rmOnly ? 'maintenanceReq' : 'projects') : ''
    const link = form ? entryLink(href, form) : null
    if (link && link.spa) toSpa(a, link.path)
    else {
      a.setAttribute('href', classicUrl(href))
      a.setAttribute('target', '_blank')
      a.setAttribute('rel', 'noopener noreferrer')
    }
  })
}

/** Leaves out what lives on the asset page, and the buttons the caller may not use. */
function trim(host: HTMLElement, opts: PropertySummaryOptions): void {
  host.querySelectorAll<HTMLElement>('#propertyActions li').forEach(li => {
    const icon = li.querySelector('.cBtnIcon')
    const action = icon && [...icon.classList].map(c => PROPERTY_ACTIONS[c]).find(Boolean)
    if (!action) { li.remove(); return }
    const a = li.querySelector<HTMLAnchorElement>('a')
    if (!a) return
    a.dataset.propertyAction = action
    a.setAttribute('href', '#')
  })
  host.querySelectorAll('.editPropButtons, .groupHeadLink, .removeBuildingLink').forEach(el => el.remove())
  host.querySelectorAll<HTMLButtonElement>('.psHeaderButtons button').forEach(btn => {
    const which = btn.dataset.whichAsset
    if (btn.id === 'addActionItemBtn') btn.dataset.create = 'actionItem'
    else if (which === 'capex') {
      if (!opts.canAddCapex || btn.classList.contains('hide')) btn.remove()
      else btn.dataset.create = 'capexProj'
    } else if (which === 'rm') {
      if (!opts.canAddRm || btn.classList.contains('hide')) btn.remove()
      else btn.dataset.create = 'repairMaint'
    } else btn.remove()
  })
}

function wireFolds(host: HTMLElement, storageKey: string): () => void {
  const heads = Array.from(host.querySelectorAll<HTMLElement>('.groupHead, .sectionHead'))
  const bodyOf = (head: HTMLElement): HTMLElement | null =>
    head.classList.contains('MasterBuildings')
      ? host.querySelector<HTMLElement>('.BuildingsMasterDiv')
      : (head.nextElementSibling as HTMLElement | null)
  const caretOf = (head: HTMLElement) => head.querySelector('span.caret') || head.querySelector('span')
  const setOpen = (head: HTMLElement, open: boolean) => {
    bodyOf(head)?.classList.toggle('hide', !open)
    const c = caretOf(head)?.classList
    c?.remove(open ? 'up' : 'down')
    c?.add(open ? 'down' : 'up')
  }
  const save = () => {
    const open: string[] = []
    host.querySelectorAll('.caret.down').forEach(el => {
      const id = el.parentElement?.id || el.parentElement?.parentElement?.id
      if (id) open.push(id)
    })
    try { sessionStorage.setItem(storageKey, JSON.stringify(open)) } catch { /* storage full or off */ }
  }

  const onToggle = (ev: Event) => {
    const toggle = (ev.target as HTMLElement).closest('.itemToggle')
    const head = toggle?.closest<HTMLElement>('.groupHead, .sectionHead')
    if (!toggle || !head || !host.contains(head)) return
    setOpen(head, !caretOf(head)?.classList.contains('down'))
    save()
  }
  host.addEventListener('click', onToggle)

  // All Buildings starts folded, as classic.
  const master = host.querySelector<HTMLElement>('.groupHead.MasterBuildings')
  if (master) setOpen(master, false)
  // Headers opened earlier this session.
  let saved: string[] = []
  try { saved = JSON.parse(sessionStorage.getItem(storageKey) || '[]') } catch { saved = [] }
  for (const id of saved) {
    const head = heads.find(h => h.id === id)
    if (head) setOpen(head, true)
  }

  const all = (open: boolean) => {
    heads.forEach(h => {
      // Expand / Collapse All work on the header's own next block, as classic.
      ;(h.nextElementSibling as HTMLElement | null)?.classList.toggle('hide', !open)
      h.querySelectorAll('.caret').forEach(c => { c.classList.remove(open ? 'up' : 'down'); c.classList.add(open ? 'down' : 'up') })
    })
    save()
  }
  const expand = host.querySelector('.cBtnIcon.expand')?.parentElement
  const collapse = host.querySelector('.cBtnIcon.collapseAll')?.parentElement
  const onExpand = () => all(true)
  const onCollapse = () => all(false)
  expand?.addEventListener('click', onExpand)
  collapse?.addEventListener('click', onCollapse)

  return () => {
    host.removeEventListener('click', onToggle)
    expand?.removeEventListener('click', onExpand)
    collapse?.removeEventListener('click', onCollapse)
  }
}

function wireSearch(host: HTMLElement): () => void {
  const input = host.querySelector<HTMLInputElement>('#propAssetSearch')
  const results = host.querySelector<HTMLElement>('#searchContent')
  if (!input || !results) return () => {}
  results.classList.add('hide')
  const assets = Array.from(host.querySelectorAll<HTMLElement>('.flex-row.assetItem .asset.info'))
  assets.forEach((a, i) => { a.dataset.assetNumber = String(i + 1) })
  const timers: number[] = []

  const openTo = (cell: HTMLElement) => {
    const section = cell.closest('.section')
    const group = cell.closest('.group')
    for (const body of [section, group]) {
      if (!body) continue
      body.classList.remove('hide')
      const head = body.previousElementSibling
      const caret = head?.querySelector('div span')
      caret?.classList.remove('up')
      caret?.classList.add('down')
    }
    // Inside All Buildings: open that too.
    const master = cell.closest('.BuildingsMasterDiv')
    if (master) {
      master.classList.remove('hide')
      const caret = host.querySelector('.groupHead.MasterBuildings .caret')
      caret?.classList.remove('up')
      caret?.classList.add('down')
    }
    cell.scrollIntoView({ block: 'center' })
    for (let i = 0; i < 6; i++) timers.push(window.setTimeout(() => cell.classList.toggle('flashProject'), i * 500))
  }

  const onKey = () => {
    const q = input.value.toLowerCase()
    results.textContent = ''
    if (!q) { results.classList.add('hide'); return }
    const table = document.createElement('table')
    const body = document.createElement('tbody')
    for (const cell of assets) {
      const gl = cell.parentElement?.querySelector<HTMLElement>('.glCode.info.flex-cell')
      if (!(cell.innerText.toLowerCase().includes(q) || (gl && gl.innerText.toLowerCase().includes(q)))) continue
      const tr = document.createElement('tr')
      tr.className = 'searchRow searchItem'
      const td = document.createElement('td')
      td.className = 'searchCell'
      td.textContent = `${cell.innerText.replace(/\n/g, '')} - ${cell.dataset.group ?? ''} - ${cell.dataset.section ?? ''}`
      tr.appendChild(td)
      tr.addEventListener('click', () => {
        results.textContent = ''
        results.classList.add('hide')
        input.value = ''
        openTo(cell)
      })
      body.appendChild(tr)
    }
    table.appendChild(body)
    if (body.childElementCount) {
      results.appendChild(table)
      results.classList.remove('hide')
    } else results.classList.add('hide')
  }
  const onClick = () => window.setTimeout(() => { if (!input.value) results.classList.add('hide') }, 50)
  input.addEventListener('input', onKey)
  input.addEventListener('click', onClick)
  return () => {
    input.removeEventListener('input', onKey)
    input.removeEventListener('click', onClick)
    timers.forEach(t => window.clearTimeout(t))
  }
}

export function mountPropertySummary(host: HTMLElement, html: string, opts: PropertySummaryOptions): () => void {
  // The header buttons' classic onclick="whichAsset('capex' | 'rm')" becomes a data attribute before
  // the markup is parsed (an inline handler, even one the sanitizer drops, trips the CSP).
  setSafeHtml(host, html.replace(/\sonclick="whichAsset\('(capex|rm)'\)"/g, ' data-which-asset="$1"'))
  trim(host, opts)
  mapLinks(host, !!opts.rmOnly)
  const cleanups = [wireFolds(host, `ps-open:${opts.recordId}`), wireSearch(host)]

  let creating = false
  const create = async (form: CreateForm) => {
    if (creating) return
    let assetId = ''
    if (form !== 'actionItem') {
      const picked = await pickAsset(opts.recordId)
      if (!picked) return
      assetId = picked
    }
    creating = true
    popupWait('Please wait')
    try {
      const usp = new URLSearchParams()
      usp.append('action', 'createAndNav')
      usp.append('propertyId', opts.recordId)
      usp.append('form', form)
      if (assetId) usp.append('assetId', assetId)
      // The classic double encoding, so `_dest` round-trips the same way.
      usp.append('dest', encodeURIComponent(window.location.href))
      const answer = (await fetchText(`${PROPERTY_ASSETS}?${usp.toString()}`)).trim()
      // Only a link on this site or the classic site is followed.
      const url = createdRecordUrl(answer)
      if (!url) throw new Error(/^(https?:|\/)/i.test(answer) || !answer ? 'No record link came back.' : answer)
      const link = entryLink(url, CREATED_FORM[form])
      closeWait()
      if (link && link.spa) opts.navigate(link.path)
      else window.location.href = withClassicSite(classicUrl(url))
    } catch (err) {
      closeWait()
      showError(`Could not create it: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      creating = false
    }
  }

  const onClick = (ev: MouseEvent) => {
    const target = ev.target as HTMLElement
    const a = target.closest<HTMLAnchorElement>('a[data-spa-path]')
    if (a && host.contains(a) && isPlainClick(ev)) {
      ev.preventDefault()
      opts.navigate(a.dataset.spaPath || '/')
      return
    }
    const act = target.closest<HTMLElement>('[data-property-action]')
    if (act && host.contains(act)) {
      ev.preventDefault()
      act.closest('.dropdown')?.classList.remove('open')
      opts.propertyAction(act.dataset.propertyAction || '')
      return
    }
    const btn = target.closest<HTMLButtonElement>('button[data-create]')
    if (btn && host.contains(btn)) {
      void create(btn.dataset.create as CreateForm)
      return
    }
    const toggle = target.closest<HTMLElement>('.dropdown-toggle')
    const menu = toggle?.closest<HTMLElement>('.dropdown')
    if (toggle && menu && host.contains(menu)) {
      ev.preventDefault()
      menu.classList.toggle('open')
      return
    }
    host.querySelectorAll('.dropdown.open').forEach(d => { if (!d.contains(target)) d.classList.remove('open') })
  }
  // Card type filter: the filter in either CapEx (or R&M) card switches both cards of that kind.
  const onChange = (ev: Event) => {
    const select = ev.target
    if (!(select instanceof HTMLSelectElement) || !select.classList.contains('psTypeFilter')) return
    const group = select.dataset.group || ''
    host.querySelectorAll<HTMLSelectElement>('.psTypeFilter').forEach(other => {
      if (other.dataset.group === group) other.value = select.value
    })
    host.querySelectorAll<HTMLElement>('.psCard').forEach(card => {
      if (card.dataset.group !== group) return
      card.querySelectorAll<HTMLElement>('.psCardView').forEach(view => { view.hidden = (view.dataset.type || '') !== select.value })
    })
  }
  const onDocClick = (ev: MouseEvent) => {
    if (!host.contains(ev.target as Node)) host.querySelectorAll('.dropdown.open').forEach(d => d.classList.remove('open'))
  }
  host.addEventListener('click', onClick)
  host.addEventListener('change', onChange)
  document.addEventListener('click', onDocClick)

  return () => {
    cleanups.forEach(c => c())
    host.removeEventListener('click', onClick)
    host.removeEventListener('change', onChange)
    document.removeEventListener('click', onDocClick)
    host.textContent = ''
  }
}
