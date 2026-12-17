import { useEffect, useState } from 'react'
import { historyUrl, loadSite, pdfUrl, printUrl, type PdfOptions } from '../lib/platformPages'
import { Button, Checkbox, Modal, Select, TextInput } from '../ui'
import Icon from './Icon'

/**
 * The classic form header's links: History, Print and PDF for the entry, with Last Modified under
 * them. They open the platform's own pages (change history, the print layout, the PDF converter).
 */
export default function FormTools({ recordId, entryId, title, modified }: { recordId: string; entryId: string; title: string; modified: string }) {
  const [ready, setReady] = useState(false)
  const [pdf, setPdf] = useState(false)
  useEffect(() => {
    let live = true
    loadSite(recordId).then(() => { if (live) setReady(true) })
    return () => { live = false }
  }, [recordId])

  return (
    <div className="formtools">
      {ready && (
        <div className="formtools__links">
          <a href={historyUrl(entryId)} target="_blank" rel="noopener"><Icon name="search" size={16} />History</a>
          <a
            href={printUrl(recordId, entryId)}
            target="_blank"
            rel="noopener"
            onClick={e => {
              // Classic opens the print page in a popup window.
              if (e.ctrlKey || e.metaKey || e.shiftKey) return
              if (window.open(e.currentTarget.href, '_blank', 'width=900,height=700,scrollbars=yes,resizable=yes')) e.preventDefault()
            }}
          ><Icon name="printer" size={16} />Print</a>
          <button type="button" onClick={() => setPdf(true)}><Icon name="file" size={16} />PDF</button>
        </div>
      )}
      {modified && <div className="formtools__modified"><strong>Last Modified:</strong> {modified}</div>}
      {pdf && <PdfDialog onClose={() => setPdf(false)} url={o => pdfUrl(recordId, entryId, title, o)} />}
    </div>
  )
}

/** Classic's PDF options box. */
function PdfDialog({ onClose, url }: { onClose: () => void; url: (o: PdfOptions) => string }) {
  const [o, setO] = useState<PdfOptions>({ paper: 'Letter', orientation: 'Portrait', scale: 100, date: true, time: true, name: 'fullName' })
  const [scale, setScale] = useState('100')
  const n = Number(scale)
  const bad = !(n >= 10 && n <= 200)
  return (
    <Modal
      open
      title="PDF Options"
      onClose={onClose}
      footer={<>
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button disabled={bad} onClick={() => { window.open(url({ ...o, scale: n }), '_blank', 'noopener'); onClose() }}>Generate</Button>
      </>}
    >
      <div className="formgrid">
        <Select label="Paper type" name="pdfPaper" value={o.paper} onChange={v => setO({ ...o, paper: v as PdfOptions['paper'] })}
          options={['Letter', 'Legal', 'A4'].map(v => ({ value: v, label: v }))} />
        <Select label="Orientation" name="pdfOrientation" value={o.orientation} onChange={v => setO({ ...o, orientation: v as PdfOptions['orientation'] })}
          options={['Portrait', 'Landscape'].map(v => ({ value: v, label: v }))} />
        <TextInput label="Scale (%)" name="pdfScale" value={scale} onChange={setScale} error={bad ? 'Enter 10 to 200.' : undefined} />
        <Select label="Footer" name="pdfName" value={o.name} onChange={v => setO({ ...o, name: v as PdfOptions['name'] })}
          options={[{ value: 'fullName', label: 'Full Record Name' }, { value: 'initials', label: 'Record Initials' }, { value: 'noName', label: 'No Record Name' }]} />
        <Checkbox label="Date in footer" checked={o.date} onChange={v => setO({ ...o, date: v })} />
        <Checkbox label="Time in footer" checked={o.time} onChange={v => setO({ ...o, time: v })} />
      </div>
    </Modal>
  )
}
