import type { SignatureValue } from '../../lib/fields'
import { classicSigText } from '../../routes/properties/ClassicForm'
import { swal } from '../incident-widgets/pickAsset'
import type { MergeCtx } from '../../routes/properties/mergeRows'

/*
 * Submit invoice (invoice-submission-precheck) on an invoice: "Do not submit invoice to accounting"
 * with its required reason, then the Submit box. As classic: Submit (or Skip) checks the service
 * completion date, invoice date, amount and an attached invoice document first ("Cannot Submit"),
 * then confirms, ticks Submit and saves. Record Keeping hides the row while the invoice has no amount.
 */

type Sig = (SignatureValue & { pending?: boolean }) | null | undefined

const CANNOT = 'You must complete all required fields and have an uploaded invoice document before submitting for approval.'

function isOn(v: Sig): boolean {
  return v?.pending ?? !!v?.signed
}

export default function InvoiceSubmit({ ctx, saveSoon }: { ctx: MergeCtx; saveSoon: () => void }) {
  const f = ctx.entry.fields
  if (ctx.facts.invoiceHideSubmit || !f.submitInvoice) return null
  const sub = ctx.draft.submitInvoice as Sig
  const skip = ctx.draft.skipAccounting as Sig
  const subSigned = !!(f.submitInvoice.value as Sig)?.signed
  const skipSigned = !!(f.skipAccounting?.value as Sig)?.signed
  const reason = String(ctx.draft.skipAccountingReason ?? '')
  const reasonField = f.skipAccountingReason
  const docs = Number(ctx.facts.invoiceDocCount || 0)
  const can = ctx.canWrite && !subSigned
  const showSkip = !!f.skipAccounting && !(subSigned && !skipSigned)
  const showReason = !!reasonField && (!!reason || isOn(skip))
  const reasonLabel = reasonField?.options?.find(o => o.value === reason)?.label ?? ''

  const ready = (): boolean => {
    const d = ctx.draft
    const has = (k: string) => d[k] !== null && d[k] !== undefined && String(d[k]).trim() !== ''
    if (ctx.facts.invoiceRequireNum && !has('invoiceNum')) return false
    // The documents list on the page, as classic reads it (a file uploaded since the page loaded counts).
    const listed = document.querySelectorAll('[data-slot="documents"] table.documentsTable tbody tr').length
    return has('serviceCompletionDate') && has('invoiceDate') && has('invoiceAmount') && Math.max(docs, listed) > 0
  }
  const resetSkip = () => {
    if (f.skipAccounting) ctx.setField('skipAccounting', { ...(skip ?? {}), pending: false })
    if (reasonField) ctx.setField('skipAccountingReason', null)
  }
  const cannot = () => void swal().fire({ title: 'Cannot Submit', text: CANNOT, type: 'warning' })

  const onSkip = async (checked: boolean) => {
    if (!checked) { resetSkip(); return }
    if (!ready()) { cannot(); resetSkip(); return }
    const opts = (reasonField?.options ?? []).filter(o => !o.inactive)
    const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
    const html = `<select id="skipReason" class="form-control" style="width:100%;"><option value=""></option>${opts.map(o => `<option value="${esc(o.value)}">${esc(o.label)}</option>`).join('')}</select>`
    const s = swal()
    const resp = await s.fire({
      title: 'Reason for Skipping Accounting',
      html,
      showCancelButton: true,
      confirmButtonText: 'Confirm',
      onOpen: () => {
        const sel = document.getElementById('skipReason') as HTMLSelectElement | null
        const btn = s.getConfirmButton()
        if (sel) sel.value = reason
        btn.disabled = !reason
        sel?.addEventListener('change', () => { btn.disabled = !sel.value })
      },
      preConfirm: () => (document.getElementById('skipReason') as HTMLSelectElement | null)?.value ?? '',
    })
    const picked = typeof resp.value === 'string' ? resp.value : ''
    if (!picked) { resetSkip(); return }
    // As classic: the reason, Skip and Submit together, saved at once (the post-save sees Submit just signed).
    ctx.setField('skipAccountingReason', picked)
    ctx.setField('skipAccounting', { ...(skip ?? {}), pending: true })
    ctx.setField('submitInvoice', { ...(sub ?? {}), pending: true })
    void s.fire({ title: 'Invoice Recorded' })
    saveSoon()
  }

  const onSubmit = async () => {
    if (!ready()) { cannot(); return }
    const label = isOn(skip)
      ? 'I am ready to submit this invoice for approval.'
      : 'I am ready to submit this invoice for approval and payment processing.'
    const s = swal()
    const resp = await s.fire({
      title: "Are you sure you'd like to submit?",
      html: `<label style="display:flex;align-items:center;gap:8px;cursor:pointer;"><input type="checkbox" id="swalConfirm"> ${label}</label>`,
      showCancelButton: true,
      confirmButtonText: 'Submit',
      onOpen: () => {
        const btn = s.getConfirmButton()
        btn.disabled = true
        document.getElementById('swalConfirm')?.addEventListener('change', e => { btn.disabled = !(e.target as HTMLInputElement).checked })
      },
    })
    if (!resp.value) {
      if (isOn(skip)) resetSkip()
      return
    }
    ctx.setField('submitInvoice', { ...(sub ?? {}), pending: true })
    void s.fire({ title: 'Invoice Recorded' })
    saveSoon()
  }

  const box = (v: Sig, caption: string, enabled: boolean, onChange: (checked: boolean) => void) =>
    v?.signed && isOn(v)
      ? <span>{classicSigText(v)}</span>
      : (
        <label className={`rform__btn rform__sig${enabled ? '' : ' rform__btn--off'}`}>
          <input type="checkbox" checked={isOn(v)} disabled={!enabled} onChange={e => onChange(e.target.checked)} />
          {caption}
        </label>
      )

  return (
    <div className="invsub">
      {showSkip && (
        <div>
          {box(skip, 'Do not submit invoice to accounting', can, c => void onSkip(c))}
          {showReason && (
            <div>
              <label style={{ fontWeight: 600, display: 'block', margin: '8px 0 4px' }}>Reason for Skipping Accounting</label>
              <span>{reasonLabel}</span>
            </div>
          )}
        </div>
      )}
      <br />
      {box(sub, 'Submit', can, c => { if (c) void onSubmit() })}
      {docs === 0 && !subSigned && (
        <div style={{ color: 'red' }}>You must complete all required fields and have an invoice document uploaded in order to submit this invoice for payment.</div>
      )}
    </div>
  )
}
