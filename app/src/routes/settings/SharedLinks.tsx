import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ApiError, maestroGet, maestroPost, useMaestro } from '../../lib/useMaestro'
import { safeHref } from '../../lib/safeHref'
import { Button, Card, DataTable, EmptyState, ErrorState, Modal, PageHeader, Spinner, type Column } from '../../ui'
import { Back, Gate, classicUrl, useCatalog } from './SettingsPages'
import './sharedLinks.css'

/*
 * Settings > Shared Links Pages (Top Level Admins and supers; the Maestro gates every call).
 *  - The list of pages (classic shared-links-all-pages). Add New Page stays on the classic page:
 *    it opens a platform new-record page, and classic has no page delete.
 *  - One page (classic shared-links-preact): folders (add, add subfolder, rename, delete when
 *    empty, move up / down / to another folder) and their files (add a web link or a document,
 *    rename, change the URL or the file, move to another folder, delete), and search.
 * Reads: Maestro `sharedLinksPages`, `sharedLinksPage`. Writes: `sharedLinksSave` (one op each)
 * and `sharedLinksUpload` (multipart, the file only). Every write answers the whole page again.
 */

const MAX_BYTES = 10 * 1024 * 1024

interface PageRow { id: string; name: string }
interface Folder { id: string; name: string; parentId: string | null; sortOrder: number; hasLinks: boolean }
interface FileRow { fileId: string; name: string; date: string; type: string; url: string }
interface PageData { pageId: string; pageName: string; folders: Folder[]; filesByFolderId: Record<string, FileRow[]> }

function errText(e: unknown): string {
  return e instanceof ApiError || e instanceof Error ? e.message : 'Request failed.'
}

function isHttpUrl(v: string): boolean {
  try {
    const u = new URL(v.trim())
    return u.protocol === 'http:' || u.protocol === 'https:'
  } catch {
    return false
  }
}

/** Folders under `parent`, in the page's order; a folder whose parent is missing is top level. */
function childrenOf(folders: Folder[], parent: string | null): Folder[] {
  const ids = new Set(folders.map(f => f.id))
  return folders
    .filter(f => (f.parentId && ids.has(f.parentId) ? f.parentId : null) === parent)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
}

/** Every folder with its path, depth first, for the folder pickers. */
function flatten(folders: Folder[], parent: string | null = null, path = '', depth = 0): Array<{ id: string; label: string; depth: number }> {
  return childrenOf(folders, parent).flatMap(f => {
    const p = path ? `${path} / ${f.name}` : f.name
    return [{ id: f.id, label: p, depth }, ...flatten(folders, f.id, p, depth + 1)]
  })
}

function isUnder(folders: Folder[], ancestor: string, id: string | null): boolean {
  let cur = id
  for (let i = 0; cur && i < 200; i++) {
    if (cur === ancestor) return true
    cur = folders.find(f => f.id === cur)?.parentId || null
  }
  return false
}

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
  return <Gate title="Shared Links"><PageEditor key={pageId} pageId={pageId} /></Gate>
}

type FileDraft = { mode: 'add' | 'edit'; fileId: string; type: 'document' | 'webLink'; name: string; url: string; folderId: string; file: File | null }

function PageEditor({ pageId }: { pageId: string }) {
  const [data, setData] = useState<PageData | null>(null)
  const [loadError, setLoadError] = useState('')
  const [selected, setSelected] = useState('')
  const [search, setSearch] = useState('')
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [folderDraft, setFolderDraft] = useState<{ mode: 'add' | 'rename'; id: string; parentId: string; name: string } | null>(null)
  const [moveDraft, setMoveDraft] = useState<{ id: string; parentId: string } | null>(null)
  const [fileDraft, setFileDraft] = useState<FileDraft | null>(null)
  const [draftError, setDraftError] = useState('')

  const load = () => {
    setLoadError('')
    maestroGet<PageData>('sharedLinksPage', { pageId })
      .then(setData)
      .catch(e => setLoadError(errText(e)))
  }
  useEffect(load, [pageId])

  const folders = data?.folders || []
  const options = useMemo(() => flatten(folders), [folders])
  const files = (data && selected && data.filesByFolderId[selected]) || []
  const selectedFolder = folders.find(f => f.id === selected) || null

  const back = <Link className="muted" to="/settings/shared-links">← Shared Links Pages</Link>
  if (loadError) return (<>{back}<PageHeader title="Shared Links" /><ErrorState title="The page did not load" message={loadError} onRetry={load} /></>)
  if (!data) return (<>{back}<PageHeader title="Shared Links" /><Card><div className="dt__state"><Spinner /></div></Card></>)

  /** Runs one write; the reply is the whole page. Returns true when it saved. */
  const run = async (key: string, p: Promise<PageData>, done: string): Promise<boolean> => {
    setBusy(key)
    setMsg(null)
    try {
      const d = await p
      setData(d)
      setMsg({ ok: true, text: done })
      return true
    } catch (e) {
      setMsg({ ok: false, text: errText(e) })
      return false
    } finally {
      setBusy('')
    }
  }
  const save = (op: string, payload: Record<string, unknown>) => maestroPost<PageData>('sharedLinksSave', { pageId, op, ...payload })

  // ---- folders
  const submitFolder = async () => {
    if (!folderDraft || !folderDraft.name.trim()) return
    const ok = folderDraft.mode === 'add'
      ? await run('folder', save('folderAdd', { name: folderDraft.name, parentFolderId: folderDraft.parentId }), 'Folder added.')
      : await run('folder', save('folderRename', { folderId: folderDraft.id, name: folderDraft.name }), 'Folder renamed.')
    if (ok) setFolderDraft(null)
  }
  const deleteFolder = (f: Folder) => {
    if (!window.confirm(`Delete the folder "${f.name}"?`)) return
    void run('del' + f.id, save('folderDelete', { folderId: f.id }), 'Folder deleted.').then(ok => { if (ok && selected === f.id) setSelected('') })
  }
  const nudge = (f: Folder, dir: -1 | 1) => {
    const parent = f.parentId && folders.some(x => x.id === f.parentId) ? f.parentId : null
    const sibs = childrenOf(folders, parent)
    const i = sibs.findIndex(x => x.id === f.id)
    const j = i + dir
    if (j < 0 || j >= sibs.length) return
    // Among the other folders, it goes before the one now at position j (none = last).
    const rest = sibs.filter(x => x.id !== f.id)
    const before = rest[j]
    void run('mv' + f.id, save('folderMove', { folderId: f.id, parentFolderId: parent || '', beforeFolderId: before ? before.id : '' }), 'Folder moved.')
  }
  const submitMove = async () => {
    if (!moveDraft) return
    if (await run('move', save('folderMove', { folderId: moveDraft.id, parentFolderId: moveDraft.parentId, beforeFolderId: '' }), 'Folder moved.')) setMoveDraft(null)
  }

  // ---- files
  const openAdd = () => {
    setDraftError('')
    setFileDraft({ mode: 'add', fileId: '', type: 'document', name: '', url: '', folderId: selected, file: null })
  }
  const openEdit = (f: FileRow) => {
    setDraftError('')
    setFileDraft({ mode: 'edit', fileId: f.fileId, type: f.type === 'webLink' ? 'webLink' : 'document', name: f.name, url: f.type === 'webLink' ? f.url : '', folderId: selected, file: null })
  }
  const deleteFile = (f: FileRow) => {
    if (!window.confirm(`Delete "${f.name}"?`)) return
    void run('delf' + f.fileId, save('linkDelete', { fileId: f.fileId }), 'Deleted.')
  }
  const uploadFile = async (q: Record<string, string>, file: File): Promise<PageData> => {
    const body = new FormData()
    body.append('file', file, file.name)
    let res: Response
    try {
      res = await fetch('/b/faciliqMaestro?' + new URLSearchParams({ action: 'sharedLinksUpload', pageId, ...q }), { method: 'POST', credentials: 'same-origin', body })
    } catch {
      throw new ApiError('Could not reach the server. Check your connection.', { code: 'NETWORK' })
    }
    let j: { ok?: boolean; data?: PageData; error?: string; detail?: string } | null = null
    try { j = await res.json() } catch { /* not JSON */ }
    if (!j || j.ok !== true || !j.data) throw new ApiError(j?.detail || `Upload failed (HTTP ${res.status}).`, { code: j?.error || 'REQUEST_FAILED', status: res.status })
    return j.data
  }
  const draftValid = !!fileDraft && fileDraft.name.trim().length > 0 && !!fileDraft.folderId &&
    (fileDraft.type === 'webLink' ? isHttpUrl(fileDraft.url) : fileDraft.mode === 'edit' || !!fileDraft.file)
  const submitFile = async () => {
    const d = fileDraft
    if (!d || !draftValid) return
    if (d.file && d.file.size > MAX_BYTES) { setDraftError(`File too large (${(d.file.size / 1024 / 1024).toFixed(2)} MB). Max 10 MB.`); return }
    let p: Promise<PageData>
    if (d.mode === 'add') {
      p = d.type === 'webLink'
        ? save('linkAdd', { folderId: d.folderId, name: d.name, url: d.url })
        : uploadFile({ folderId: d.folderId, name: d.name.trim() }, d.file as File)
    } else if (d.type === 'document' && d.file) {
      p = uploadFile({ fileId: d.fileId, folderId: d.folderId, name: d.name.trim() }, d.file)
    } else {
      p = save('linkEdit', { fileId: d.fileId, name: d.name, folderId: d.folderId, ...(d.type === 'webLink' ? { url: d.url } : {}) })
    }
    if (await run('file', p, d.mode === 'add' ? 'Added.' : 'Saved.')) {
      setFileDraft(null)
      if (d.folderId !== selected) setSelected(d.folderId)
    } else {
      setDraftError('Not saved; see the message above.')
    }
  }

  // ---- search (folder names and file names, as classic)
  const q = search.trim().toLowerCase()
  const pathOf = (id: string) => options.find(o => o.id === id)?.label || ''
  const hits = q ? {
    folders: options.filter(o => o.label.toLowerCase().includes(q)),
    files: Object.entries(data.filesByFolderId).flatMap(([fid, list]) => list.filter(f => f.name.toLowerCase().includes(q)).map(f => ({ ...f, folderId: fid }))),
  } : null

  const renderFolder = (f: Folder, depth: number) => {
    const kids = childrenOf(folders, f.id)
    const empty = !kids.length && !(data.filesByFolderId[f.id] || []).length
    return (
      <li key={f.id}>
        <div className={'sl-folder' + (f.id === selected ? ' sl-folder--on' : '')} style={{ paddingLeft: 8 + depth * 16 }}>
          <button type="button" className="sl-folder__name" onClick={() => setSelected(f.id)}>
            {f.name || 'Untitled folder'} <span className="muted">({(data.filesByFolderId[f.id] || []).length})</span>
          </button>
          <span className="sl-folder__acts">
            <button type="button" className="sl-icon" title="Move up" aria-label={`Move ${f.name} up`} disabled={!!busy} onClick={() => nudge(f, -1)}>↑</button>
            <button type="button" className="sl-icon" title="Move down" aria-label={`Move ${f.name} down`} disabled={!!busy} onClick={() => nudge(f, 1)}>↓</button>
            <button type="button" className="sl-icon" title="Move to another folder" aria-label={`Move ${f.name} to another folder`} onClick={() => setMoveDraft({ id: f.id, parentId: f.parentId || '' })}>⇄</button>
            <button type="button" className="sl-icon" title="Rename folder" aria-label={`Rename ${f.name}`} onClick={() => setFolderDraft({ mode: 'rename', id: f.id, parentId: f.parentId || '', name: f.name })}>✎</button>
            <button type="button" className="sl-icon" title="Add subfolder" aria-label={`Add a subfolder to ${f.name}`} onClick={() => setFolderDraft({ mode: 'add', id: '', parentId: f.id, name: '' })}>+</button>
            <button type="button" className="sl-icon sl-icon--danger" title={empty ? 'Delete folder' : 'Only an empty folder can be deleted'} aria-label={`Delete ${f.name}`} disabled={!empty || !!busy} onClick={() => deleteFolder(f)}>×</button>
          </span>
        </div>
        {kids.length > 0 && <ul className="sl-tree">{kids.map(k => renderFolder(k, depth + 1))}</ul>}
      </li>
    )
  }

  const fileColumns: Column<FileRow>[] = [
    {
      key: 'name', header: 'Name', sortable: true,
      render: f => safeHref(f.url) ? <a href={safeHref(f.url)} target="_blank" rel="noopener noreferrer">{f.name}</a> : f.name,
    },
    { key: 'type', header: 'Type', sortable: true, render: f => (f.type === 'webLink' ? 'Web link' : f.type === 'document' ? 'Document' : f.type) },
    { key: 'date', header: 'Modified', sortable: false },
    {
      key: 'actions', header: '', value: () => '',
      render: f => (
        <span className="stl-actions">
          <Button size="sm" variant="secondary" onClick={() => openEdit(f)}>Edit</Button>
          <Button size="sm" variant="danger" loading={busy === 'delf' + f.fileId} onClick={() => deleteFile(f)}>Delete</Button>
        </span>
      ),
    },
  ]

  return (
    <>
      {back}
      <PageHeader title={data.pageName || 'Shared Links'} subtitle="Folders and files on this shared links page." />
      {msg && <p className={msg.ok ? 'stl-ok' : 'stl-error'} role={msg.ok ? 'status' : 'alert'}>{msg.text}</p>}
      <Card>
        <input className="input sl-search" type="search" placeholder="Search folders and files" value={search} onChange={e => setSearch(e.target.value)} aria-label="Search folders and files" />
      </Card>
      {hits ? (
        <Card>
          {!hits.folders.length && !hits.files.length ? <EmptyState icon="search" title="No matches" message="No folder or file matches." /> : (
            <ul className="sl-hits">
              {hits.folders.map(h => (
                <li key={'f' + h.id}><button type="button" className="sl-link" onClick={() => { setSelected(h.id); setSearch('') }}>Folder: {h.label}</button></li>
              ))}
              {hits.files.map(h => (
                <li key={'x' + h.fileId}>
                  <button type="button" className="sl-link" onClick={() => { setSelected(h.folderId); setSearch('') }}>{h.name}</button>
                  <span className="muted"> in {pathOf(h.folderId)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      ) : (
        <div className="sl-layout">
          <Card>
            <div className="sl-head">
              <strong>Folders</strong>
              <Button size="sm" variant="secondary" onClick={() => setFolderDraft({ mode: 'add', id: '', parentId: '', name: '' })}>+ Folder</Button>
            </div>
            {folders.length ? <ul className="sl-tree">{childrenOf(folders, null).map(f => renderFolder(f, 0))}</ul> : <p className="muted">No folders yet.</p>}
          </Card>
          <Card flush>
            <div className="sl-head sl-head--pad">
              <strong>{selectedFolder ? pathOf(selectedFolder.id) : 'Select a folder'}</strong>
              {selectedFolder && <Button size="sm" onClick={openAdd}>+ Add file or link</Button>}
            </div>
            {selectedFolder ? (
              <DataTable columns={fileColumns} rows={files} rowKey={f => f.fileId} initialSort={{ key: 'name', dir: 'asc' }} emptyTitle="No files in this folder" caption="Files" />
            ) : <p className="muted sl-pad">Choose a folder to see its files.</p>}
          </Card>
        </div>
      )}

      <Modal
        open={!!folderDraft}
        title={folderDraft?.mode === 'rename' ? 'Rename folder' : folderDraft?.parentId ? `New subfolder in ${pathOf(folderDraft.parentId)}` : 'New folder'}
        onClose={() => setFolderDraft(null)}
        footer={<>
          <Button variant="ghost" onClick={() => setFolderDraft(null)}>Cancel</Button>
          <Button loading={busy === 'folder'} disabled={!folderDraft?.name.trim()} onClick={() => void submitFolder()}>Save</Button>
        </>}
      >
        <form onSubmit={e => { e.preventDefault(); void submitFolder() }}>
          <label className="sl-label" htmlFor="sl-folder-name">Folder name</label>
          <input id="sl-folder-name" className="input" value={folderDraft?.name || ''} onChange={e => folderDraft && setFolderDraft({ ...folderDraft, name: e.target.value })} />
        </form>
      </Modal>

      <Modal
        open={!!moveDraft}
        title="Move folder"
        onClose={() => setMoveDraft(null)}
        footer={<>
          <Button variant="ghost" onClick={() => setMoveDraft(null)}>Cancel</Button>
          <Button loading={busy === 'move'} onClick={() => void submitMove()}>Move</Button>
        </>}
      >
        <label className="sl-label" htmlFor="sl-move-parent">Put it in</label>
        <select id="sl-move-parent" className="input" value={moveDraft?.parentId || ''} onChange={e => moveDraft && setMoveDraft({ ...moveDraft, parentId: e.target.value })}>
          <option value="">(top level)</option>
          {moveDraft && options.filter(o => !isUnder(folders, moveDraft.id, o.id)).map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
        </select>
        <p className="muted">It goes last in that folder.</p>
      </Modal>

      <Modal
        open={!!fileDraft}
        title={fileDraft?.mode === 'edit' ? 'Edit link/file' : 'Add file/link'}
        onClose={() => setFileDraft(null)}
        footer={<>
          <Button variant="ghost" onClick={() => setFileDraft(null)}>Cancel</Button>
          <Button loading={busy === 'file'} disabled={!draftValid} onClick={() => void submitFile()}>Save</Button>
        </>}
      >
        {fileDraft && (
          <div className="sl-form">
            <label className="sl-label" htmlFor="sl-file-name">Name</label>
            <input id="sl-file-name" className="input" value={fileDraft.name} onChange={e => setFileDraft({ ...fileDraft, name: e.target.value })} />
            <label className="sl-label" htmlFor="sl-file-folder">Folder</label>
            <select id="sl-file-folder" className="input" value={fileDraft.folderId} onChange={e => setFileDraft({ ...fileDraft, folderId: e.target.value })}>
              {options.map(o => <option key={o.id} value={o.id}>{' '.repeat(o.depth * 2)}{o.label}</option>)}
            </select>
            <label className="sl-label" htmlFor="sl-file-type">Link To</label>
            <select id="sl-file-type" className="input" value={fileDraft.type} disabled={fileDraft.mode === 'edit'} onChange={e => setFileDraft({ ...fileDraft, type: e.target.value as FileDraft['type'] })}>
              <option value="document">Document</option>
              <option value="webLink">Web Link URL</option>
            </select>
            {fileDraft.type === 'webLink' ? (
              <>
                <label className="sl-label" htmlFor="sl-file-url">URL</label>
                <input id="sl-file-url" className="input" placeholder="https://example.com" value={fileDraft.url} onChange={e => setFileDraft({ ...fileDraft, url: e.target.value })} />
              </>
            ) : (
              <>
                <label className="sl-label" htmlFor="sl-file-input">{fileDraft.mode === 'edit' ? 'Replace the file (optional)' : 'File'}</label>
                <input
                  id="sl-file-input"
                  type="file"
                  onChange={e => {
                    const f = e.target.files?.[0] || null
                    setDraftError(f && f.size > MAX_BYTES ? `File too large (${(f.size / 1024 / 1024).toFixed(2)} MB). Max 10 MB.` : '')
                    setFileDraft({ ...fileDraft, file: f && f.size <= MAX_BYTES ? f : null })
                  }}
                />
                <p className="muted">Up to 10 MB.</p>
              </>
            )}
            {draftError && <p className="stl-error" role="alert">{draftError}</p>}
          </div>
        )}
      </Modal>
    </>
  )
}
