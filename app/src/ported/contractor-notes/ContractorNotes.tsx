import { useEffect, useRef } from 'react'
import { mount, type PageData } from './client'
import './styles.css'

/** Mounts the ported classic Contractor Notes client on the notes JSON the Maestro returned. */
export default function ContractorNotes({ html }: { html: string }) {
  const host = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = host.current
    if (!el || !html) return
    // The classic report's markup is a JSON data block and an empty mount point.
    const doc = new DOMParser().parseFromString(html, 'text/html')
    let data: PageData | null = null
    try {
      data = JSON.parse(doc.getElementById('contractorNotesData')?.textContent || '') as PageData
    } catch {
      data = null
    }
    el.replaceChildren()
    if (!data) {
      el.innerHTML = '<div class="cBox hint">Unable to load notes right now.</div>'
      return
    }
    const root = document.createElement('div')
    root.id = 'contractorNotesSections'
    el.appendChild(root)
    return mount(root, data)
  }, [html])
  return <div ref={host} className="contractorNotes" id="contractorNotes" />
}
