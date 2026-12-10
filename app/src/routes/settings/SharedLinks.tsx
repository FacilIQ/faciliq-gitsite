import { Suspense, lazy, type ComponentType } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMaestro } from '../../lib/useMaestro'
import { Card, DataTable, ErrorState, PageHeader, Spinner, type Column } from '../../ui'
import { Back, Gate, classicUrl, useCatalog } from './SettingsPages'
import type { SlPayload } from '../../ported/shared-links/types'

/*
 * Settings > Shared Links Pages (Top Level Admins and supers; the Maestro gates every call).
 *  - The list of pages (classic shared-links-all-pages). Add New Page stays on the classic page:
 *    it opens a platform new-record page, and classic has no page delete.
 *  - One page: the classic Shared Links page app (ported/shared-links), on Maestro
 *    `sharedLinksPage`; its edits go to `sharedLinksSave` / `sharedLinksUpload`.
 */

interface PageRow { id: string; name: string }

// The page app is the Preact port (typed with Preact's JSX; React is preact/compat at runtime).
const SharedLinksApp = lazy(() =>
  import('../../ported/shared-links/SharedLinksApp').then(m => ({
    default: m.SharedLinksApp as unknown as ComponentType<{ payload: SlPayload }>,
  })))

// ------------------------------------------------------------------ list

export function SharedLinksPagesPage() {
  return <Gate title="Shared Links Pages"><PagesList /></Gate>
}

function PagesList() {
  const navigate = useNavigate()
  const { data, error, loading, reload } = useMaestro<{ rows: PageRow[] }>('sharedLinksPages')
  const catalog = useCatalog()
  const classic = catalog.data?.items.find(i => i.id === 'sharedLinks')?.classic || ''
  const columns: Column<PageRow>[] = [{ key: 'name', header: 'Shared Link Page', sortable: true }]
  return (
    <>
      <Back />
      <PageHeader title="Shared Links Pages" subtitle="Folders of documents and web links, one page each." />
      {error ? <ErrorState title="Shared links pages did not load" message={error.message} onRetry={reload} /> : (
        <Card flush>
          <DataTable
            columns={columns}
            rows={data?.rows || []}
            rowKey={r => r.id}
            loading={loading}
            onRowClick={r => navigate(`/settings/shared-links/${encodeURIComponent(r.id)}`)}
            emptyTitle="No shared links pages"
            caption="Shared Links Pages"
          />
        </Card>
      )}
      <p className="muted">
        Adding a page stays on the classic site.{' '}
        {classic && <a href={classicUrl(classic)} target="_blank" rel="noopener noreferrer">Add New Page on classic</a>}
      </p>
    </>
  )
}

// ------------------------------------------------------------------ one page

export function SharedLinksPagePage() {
  const { pageId = '' } = useParams()
  return <Gate title="Shared Links"><PageView key={pageId} pageId={pageId} /></Gate>
}

function PageView({ pageId }: { pageId: string }) {
  const { data, error, reload } = useMaestro<SlPayload>('sharedLinksPage', { pageId })
  const back = <Link className="muted" to="/settings/shared-links">← Shared Links Pages</Link>
  if (error) return (<>{back}<PageHeader title="Shared Links" /><ErrorState title="The page did not load" message={error.message} onRetry={reload} /></>)
  if (!data) return (<>{back}<PageHeader title="Shared Links" /><Card><div className="dt__state"><Spinner /></div></Card></>)
  return (
    <>
      {back}
      <Suspense fallback={<div className="dt__state"><Spinner /></div>}>
        <SharedLinksApp payload={{ ...data, allowEdit: true, error: null }} />
      </Suspense>
    </>
  )
}
