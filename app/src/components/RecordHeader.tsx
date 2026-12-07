import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { CLASSIC_ORIGIN } from '../lib/classic'
import { safeHref } from '../lib/safeHref'
import { setSafeHtml } from '../lib/safeHtml'
import useMaestro from '../lib/useMaestro'
import { Pill, StatusBadge } from '../ui'
import Icon from './Icon'

/*
 * The classic record headers (property header, contractor header) at the top of every property
 * and contractor page: the picture and the same facts, from the Maestro's propertyHeader /
 * contractorHeader (classic's fields and rules, the record's own gate). Text renders as text; the
 * Management section is the classic report's HTML and goes through safeHtml. Photo upload stays
 * on the classic page. A header that does not load hides itself: the page below has its own state.
 */

interface Picture { thumb: string; full: string }
interface LabelValue { label: string; value: string }

interface PropertyHeaderData {
  id: string
  photo: Picture | null
  fields: LabelValue[]
  address: string[]
  management: string
  providers: Array<{ category: string; name: string; contractorId: string }>
  approvalFlowUrl: string
}

interface InsuranceLine { label: string; expired: boolean; date: string; soon: boolean }

interface ContractorHeaderData {
  id: string
  logo: Picture | null
  status: string
  recordsOnly: boolean
  insurance: InsuranceLine[]
  address: string[]
  contact: LabelValue[]
}

/** Only a picture this org serves (a relative /download path) is shown. */
function localPath(url: string | undefined | null): string {
  const u = String(url || '')
  return /^\/download\/[^\s"'<>]+$/.test(u) ? u : ''
}

function Photo({ picture, label, wide }: { picture: Picture | null; label: string; wide?: boolean }) {
  const thumb = localPath(picture?.thumb)
  const full = localPath(picture?.full)
  const [failed, setFailed] = useState(false)
  useEffect(() => setFailed(false), [thumb])
  const box = `rhead__photo${wide ? ' rhead__photo--logo' : ''}`
  if (!thumb || failed) {
    return (
      <div className={`${box} rhead__photo--empty`} role="img" aria-label={`No ${label.toLowerCase()}`}>
        <Icon name={wide ? 'shield' : 'building'} size={32} />
        <span>No {label.toLowerCase()}</span>
      </div>
    )
  }
  const img = <img src={thumb} alt={label} loading="eager" decoding="async" onError={() => setFailed(true)} />
  return full
    ? <a className={box} href={full} target="_blank" rel="noopener noreferrer" title={`Open the full ${label.toLowerCase()}`}>{img}</a>
    : <div className={box}>{img}</div>
}

function Section({ title, extra, children }: { title: string; extra?: ReactNode; children: ReactNode }) {
  return (
    <section className="rhead__section">
      <h2 className="rhead__title">
        <span>{title}</span>
        {extra}
      </h2>
      {children}
    </section>
  )
}

/** Label / value rows (inside a dl.rhead__facts). */
function FactRows({ rows }: { rows: LabelValue[] }) {
  return (
    <>
      {rows.map(r => (
        <div key={r.label} className="rhead__fact">
          <dt>{r.label}</dt>
          <dd>{r.value || <span className="rhead__empty">—</span>}</dd>
        </div>
      ))}
    </>
  )
}

function Address({ label, lines }: { label: string; lines: string[] }) {
  return (
    <div className="rhead__fact">
      <dt>{label}</dt>
      <dd>{lines.length ? lines.map((l, i) => <div key={i}>{l}</div>) : <span className="rhead__empty">No address on file</span>}</dd>
    </div>
  )
}

/** The classic Management section HTML (property-contacts), cleaned on its way in. */
function ManagementHtml({ html }: { html: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (ref.current) setSafeHtml(ref.current, html || '')
  }, [html])
  if (!html.trim()) return <p className="rhead__empty">No management contacts</p>
  return <div ref={ref} className="rhead__mgmt" />
}

// ------------------------------------------------------------------ property

export function PropertyHeader({ recordId }: { recordId: string }) {
  const { data } = useMaestro<PropertyHeaderData>(recordId ? 'propertyHeader' : null, { recordId })
  if (!data) return null
  const [number, contact, ...rest] = data.fields
  const flowHref = data.approvalFlowUrl && /^\/shared\//.test(data.approvalFlowUrl) ? CLASSIC_ORIGIN + data.approvalFlowUrl : ''
  return (
    <div className="rhead rhead--property" aria-label="Property header">
      <Photo picture={data.photo} label="Property photo" />
      <Section
        title="Property information"
        extra={flowHref ? <a className="rhead__link" href={flowHref} target="_blank" rel="noopener noreferrer">See approval flow</a> : undefined}
      >
        <dl className="rhead__facts">
          <FactRows rows={[number, contact].filter(Boolean)} />
          <Address label="Property Address" lines={data.address} />
          <FactRows rows={rest} />
        </dl>
      </Section>
      <Section title="Management">
        <ManagementHtml html={data.management} />
      </Section>
      <Section title="Service providers">
        {data.providers.length ? (
          <dl className="rhead__facts">
            {data.providers.map((p, i) => (
              <div key={p.contractorId + i} className="rhead__fact">
                <dt>{p.category}</dt>
                <dd>{p.contractorId ? <Link to={`/contractors/${encodeURIComponent(p.contractorId)}`}>{p.name}</Link> : p.name}</dd>
              </div>
            ))}
          </dl>
        ) : <p className="rhead__empty">No active service providers</p>}
      </Section>
    </div>
  )
}

// ------------------------------------------------------------------ contractor

function Insurance({ line }: { line: InsuranceLine }) {
  return (
    <div className="rhead__fact">
      <dt>{line.label.replace(/ expiration$/, '')}</dt>
      <dd>
        {line.expired
          ? <Pill tone="alert">Expired</Pill>
          : <>Expires {line.date}{line.soon && <> <Pill tone="warning">Expiring soon</Pill></>}</>}
      </dd>
    </div>
  )
}

export function ContractorHeader({ contractorId }: { contractorId: string }) {
  const { data } = useMaestro<ContractorHeaderData>(contractorId ? 'contractorHeader' : null, { contractorId })
  if (!data) return null
  return (
    <div className="rhead rhead--contractor" aria-label="Contractor header">
      <Photo picture={data.logo} label="Company logo" wide />
      <Section title="Status and insurance">
        {(data.status || data.recordsOnly) && (
          <div className="rhead__pills">
            {data.status && <StatusBadge status={data.status} />}
            {data.recordsOnly && <Pill tone="neutral" title="This contractor does not log in. Your team maintains their information.">Records only</Pill>}
          </div>
        )}
        <dl className="rhead__facts">
          {data.insurance.map(l => <Insurance key={l.label} line={l} />)}
        </dl>
      </Section>
      <Section title="Address">
        <dl className="rhead__facts">
          <Address label="Contractor address" lines={data.address} />
        </dl>
      </Section>
      <Section title="Contact">
        {data.contact.length ? (
          <dl className="rhead__facts">
            {data.contact.map(c => (
              <div key={c.label} className="rhead__fact">
                <dt>{c.label}</dt>
                <dd>
                  {c.label === 'Website' && safeHref(c.value)
                    ? <a href={safeHref(c.value)} target="_blank" rel="noopener noreferrer">{c.value}</a>
                    : c.label === 'Primary email' && /^[^\s@<>"]+@[^\s@<>"]+$/.test(c.value)
                    ? <a href={`mailto:${c.value}`}>{c.value}</a>
                    : c.value}
                </dd>
              </div>
            ))}
          </dl>
        ) : <p className="rhead__empty">No contact details</p>}
      </Section>
    </div>
  )
}
