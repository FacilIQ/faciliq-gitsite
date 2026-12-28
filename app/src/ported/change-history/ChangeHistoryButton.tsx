// "Edit work details" (and "View change history") on a CapEx project or an R&M item: the classic
// change-history-capex / change-history-rm reports. The Maestro runs the report's server code on the
// entry (action=entryChangeHistory) and returns its button HTML (empty when the viewer may not
// edit); the classic page script, vendored in ./vendor, drives the dialogs and posts the classic
// body to /b/changehistory. After a save the button is read again and onChanged() runs (classic
// re-read the whole page).
import { useEffect, useRef, useState } from 'react'
import Swal from 'sweetalert2'
// The package's module entry has no styles (the classic page loads the .all build, which injects them).
import 'sweetalert2/dist/sweetalert2.min.css'
import '../shared/swal-classic.css'
import { maestroGet } from '../../lib/useMaestro'
import { setSafeHtml } from '../../lib/safeHtml'
import { initChangeHistory as initCapex } from './vendor/capex'
import { initChangeHistory as initRm } from './vendor/rm'
import { initChangeHistory as initRfp } from './vendor/rfp'
import './styles.css'

type SwalParams = Record<string, unknown>

function withContainerClass(args: unknown[]): SwalParams {
  let p: SwalParams
  if (args.length === 1 && args[0] && typeof args[0] === 'object') p = { ...(args[0] as SwalParams) }
  else p = { title: args[0], html: args[1], type: args[2] }
  const cc = p.customClass && typeof p.customClass === 'object' ? { ...(p.customClass as Record<string, string>) } : {}
  cc.container = [cc.container, 'ch-swal'].filter(Boolean).join(' ')
  p.customClass = cc
  return p
}

/** SweetAlert2 with the `ch-swal` container class on every dialog, so ./styles.css stays scoped. */
function changeHistorySwal(): unknown {
  const s = Object.create(Swal)
  s.fire = (...args: unknown[]) => Swal.fire(withContainerClass(args) as never)
  return s
}

export interface ContractorTicket {
  /** Earlier ticket numbers, oldest first. */
  formers: string[]
  rows: { ticketNumber: string; date: string; by: string; reason: string }[]
}

export interface ChangeHistoryButtonProps {
  recordId: string
  /** rfpsAndContracts: the contractor's job (recordId is the contractor). */
  form: 'projects' | 'maintenanceReq' | 'rfpsAndContracts'
  entryId: string
  onChanged: () => void
  /** The one org whose work date may move anywhere in a 20-year window (classic matched its host). */
  hostQuirk?: boolean
  /** The contractor's job: its ticket number history, read with the button. */
  onTicket?: (ticket: ContractorTicket | null) => void
}

export default function ChangeHistoryButton({ recordId, form, entryId, onChanged, hostQuirk, onTicket }: ChangeHistoryButtonProps) {
  const [html, setHtml] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const hostRef = useRef<HTMLDivElement | null>(null)
  const changedRef = useRef(onChanged)
  changedRef.current = onChanged
  const ticketRef = useRef(onTicket)
  ticketRef.current = onTicket

  useEffect(() => {
    // Not saved yet: no history to read.
    if (entryId === 'new') { setHtml(''); return }
    let live = true
    const read = form === 'rfpsAndContracts'
      ? maestroGet<{ html: string; ticket?: ContractorTicket }>('contractorRfpChangeHistory', { contractorId: recordId, entryId })
      : maestroGet<{ html: string; ticket?: ContractorTicket }>('entryChangeHistory', { recordId, form, entryId })
    read
      .then(d => {
        if (!live) return
        setHtml(d?.html || '')
        ticketRef.current?.(d?.ticket ?? null)
      })
      .catch(() => { if (live) setHtml('') })
    return () => { live = false }
  }, [recordId, form, entryId, attempt])

  useEffect(() => {
    const host = hostRef.current
    if (!host || !html) return
    setSafeHtml(host, html)
    const init = form === 'projects' ? initCapex : form === 'rfpsAndContracts' ? initRfp : initRm
    const dispose = init({
      root: host,
      Swal: changeHistorySwal(),
      hostQuirk,
      // The button carries the old values: read it again, and let the page read the entry.
      reload: () => {
        setAttempt(n => n + 1)
        changedRef.current()
      },
    })
    return () => {
      dispose()
      if (Swal.isVisible()) Swal.close()
      host.replaceChildren()
    }
  }, [html, form, hostQuirk])

  if (!html) return null
  return <div ref={hostRef} className="ch-root" />
}
