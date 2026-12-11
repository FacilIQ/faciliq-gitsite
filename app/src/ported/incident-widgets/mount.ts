// Mounts the classic incident report widgets in the SPA incident editor. The Maestro runs each
// widget's own server code on the incident (action=incidentWidgets) and returns its HTML; this
// injects it and runs the classic page behaviour:
// - Individuals Involved / Witnesses (individuals-involved, witnesses): the classic lists. Classic
//   "Add" commits a blank row (/b/globalForms) and opens its edit page in a new tab, and the pencil
//   opens a row's edit page; here both open the row in the SPA editor in a dialog, and a new row is
//   stored only when its form is saved (Maestro save with linkEntryId = the incident).
// - Projects Created (incident-r-m-add): + R&M Project / + CapEx Project, the classic confirm, the
//   shared asset picker, then /b/propertyAssets createProjectFromIncident with the classic
//   parameters; the new project opens in the SPA editor. Ticket links open the SPA editor too.
// - Delete (classic's trash column, drawn for whoever may edit the rows): a confirm, then the Maestro
//   deletes the row (incidentPersonDelete) and the widgets load again.
import { BASENAME } from '../../lib/base'
import { CLASSIC_ORIGIN } from '../../lib/classic'
import { setSafeHtml } from '../../lib/safeHtml'
import { closeWait, popupWait, sanitize, wireCollapse } from '../project-contracting/mount'
import { applyStatusBadges } from '../project-contracting/vendor/statusBadge'
import { entryLink } from '../incident-reports/lib/spaLinks'
import { PROPERTY_ASSETS, fetchText, pickAsset, showError, swal } from './pickAsset'

export type PersonForm = 'individualsInvolved' | 'witnesses'

export interface IncidentHosts {
  individuals: HTMLElement
  witnesses: HTMLElement
  projects: HTMLElement
}

export interface IncidentHtml {
  individuals: string
  witnesses: string
  projects: string
}

export interface IncidentOptions {
  canEdit: boolean
  navigate: (path: string) => void
  /** Open one individual / witness (or 'new') in the SPA editor. */
  openPerson: (form: PersonForm, entryId: string) => void
  /** Whether the incident editor has unsaved edits (they are lost when a project opens). */
  isDirty: () => boolean
  /** Delete one individual / witness (after the confirm); resolves when the widgets have reloaded. */
  deletePerson: (form: PersonForm, entryId: string) => Promise<void>
}

/** headF writes `groups.addHeader("<id>", <open>)` in a script; the SPA honours `open` after the scripts go. */
function closedHeaders(html: string): string[] {
  return [...html.matchAll(/groups\.addHeader\("([^"]+)",\s*false\)/g)].map(m => m[1])
}

function prepare(host: HTMLElement, html: string): void {
  const closed = closedHeaders(html)
  setSafeHtml(host, html)
  sanitize(host)
  wireCollapse(host)
  for (const id of closed) {
    const title = host.querySelector<HTMLElement>(`.sectionTitle img[id="${CSS.escape(id)}"]`)?.closest<HTMLElement>('.sectionTitle')
    if (title && !title.classList.contains('is-closed')) title.click()
  }
}

function entryIdOf(href: string): string {
  // sanitize() made classic links absolute; the ids are in the query either way.
  try {
    return new URL(href, 'https://spa.local').searchParams.get('_id2')?.trim() ?? ''
  } catch {
    return ''
  }
}

function wirePeople(host: HTMLElement, form: PersonForm, opts: IncidentOptions, signal: AbortSignal): void {
  const add = host.querySelector<HTMLAnchorElement>('a#newEntry')
  if (add) {
    if (!opts.canEdit) add.remove()
    else {
      add.removeAttribute('href')
      add.removeAttribute('target')
      add.setAttribute('role', 'button')
      add.setAttribute('tabindex', '0')
      add.dataset.person = 'new'
    }
  }
  // Classic's trash link is javascript:delObj(...), which the sanitizer drops: draw the button in the
  // Delete cell from the row's Edit link (before that link is rewired below).
  host.querySelectorAll<HTMLTableCellElement>('td.Delete').forEach(td => {
    const rowId = entryIdOf(td.closest('tr')?.querySelector('td.Edit a.linkCol')?.getAttribute('href') || '')
    td.textContent = ''
    if (!opts.canEdit || !rowId) return
    const del = document.createElement('a')
    del.className = 'linkCol'
    del.setAttribute('role', 'button')
    del.setAttribute('tabindex', '0')
    del.dataset.personDelete = rowId
    const span = document.createElement('span')
    span.title = 'Delete'
    const img = document.createElement('img')
    img.src = CLASSIC_ORIGIN + '/images/icons/relate-icons/trash.svg'
    img.className = 'svg'
    img.alt = 'Delete'
    span.appendChild(img)
    del.appendChild(span)
    td.appendChild(del)
  })
  if (!opts.canEdit) host.querySelectorAll('th.Delete').forEach(th => th.remove())
  host.querySelectorAll<HTMLAnchorElement>('a.linkCol').forEach(a => {
    if (a.dataset.personDelete) return
    const id = entryIdOf(a.getAttribute('href') || '')
    if (!id) {
      a.remove()
      return
    }
    a.removeAttribute('href')
    a.removeAttribute('target')
    a.setAttribute('role', 'button')
    a.setAttribute('tabindex', '0')
    a.dataset.person = id
    a.textContent = opts.canEdit ? 'Edit' : 'View'
  })
  const fire = (el: HTMLElement) => {
    if (el.dataset.personDelete) {
      const id = el.dataset.personDelete
      void swal()
        .fire({
          title: 'Delete?',
          text: `Delete this ${form === 'witnesses' ? 'witness' : 'individual'}? This cannot be undone.`,
          type: 'warning',
          showCancelButton: true,
          confirmButtonText: 'Delete',
          cancelButtonText: 'Cancel',
          customClass: { popup: 'fq-pick-popup' },
        })
        .then(async result => {
          if (!result.value) return
          try {
            await opts.deletePerson(form, id)
          } catch (err) {
            showError(err instanceof Error ? err.message : String(err))
          }
        })
      return
    }
    opts.openPerson(form, el.dataset.person || 'new')
  }
  host.addEventListener('click', e => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-person], [data-person-delete]')
    if (el && host.contains(el)) {
      e.preventDefault()
      fire(el)
    }
  }, { signal })
  host.addEventListener('keydown', e => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-person], [data-person-delete]')
    if (el && host.contains(el) && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault()
      fire(el)
    }
  }, { signal })
}

type ProjectKind = 'rm' | 'capex'
const KIND_LABEL: Record<ProjectKind, string> = { rm: 'R&M Project', capex: 'CapEx Project' }
const KIND_FORM: Record<ProjectKind, string> = { rm: 'maintenanceReq', capex: 'projects' }

// One request per click: a double click would otherwise create two projects.
let converting = false

async function createProject(kind: ProjectKind, data: { propertyId: string; incidentEntryId: string }, assetId: string, navigate: (path: string) => void): Promise<void> {
  if (converting) return
  converting = true
  const usp = new URLSearchParams()
  usp.append('action', 'createProjectFromIncident')
  usp.append('kind', kind)
  usp.append('propertyId', data.propertyId)
  usp.append('assetId', assetId)
  usp.append('incidentEntryId', data.incidentEntryId)
  // As classic: _dest rides inside the returned URL, encoded once more.
  usp.append('dest', encodeURIComponent(window.location.href))
  popupWait('Please wait')
  try {
    const url = (await fetchText(`${PROPERTY_ASSETS}?${usp.toString()}`)).trim()
    if (!url.startsWith('/') && !url.startsWith('http')) throw new Error(url || 'No project link came back.')
    closeWait()
    const link = entryLink(url, KIND_FORM[kind])
    if (link && link.spa) navigate(link.path)
    else window.open(link ? link.href : url, '_blank', 'noopener')
  } catch (err) {
    closeWait()
    // The project commits before the copies, so a late failure can leave it in place.
    showError(`The project did not finish: ${err instanceof Error ? err.message : String(err)}. Open the incident report again to see whether it is listed under Projects Created.`)
  } finally {
    converting = false
  }
}

function wireProjects(host: HTMLElement, opts: IncidentOptions, signal: AbortSignal): void {
  applyStatusBadges(host as unknown as Document, undefined)
  host.querySelectorAll<HTMLAnchorElement>('a.irProj-link').forEach(a => {
    const row = a.closest('tr')
    const kind = (row?.cells[0]?.textContent || '').trim() === 'CapEx' ? 'projects' : 'maintenanceReq'
    const link = entryLink(a.getAttribute('href'), kind)
    if (link && link.spa) {
      a.setAttribute('href', BASENAME + link.path)
      a.removeAttribute('target')
      a.dataset.spaPath = link.path
    }
  })
  host.addEventListener('click', e => {
    const t = e.target as HTMLElement
    const a = t.closest<HTMLAnchorElement>('a[data-spa-path]')
    if (a && host.contains(a) && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
      e.preventDefault()
      opts.navigate(a.dataset.spaPath || '/')
      return
    }
    const btn = t.closest<HTMLElement>('.irProj-add')
    const section = btn?.closest<HTMLElement>('.irProj')
    if (!btn || !section) return
    const kind: ProjectKind = btn.getAttribute('data-kind') === 'capex' ? 'capex' : 'rm'
    const data = {
      propertyId: section.getAttribute('data-property-id') || '',
      incidentEntryId: section.getAttribute('data-entry-id') || '',
    }
    const ticket = section.getAttribute('data-ticket') || 'this incident report'
    const unsaved = opts.isDirty() ? ' Unsaved changes on this page are lost.' : ''
    void swal()
      .fire({
        title: `Create ${KIND_LABEL[kind]}?`,
        text: `Create ${kind === 'rm' ? 'an' : 'a'} ${KIND_LABEL[kind]} from ${ticket}? Its notes, photos and documents are copied to the project.${unsaved}`,
        type: 'question',
        showCancelButton: true,
        confirmButtonText: 'Yes, create it',
        cancelButtonText: 'Cancel',
        customClass: { popup: 'fq-pick-popup' },
      })
      .then(async result => {
        if (!result.value) return
        const assetId = await pickAsset(data.propertyId)
        if (assetId) await createProject(kind, data, assetId, opts.navigate)
      })
  }, { signal })
}

/** Injects the widgets' HTML and wires them. Returns a dispose function. */
export function mountIncidentWidgets(hosts: IncidentHosts, html: IncidentHtml, opts: IncidentOptions): () => void {
  const ac = new AbortController()
  prepare(hosts.individuals, html.individuals)
  prepare(hosts.witnesses, html.witnesses)
  prepare(hosts.projects, html.projects)
  wirePeople(hosts.individuals, 'individualsInvolved', opts, ac.signal)
  wirePeople(hosts.witnesses, 'witnesses', opts, ac.signal)
  // A new incident has no id for a project to point at (the server writes a hidden marker).
  if (!hosts.projects.querySelector('.irProjEmpty')) wireProjects(hosts.projects, opts, ac.signal)
  else hosts.projects.innerHTML = ''
  return () => {
    ac.abort()
    closeWait()
    hosts.individuals.innerHTML = ''
    hosts.witnesses.innerHTML = ''
    hosts.projects.innerHTML = ''
  }
}
