import { useRef, useState, type ReactNode } from 'react'
import { ApiError } from '../api'
import { Button } from '../ui'

type Values = Record<string, unknown>

/** A value the user is saving that is not what the page loaded any more. */
export interface StaleValue {
  key: string
  label: string
  theirs: ReactNode
  mine: ReactNode
}

/** Both values side by side, one choice per field. Nothing is saved until the user saves. */
export function StaleChoices({ values, onPick }: { values: StaleValue[]; onPick: (key: string, keepMine: boolean) => void }) {
  if (!values.length) return null
  return (
    <div className="clashes">
      {values.map(c => (
        <div key={c.key} className="clash" role="group" aria-label={c.label}>
          <div className="clash__label">{c.label}</div>
          <div className="clash__side">
            <span className="clash__who">Saved now</span>
            <div className="clash__value">{c.theirs}</div>
            <Button variant="secondary" onClick={() => onPick(c.key, false)}>Use saved value</Button>
          </div>
          <div className="clash__side">
            <span className="clash__who">Yours</span>
            <div className="clash__value">{c.mine}</div>
            <Button variant="secondary" onClick={() => onPick(c.key, true)}>Keep mine</Button>
          </div>
        </div>
      ))}
    </div>
  )
}

export const blankText = (v: unknown): ReactNode => (v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length) ? <span className="inactive">[no data]</span> : String(v))

/** The values stored now that a refused save's answer carries, by the keys the page sent in `seen`. */
export function storedNow(e: unknown): Values | null {
  const now = e instanceof ApiError ? e.data.now : null
  return now && typeof now === 'object' ? (now as Values) : null
}

export function staleText(labels: string[]): string {
  return `Not saved. ${labels.join(', ')} changed while you were editing. Choose which to keep below, then save.`
}

/**
 * For a form that saves by its own action. Send `seen(base)` with the save: the values the page
 * loaded, by key. When the Maestro refuses because one holds something else now, `caught` shows both
 * values and answers the message for the form's error line ("" when that was not the reason).
 * "Use saved value" calls the field's `use`; "Keep mine" lets the next save go over the value shown.
 */
export function useStale() {
  const [open, setOpen] = useState<Array<StaleValue & { now: unknown; use: () => void }>>([])
  const shown = useRef<Values>({})
  return {
    seen: (base: Values): Values => {
      const out = { ...base }
      for (const k of Object.keys(shown.current)) if (k in out) out[k] = shown.current[k]
      return out
    },
    caught: (e: unknown, describe: (key: string, now: unknown) => { label: string; mine: ReactNode; theirs: ReactNode; use: () => void }): string => {
      const now = storedNow(e)
      if (!now) return ''
      const list = Object.keys(now).map(key => ({ key, now: now[key], ...describe(key, now[key]) }))
      setOpen(list)
      return staleText(list.map(c => c.label))
    },
    /** Once the form holds fresh values (saved, loaded again). */
    reset: () => {
      shown.current = {}
      setOpen([])
    },
    open: open.length > 0,
    /** `onSettled`: every value was chosen (clear the form's message). */
    choices: (onSettled?: () => void): ReactNode => (
      <StaleChoices
        values={open}
        onPick={(key, keepMine) => {
          const c = open.find(x => x.key === key)
          if (!c) return
          shown.current[key] = c.now
          if (!keepMine) c.use()
          const rest = open.filter(x => x.key !== key)
          setOpen(rest)
          if (!rest.length) onSettled?.()
        }}
      />
    ),
  }
}
