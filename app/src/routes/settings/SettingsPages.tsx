import SubStatusSettings from './SubStatusSettings'
import { useParams, Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import type { ReactNode } from 'react'
import Icon from '../../components/Icon'
import { CLASSIC_ORIGIN } from '../../lib/classic'
import { ApiError, useMaestro } from '../../lib/useMaestro'
import { isAdmin } from '../../nav'
import { useSession } from '../../session'
import { Card, DataTable, EmptyState, ErrorState, PageHeader, Spinner, type Column } from '../../ui'
import { EntryEditor } from '../properties/EntryEditor'

/*
 * Settings (the classic Settings menu, Top Level Admins only). The Maestro gates every call
 * (Top Level Admins group or super, else 403); hiding pages here is presentation only.
 *  - Hub: the classic menu items from Maestro `settings`. Ported ones open here, the rest open the
 *    classic page in a new tab.
 *  - User Profiles: list + edit an existing profile (`userProfiles`, `userProfile`, `userProfileSave`).
 *    Adding a user, the login link and the invite stay on classic.
 *  - Property Settings: the org settings form (`propertySettings`, `propertySettingsSave`).
 *  - Unit Hierarchy: the unit tree, read-only (`unitHierarchy`).
 */

export interface CatalogItem {
  id: string
  label: string
  spa: string
  classic: string
  note: string
  /** A platform list module shown by the SPA module viewer (Billing). */
  moduleId?: string
}

export function classicUrl(path: string): string {
  return path ? CLASSIC_ORIGIN.replace(/\/$/, '') + path : ''
}

export function useCatalog() {
  return useMaestro<{ items: CatalogItem[] }>('settings')
}

/** Settings pages render only for top level admins and supers (the classic menu's rule). */
export function Gate({ title, children }: { title: string; children: ReactNode }) {
  const { session } = useSession()
  // A message from the page that sent us here (an entry that was created, but not every field was set).
  const notice = (useLocation().state as { notice?: string } | null)?.notice
  if (!isAdmin(session)) {
    return (
      <>
        <PageHeader title={title} />
        <Card><EmptyState icon="shield" title="Not available" message="Settings are for top level admins." /></Card>
      </>
    )
  }
  return <>{notice && <div className="banner banner--alert" role="alert">{notice}</div>}{children}</>
}

/** The id of an entry an answer says was created although not every field was set (code PARTIAL), else "". */
export function partialId(e: unknown, key: 'entryId' | 'recordId' = 'entryId'): string {
  if (!(e instanceof ApiError) || e.code !== 'PARTIAL') return ''
  const id = e.data[key]
  return typeof id === 'string' ? id : ''
}

export function Back() {
  return <Link className="muted" to="/settings">← Settings</Link>
}

// ------------------------------------------------------------------ hub

export function SettingsHub() {
  return <Gate title="Settings"><Hub /></Gate>
}

function Hub() {
  const { data, error, loading, reload } = useCatalog()
  if (error) return (<><PageHeader title="Settings" /><ErrorState title="Settings did not load" message={error.message} onRetry={reload} /></>)
  if (loading || !data) return (<><PageHeader title="Settings" /><Card><div className="dt__state"><Spinner /></div></Card></>)
  const here = data.items.filter(i => i.spa)
  const classic = data.items.filter(i => !i.spa)
  return (
    <>
      <PageHeader title="Settings" subtitle="Organization setup. Top level admins only." />
      <Card title="In this app">
        <ul className="quicklinks">
          {here.map(i => (
            <li key={i.id}>
              <Link className="quicklinks__item" to={i.spa}>
                <Icon name="settings" />
                <span>{i.label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </Card>
      <Card title="On the classic site">
        <ul className="quicklinks">
          {classic.map(i => (
            <li key={i.id}>
              <a className="quicklinks__item" href={classicUrl(i.classic)} target="_blank" rel="noopener noreferrer" title={i.note || undefined}>
                <Icon name="external" />
                <span>{i.label}{i.note && <small className="muted"> · {i.note}</small>}</span>
              </a>
            </li>
          ))}
        </ul>
      </Card>
    </>
  )
}

// ------------------------------------------------------------------ Homepage layouts

/**
 * Settings > Homepage layouts = classic Home 2.0 with configure=1: Home opens the ported template
 * drawer (homeWrites.ts). Only a caller the settings catalog lists it for is sent there; anyone
 * else gets the same "Not available" as the other settings pages.
 */
export function HomepageLayoutsPage() {
  return <Gate title="Homepage layouts"><HomepageLayouts /></Gate>
}

function HomepageLayouts() {
  const { data, error, loading, reload } = useCatalog()
  if (data?.items.some(i => i.id === 'homepageLayouts' && i.spa)) return <Navigate to="/?configure=1" replace />
  const refused = error && (error.status === 403 || error.code === 'FORBIDDEN')
  if (error && !refused) return (<><PageHeader title="Homepage layouts" /><ErrorState title="Settings did not load" message={error.message} onRetry={reload} /></>)
  if (loading) return (<><PageHeader title="Homepage layouts" /><Card><div className="dt__state"><Spinner /></div></Card></>)
  return (
    <>
      <PageHeader title="Homepage layouts" />
      <Card><EmptyState icon="shield" title="Not available" message="Settings are for top level admins." /></Card>
    </>
  )
}

// ------------------------------------------------------------------ User Profiles

interface ProfileRow {
  id: string
  user: string
  selectedUser: string
  email: string
  locationAndTitle: string
  perms: Record<string, string>
  /** A login is linked and no invite resend is pending; otherwise the profile opens read-only (saving can send the invite). */
  editable: boolean
}

const PERM_COLUMNS: Array<[string, string]> = [['capexPerm', 'CapEx'], ['rmPerm', 'R&M'], ['incidentsPerm', 'Incidents'], ['siteAuditPerm', 'Site Audits']]

export function UserProfilesPage() {
  return <Gate title="User Profiles"><ProfileList /></Gate>
}

function ProfileList() {
  const navigate = useNavigate()
  const { data, error, loading, reload } = useMaestro<{ rows: ProfileRow[] }>('userProfiles')
  const columns: Column<ProfileRow>[] = [
    { key: 'user', header: 'User', sortable: true },
    { key: 'email', header: 'Email', sortable: true, },
    { key: 'locationAndTitle', header: 'Location and title', sortable: true },
    ...PERM_COLUMNS.map(([k, h]) => ({ key: k, header: h, sortable: true, value: (r: ProfileRow) => r.perms[k] || '' })),
  ]
  return (
    <>
      <Back />
      <PageHeader
        title="User Profiles"
        subtitle="Profiles that are not archived."
        actions={<Link className="btn btn--secondary" to="/settings/user-profiles/new">+ User</Link>}
      />
      {error ? <ErrorState title="Profiles did not load" message={error.message} onRetry={reload} /> : (
        <Card flush>
          <DataTable
            columns={columns}
            rows={data?.rows || []}
            rowKey={r => r.id}
            loading={loading}
            filterable
            filterPlaceholder="Search profiles"
            initialSort={{ key: 'user', dir: 'asc' }}
            onRowClick={r => navigate(`/settings/user-profiles/${encodeURIComponent(r.id)}`)}
            emptyTitle="No profiles"
            caption="User Profiles"
          />
        </Card>
      )}
    </>
  )
}

export function UserProfileEditPage() {
  const { entryId = '' } = useParams()
  return <Gate title="User Profile"><ProfileEdit key={entryId} entryId={entryId} /></Gate>
}

function ProfileEdit({ entryId }: { entryId: string }) {
  // The classic User Profiles edit page: every field in classic order (EntryEditor on the Maestro
  // form read, kind "settings"). The save writes only the fields classic lets a Top Level Admin
  // type here. A new profile (+ User, classic's New Staff User wizard) or one with no login linked
  // also sets Select current user, Email, Resend and User: its save runs New User Invite, which links
  // the login with that email or emails the create-account invite.
  const navigate = useNavigate()
  return (
    <>
      <Link className="muted" to="/settings/user-profiles">← User Profiles</Link>
      <PageHeader title={entryId === 'new' ? 'New user' : 'Edit user profile'} />
      <Card>
        <EntryEditor kind="settings" recordId="settings" form="userProfiles" entryId={entryId} onSaved={(saved, created) => { if (created) navigate('/settings/user-profiles/' + encodeURIComponent(saved.id), { replace: true }) }} />
      </Card>
    </>
  )
}

// ------------------------------------------------------------------ Default asset

/** /settings/default-assets/:entryId ('new' adds one): a default asset's classic edit page (supers). */
export function DefaultAssetPage() {
  const { entryId = '' } = useParams()
  return <Gate title="Default Asset"><DefaultAsset key={entryId} entryId={entryId} /></Gate>
}

function DefaultAsset({ entryId }: { entryId: string }) {
  const navigate = useNavigate()
  return (
    <>
      <Link className="muted" to="/settings/gl-codes">← GL Codes</Link>
      <PageHeader title={entryId === 'new' ? 'New default asset' : 'Default asset'} />
      <Card>
        <EntryEditor
          kind="settings"
          recordId="settings"
          form="defaultAssets"
          entryId={entryId}
          onCancel={() => navigate('/settings/gl-codes')}
          onSaved={(saved, created) => { if (created) navigate('/settings/default-assets/' + encodeURIComponent(saved.id), { replace: true }) }}
        />
      </Card>
    </>
  )
}

// ------------------------------------------------------------------ Property Settings

export function PropertySettingsPage() {
  return <Gate title="Property Settings"><PropertySettings /></Gate>
}

function PropertySettings() {
  // The classic Property Settings edit page (the top-level unit's Setup entry), drawn as classic
  // (EntryEditor, kind "settings"); the save writes only the inputs classic shows a Top Level Admin.
  return (
    <>
      <Back />
      <PageHeader title="Property Settings" subtitle="Organization-wide: a change applies to every property." />
      <Card>
        <EntryEditor kind="settings" recordId="settings" form="setupTopLevelAssets" />
      </Card>
      <SubStatusSettings />
    </>
  )
}

// ------------------------------------------------------------------ Unit Hierarchy

interface UnitNode {
  id: string
  name: string
  type: string
  level: number
  children: UnitNode[]
}

interface Level {
  unitType: string
  unitHeads: string[]
  includeUnitNumber: boolean
}

export function UnitHierarchyPage() {
  return <Gate title="Unit Hierarchy"><UnitHierarchy /></Gate>
}

function UnitTree({ nodes }: { nodes: UnitNode[] }) {
  if (!nodes.length) return null
  return (
    <ul className="unittree">
      {nodes.map(n => (
        <li key={n.id}>
          <details open={n.level < 3}>
            <summary>
              <span className="muted">{n.type || 'Unit'}:</span> <strong>{n.name}</strong>
              {n.children.length > 0 && <span className="muted"> ({n.children.length})</span>}
            </summary>
            <UnitTree nodes={n.children} />
          </details>
        </li>
      ))}
    </ul>
  )
}

function UnitHierarchy() {
  const { data, error, loading, reload } = useMaestro<{ levels: Record<string, Level>; tree: UnitNode[] }>('unitHierarchy')
  const catalog = useCatalog()
  const classic = catalog.data?.items.find(i => i.id === 'unitHierarchy')?.classic || ''
  return (
    <>
      <Back />
      <PageHeader title="Unit Hierarchy" subtitle="Divisions, regions and units, from the top-level unit down." />
      {error ? <ErrorState title="The hierarchy did not load" message={error.message} onRetry={reload} /> : loading || !data ? (
        <Card><div className="dt__state"><Spinner /></div></Card>
      ) : (
        <>
          <Card title="Levels">
            <ol className="unitlevels">
              {Object.keys(data.levels).sort((a, b) => Number(a) - Number(b)).map(k => (
                <li key={k}>
                  <strong>{data.levels[k].unitType}</strong>
                  {data.levels[k].unitHeads.length > 0 && <span className="muted"> — unit heads: {data.levels[k].unitHeads.join(', ')}</span>}
                </li>
              ))}
            </ol>
          </Card>
          <Card title="Units">
            <UnitTree nodes={data.tree} />
            <p className="muted">
              Renaming, adding and deleting units are not available yet.
              {classic && <> <a href={classicUrl(classic)} target="_blank" rel="noopener noreferrer">Open in classic</a></>}
            </p>
          </Card>
        </>
      )}
    </>
  )
}
