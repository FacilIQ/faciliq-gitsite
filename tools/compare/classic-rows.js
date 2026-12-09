// Paste into a classic edit page (editdatarecord.jsp), or run through a browser tool: returns the rows the
// page shows, top to bottom, as the form-parity comparison reads them. Read-only.
// Each row: { id: field topId or "", label, value, kind: field|merge|header|other, editable, indent, visible }
(() => {
  const table = document.querySelector('form[name=Relate] .table-responsive table')
  if (!table) return { error: 'no classic form table' }
  const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim()
  const rows = [...table.querySelectorAll(':scope > tbody > tr')]
  const out = []
  for (const r of rows) {
    const html = r.innerHTML
    const id = (html.match(/1000101___\d+/) || [''])[0]
    const cells = [...r.children]
    const text = clean(r.innerText)
    if (!text && !id) continue
    const isMerge = r.classList.contains('mergeReportRow')
    const header = !!r.querySelector('.sectionHeader, h2, h3, .groupHeader') || (cells.length === 1 && /^[A-Z0-9 &/#().,'-]+$/.test(text) && text.length < 60)
    const label = cells.length > 1 ? clean(cells[0].innerText) : ''
    const value = cells.length > 1 ? clean(cells.slice(1).map((c) => c.innerText).join(' ')) : text
    const input = r.querySelector('input:not([type=hidden]):not([disabled]), select:not([disabled]), textarea:not([disabled])')
    out.push({
      id,
      label: label.replace(/\s*\*$/, ''),
      required: /\*\s*$/.test(label) || !!r.querySelector('.required, .reqStar'),
      value: value.slice(0, 120),
      kind: header ? 'header' : isMerge ? 'merge' : id ? 'field' : 'other',
      editable: !!input,
      indent: r.classList.contains('GIndent') || r.classList.contains('groupedRow'),
      visible: !!r.offsetParent,
    })
  }
  return out
})()
