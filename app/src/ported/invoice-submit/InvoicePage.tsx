import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { CLASSIC_ORIGIN } from '../../lib/classic'
import type { MergeCtx } from '../../routes/properties/mergeRows'

/*
 * invoice-lien-upload's other pieces on an org invoice:
 * - the contract card (contractPanel): the contract or assignment the invoice is for, what has been
 *   invoiced on it and what remains. As classic, it floats right of the fields when that covers
 *   nothing, else it sits above the first field.
 * - the lien release notice: after Invoice amount loses focus at or above the org's threshold.
 */

interface Card {
  kind: string
  outside: boolean
  contractor: string
  name: string
  status: string
  amount: string
  agreed: string
  invoiced: string
  count: number
  remaining: string
}

const ICP_WIDTH = 300

/**
 * Classic positionContractPanel: on a form at least 1000px wide the card floats at the right, level
 * with the first field, unless it would cover a control; then it sits above the first field.
 */
function usePlacement(ref: React.RefObject<HTMLDivElement | null>) {
  useLayoutEffect(() => {
    const panel = ref.current
    const form = panel?.closest('table')
    if (!panel || !form) return
    const unfloat = () => {
      panel.classList.remove('icp-float')
      panel.style.top = ''
      panel.style.left = ''
    }
    const place = () => {
      unfloat()
      if (form.getBoundingClientRect().width < 1000) return
      // Float first, so the rows are measured where they sit without the card above them.
      panel.classList.add('icp-float')
      panel.style.top = '0px'
      panel.style.left = '0px'
      const row = Array.from(form.querySelectorAll<HTMLElement>('tr[data-key]')).find(r => !r.contains(panel) && r.getBoundingClientRect().height > 0 && !r.hasAttribute('data-empty') && !r.querySelector('.breadcrumb'))
      if (!row) return unfloat()
      const fr = form.getBoundingClientRect()
      const rr = row.getBoundingClientRect()
      const at = panel.getBoundingClientRect()
      panel.style.top = Math.round(rr.top - at.top) + 'px'
      panel.style.left = Math.round(fr.right - ICP_WIDTH - 24 - at.left) + 'px'
      const pr = panel.getBoundingClientRect()
      const covers = Array.from(form.querySelectorAll<HTMLElement>('a, button, input, select, textarea, .btn')).some(el => {
        if (panel.contains(el) || (el as HTMLInputElement).type === 'hidden') return false
        const r = el.getBoundingClientRect()
        return r.width > 0 && r.height > 0 && r.left < pr.right && r.right > pr.left && r.top < pr.bottom && r.bottom > pr.top
      })
      if (covers) unfloat()
    }
    place()
    const ro = new ResizeObserver(place)
    ro.observe(form)
    // Content above the form (the property header) loads later: keep the card level with its row.
    ro.observe(document.body)
    const t = setTimeout(place, 800)
    return () => { ro.disconnect(); clearTimeout(t) }
  }, [ref])
}

export function ContractCard({ json }: { json: string | undefined }) {
  const ref = useRef<HTMLDivElement>(null)
  usePlacement(ref)
  let c: Card | null = null
  try {
    c = json ? (JSON.parse(json) as Card) : null
  } catch {
    c = null
  }
  if (!c) return null
  const fact = (label: string, value: React.ReactNode) =>
    value ? <div className="icp-fact"><dt>{label}</dt><dd>{value}</dd></div> : null
  return (
    <div className="invoiceContractPanel" ref={ref}>
      <div className="icp-card">
        <h3 className="icp-title">
          {c.kind}{' '}
          {c.outside ? <span className="icp-badge icp-badge--outside">Outside FacilIQ</span> : <span className="icp-badge">In FacilIQ</span>}
        </h3>
        <dl className="icp-facts">
          {fact('Contractor', c.contractor)}
          {fact('Name', c.name)}
          {fact('Status', c.status)}
          {fact(`${c.kind} amount`, c.amount)}
          {fact('Agreed', c.agreed)}
          {fact(`Invoiced on this ${c.kind.toLowerCase()}`, <>{c.invoiced} <span className="icp-muted">({c.count} invoice{c.count === 1 ? '' : 's'})</span></>)}
          {fact('Remaining', c.remaining)}
        </dl>
      </div>
    </div>
  )
}

function cents(raw: unknown): number | null {
  const t = String(raw ?? '').trim()
  if (!t) return null
  const n = Number(t.replace(/[$,]/g, ''))
  return isFinite(n) ? Math.round(n * 100) : null
}

export function LienNotice({ ctx }: { ctx: MergeCtx }) {
  const threshold = ctx.facts.invoiceLienCents ? Number(ctx.facts.invoiceLienCents) : null
  const [blurred, setBlurred] = useState(false)
  useEffect(() => {
    if (threshold === null) return
    const onOut = (e: FocusEvent) => {
      if ((e.target as HTMLElement)?.closest?.('tr[data-key="invoiceAmount"]')) setBlurred(true)
    }
    document.addEventListener('focusout', onOut)
    return () => document.removeEventListener('focusout', onOut)
  }, [threshold])
  const amount = cents(ctx.draft.invoiceAmount)
  if (threshold === null || !blurred || amount === null || amount < threshold) return null
  const href = ctx.facts.invoiceLienHref
  return (
    <div className="lienReleaseNotice">
      <div className="lienReleaseNoticeTitle">
        <svg className="lienReleaseNoticeIcon" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
          <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <path d="M10 9.2v5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="10" cy="6.2" r="0.9" fill="currentColor" />
        </svg>
        Lien release may be required
      </div>
      <div>
        For invoices over the required threshold, a signed lien release is required. You can find the lien release form and related documents in{' '}
        {href ? <a href={CLASSIC_ORIGIN + href} target="new" rel="noopener">Contractor Resources</a> : 'Contractor Resources'}.
      </div>
    </div>
  )
}
