import { StatusBadge } from '../ui'
import { displayText, docLinks, fieldKind, fullText, isEmptyField, isStatusKey, looksLikeHtml, type Field } from '../lib/fields'

/**
 * A field's value for reading: links for documents, a pill for statuses, text otherwise.
 * Relationships show the last path segment with the full path as a tooltip. HTML values are
 * shown as their text, never as markup.
 */
export default function FieldValue({ field, empty = '' }: { field: Field | undefined; empty?: string }) {
  if (!field || isEmptyField(field)) {
    return empty ? <span className="muted">{empty}</span> : null
  }
  const kind = fieldKind(field.type)
  if (kind === 'document') {
    const links = docLinks(field.value)
    return (
      <span className="doclinks">
        {links.map(d => (
          <a key={d.url} href={d.url} target="_blank" rel="noopener noreferrer">{d.name}</a>
        ))}
      </span>
    )
  }
  const text = displayText(field)
  if (kind === 'relationship') {
    const full = fullText(field)
    return full ? <span title={full}>{text}</span> : <>{text}</>
  }
  if (isStatusKey(field.key) && text) return <StatusBadge status={text} />
  if (kind === 'memo' || kind === 'json' || looksLikeHtml(field.display) || looksLikeHtml(field.value)) {
    return <span className="prewrap">{text}</span>
  }
  return <>{text}</>
}
