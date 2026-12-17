import { mountTypeControls } from '../ported/contractor-header/typeControls'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { CLASSIC_ORIGIN } from '../lib/classic'
import RecordLinks, { type RecordLinkData } from './RecordLinks'
import { safeHref } from '../lib/safeHref'
import { setSafeHtml } from '../lib/safeHtml'
import useMaestro from '../lib/useMaestro'
import Icon from './Icon'
import '../ported/property-header/styles.css'
import '../ported/contractor-header/styles.css'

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
  name?: string
  logo: Picture | null
  status: string
  recordsOnly: boolean
  insurance: InsuranceLine[]
  address: string[]
  contact: LabelValue[]
  /** Staff: the classic title bar's record links. */
  links?: RecordLinkData | null
}

/** Only a picture this org serves (a relative /download path, or the platform's /static file icon) is shown. */
function localPath(url: string | undefined | null): string {
  const u = String(url || '')
  return /^\/(download|static)\/[^\s"'<>]+$/.test(u) ? u : ''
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

/** Classic's status pill colors (contractor-header statusPill). */
const CH_PILL: Record<string, [string, string]> = {
  Approved: ['#15803D', '#DCFCE7'],
  Pending: ['#A16207', '#FEF9C3'],
  'Not Approved': ['#B91C1C', '#FEE2E2'],
}

function ChInsurance({ line }: { line: InsuranceLine }) {
  if (line.expired) return <div><label className="ch-expire">{line.label}: *EXPIRED*</label></div>
  return (
    <div>
      <label>{line.label}: </label> {line.date || 'No Input'}
      {line.soon && <span className="ch-expire"> *Expiring soon*</span>}
    </div>
  )
}

/** Records only switch and Invite contact (top level admins; the endpoint decides). */
function TypeControls({ contractorId }: { contractorId: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => (ref.current && contractorId ? mountTypeControls(ref.current, contractorId) : undefined), [contractorId])
  return <div ref={ref} className="crhTypeControls" />
}

/** The contractor-header report, drawn with its classic markup and look (ported/contractor-header). */
function ContractorHeaderBody({ data }: { data: ContractorHeaderData }) {
  const thumb = localPath(data.logo?.thumb)
  const [failed, setFailed] = useState(false)
  useEffect(() => setFailed(false), [thumb])
  const pill = CH_PILL[data.status]
  return (
    <div className="ch-header" aria-label="Contractor header">
      <div className="ch-photo">
        {thumb && !failed
          ? <div className="ch-image"><img src={thumb} alt="Contractor logo" onError={() => setFailed(true)} /></div>
          : <div className="ch-noimage">No Photo</div>}
      </div>
      <div className="ch-col">
        {pill && <div className="ch-pill"><span style={{ color: pill[0], background: pill[1] }}>{data.status}</span></div>}
        {data.recordsOnly && (
          <div className="ch-pill">
            <span title="This contractor does not log in. Your team maintains their information." style={{ color: '#1B2F4E', background: '#F2F1EE', border: '1px solid #8A8680' }}>Records only</span>
          </div>
        )}
        <TypeControls contractorId={data.id} />
        <div className="ch-certs">
          {data.insurance.map(l => <ChInsurance key={l.label} line={l} />)}
        </div>
      </div>
      <div className="ch-col">
        <div>
          <div><label>Contractor address:</label></div>
          {data.address.length ? data.address.map((l, i) => <div key={i}>{l}</div>) : <div><i className="ch-inactive">[no data]</i></div>}
        </div>
      </div>
      <div className="ch-col">
        <div>
          {data.contact.map(c => (
            <div key={c.label}>
              <label>{c.label}:</label>{' '}
              {c.label === 'Website' && safeHref(c.value) ? <a href={safeHref(c.value)}>{c.value}</a> : c.value}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export function ContractorHeader({ contractorId }: { contractorId: string }) {
  const { data } = useMaestro<ContractorHeaderData>(contractorId ? 'contractorHeader' : null, { contractorId })
  if (!data) return null
  return <ContractorHeaderBody data={data} />
}

/**
 * A contractor record page as classic draws it: the name bar, the contractor header, the record
 * tab bar (`nav`), then the page. `actions` sit at the right of the name bar.
 */
export function ContractorFrame({ contractorId, title, actions, nav, children }: { contractorId: string; title?: string; actions?: ReactNode; nav?: ReactNode; children: ReactNode }) {
  const { data } = useMaestro<ContractorHeaderData>(contractorId ? 'contractorHeader' : null, { contractorId })
  const name = data?.name || title || ''
  return (
    <div className="ch-page">
      <div className="ph-titlebar">
        <h1 className="ph-name">
          <Icon name="clipboard" size={24} />
          {name}
        </h1>
        <div className="ch-titleactions">
          {actions}
          {data?.links && <RecordLinks recordId={contractorId} data={data.links} summary={`/contractors/${encodeURIComponent(contractorId)}`} />}
        </div>
      </div>
      {data && <ContractorHeaderBody data={data} />}
      <div className="ch-nav">
        {nav}
        <div className="ch-body">{children}</div>
      </div>
    </div>
  )
}
