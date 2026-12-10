import { useRef, useState } from 'react'
import { CLASSIC_ORIGIN } from '../../lib/classic'

/**
 * A document field's upload box, as the classic edit page draws it: "Drag and drop or click to
 * upload..."; once it holds a file, the file's link only (Property photo is read-only when set).
 * The file is stored at once through the Maestro (fieldUpload), on the fields it allows.
 */
export interface UploadTarget {
  keys: string[]
  recordId: string
  form: string
  entryId: string
  /** Fields classic leaves editable once set: the file name, a Clear button, then a new upload. */
  clearable?: string[]
}

export default function DocumentUpload({ target, fieldKey, value }: { target: UploadTarget; fieldKey: string; value: unknown }) {
  const v = value as { url?: string; name?: string } | null
  const [file, setFile] = useState<{ url: string; name: string } | null>(v && v.url ? { url: v.url, name: v.name || 'file' } : null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [over, setOver] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const canClear = (target.clearable || []).includes(fieldKey)

  const clear = async () => {
    setError('')
    setBusy(true)
    try {
      const res = await fetch('/b/faciliqMaestro?action=fieldUploadClear', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recordId: target.recordId, form: target.form, entryId: target.entryId, key: fieldKey }),
      })
      const j = await res.json().catch(() => null)
      if (!res.ok || !j || j.ok === false) setError(String((j && (j.detail || j.error)) || 'The file could not be cleared.'))
      else setFile(null)
    } catch {
      setError('Could not reach the server.')
    } finally {
      setBusy(false)
    }
  }

  const send = async (f: File) => {
    setError('')
    setBusy(true)
    try {
      const body = new FormData()
      body.append('file', f, f.name)
      const qs = new URLSearchParams({ action: 'fieldUpload', recordId: target.recordId, form: target.form, entryId: target.entryId, key: fieldKey })
      const res = await fetch('/b/faciliqMaestro?' + qs.toString(), { method: 'POST', credentials: 'same-origin', body })
      const text = await res.text()
      let ok = res.ok
      try {
        const j = JSON.parse(text)
        if (j.ok === false) {
          ok = false
          setError(String(j.detail || j.error || 'The upload failed.'))
        }
      } catch {
        if (!ok) setError('The upload failed.')
      }
      if (ok) setFile({ url: '', name: f.name })
    } catch {
      setError('Could not reach the server.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="docField rowHi">
      <input
        ref={input}
        type="file"
        className="docUploadInput"
        style={{ display: 'none' }}
        onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void send(f) }}
      />
      {file && canClear ? (
        // Classic docFileName: the file's link and a Clear button.
        <span className="docFileName">
          {file.url ? <a href={CLASSIC_ORIGIN + file.url} target="_blank" rel="noopener">{file.name}</a> : <span>{file.name}</span>}
          <button type="button" className="docClearBtn linkbtn" title="Clear" aria-label="Clear" disabled={busy} onClick={() => void clear()}>
            <img className="svg size16" src={CLASSIC_ORIGIN + '/images/icons/circleX.svg'} alt="" />
          </button>
        </span>
      ) : file ? (
        // Classic: read-only once set, the file's /inline/ link.
        file.url ? <a href={CLASSIC_ORIGIN + file.url.replace(/^\/download\//, '/inline/')} target="_new" rel="noopener">{file.name}</a> : <span>{file.name}</span>
      ) : (
        <span
          className={`docUploadZone${over ? ' drag-over' : ''}`}
          tabIndex={0}
          role="button"
          aria-label="Upload file"
          aria-busy={busy}
          onClick={() => !busy && input.current?.click()}
          onKeyDown={e => { if ((e.key === 'Enter' || e.key === ' ') && !busy) { e.preventDefault(); input.current?.click() } }}
          onDragOver={e => { e.preventDefault(); setOver(true) }}
          onDragLeave={() => setOver(false)}
          onDrop={e => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files?.[0]; if (f && !busy) void send(f) }}
        >
          {busy ? 'Uploading…' : 'Drag and drop or click to upload...'}
        </span>
      )}
      {error && <div className="rform__err" role="alert">{error}</div>}
    </div>
  )
}
