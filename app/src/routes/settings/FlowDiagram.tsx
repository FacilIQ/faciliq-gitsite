import { useEffect, useRef, useState } from 'react'
import { Button, Modal, Spinner } from '../../ui'

/*
 * Approval Flow diagrams: the classic page's "View diagram(s)" buttons open its Mermaid flowcharts
 * (the hidden `textarea.afm-src` blocks, by data-afm-id) in a dialog with zoom. Classic loads
 * Mermaid from a CDN; here it is the npm package, loaded on first open.
 */

export interface DiagramSource { id: string; title: string; src: string }

/** The diagram sources in the classic markup, read before the markup is sanitized. */
export function diagramSources(html: string): Record<string, DiagramSource> {
  const out: Record<string, DiagramSource> = {}
  const doc = new DOMParser().parseFromString(html, 'text/html')
  doc.querySelectorAll<HTMLTextAreaElement>('textarea.afm-src').forEach(t => {
    const id = t.dataset.afmId || ''
    if (id) out[id] = { id, title: t.dataset.afmTitle || 'Diagram', src: t.value || t.textContent || '' }
  })
  return out
}

let seq = 0

export function FlowDiagramModal({ diagrams, onClose }: { diagrams: DiagramSource[]; onClose: () => void }) {
  const [svgs, setSvgs] = useState<string[] | null>(null)
  const [error, setError] = useState('')
  const [zoom, setZoom] = useState(1)
  const host = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let live = true
    setSvgs(null)
    setError('')
    void (async () => {
      try {
        const mermaid = (await import('mermaid')).default
        mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: 'neutral', flowchart: { htmlLabels: false } })
        const out: string[] = []
        for (const d of diagrams) out.push((await mermaid.render('afm-diagram-' + ++seq, d.src)).svg)
        if (live) setSvgs(out)
      } catch (e) {
        if (live) setError(e instanceof Error ? e.message : String(e))
      }
    })()
    return () => { live = false }
  }, [diagrams])

  useEffect(() => {
    const el = host.current
    if (!el || !svgs) return
    el.innerHTML = ''
    svgs.forEach((svg, i) => {
      const wrap = document.createElement('section')
      wrap.className = 'afm-diagram'
      if (diagrams.length > 1) {
        const h = document.createElement('h3')
        h.textContent = diagrams[i].title
        wrap.appendChild(h)
      }
      const box = document.createElement('div')
      // Mermaid's own output (securityLevel strict: labels are escaped, no scripts or links).
      box.innerHTML = svg
      wrap.appendChild(box)
      el.appendChild(wrap)
    })
  }, [svgs, diagrams])

  const title = diagrams.length === 1 ? diagrams[0].title : 'Diagrams'
  return (
    <Modal
      open
      title={title}
      onClose={onClose}
      width={1100}
      footer={<>
        <Button variant="secondary" aria-label="Zoom out" onClick={() => setZoom(z => Math.max(0.3, z - 0.2))}>−</Button>
        <Button variant="secondary" onClick={() => setZoom(1)}>Reset</Button>
        <Button variant="secondary" aria-label="Zoom in" onClick={() => setZoom(z => Math.min(3, z + 0.2))}>+</Button>
        <Button onClick={onClose}>Close</Button>
      </>}
    >
      {error && <div className="banner banner--alert" role="alert">The diagram could not be drawn: {error}</div>}
      {!svgs && !error && <Spinner />}
      <div style={{ overflow: 'auto', maxHeight: '70vh' }}>
        <div ref={host} style={{ transform: `scale(${zoom})`, transformOrigin: 'top left' }} />
      </div>
    </Modal>
  )
}
