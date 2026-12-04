import { useEffect, useId, useState, type ReactNode } from 'react'

/*
 * Controlled form inputs. Each one renders its own <label> (wired with useId), an optional
 * hint, and an error message tied to the input with aria-describedby / aria-invalid.
 */

interface FieldBase {
  label: string
  hint?: ReactNode
  error?: string
  required?: boolean
  disabled?: boolean
  readOnly?: boolean
  id?: string
  name?: string
  className?: string
}

/** Label + hint + error around any control. The child receives the generated ids. */
export function FormField({ label, hint, error, required, id, className, children }: FieldBase & {
  children: (ids: { id: string; describedBy: string | undefined; invalid: boolean }) => ReactNode
}) {
  const auto = useId()
  const inputId = id || auto
  const hintId = hint ? `${inputId}-hint` : ''
  const errId = error ? `${inputId}-err` : ''
  const describedBy = [hintId, errId].filter(Boolean).join(' ') || undefined
  return (
    <div className={['field', error ? 'field--error' : '', className || ''].filter(Boolean).join(' ')}>
      <label className="field__label" htmlFor={inputId}>
        {label}
        {required && <span className="field__req" aria-hidden="true"> *</span>}
      </label>
      {children({ id: inputId, describedBy, invalid: !!error })}
      {hint && <p className="field__hint" id={hintId}>{hint}</p>}
      {error && <p className="field__error" id={errId}>{error}</p>}
    </div>
  )
}

export function TextInput({ value, onChange, placeholder, type = 'text', autoComplete, ...base }: FieldBase & {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  type?: 'text' | 'email' | 'tel' | 'url' | 'password' | 'search'
  autoComplete?: string
}) {
  return (
    <FormField {...base}>
      {({ id, describedBy, invalid }) => (
        <input
          id={id}
          name={base.name}
          className="input"
          type={type}
          value={value}
          placeholder={placeholder}
          autoComplete={autoComplete}
          required={base.required}
          disabled={base.disabled}
          readOnly={base.readOnly}
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          onChange={e => onChange(e.target.value)}
        />
      )}
    </FormField>
  )
}

export function TextArea({ value, onChange, placeholder, rows = 4, ...base }: FieldBase & {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  rows?: number
}) {
  return (
    <FormField {...base}>
      {({ id, describedBy, invalid }) => (
        <textarea
          id={id}
          name={base.name}
          className="input input--area"
          value={value}
          rows={rows}
          placeholder={placeholder}
          required={base.required}
          disabled={base.disabled}
          readOnly={base.readOnly}
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          onChange={e => onChange(e.target.value)}
        />
      )}
    </FormField>
  )
}

/** Parse a typed number; '' → null, garbage → undefined (keep the draft, emit nothing). */
function parseNumber(text: string): number | null | undefined {
  const t = text.replace(/[,$\s]/g, '')
  if (t === '') return null
  if (!/^-?\d*\.?\d*$/.test(t) || t === '-' || t === '.' || t === '-.') return undefined
  const n = Number(t)
  return Number.isFinite(n) ? n : undefined
}

/*
 * A number box that keeps what the user typed as a local draft, so "1." and "-" stay
 * typeable, and emits number | null only when the draft parses. The draft resyncs when the
 * value changes from outside.
 */
function useNumberDraft(value: number | null, format: (n: number) => string) {
  const [draft, setDraft] = useState(value === null ? '' : format(value))
  const [focused, setFocused] = useState(false)
  useEffect(() => {
    if (focused) return
    setDraft(value === null ? '' : format(value))
    // `format` is a module-level function, stable per caller.
  }, [value, focused])
  return { draft, setDraft, setFocused }
}

const plain = (n: number) => String(n)
const money = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export function NumberInput({ value, onChange, placeholder, ...base }: FieldBase & {
  value: number | null
  onChange: (value: number | null) => void
  placeholder?: string
}) {
  const { draft, setDraft, setFocused } = useNumberDraft(value, plain)
  return (
    <FormField {...base}>
      {({ id, describedBy, invalid }) => (
        <input
          id={id}
          name={base.name}
          className="input input--num"
          type="text"
          inputMode="decimal"
          value={draft}
          placeholder={placeholder}
          required={base.required}
          disabled={base.disabled}
          readOnly={base.readOnly}
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onChange={e => {
            setDraft(e.target.value)
            const n = parseNumber(e.target.value)
            if (n !== undefined) onChange(n)
          }}
        />
      )}
    </FormField>
  )
}

/** Dollars. Shows "1,234.00" when not focused; emits a number (or null when blank). */
export function MoneyInput({ value, onChange, placeholder, ...base }: FieldBase & {
  value: number | null
  onChange: (value: number | null) => void
  placeholder?: string
}) {
  const { draft, setDraft, setFocused } = useNumberDraft(value, money)
  return (
    <FormField {...base}>
      {({ id, describedBy, invalid }) => (
        <div className="input-affix">
          <span className="input-affix__pre" aria-hidden="true">$</span>
          <input
            id={id}
            name={base.name}
            className="input input--num"
            type="text"
            inputMode="decimal"
            value={draft}
            placeholder={placeholder ?? '0.00'}
            required={base.required}
            disabled={base.disabled}
            readOnly={base.readOnly}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            onFocus={() => {
              setFocused(true)
              setDraft(value === null ? '' : String(value))
            }}
            onBlur={() => setFocused(false)}
            onChange={e => {
              setDraft(e.target.value)
              const n = parseNumber(e.target.value)
              if (n !== undefined) onChange(n === null ? null : Math.round(n * 100) / 100)
            }}
          />
        </div>
      )}
    </FormField>
  )
}

/** A date as `yyyy-MM-dd` ('' when blank), the native date picker's own format. */
export function DateInput({ value, onChange, min, max, ...base }: FieldBase & {
  value: string
  onChange: (value: string) => void
  min?: string
  max?: string
}) {
  return (
    <FormField {...base}>
      {({ id, describedBy, invalid }) => (
        <input
          id={id}
          name={base.name}
          className="input"
          type="date"
          value={value}
          min={min}
          max={max}
          required={base.required}
          disabled={base.disabled}
          readOnly={base.readOnly}
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          onChange={e => onChange(e.target.value)}
        />
      )}
    </FormField>
  )
}

export interface SelectOption {
  value: string
  label: string
  disabled?: boolean
}

export function Select({ value, onChange, options, placeholder, ...base }: FieldBase & {
  value: string
  onChange: (value: string) => void
  options: SelectOption[]
  /** Shown as an empty first option. */
  placeholder?: string
}) {
  return (
    <FormField {...base}>
      {({ id, describedBy, invalid }) => (
        <select
          id={id}
          name={base.name}
          className="input input--select"
          value={value}
          required={base.required}
          disabled={base.disabled || base.readOnly}
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          onChange={e => onChange(e.target.value)}
        >
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {options.map(o => (
            <option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>
          ))}
        </select>
      )}
    </FormField>
  )
}

/** A single checkbox; the label sits beside the box. */
export function Checkbox({ checked, onChange, label, hint, error, disabled, id, name, className }: {
  checked: boolean
  onChange: (checked: boolean) => void
  label: string
  hint?: ReactNode
  error?: string
  disabled?: boolean
  id?: string
  name?: string
  className?: string
}) {
  const auto = useId()
  const inputId = id || auto
  const hintId = hint ? `${inputId}-hint` : ''
  const errId = error ? `${inputId}-err` : ''
  const describedBy = [hintId, errId].filter(Boolean).join(' ') || undefined
  return (
    <div className={['field', 'field--check', error ? 'field--error' : '', className || ''].filter(Boolean).join(' ')}>
      <label className="check" htmlFor={inputId}>
        <input
          id={inputId}
          name={name}
          type="checkbox"
          checked={checked}
          disabled={disabled}
          aria-describedby={describedBy}
          aria-invalid={error ? true : undefined}
          onChange={e => onChange(e.target.checked)}
        />
        <span>{label}</span>
      </label>
      {hint && <p className="field__hint" id={hintId}>{hint}</p>}
      {error && <p className="field__error" id={errId}>{error}</p>}
    </div>
  )
}
