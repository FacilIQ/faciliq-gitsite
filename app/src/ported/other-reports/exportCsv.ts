/*
 * The classic Contractor Detail Report's Export (contractor-detail-report static/script.ts
 * download_table_as_csv), ported as is: every row of the table, each th/td cell's text quoted,
 * comma-joined, rows joined by "\n", saved as export_<local date with the first "/" as "-">.csv.
 *
 * Classic reads each cell's innerText. The SPA reads textContent with innerText's whitespace rules
 * (runs of ASCII whitespace become one space, trimmed), so the SPA's styles cannot change the text.
 * These cells are plain text and links, where the two give the same string.
 */

function cellText(cell: Element): string {
  return (cell.textContent || '').replace(/[ \t\n\r\f]+/g, ' ').replace(/^ +| +$/g, '')
}

/** The CSV text classic builds for `table` (exported for tests). */
export function tableCsv(table: Element, separator = ','): string {
  const csv: string[] = []
  const rows = table.querySelectorAll('tr')
  for (let i = 0; i < rows.length; i++) {
    const row: string[] = []
    const cols = rows[i].querySelectorAll('td, th')
    for (let j = 0; j < cols.length; j++) {
      let data = cellText(cols[j]).replace(/(\r\n|\n|\r)/gm, '  ').replace(/(\s\s)/gm, ' ')
      data = data === ' ' ? ' ' : data.replace(/"/g, '""')
      row.push('"' + data + '"')
    }
    csv.push(row.join(separator))
  }
  return csv.join('\n')
}

/** Downloads the table as classic does (same file name rule). */
export function downloadTableCsv(table: Element): void {
  const filename = 'export' + '_' + new Date().toLocaleDateString().replace('/', '-') + '.csv'
  const link = document.createElement('a')
  link.style.display = 'none'
  link.setAttribute('href', 'data:text/csv;charset=utf-8,' + encodeURIComponent(tableCsv(table)))
  link.setAttribute('download', filename)
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}
