import { useEffect, useRef, useState } from 'react'
import { ApiError, maestroPost } from '../../lib/useMaestro'
import { Button, Card, ErrorState, PageHeader, Spinner } from '../../ui'
import './styles.css'

/*
 * All Projects Master Data Report > Download CSV, as the classic page runs it: the server starts an
 * export job for the caller (optionally limited by the search text, as classic's search box does),
 * the page polls it every 3 seconds until it is done, then saves the finished file as
 * all-projects-export.csv. The Maestro starts, polls and reads the job (projectsExportStart / Poll /
 * File); the file is the same text classic saves. Not ported: classic's paged preview table above
 * the download (the CSV is the report).
 */

const FILE_NAME = 'all-projects-export.csv'
const POLL_MS = 3000
const MAX_POLLS = 400
const NOTICE = 'This file includes every project in the organization.'

interface StartAnswer { jobId: string; pollSecret: string; notice?: string; exportStatus?: string; rowCount?: number }
interface PollAnswer { status: string; rowCount: number; error: string; ready: boolean }
interface FileAnswer { csv: string; rowCount: number }

type Phase =
  | { kind: 'idle' }
  | { kind: 'running'; status: string; rows: number }
  | { kind: 'saving'; rows: number }
  | { kind: 'done'; rows: number }
  | { kind: 'error'; message: string }

function saveCsv(text: string): void {
  const blob = new Blob([text], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = FILE_NAME
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  setTimeout(() => URL.revokeObjectURL(url), 0)
}

function rowsText(n: number): string {
  return n === 1 ? '1 project' : `${n.toLocaleString()} projects`
}

export default function ProjectsExportRoute() {
  const [search, setSearch] = useState('')
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' })
  const run = useRef(0)

  // Leaving the page stops the export, as closing the classic page does.
  useEffect(() => () => { run.current += 1 }, [])

  async function download() {
    const seq = ++run.current
    const live = () => seq === run.current
    setPhase({ kind: 'running', status: 'queued', rows: 0 })
    try {
      const job = await maestroPost<StartAnswer>('projectsExportStart', { search })
      const ids = { jobId: job.jobId, pollSecret: job.pollSecret }
      let rows = job.rowCount || 0
      if (job.exportStatus !== 'done') {
        let ready = false
        for (let i = 0; i < MAX_POLLS && !ready; i++) {
          if (!live()) return
          const p = await maestroPost<PollAnswer>('projectsExportPoll', ids)
          if (!live()) return
          if (p.status === 'failed') throw new Error(p.error || 'The export did not finish. Please try again.')
          rows = p.rowCount || 0
          ready = p.ready
          if (!ready) {
            setPhase({ kind: 'running', status: p.status || 'running', rows })
            await new Promise(r => window.setTimeout(r, POLL_MS))
          }
        }
        if (!ready) throw new Error('Export is still running. Leave this page open or try Download CSV again.')
      }
      if (!live()) return
      setPhase({ kind: 'saving', rows })
      const file = await maestroPost<FileAnswer>('projectsExportFile', ids)
      if (!live()) return
      saveCsv(file.csv)
      setPhase({ kind: 'done', rows: file.rowCount || rows })
    } catch (e) {
      if (!live()) return
      const message = e instanceof ApiError || e instanceof Error ? e.message : 'Please try again.'
      setPhase({ kind: 'error', message: 'Could not download CSV: ' + message })
    }
  }

  function cancel() {
    run.current += 1
    setPhase({ kind: 'idle' })
  }

  const busy = phase.kind === 'running' || phase.kind === 'saving'

  return (
    <>
      <PageHeader title="All Projects Master Data Report" subtitle={NOTICE} />
      <Card>
        <form
          className="orp-bar"
          onSubmit={e => { e.preventDefault(); if (!busy) download() }}
        >
          <label className="orp-field">
            Only projects matching (optional)
            <input
              type="search"
              value={search}
              disabled={busy}
              maxLength={500}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search text"
            />
          </label>
          <Button type="submit" variant="primary" loading={busy} disabled={busy}>Download CSV</Button>
          {busy && <Button type="button" variant="secondary" onClick={cancel}>Cancel export</Button>}
        </form>
        {phase.kind === 'running' && (
          <div className="dt__state" role="status" aria-live="polite">
            <Spinner />
            <p className="orp-count">
              {phase.status === 'queued' ? 'Starting the export' : phase.rows > 0 ? `Read ${rowsText(phase.rows)}` : 'Reading the first projects'}.
              {' '}Don&rsquo;t leave this page. Leaving it stops the download.
            </p>
          </div>
        )}
        {phase.kind === 'saving' && (
          <div className="dt__state" role="status" aria-live="polite"><Spinner /><p className="orp-count">Saving the file&hellip;</p></div>
        )}
        {phase.kind === 'done' && (
          <p className="orp-count" role="status">Your CSV is ready: {rowsText(phase.rows)} saved as {FILE_NAME}.</p>
        )}
        {phase.kind === 'error' && <ErrorState title="The export did not finish" message={phase.message} onRetry={download} />}
      </Card>
    </>
  )
}
