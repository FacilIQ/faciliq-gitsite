import { useEffect, useRef, useState } from 'react'
import { Button, ErrorState, Modal, Spinner } from '../../ui'
import { setSafeHtml } from '../../lib/safeHtml'
import { getAgreement, type Agreement } from './api'

/*
 * The classic contract dialog (global-rfpagreements' View button): the merged contract, with a
 * checkbox for each contractor signature not yet signed. Confirm stays off until every required
 * contractor signature is ticked; Confirm hands the ticked signature ids to onConfirm.
 */
export default function ContractDialog({ agreementId, title, busy, onClose, onConfirm }: {
  agreementId: string
  title: string
  busy: boolean
  onClose: () => void
  onConfirm: (fieldIds: string[]) => void
}) {
  const [data, setData] = useState<Agreement | null>(null)
  const [error, setError] = useState('')
  const [ticked, setTicked] = useState<string[]>([])
  const body = useRef<HTMLDivElement>(null)

  const load = () => {
    setError('')
    setData(null)
    setTicked([])
    getAgreement(agreementId).then(setData, (e) => setError((e as Error).message || 'Failed to load agreement'))
  }
  useEffect(load, [agreementId])

  // Classic renders the signature checkboxes inside the contract text; wire those up.
  useEffect(() => {
    const el = body.current
    if (!el || !data) return
    setSafeHtml(el, data.mergedContent)
    const boxes = Array.from(el.querySelectorAll<HTMLInputElement>('input.contractor-signature-checkbox'))
    const sync = () => setTicked(boxes.filter(b => b.checked).map(b => b.dataset.fieldId || '').filter(Boolean))
    boxes.forEach(b => b.addEventListener('change', sync))
    return () => boxes.forEach(b => b.removeEventListener('change', sync))
  }, [data])

  const missing = data
    ? data.signatureMetadata.filter(s => s.signatureType === 'contractor' && s.required && !s.isSigned && !ticked.includes(s.fieldId)).length
    : 1

  return (
    <Modal
      open
      title={title}
      width={800}
      onClose={() => { if (!busy) onClose() }}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>Close</Button>
          <Button loading={busy} disabled={!data || missing > 0} onClick={() => onConfirm(ticked)}>Confirm</Button>
        </>
      }
    >
      {error ? <ErrorState message={error} onRetry={load} /> : !data ? <div className="dt__state"><Spinner /></div> : null}
      <div ref={body} className="crfp__contract" hidden={!data} />
    </Modal>
  )
}
