import { useEffect, useRef, useState, type ReactNode } from 'react'
import { blankText, useStale } from '../../components/useStale'
import { useNavigate } from 'react-router-dom'
import { contractorInvoicePath } from './ContractorInvoicePage'
import { cleanInPlace } from '../../lib/safeHtml'
import './invoices-classic.css'
import { maestroPost } from '../../api'
import { Button, Checkbox, DateInput, Modal, MoneyInput, Pill, Select, TextInput } from '../../ui'
import { ClassicSection } from '../../routes/properties/slots'
import type { PillTone } from '../../ui'
import { money, uploadFiles, type InvoiceFields, type RfpDocument, type RfpInvoice, type RfpPayload } from './api'

/*
 * Attached Invoices on the contractor's job, ported from the classic page (global-invoices on the
 * RFP, and the Invoices form it opens: invoice-lien-upload, invoice-submission-precheck).
 *
 * Same three steps as classic: + Invoice makes the blank invoice (Maestro contractorInvoiceCreate),
 * files go to it (contractorUpload, "invoice" / "Lien release"), and Save / Submit writes the form
 * (contractorInvoiceSave), where Invoice Pre-save has the last word. Its refusal shows as is.
 */

type Act = (run: () => Promise<string | void>) => Promise<void>

/** The classic invoice dropzone refuses spreadsheets (the dropzone endpoint does too). */
const BLOCKED_EXTS = ['.xls', '.xlsx', '.xlsm', '.csv']
const blocked = (f: File) => BLOCKED_EXTS.some(ext => f.name.toLowerCase().endsWith(ext))

function tone(inv: RfpInvoice): PillTone {
  if (inv.rejected) return 'alert'
  if (inv.approved) return 'good'
  if (inv.submitted.signed) return 'pending'
  return 'neutral'
}

/** The server's refusal text, without the platform's "{action=FORMULA_PRE_SAVE}" tag. */
function cleanError(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e)
  return msg.replace(/\s*\{action=[^}]*\}/g, '').replace(/^Not saved:\s*/, '').trim()
}

function today(): string {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

function usDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  return m ? `${m[2]}/${m[3]}/${m[1]}` : ''
}

function FilePick({ label, busy, onFiles }: { label: string; busy: boolean; onFiles: (files: File[]) => void }) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <input ref={input} type="file" multiple hidden onChange={e => {
        const files = Array.from((e.target as HTMLInputElement).files || [])
        ;(e.target as HTMLInputElement).value = ''
        if (files.length) onFiles(files)
      }} />
      <Button size="sm" variant="secondary" loading={busy} onClick={() => input.current?.click()}>{label}</Button>
    </>
  )
}

/** Uploaded files the server does not list yet (it lists a new file up to a minute later). */
function notListed(pending: string[], docs: RfpDocument[]): string[] {
  return pending.filter(name => {
    const stem = name.replace(/.[^.]*$/, '')
    return !docs.some(d => d.filename.startsWith(stem))
  })
}

function DocList({ docs, waiting, empty }: { docs: RfpDocument[]; waiting: string[]; empty: string }) {
  if (!docs.length && !waiting.length) return <p className="crfp__muted">{empty}</p>
  return (
    <ul className="crfp__docs">
      {docs.map(d => <li key={d.id}>{d.url ? <a href={d.url} target="_blank" rel="noopener noreferrer">{d.filename}</a> : d.filename}</li>)}
      {waiting.map((n, i) => <li key={'w' + i}>{n} <span className="crfp__muted">(uploaded, processing…)</span></li>)}
    </ul>
  )
}

/** Classic's delete confirmation (the edit page's delObj with DEL_MSSG). */
export interface DeleteAsk { title: string; body: ReactNode; confirm: string; danger?: boolean; run: () => Promise<void> }

/**
 * The classic table global-invoices prints on the job (the Maestro runs it as the contact): its
 * columns, contract subtotals and totals as they are. Edit opens the invoice here; Delete deletes it
 * (contractorInvoiceDelete, the platform's own delete check), as classic's pencil and trash do.
 */
function ClassicInvoiceList({ html, onEdit, onDelete }: { html: string; onEdit: (id: string) => void; onDelete: (id: string) => void }) {
  const host = useRef<HTMLDivElement>(null)
  const edit = useRef(onEdit)
  edit.current = onEdit
  const del = useRef(onDelete)
  del.current = onDelete
  useEffect(() => {
    const el = host.current
    if (!el) return
    const doc = new DOMParser().parseFromString(html, 'text/html')
    // Classic's own styles for the table (column widths, subtotal captions); CSS text only.
    const css = Array.from(doc.querySelectorAll('style')).map(n => n.textContent || '').join(' ')
    const body = doc.querySelector('.groupedRow') || doc.querySelector('.cBox')
    el.replaceChildren()
    if (!body) return
    body.querySelectorAll('script, link, style').forEach(n => n.remove())
    cleanInPlace(body)
    body.querySelectorAll('*').forEach(n => {
      for (const a of Array.from(n.attributes)) if (/^on/i.test(a.name)) n.removeAttribute(a.name)
    })
    body.querySelectorAll<HTMLAnchorElement>('a[href^="/download/"], a[href^="/inline/"], a[href^="/files/"]').forEach(a => {
      a.target = '_blank'
      a.rel = 'noopener noreferrer'
    })
    const button = (label: string, icon: string, run: () => void) => {
      const b = document.createElement('button')
      b.type = 'button'
      b.className = 'linkCol crfp__iconBtn'
      b.title = label
      b.setAttribute('aria-label', label)
      const img = document.createElement('img')
      img.src = '/images/icons/relate-icons/' + icon + '.svg'
      img.className = 'svg'
      img.alt = ''
      b.appendChild(img)
      b.addEventListener('click', run)
      return b
    }
    body.querySelectorAll('tr').forEach(tr => {
      const id = (tr.querySelector('td.id')?.textContent || '').trim()
      const ec = tr.querySelector('td.Edit')
      const dc = tr.querySelector('td.Delete')
      const hadEdit = !!ec?.querySelector('a')
      const hadDel = !!dc?.querySelector('a')
      ec?.replaceChildren()
      dc?.replaceChildren()
      if (!id) return
      if (ec && hadEdit) ec.appendChild(button('Edit', 'pencil', () => edit.current(id)))
      if (dc && hadDel) dc.appendChild(button('Delete', 'trash', () => del.current(id)))
    })
    if (css) {
      const st = document.createElement('style')
      st.textContent = css
      el.appendChild(st)
    }
    el.append(...Array.from(body.childNodes))
  }, [html])
  return <div ref={host} className="crfp__invoices" />
}

export default function Invoices({ data, html, busy, act, reload, setAsk }: { data: RfpPayload; html?: string; busy: boolean; act: Act; reload: () => Promise<void>; setAsk?: (a: DeleteAsk | null) => void }) {
  const policy = data.invoicePolicy
  const [openId, setOpenId] = useState<string | null>(null)
  const navigate = useNavigate()
  const [explain, setExplain] = useState('')
  if (!policy) return null
  const open = openId ? data.invoices.find(i => i.id === openId) || null : null

  const add = () => {
    if (!policy.canAdd) {
      setExplain(policy.blockedReason)
      return
    }
    act(async () => {
      const r = await maestroPost<{ invoiceId: string }>('contractorInvoiceCreate', { contractorId: data.contractorId, entryId: data.id })
      navigate(contractorInvoicePath(data.contractorId, r.invoiceId))
      return ''
    })
  }

  const addLabel = policy.allowance ? '+ Deposit / Progress Invoice' : '+ Invoice'
  return (
    <ClassicSection title="Attached Invoices" actions={<button type="button" className="btn btn-default" disabled={busy} onClick={add}>{addLabel}</button>}>
      {explain && <p className="crfp__warn" role="alert">{explain}</p>}
      {policy.allowance && (
        <p className="crfp__muted">
          Deposits and progress payments can total up to {policy.allowance.percent}% of the approved contract amount before completion:
          {' '}{money(policy.allowance.cap)}, of which {money(policy.allowance.invoiced)} is billed and {money(policy.allowance.remaining)} remains.
        </p>
      )}
      {html ? (
        <ClassicInvoiceList
          html={html}
          onEdit={id => navigate(contractorInvoicePath(data.contractorId, id))}
          onDelete={id => {
            const run = () => act(async () => {
              await maestroPost('contractorInvoiceDelete', { contractorId: data.contractorId, entryId: data.id, invoiceId: id })
              return 'Invoice deleted'
            })
            if (setAsk) setAsk({ title: 'Delete this invoice?', body: 'Are you sure you want to delete this item?', confirm: 'Delete', danger: true, run })
            else if (window.confirm('Are you sure you want to delete this item?')) void run()
          }}
        />
      ) : data.invoices.length === 0 ? (
        <div className="cBox hint">No Entries Found</div>
      ) : (
        <table className="crfp__table">
          <thead><tr><th>Invoice #</th><th>Type</th><th>Invoice date</th><th>Amount</th><th>Files</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {data.invoices.map(inv => (
              <tr key={inv.id}>
                <td>{inv.invoiceNum || '—'}</td>
                <td>{inv.invoiceTypeLabel || '—'}</td>
                <td>{usDate(inv.invoiceDate) || '—'}</td>
                <td>{inv.amount != null ? money(inv.amount) : '—'}</td>
                <td>{inv.invoiceDocs.length} invoice{inv.invoiceDocs.length === 1 ? '' : 's'}{inv.lienDocs.length ? `, ${inv.lienDocs.length} lien` : ''}</td>
                <td><Pill tone={tone(inv)}>{inv.statusLabel}</Pill>{inv.submitted.signed && <div className="crfp__muted">{inv.submitted.by}{inv.submitted.on ? `, ${inv.submitted.on}` : ''}</div>}</td>
                <td className="crfp__rowActions">
                  <Button size="sm" variant={inv.editable ? 'primary' : 'secondary'} onClick={() => setOpenId(inv.id)}>{inv.editable ? (inv.rejected ? 'Fix and resubmit' : 'Continue') : 'View'}</Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {open && <InvoiceEditor key={open.id} data={data} inv={open} busy={busy} act={act} reload={reload} onClose={() => setOpenId(null)} />}
    </ClassicSection>
  )
}

const FIELD_NAMES: Record<keyof InvoiceFields, string> = { serviceCompletionDate: 'Service completion date', invoiceDate: 'Invoice date', invoiceNum: 'Invoice #', invoiceType: 'Invoice type', invoiceAmount: 'Invoice amount' }

function InvoiceEditor({ data, inv, busy, act, reload, onClose }: { data: RfpPayload; inv: RfpInvoice; busy: boolean; act: Act; reload: () => Promise<void>; onClose: () => void }) {
  const [pending, setPending] = useState<Array<{ name: string; kind: 'invoice' | 'lien' }>>([])
  const timers = useRef<number[]>([])
  useEffect(() => () => { timers.current.forEach(t => window.clearTimeout(t)) }, [])
  const waitingInvoice = notListed(pending.filter(p => p.kind === 'invoice').map(p => p.name), inv.invoiceDocs)
  const waitingLien = notListed(pending.filter(p => p.kind === 'lien').map(p => p.name), inv.lienDocs)
  const policy = data.invoicePolicy
  const [f, setF] = useState<InvoiceFields>({
    serviceCompletionDate: inv.serviceCompletionDate,
    invoiceDate: inv.invoiceDate || today(),
    invoiceNum: inv.invoiceNum,
    invoiceType: inv.invoiceType,
    invoiceAmount: inv.amount,
  })
  const [problem, setProblem] = useState('')
  const stale = useStale()
  // The invoice as this form loaded it: the page reads it again behind the dialog, the form does not.
  const loaded = useRef<Record<string, unknown>>({ serviceCompletionDate: inv.serviceCompletionDate, invoiceDate: inv.invoiceDate, invoiceNum: inv.invoiceNum, invoiceType: inv.invoiceType, invoiceAmount: inv.amount })
  const [confirming, setConfirming] = useState(false)
  const [ready, setReady] = useState(false)
  const set = (patch: Partial<InvoiceFields>) => { setF({ ...f, ...patch }); setProblem('') }

  const [working, setWorking] = useState(false)
  const [done, setDone] = useState('')

  /** Run a write here, so a refusal shows in this dialog; then re-read the page. */
  const run = async (write: () => Promise<string>, after?: () => void) => {
    setWorking(true)
    setProblem('')
    setDone('')
    let msg = ''
    try {
      msg = await write()
    } catch (e) {
      setProblem(cleanError(e))
      setConfirming(false)
      setWorking(false)
      await act(async () => undefined)
      return
    }
    setWorking(false)
    setDone(msg)
    if (after) after()
    await act(async () => msg)
  }

  const upload = (files: File[], fileType: string) => {
    const ok = fileType === 'invoice' ? files.filter(x => !blocked(x)) : files
    const refused = files.length - ok.length
    if (!ok.length) { setProblem('Spreadsheets (.xls, .xlsx, .xlsm, .csv) cannot be uploaded as an invoice. Save it as a PDF first.'); return }
    run(async () => {
      const r = await uploadFiles({ curPropertyId: data.vendorInfoId, entryId: inv.id, fileType }, ok)
      if (r.failed) throw new Error(`${r.failed} of ${ok.length} file(s) did not upload. ${r.messages.join(' ')}`)
      // The platform lists a new file up to a minute after the upload (seen on Config): show it as
      // processing until a re-read lists it.
      setPending(p => [...p, ...ok.map(x => ({ name: x.name, kind: fileType === 'invoice' ? 'invoice' as const : 'lien' as const }))])
      ;[5000, 15000, 30000, 60000, 90000].forEach(ms => timers.current.push(window.setTimeout(() => { reload() }, ms)))
      const what = fileType === 'invoice' ? 'Invoice document' : 'Lien release'
      return `${what}${ok.length > 1 ? 's' : ''} uploaded.${refused ? ' Spreadsheets were skipped.' : ''}`
    })
  }

  /** The classic form's own checks before it saves (Required fields; Submit also needs an invoice document). */
  const missing = (submit: boolean): string => {
    const m: string[] = []
    if (!f.serviceCompletionDate) m.push('Service completion date')
    if (!f.invoiceDate) m.push('Invoice date')
    if (!f.invoiceType) m.push('Invoice type')
    if (f.invoiceAmount == null) m.push('Invoice amount')
    if (policy.requireInvoiceNum && !f.invoiceNum.trim()) m.push('Invoice #')
    if (m.length) return `Fill in ${m.join(', ')}.`
    if (submit && !inv.invoiceDocs.length && !waitingInvoice.length) return 'You must complete all required fields and have an uploaded invoice document before submitting for approval.'
    return ''
  }

  const save = (submit: boolean) => {
    const why = missing(submit)
    if (why) { setProblem(why); setConfirming(false); return }
    run(async () => {
      await maestroPost('contractorInvoiceSave', {
        contractorId: data.contractorId,
        entryId: data.id,
        invoiceId: inv.id,
        ...f,
        invoiceNum: f.invoiceNum.trim(),
        submit,
        seen: stale.seen(loaded.current),
      }).catch(e => {
        const changed = stale.caught(e, (key, now) => {
          const k = key as keyof InvoiceFields
          const show = (v: unknown) => blankText(k === 'invoiceType' ? policy.types.find(t => t.value === v)?.label ?? v
            : k === 'invoiceAmount' && v !== null && v !== '' ? '$' + Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
            : typeof v === 'string' ? v.replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$2/$3/$1') : v)
          return { label: FIELD_NAMES[k], mine: show(f[k]), theirs: show(now), use: () => setF(x => ({ ...x, [k]: k === 'invoiceAmount' ? now : String(now ?? '') })) }
        })
        throw changed ? new Error(changed) : e
      })
      stale.reset()
      loaded.current = { ...f, invoiceNum: f.invoiceNum.trim() }
      setConfirming(false)
      return submit ? 'Invoice submitted for approval.' : 'Invoice saved as a draft. Submit it when it is ready.'
    }, submit ? onClose : undefined)
  }
  busy = busy || working

  const lienDue = policy.lienThreshold != null && f.invoiceAmount != null && Math.round(f.invoiceAmount * 100) >= Math.round(policy.lienThreshold * 100)
  const typeOptions = policy.types.map(t => ({ value: t.value, label: t.label, disabled: t.locked && t.value !== inv.invoiceType }))
  const ro = !inv.editable

  let footer: ReactNode
  if (ro) footer = <Button variant="secondary" onClick={onClose}>Close</Button>
  else if (confirming) footer = (<>
    <Button variant="secondary" onClick={() => { setConfirming(false); setReady(false) }} disabled={busy}>Back</Button>
    <Button variant="approve" loading={busy} disabled={!ready} onClick={() => save(true)}>Submit invoice</Button>
  </>)
  else footer = (<>
    <Button variant="secondary" onClick={onClose} disabled={busy}>Close</Button>
    <Button variant="secondary" loading={busy} onClick={() => save(false)}>Save draft</Button>
    <Button loading={busy} onClick={() => { const why = missing(true); if (why) { setProblem(why); return } setReady(false); setConfirming(true) }}>Submit invoice…</Button>
  </>)

  return (
    <Modal open title={ro ? 'Invoice' : inv.rejected ? 'Fix and resubmit invoice' : 'Invoice'} width={640} onClose={() => { if (!busy) onClose() }} footer={footer}>
      <div className="crfp__form">
        {inv.rejected && <p className="crfp__warn" role="alert">This invoice was rejected. Correct it and submit it again.</p>}
        {confirming ? (
          <>
            <p><strong>Are you sure you'd like to submit?</strong></p>
            <p>{money(f.invoiceAmount)} · {policy.types.find(t => t.value === f.invoiceType)?.label || ''}{f.invoiceNum ? ` · Invoice # ${f.invoiceNum}` : ''}</p>
            <Checkbox id="crfp-inv-ready" label="I am ready to submit this invoice for approval and payment processing." checked={ready} onChange={setReady} />
          </>
        ) : (
          <>
            <div className="crfp__grid2">
              <DateInput id="crfp-inv-scd" label="Service completion date" value={f.serviceCompletionDate} onChange={v => set({ serviceCompletionDate: v })} required readOnly={ro} />
              <DateInput id="crfp-inv-date" label="Invoice date" value={f.invoiceDate} onChange={v => set({ invoiceDate: v })} required readOnly={ro} />
              <TextInput id="crfp-inv-num" label="Invoice #" value={f.invoiceNum} onChange={v => set({ invoiceNum: v })} required={policy.requireInvoiceNum} readOnly={ro} />
              <Select id="crfp-inv-type" label="Invoice type" value={f.invoiceType} onChange={v => set({ invoiceType: v })} options={typeOptions} placeholder="Choose…" required readOnly={ro}
                hint={!ro && policy.typeMessages.length ? policy.typeMessages.join(' ') : undefined} />
              <MoneyInput id="crfp-inv-amount" label="Invoice amount" value={f.invoiceAmount} onChange={v => set({ invoiceAmount: v })} required readOnly={ro} />
            </div>
            {lienDue && !ro && (
              <p className="crfp__answer crfp__answer--info">Lien release required: invoices of {money(policy.lienThreshold)} or more need a signed lien release. Add it under Lien release below before you submit.</p>
            )}
            <div>
              <div className="crfp__fileHead"><strong>Invoice document</strong>{!ro && <FilePick label="+ Invoice document" busy={busy} onFiles={files => upload(files, 'invoice')} />}</div>
              <DocList docs={inv.invoiceDocs} waiting={waitingInvoice} empty="No invoice document yet. One is needed to submit." />
            </div>
            <div>
              <div className="crfp__fileHead"><strong>Lien release</strong>{!ro && <FilePick label="+ Lien release" busy={busy} onFiles={files => upload(files, 'Lien release')} />}</div>
              <DocList docs={inv.lienDocs} waiting={waitingLien} empty="No lien release." />
            </div>
            {inv.submitted.signed && <p className="crfp__muted">Submitted by {inv.submitted.by}{inv.submitted.on ? ` on ${inv.submitted.on}` : ''}.</p>}
          </>
        )}
        {problem && <p className="crfp__warn" role="alert">{problem}</p>}
        {stale.choices(() => setProblem(''))}
        {done && !problem && <p className="crfp__notice crfp__notice--good" role="status">{done}</p>}
      </div>
    </Modal>
  )
}
