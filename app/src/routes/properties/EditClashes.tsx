import FieldValue from '../../components/FieldValue'
import { fieldKind, type Field } from '../../lib/fields'
import { Button } from '../../ui'

/** A field the user and someone else (or a script) both changed since the entry was read. */
export interface Clash {
  key: string
  label: string
  /** The field as stored now. */
  field: Field
  mine: unknown
  theirs: unknown
}

/** A value that is not stored, as the form would print it. */
export function ValueText({ field, value }: { field: Field | undefined; value: unknown }) {
  if (!field) return <>{String(value ?? '')}</>
  const kind = fieldKind(field.type)
  if (kind === 'signature') return <>{value && typeof value === 'object' && ((value as { pending?: boolean; signed?: boolean }).pending || (value as { signed?: boolean }).signed) ? 'Signed' : 'Not signed'}</>
  const ids = (Array.isArray(value) ? value : value === null || value === undefined || value === '' ? [] : [value]).map(String)
  const names = ids.map(id => field.options?.find(o => o.value === id)?.label ?? id)
  const display = kind === 'boolean' ? (value ? 'Yes' : 'No') : kind === 'select' || kind === 'multiselect' || kind === 'relationship' ? names.join(', ') : String(value ?? '')
  return <FieldValue field={{ ...field, value, display, unset: undefined }} empty="blank" />
}

/** Both values side by side, one choice per field. Nothing is saved until the user saves. */
export default function EditClashes({ clashes, onPick }: { clashes: Clash[]; onPick: (c: Clash, keepMine: boolean) => void }) {
  if (!clashes.length) return null
  return (
    <div className="clashes">
      {clashes.map(c => (
        <div key={c.key} className="clash" role="group" aria-label={c.label}>
          <div className="clash__label">{c.label}</div>
          <div className="clash__side">
            <span className="clash__who">Saved now</span>
            <div className="clash__value"><FieldValue field={c.field} empty="blank" /></div>
            <Button variant="secondary" onClick={() => onPick(c, false)}>Use saved value</Button>
          </div>
          <div className="clash__side">
            <span className="clash__who">Yours</span>
            <div className="clash__value"><ValueText field={c.field} value={c.mine} /></div>
            <Button variant="secondary" onClick={() => onPick(c, true)}>Keep mine</Button>
          </div>
        </div>
      ))}
    </div>
  )
}
