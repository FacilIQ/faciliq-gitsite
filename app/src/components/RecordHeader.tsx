import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { CLASSIC_ORIGIN } from '../lib/classic'
import { safeHref } from '../lib/safeHref'
import { setSafeHtml } from '../lib/safeHtml'
import useMaestro from '../lib/useMaestro'
import { Pill, StatusBadge } from '../ui'
import Icon from './Icon'
import '../ported/property-header/styles.css'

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

/** Only a picture this org serves (a relative /download path, or the platform's /static file icon) is shown. */
function localPath(url: string | undefined | null): string {
  const u = String(url || '')
  return /^\/(download|static)\/[^\s"'<>]+$/.test(u) ? u : ''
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

/** Classic's section icons (property-header scripts/app.ts). */
const PH_ICONS: Record<string, ReactNode> = {
  property: <path d="M9 5h6M9 3h6v4H9zM7 5H5v16h14V5h-2M8 11h8M8 15h8" />,
  management: <><circle cx="12" cy="8" r="4" /><path d="M4.5 21c.7-4.2 3.2-6.5 7.5-6.5s6.8 2.3 7.5 6.5" /></>,
  providers: <path d="M5 21V4h14v17M9 8h2M13 8h2M9 12h2M13 12h2M10 21v-5h4v5M3 21h18" />,
}

function PhTitle({ icon, children }: { icon: keyof typeof PH_ICONS; children: ReactNode }) {
  return (
    <h3 className="ph-section__title">
      <svg className="ph-section__icon" viewBox="0 0 24 24" aria-hidden="true">{PH_ICONS[icon]}</svg>
      {children}
    </h3>
  )
}

/**
 * The property header, drawn with the classic property-header report's layout and look
 * (ported/property-header/styles.css): photo, Property Information, Management, Service Providers.
 */
export function PropertyHeader({ recordId }: { recordId: string }) {
  const { data } = useMaestro<PropertyHeaderData>(recordId ? 'propertyHeader' : null, { recordId })
  const [thumbFailed, setThumbFailed] = useState(false)
  if (!data) return null
  const [number, contact, ...rest] = data.fields
  const flowHref = data.approvalFlowUrl && /^\/shared\//.test(data.approvalFlowUrl) ? CLASSIC_ORIGIN + data.approvalFlowUrl : ''
  const thumb = localPath(data.photo?.thumb)
  const full = localPath(data.photo?.full)
  const row = (r: LabelValue | undefined) => r ? <div key={r.label} className="ph-row"><label>{r.label}:</label> <span>{r.value}</span></div> : null
  return (
    <div className="ph-header" aria-label="Property header">
      <div className="ph-photo">
        {thumb && !thumbFailed ? (
          <a className="ph-photo__img" href={full || undefined} target="_blank" rel="noopener noreferrer" title="Open the full property photo">
            <img src={thumb} alt="Property photo" width={280} height={224} onError={() => setThumbFailed(true)} />
          </a>
        ) : <div className="ph-photo__img ph-photo__none" role="img" aria-label="No property photo" />}
      </div>
      <section className="ph-section ph-section--name">
        <PhTitle icon="property">
          Property Information
          {flowHref && <a className="ph-flow" href={flowHref} target="_blank" rel="noopener noreferrer">See approval flow</a>}
        </PhTitle>
        <div className="ph-section__content">
          {row(number)}
          {row(contact)}
          <div className="ph-address">
            <div><label>Property Address:</label></div>
            {data.address.length ? data.address.map((l, i) => <div key={i}>{l}</div>) : <div><i className="ph-inactive">[no data]</i></div>}
          </div>
          {rest.map(row)}
        </div>
      </section>
      <section className="ph-section ph-section--contacts">
        <PhTitle icon="management">Management</PhTitle>
        <div className="ph-section__content"><ManagementHtml html={data.management} /></div>
      </section>
      <section className="ph-section ph-section--providers">
        <PhTitle icon="providers">Service Providers</PhTitle>
        <div className="ph-section__content ph-providers">
          {data.providers.length ? (
            <div>
              {data.providers.map((p, i) => (
                <div key={p.contractorId + i}>
                  <label>{p.category}:</label>
                  {p.contractorId ? <Link to={`/contractors/${encodeURIComponent(p.contractorId)}`}>{p.name}</Link> : <span>{p.name}</span>}
                </div>
              ))}
            </div>
          ) : <div className="ph-empty"><i className="ph-inactive">No active service providers</i></div>}
        </div>
      </section>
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
