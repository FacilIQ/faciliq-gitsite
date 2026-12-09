// "Change Cost" on a project's or R&M item's cost line: the classic cost-estimate merge reports
// (cost, OBR, insurance, PCA, revenue, solar, R&M). The caller has the report's server code render
// the button (empty when the viewer may not change the cost) and passes its HTML here; the classic
// page script, vendored in ./vendor, drives the dialog and posts the classic body to
// /b/changehistory. After a save onChanged() runs (classic re-read the whole page).
import { useEffect, useRef } from 'react'
import Swal from 'sweetalert2'
// The package's module entry has no styles (the classic page loads the .all build, which injects them).
import 'sweetalert2/dist/sweetalert2.min.css'
import '../shared/swal-classic.css'
import { setSafeHtml } from '../../lib/safeHtml'
import { initChangeCost, initChangeCostMerge } from './vendor/costEstimate'
import './styles.css'

type SwalParams = Record<string, unknown>

function withContainerClass(args: unknown[]): SwalParams {
  let p: SwalParams
  if (args.length === 1 && args[0] && typeof args[0] === 'object') p = { ...(args[0] as SwalParams) }
  else p = { title: args[0], html: args[1], type: args[2] }
  const cc = p.customClass && typeof p.customClass === 'object' ? { ...(p.customClass as Record<string, string>) } : {}
  cc.container = [cc.container, 'cc-swal'].filter(Boolean).join(' ')
  p.customClass = cc
  return p
}

/** SweetAlert2 with the `cc-swal` container class on every dialog, so ./styles.css stays scoped. */
function changeCostSwal(): unknown {
  const s = Object.create(Swal)
  s.fire = (...args: unknown[]) => Swal.fire(withContainerClass(args) as never)
  return s
}

export type ChangeCostReport = 'cost' | 'obr' | 'ins' | 'pca' | 'rev' | 'sol' | 'rm'

/** Which classic copy of the Change Cost code each report carries. */
const INITS: Record<ChangeCostReport, typeof initChangeCost> = {
  cost: initChangeCost,
  obr: initChangeCost,
  rm: initChangeCost,
  ins: initChangeCostMerge,
  pca: initChangeCostMerge,
  rev: initChangeCostMerge,
  sol: initChangeCostMerge,
}

export interface ChangeCostButtonProps {
  /** The classic server's button markup; "" renders nothing. */
  html: string
  report: ChangeCostReport
  onChanged: () => void
}

export default function ChangeCostButton({ html, report, onChanged }: ChangeCostButtonProps) {
  const hostRef = useRef<HTMLSpanElement | null>(null)
  const changedRef = useRef(onChanged)
  changedRef.current = onChanged

  useEffect(() => {
    const host = hostRef.current
    if (!host || !html) return
    setSafeHtml(host, html)
    const dispose = INITS[report]({
      root: host,
      Swal: changeCostSwal(),
      reload: () => changedRef.current(),
    })
    return () => {
      dispose()
      if (Swal.isVisible() && document.querySelector('.swal2-container.cc-swal')) Swal.close()
      host.replaceChildren()
    }
  }, [html, report])

  if (!html) return null
  return <span ref={hostRef} className="cc-root" />
}
