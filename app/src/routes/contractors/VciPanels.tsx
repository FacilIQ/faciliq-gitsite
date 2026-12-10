import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { maestroGet } from '../../lib/useMaestro'
import { cleanHtml } from '../../lib/safeHtml'
import { InSlot } from '../properties/slots'
import { DeleteDialog, EditDialog } from '../properties/EntryAttachments'
import ContractorNotes from '../../ported/contractor-notes/ContractorNotes'
import PropertiesTab from './PropertiesTab'
import { ApprovalOnRecordCard, PacketBanner, readApproval, readPacketState } from './PacketStatus'
import { confirmReview, uploadContractorFiles } from './staffApi'
import { uploadSelfFiles } from '../contractor-self/selfApi'

/*
 * The classic merge-report rows on a contractor's Vendor/Contractor Info page, drawn into their rows
 * of the SPA form: Notes (contractor-notes-merge, its ported client), Documents (global-documents-merge) and Vendor
 * packet docs (vendor-packet-documents) in the classic markup the Maestro renders
 * (contractorEntryLists), and Selected Properties (vendor-info-prop-search-merge).
 *
 * The classic markup's page scripts are not run. Their controls are wired here instead:
 * + Document and each packet dropzone pick files (staffContractorUpload), the Edit pencil renames
 * a document and the trash deletes it (entryAttachmentEdit / entryAttachmentDelete on the VCI
 * entry), and Confirm review sends the ticked properties (reviewPropertyToggle).
 */

interface Lists { vciEntryId: string; documents: string; packet: string; notes: string; canDelete: boolean; errors: string[] }

type Act =
  | { kind: 'edit'; id: string; name: string }
  | { kind: 'delete'; id: string; label: string }

const ID2 = /_id2=([0-9]+___[0-9_]+)/
const DEL = /'(\d+___[\d_]+)'\)\s*$/

function rowName(tr: Element | null): string {
  const cell = tr?.querySelector('td[class="Document name"]')
  const t = (cell?.textContent || '').trim()
  return t === '[no data]' ? '' : t
}

function rowFile(tr: Element | null): string {
  return (tr?.querySelector('td.Document a')?.textContent || '').trim()
}

/** Classic markup with its controls rewired; `onAct` for Edit / Delete, `onPick` for an upload type. */
function ClassicHtml({ html, canDelete, onAct, onPick, onReview, storedNames = false }: {
  html: string
  /** The packet tables print the stored file name (with its -timeStamp suffix), as the link's path names it. */
  storedNames?: boolean
  canDelete: boolean
  onAct: (a: Act) => void
  onPick: (fileType: string) => void
  onReview?: (ids: string[]) => void
}) {
  const host = useRef<HTMLDivElement>(null)
  const cb = useRef({ onAct, onPick, onReview })
  cb.current = { onAct, onPick, onReview }
  useEffect(() => {
    const el = host.current
    if (!el) return
    el.innerHTML = cleanHtml(html)
    el.querySelectorAll('script, link, #packetWarning, #contractorApprovalOnRecord').forEach(n => n.remove())
    // Document links: the classic data-docvalue (opened by the page script) or a plain link.
    el.querySelectorAll<HTMLAnchorElement>('a[data-docvalue]').forEach(a => {
      a.href = a.getAttribute('data-docvalue') || '#'
    })
    el.querySelectorAll<HTMLAnchorElement>('td.Document a').forEach(a => {
      a.target = '_blank'
      a.rel = 'noopener'
      // Global Documents: classic's list script shows an image file by its name, not its thumbnail.
      const img = a.querySelector('img[alt]')
      if (img && !storedNames) a.textContent = img.getAttribute('alt') || ''
      if (storedNames) {
        const last = (a.getAttribute('href') || '').split('?')[0].split('/').pop() || ''
        try { if (last) a.textContent = decodeURIComponent(last) } catch { /* keep the cell text */ }
      }
    })
    // A checkbox cell prints the field's own label ("Show"), as the classic page does.
    el.querySelectorAll<HTMLTableCellElement>('td[class="Show on contractor projects"]').forEach(td => {
      const cb = td.querySelector('input[type=checkbox]')
      if (cb && !(td.textContent || '').trim()) (cb.parentElement?.tagName === 'LABEL' ? cb.parentElement : td).append('Show')
    })
    el.querySelectorAll<HTMLAnchorElement>('td.Edit a').forEach(a => {
      const id = (a.getAttribute('href') || '').match(ID2)?.[1]
      if (!id) { a.remove(); return }
      const tr = a.closest('tr')
      a.removeAttribute('target')
      a.href = '#'
      a.onclick = e => { e.preventDefault(); cb.current.onAct({ kind: 'edit', id, name: rowName(tr) }) }
    })
    el.querySelectorAll<HTMLAnchorElement>('td.Delete a').forEach(a => {
      const id = (a.getAttribute('data-js-href') || a.getAttribute('href') || '').match(DEL)?.[1]
      if (!id || !canDelete) { a.remove(); return }
      const tr = a.closest('tr')
      a.href = '#'
      a.onclick = e => { e.preventDefault(); cb.current.onAct({ kind: 'delete', id, label: rowFile(tr) || rowName(tr) || 'this document' }) }
    })
    // Collapsible section headers: classic toggles the section's .groupedRow.<header id> through
    // /jslib/groupingfields.js (a page script not run here). The twisty is drawn inline, as the SPA's
    // own sections draw it, and the header click collapses the section.
    el.querySelectorAll<HTMLImageElement>('img[id^="header_"][src*="btn_twisty"]').forEach(img => {
      const id = img.id
      const title = img.closest<HTMLElement>('.sectionTitle')
      const body = el.querySelector<HTMLElement>(`.groupedRow.${CSS.escape(id)}`)
      const tw = document.createElement('span')
      tw.style.cssText = 'display:inline-flex;margin:4px;vertical-align:middle'
      tw.setAttribute('aria-hidden', 'true')
      const draw = (open: boolean) => {
        tw.innerHTML = '<svg viewBox="0 0 16 16" width="16" height="16"><rect x="2.5" y="2.5" width="11" height="11" rx="1.5" fill="#fff" stroke="#6cace4"/><path d="M5 8h6" stroke="#6cace4" stroke-width="1.6"/>' + (open ? '' : '<path d="M8 5v6" stroke="#6cace4" stroke-width="1.6"/>') + '</svg>'
      }
      draw(true)
      img.replaceWith(tw)
      if (title && body) {
        title.setAttribute('role', 'button')
        title.setAttribute('aria-expanded', 'true')
        title.onclick = () => {
          const open = body.style.display === 'none'
          body.style.display = open ? '' : 'none'
          title.setAttribute('aria-expanded', String(open))
          draw(open)
        }
      }
    })
    // + Document (Global Documents) and each packet type's dropzone.
    el.querySelectorAll<HTMLElement>('#newEntry, .addDocumentButton').forEach(b => {
      b.onclick = () => cb.current.onPick('')
    })
    el.querySelectorAll<HTMLElement>('.packetDropzone').forEach(z => {
      let type = ''
      try {
        type = new URLSearchParams((z.getAttribute('data-upload-url') || '').split('?')[1] || '').get('fileType') || ''
      } catch { type = '' }
      z.removeAttribute('data-api-key')
      z.classList.add('dz-clickable')
      z.innerHTML = '<div class="dz-message">Drag and drop or click to upload…</div>'
      z.onclick = () => cb.current.onPick(type)
    })
    const confirm = el.querySelector<HTMLButtonElement>('#vpdConfirmReview')
    if (confirm) confirm.onclick = () => {
      const ids = Array.from(el.querySelectorAll<HTMLInputElement>('input.vpdReviewChk'))
        .filter(c => c.checked).map(c => c.getAttribute('data-pid') || '').filter(Boolean)
      cb.current.onReview?.(ids)
    }
  }, [html, canDelete, storedNames])
  return <div ref={host} className="classicMerge" />
}

function useLists(contractorId: string, self: boolean) {
  const [data, setData] = useState<Lists | null>(null)
  const [error, setError] = useState('')
  const load = useCallback(() => {
    maestroGet<Lists>(self ? 'contractorSelfEntryLists' : 'contractorEntryLists', { contractorId })
      .then(d => { setData(d); setError('') })
      .catch(e => setError(e instanceof Error ? e.message : String(e)))
  }, [contractorId])
  useEffect(load, [load])
  return { data, error, load }
}

type Where = 'docs' | 'packet'

/** self: the contractor's own page (their uploads; no notes, edits, deletes or review, as classic). */
export default function VciPanels({ contractorId, self = false }: { contractorId: string; self?: boolean }) {
  const { data, error, load } = useLists(contractorId, self)
  const [notice, setNotice] = useState<{ where: Where; tone: 'good' | 'alert'; text: string } | null>(null)
  const [act, setAct] = useState<Act | null>(null)
  const [busy, setBusy] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const pick = useRef<{ where: Where; type: string }>({ where: 'docs', type: '' })

  const choose = (where: Where) => (type: string) => {
    pick.current = { where, type }
    file.current?.click()
  }
  const upload = async (files: File[]) => {
    if (!files.length || !data) return
    const { where, type } = pick.current
    setBusy(true)
    setNotice(null)
    try {
      const r = self ? await uploadSelfFiles(contractorId, data.vciEntryId, type, files) : await uploadContractorFiles(contractorId, data.vciEntryId, type, files)
      setNotice(r.failed
        ? { where, tone: 'alert', text: `${r.failed} of ${files.length} file(s) did not upload. ${r.messages.join(' ')}` }
        : { where, tone: 'good', text: files.length === 1 ? 'Document uploaded.' : `${files.length} documents uploaded.` })
      load()
    } finally {
      setBusy(false)
      if (file.current) file.current.value = ''
    }
  }
  const review = async (ids: string[]) => {
    if (!data) return
    setNotice(null)
    try {
      await confirmReview(data.vciEntryId, ids)
      setNotice({ where: 'packet', tone: 'good', text: 'Review confirmed.' })
      load()
    } catch (e) {
      setNotice({ where: 'packet', tone: 'alert', text: e instanceof Error ? e.message : String(e) })
    }
  }
  const banner = (where: Where) => notice && notice.where === where
    ? <div className={`banner banner--${notice.tone}`} role={notice.tone === 'alert' ? 'alert' : 'status'}>{notice.text}</div>
    : null
  const failed = (what: string) => error && !data ? <div className="banner banner--alert" role="alert">{what} did not load. {error}</div> : null
  const packetState = useMemo(() => (data ? readPacketState(data.packet) : null), [data])
  const approval = useMemo(() => (data ? readApproval(data.packet) : null), [data])
  const target = data ? { recordId: contractorId, form: 'vendorContractorInfo', entryId: data.vciEntryId } : null
  const done = (msg: string) => {
    setAct(null)
    setNotice({ where: 'docs', tone: 'good', text: msg })
    load()
  }

  return (
    <>
      <input ref={file} type="file" multiple hidden onChange={e => void upload(Array.from(e.target.files ?? []))} />
      <InSlot name="formTop" fallback={null}>
        {packetState && <PacketBanner state={packetState} />}
      </InSlot>
      <InSlot name="contractorNotes" fallback={null}>
        {failed('Notes')}
        {data && <ContractorNotes html={data.notes} />}
      </InSlot>
      <InSlot name="documents" fallback={null}>
        <div aria-busy={busy}>
          {banner('docs')}
          {failed('Documents')}
          {data && <ClassicHtml html={data.documents} canDelete={data.canDelete} onAct={self ? () => {} : setAct} storedNames={self} onPick={choose('docs')} />}
        </div>
      </InSlot>
      <InSlot name="vendorPacketDocs" fallback={null}>
        <div aria-busy={busy}>
          {banner('packet')}
          {failed('Vendor packet documents')}
          {approval && <ApprovalOnRecordCard data={approval} />}
          {data && <ClassicHtml html={data.packet} canDelete={data.canDelete} onAct={setAct} onPick={choose('packet')} storedNames onReview={self ? undefined : ids => void review(ids)} />}
        </div>
      </InSlot>
      {!self && <InSlot name="vendorProperties" fallback={null}><PropertiesTab contractorId={contractorId} /></InSlot>}
      {act?.kind === 'edit' && target && (
        <EditDialog kind="document" row={{ id: act.id, name: act.name }} target={target} onClose={() => setAct(null)} onDone={done} />
      )}
      {act?.kind === 'delete' && target && (
        <DeleteDialog kind="document" label={act.label} rowId={act.id} target={target} onClose={() => setAct(null)} onDone={done} />
      )}
    </>
  )
}
