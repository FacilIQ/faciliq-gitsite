#!/usr/bin/env node
/*
 * Form parity check: open one entry on the classic edit page and in the SPA, read which of the
 * form's fields each shows (visible / hidden / absent), how (editable or read-only, value text),
 * and print every difference. Read-only: it never clicks Save.
 *
 *   node compare-form.mjs --manifest <forms/x.json> --classic <url> --spa <url> [--set key=value ...] [--shots <dir>]
 *
 * --classic / --spa: the same entry, each through a local proxy that signs the request in.
 * --set: before reading, change a field on both pages without saving (a select by option label
 *        or id, a checkbox by true/false), to compare the rows that depend on it.
 * Needs Playwright: run with NODE_PATH pointing at a node_modules that has @playwright/test.
 */
import { createRequire } from 'node:module'
import fs from 'node:fs'
import path from 'node:path'

const require = createRequire(import.meta.url)
const { chromium } = require('@playwright/test')

const args = process.argv.slice(2)
const opt = (name) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined }
const sets = args.flatMap((a, i) => (a === '--set' ? [args[i + 1]] : [])).map((s) => { const j = s.indexOf('='); return [s.slice(0, j), s.slice(j + 1)] })
const manifest = JSON.parse(fs.readFileSync(opt('manifest'), 'utf8'))
const fields = manifest.sections.flatMap((s) => s.fields).filter((f) => f.type !== 'grouper')
const keys = fields.map((f) => ({ key: f.key, num: /^1000101___\d+$/.test(f.numId || '') ? f.numId : /^1000101___\d+$/.test(f.topId || '') ? f.topId : null, merge: f.type === 'mergeReport', report: f.mergeReport ? (f.mergeReport.numId || f.mergeReport.id) : null }))

const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').replace(/[*]/g, '').trim()

/** Classic: each field's row state. Runs in the page. */
function readClassic(list) {
  const form = document.querySelector('form[name=Relate]')
  const visible = (e) => { for (; e && e !== document.body; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') return false } return true }
  const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim()
  const out = {}
  // Merge-report rows by the report's script id (/script/530024___N/), in page order; a report
  // used twice is matched to its fields in order.
  const mrRows = [...form.querySelectorAll('tr.mergeReportRow')]
  const usedRows = new Set()
  // A row's own report is the first script it loads (list rows also load a shared stylesheet).
  const ownReport = (tr) => (/\/script\/(\d+___\d+)\//.exec(tr.innerHTML) || [])[1]
  const rowFor = (report) => mrRows.find((tr) => !usedRows.has(tr) && ownReport(tr) === report)
  for (const { key, num, merge, report } of list) {
    if (merge && report && /^\d+___\d+$/.test(report)) {
      const lab = num && [...form.querySelectorAll('tr.mergeReportRow label')].find((l) => (l.htmlFor || '').includes(`${num}]`))
      const tr = (lab && lab.closest('tr')) || rowFor(report)
      if (!tr) { out[key] = { state: 'absent' }; continue }
      usedRows.add(tr)
      const cells = [...tr.children]
      const text = clean(tr.innerText)
      const shown = visible(tr) && (!!text || !![...tr.querySelectorAll('button, input:not([type=hidden]), select, a, img')].find((x) => visible(x)))
      // The Property information card script (contractor-project-address) moves the rows below it into
      // its cell (.vpiMain); those rows are read as their own rows, so leave them out of the card's text.
      const vc = cells[cells.length - 1]
      const moved = vc.querySelector('.vpiMain')
      const vtext = moved ? clean(vc.innerText.replace(moved.innerText, '')) : clean(vc.innerText)
      // BlueStep's "out" icon: the report ran and crashed. Never read as an empty report.
      if (tr.querySelector('img[bsid="formula:out"]')) { out[key] = { state: 'visible', label: '', value: '[classic report crashed: out]', editable: false, grouped: false }; continue }
      out[key] = { state: shown ? 'visible' : 'empty', label: cells.length > 1 ? clean(cells[0].innerText) : '', value: vtext.slice(0, 800), editable: false, grouped: false }
      continue
    }
    let el = null
    if (num) {
      // The field's control, else its label. The 12-10 file uploader (div.docField) keeps a hidden
      // input with the field's name outside its row, so a visible match wins over a hidden one.
      const cands = [...form.querySelectorAll(`[name*="${num}]"]`), ...[...form.querySelectorAll('label')].filter((l) => (l.htmlFor || '').includes(`${num}]`))]
      el = cands.find((c) => c.type !== 'hidden' && visible(c)) || cands[0] || null
    }
    if (!el) el = form.querySelector(`[data-fid="${key}"]`)
    if (!el && num && merge) {
      // A merge-report row carries the field id only in its label's for= (when labelled) or not at all.
      el = [...form.querySelectorAll('tr.mergeReportRow label')].find((l) => (l.htmlFor || '').includes(num))
    }
    if (!el) { out[key] = { state: num ? 'absent' : 'unknown' }; continue }
    if (!merge && el.closest('tr.mergeReportRow')) { out[key] = { state: 'owned' }; continue }
    const tr = el.closest('tr.mergeReportRow') || el.closest('tr.groupedRow') || el.closest('.table-responsive > table > tbody > tr') || el.closest('tr')
    const cells = tr ? [...tr.children] : []
    const valueCell = cells[cells.length - 1]
    const input = tr && tr.querySelector('input:not([type=hidden]):not([disabled]), select:not([disabled]), textarea:not([disabled])')
    let value = ''
    if (valueCell) {
      const sel = valueCell.querySelector('select')
      value = sel ? clean(sel.selectedOptions[0]?.textContent) : input && input.tagName === 'TEXTAREA' ? clean(input.value) : input && /^(text|email|tel|url|number)$/.test(input.type) ? input.value : input && input.type === 'date' ? (input.value ? input.value.slice(5, 7) + '/' + input.value.slice(8, 10) + '/' + input.value.slice(0, 4) : '') : clean(valueCell.innerText).replace(/ ?Record Files$/, '')
    }
    out[key] = {
      state: visible(el) && (!tr || visible(tr)) ? 'visible' : 'hidden',
      label: cells.length > 1 ? clean(cells[0].innerText).replace(/\s*\*$/, '') : '',
      value: value.slice(0, 800),
      editable: !!input && !input.closest("[inert]"),
      grouped: !!tr && (tr.classList.contains('groupedRow') || tr.classList.contains('GIndent')),
    }
  }
  out.__body = { state: 'meta', value: clean(form.innerText) }
  return out
}

/** SPA: rows drawn by ClassicForm carry data-key. */
function readSpa(list) {
  const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim()
  const out = {}
  for (const { key } of list) {
    const tr = document.querySelector(`.rform tr[data-key="${CSS.escape(key)}"]`)
    if (!tr) { out[key] = { state: 'absent' }; continue }
    const cells = [...tr.children]
    const valueCell = cells[cells.length - 1]
    const input = tr.querySelector('input:not([type=hidden]):not([disabled]), select:not([disabled]), textarea:not([disabled])')
    const sel = valueCell && valueCell.querySelector('select')
    // A report row reads as classic's does: its text, select options included.
    const isMerge = tr.dataset.kind === 'merge'
    const value = isMerge ? clean(valueCell?.innerText) : sel ? clean(sel.selectedOptions[0]?.textContent) : input && input.tagName === 'TEXTAREA' ? clean(input.value) : input && /^(text|email|tel|url|number)$/.test(input.type) ? input.value : input && input.type === 'date' ? (input.value ? input.value.slice(5, 7) + '/' + input.value.slice(8, 10) + '/' + input.value.slice(0, 4) : '') : clean(valueCell?.innerText)
    out[key] = {
      state: tr.offsetParent ? 'visible' : 'hidden',
      label: cells.length > 1 ? clean(cells[0].innerText) : '',
      value: value.slice(0, 800),
      editable: !!input && !input.closest("[inert]"),
      grouped: /rform__row--d[1-9]/.test(tr.className),
    }
  }
  return out
}

/** Change a field on the page without saving. */
async function setField(page, side, key, value) {
  const sel = side === 'classic' ? `[data-fid="${key}"]` : `.rform tr[data-key="${key}"] select, .rform tr[data-key="${key}"] input`
  const el = page.locator(sel).first()
  if (!(await el.count())) return `no input for ${key}`
  const tag = await el.evaluate((e) => e.tagName + ':' + (e.type || ''))
  if (tag.startsWith('SELECT')) {
    const ok = await el.evaluate((e, v) => { const o = [...e.options].find((x) => x.value === v || x.textContent.trim() === v); if (!o) return false; e.value = o.value; e.dispatchEvent(new Event('change', { bubbles: true })); e.dispatchEvent(new Event('input', { bubbles: true })); return true }, value)
    return ok ? '' : `no option ${value} for ${key}`
  }
  if (/checkbox|radio/.test(tag)) { await el.setChecked(value === 'true'); return '' }
  await el.fill(value)
  return ''
}

const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } })
const read = async (url, side) => {
  const page = await ctx.newPage()
  await page.goto(url, { waitUntil: 'networkidle', timeout: 90000 })
  if (side === 'spa') await page.waitForSelector('.rform', { timeout: 60000 })
  await page.waitForTimeout(1500)
  for (const [k, v] of sets) { const err = await setField(page, side, k, v); if (err) console.log(`${side}: ${err}`) }
  if (sets.length) await page.waitForTimeout(1200)
  const data = await page.evaluate(side === 'classic' ? readClassic : readSpa, keys)
  const shots = opt('shots')
  if (shots) {
    fs.mkdirSync(shots, { recursive: true })
    const target = side === 'classic' ? 'form[name=Relate]' : '.rform'
    await page.locator(target).first().screenshot({ path: path.join(shots, `${manifest.name}-${side}${sets.length ? '-' + sets.map((s) => s.join('_')).join('-').replace(/[^\w-]/g, '') : ''}.png`) }).catch(() => {})
  }
  await page.close()
  return data
}
const classic = await read(opt('classic'), 'classic')
const spa = await read(opt('spa'), 'spa')
await browser.close()

// A classic row with no label and no text (an empty report) shows nothing: the same as hidden.
const blankRow = (x) => !!x && !String(x.label || '').trim() && !String(x.value || '').trim() && !x.editable
const shownC = (k) => classic[k]?.state === 'visible' && !blankRow(classic[k])
const shownS = (k) => spa[k]?.state === 'visible'
const diffs = []
for (const f of fields) {
  const c = classic[f.key], s = spa[f.key]
  if (!c || c.state === 'unknown' || c.state === 'owned') continue
  // A static hint (no field id on classic) that classic shows with the same text.
  if (c.state === 'absent' && shownS(f.key) && s.value && !s.editable && classic.__body && norm(classic.__body.value).includes(norm(s.value))) continue
  if (shownC(f.key) !== shownS(f.key)) { diffs.push(`${shownC(f.key) ? 'MISSING' : 'EXTRA  '} ${f.key} (${f.label})  classic=${c.state}${c.value ? ` "${c.value.slice(0, 60)}"` : ''}`); continue }
  if (!shownC(f.key)) continue
  if (f.type === 'mergeReport') { if (norm(c.value).replace(/ /g, "") !== norm(s.value).replace(/ /g, "")) diffs.push(`MERGE   ${f.key} (${f.label})\n          classic: ${norm(c.value).slice(0, 110)}\n          spa:     ${norm(s.value).slice(0, 110)}`); continue }
  if (c.editable !== s.editable) diffs.push(`EDIT    ${f.key} (${f.label}) classic ${c.editable ? 'editable' : 'read-only'}, spa ${s.editable ? 'editable' : 'read-only'}`)
  if (norm(c.label) && norm(c.label).toLowerCase() !== norm(s.label).toLowerCase()) diffs.push(`LABEL   ${f.key} classic "${c.label}" spa "${s.label}"`)
  if (norm(c.value) !== norm(s.value)) diffs.push(`VALUE   ${f.key} (${f.label}) classic "${norm(c.value).slice(0, 60)}" spa "${norm(s.value).slice(0, 60)}"`)
  if (c.grouped !== s.grouped) diffs.push(`INDENT  ${f.key} (${f.label}) classic ${c.grouped ? 'grouped' : 'top'} spa ${s.grouped ? 'grouped' : 'top'}`)
}
const nC = fields.filter((f) => shownC(f.key)).length
console.log(`${manifest.name}${sets.length ? ' [' + sets.map((s) => s.join('=')).join(', ') + ']' : ''}: classic shows ${nC} rows, spa ${fields.filter((f) => shownS(f.key)).length}; ${diffs.length} difference(s)`)
for (const d of diffs) console.log('  ' + d)
if (opt('json')) fs.writeFileSync(opt('json'), JSON.stringify({ classic, spa }, null, 1))
process.exitCode = diffs.length ? 1 : 0
