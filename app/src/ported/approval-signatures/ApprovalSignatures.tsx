/*
 * The Approval Signatures row on a project, R&M item or incident report (merge report
 * approval-signatures-merge): the report's own server code renders the table in the Maestro
 * (action entryApprovalSignatures); Approve / Reject on the signer's row open the Pending Approvals
 * dialog and post the decision once to /b/homepage, as the classic page script does, then the entry
 * is read again (classic reloads the page). Nothing when the entry has no signature rows.
 */
import { useEffect, useRef, useState } from 'react'
import { maestroGet } from '../../lib/useMaestro'
import { setSafeHtml } from '../../lib/safeHtml'
import { openRowDecision } from '../approvals/lib/approvalCards'
import { runFollowUp } from '../approvals/lib/pendingDecisions'
import '../approvals/styles.css'
import './styles.css'

export default function ApprovalSignatures({ recordId, form, entryId, onChanged }: {
  recordId: string
  form: string
  entryId: string
  onChanged: () => void
}) {
  const [html, setHtml] = useState('')
  const host = useRef<HTMLDivElement>(null)
  const changed = useRef(onChanged)
  changed.current = onChanged

  useEffect(() => {
    let live = true
    maestroGet<{ html: string }>('entryApprovalSignatures', { recordId, form, entryId })
      .then(d => { if (live) setHtml(d.html || '') })
      .catch(() => { if (live) setHtml('') })
    return () => { live = false }
  }, [recordId, form, entryId])

  useEffect(() => {
    const el = host.current
    if (!el) return
    setSafeHtml(el, html)
    const wrap = el.querySelector<HTMLElement>('.asWrap')
    el.querySelectorAll<HTMLElement>('.asWrap tr[data-key]').forEach(row => {
      row.querySelectorAll<HTMLButtonElement>('.asDecision [data-approve]').forEach(button => {
        button.addEventListener('click', () => {
          openRowDecision(
            el,
            {
              title: row.dataset.title || 'Approval',
              decide: { url: '/b/homepage', json: false, params: { action: 'decide', key: row.dataset.key!, fromRecord: 'true' } } as never,
              asAdmin: row.classList.contains('asRow-admin'),
              pendingWith: row.dataset.pendingWith,
            },
            button.dataset.approve === 'true',
            wrap?.dataset.signer || '',
            async res => {
              try {
                // A recurring R&M approve assigns the upcoming occurrences now.
                if (res && res.followUp) await runFollowUp(res.followUp)
              } finally {
                changed.current()
              }
            },
          )
        })
      })
    })
  }, [html])

  return <div id="ap-root" data-app="approvals" className="asHost"><div ref={host} /></div>
}
