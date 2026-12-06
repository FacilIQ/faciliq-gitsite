/*
 * The template editor: TinyMCE 6 (MIT), bundled and loaded only on this page. Same plugins,
 * toolbar and merge-tag handling as the classic builder, which loaded TinyMCE 6 from a CDN.
 * Merge tags are stored as {{TAG}} and shown as non-editable chips; a custom field's chip carries
 * the required mark and a gear that opens its settings.
 */
import { stripTagSpans, wrapTags, type FieldDefinition } from './model'

export interface TemplateEditor {
  /** Saved form of the content ({{TAG}} text). */
  getContent(): string
  /** Show content (bare {{TAG}} or chips); re-wraps with the current field list. */
  setContent(html: string): void
  insertContent(html: string): void
  isDirty(): boolean
  setDirty(dirty: boolean): void
  focus(): void
  destroy(): void
}

const CONTENT_STYLE = `
  body { font-family: Arial, sans-serif; font-size: 14px; padding: 20px; }
  .merge-tag { display: inline-block; padding: 2px 8px; margin: 0 2px; background-color: #eff6ff; border: 1px solid #0664BA;
    border-radius: 3px; color: #0664BA; font-family: monospace; font-size: 12px; font-weight: 600; position: relative; }
  .merge-tag-required { color: #dc2626; margin-left: 2px; font-weight: bold; }
  .merge-tag-config { display: inline-block; margin-left: 4px; padding: 0; background: transparent; border: none; cursor: pointer;
    opacity: 0.7; vertical-align: middle; line-height: 1; font-size: 12px; color: #0664BA; }
  .merge-tag-config:hover { opacity: 1; }
`

/**
 * Create the editor on `target`. `fields()` returns the template's current field list (read on
 * every wrap), `onConfigure` opens a custom field's settings.
 */
export async function createTemplateEditor(
  target: HTMLTextAreaElement,
  opts: { fields: () => FieldDefinition[]; onConfigure: (fieldId: string) => void; height?: number },
): Promise<TemplateEditor> {
  // One module with static imports, so the core runs before the theme and plugins that register on it.
  const { tinymce, contentUi, contentDefault } = await import('./tinymceBundle')
  const editors = await tinymce.init({
    target,
    height: opts.height || 600,
    plugins: 'lists table code fullscreen link image',
    toolbar: 'undo redo | bold italic underline strikethrough | fontsize forecolor backcolor | h1 h2 h3 | bullist numlist | table | alignleft aligncenter alignright alignjustify | link image | code fullscreen',
    menubar: false,
    statusbar: true,
    resize: false,
    promotion: false,
    branding: false,
    skin: false,
    content_css: false,
    content_style: [contentUi, contentDefault, CONTENT_STYLE].join('\n'),
    setup(editor) {
      editor.on('BeforeSetContent', (e: { content: string }) => {
        e.content = wrapTags(stripTagSpans(e.content), opts.fields())
      })
      editor.on('GetContent', (e: { content: string }) => {
        e.content = stripTagSpans(e.content)
      })
      editor.on('click', (e: MouseEvent) => {
        let el = e.target as HTMLElement | null
        let button: HTMLElement | null = null
        let chip: HTMLElement | null = null
        for (let depth = 0; el && depth < 5; depth++, el = el.parentElement) {
          if (el.classList?.contains('merge-tag-config')) button = el
          if (el.classList?.contains('merge-tag')) chip = el
          if (button && chip) break
        }
        if (!button || !chip) return
        e.preventDefault()
        e.stopPropagation()
        if (chip.getAttribute('data-source') === 'database') return
        const id = button.getAttribute('data-field-id')
        if (id) opts.onConfigure(id)
      })
    },
  })
  const ed = editors[0]
  if (!ed) throw new Error('The editor did not start.')
  return {
    getContent: () => ed.getContent(),
    setContent: html => { ed.setContent(html) },
    insertContent: html => { ed.insertContent(html) },
    isDirty: () => ed.isDirty(),
    setDirty: d => ed.setDirty(d),
    focus: () => ed.focus(),
    destroy: () => { try { ed.remove() } catch { /* already gone */ } },
  }
}
