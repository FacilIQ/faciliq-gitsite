import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react'

export interface TabItem {
  id: string
  label: ReactNode
  /** Optional count shown after the label. */
  count?: number
}

/**
 * Controlled tabs (WAI-ARIA tablist, arrow-key navigation). Render the active panel as
 * `children`; it is wired to the selected tab with aria-labelledby.
 */
export default function Tabs({ tabs, value, onChange, children, label }: {
  tabs: TabItem[]
  value: string
  onChange: (id: string) => void
  children?: ReactNode
  /** Accessible name for the tab list. */
  label?: string
}) {
  const base = useId()
  const refs = useRef<(HTMLButtonElement | null)[]>([])

  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    const i = tabs.findIndex(t => t.id === value)
    let next = -1
    if (e.key === 'ArrowRight') next = (i + 1) % tabs.length
    else if (e.key === 'ArrowLeft') next = (i - 1 + tabs.length) % tabs.length
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = tabs.length - 1
    if (next < 0) return
    e.preventDefault()
    onChange(tabs[next].id)
    refs.current[next]?.focus()
  }

  return (
    <div className="tabs">
      <div className="tabs__list" role="tablist" aria-label={label} onKeyDown={onKey}>
        {tabs.map((t, i) => {
          const selected = t.id === value
          return (
            <button
              key={t.id}
              ref={el => { refs.current[i] = el }}
              type="button"
              role="tab"
              id={`${base}-tab-${t.id}`}
              aria-selected={selected}
              aria-controls={`${base}-panel`}
              tabIndex={selected ? 0 : -1}
              className={`tabs__tab${selected ? ' is-active' : ''}`}
              onClick={() => onChange(t.id)}
            >
              {t.label}
              {t.count !== undefined && <span className="tabs__count">{t.count}</span>}
            </button>
          )
        })}
      </div>
      {children !== undefined && (
        <div className="tabs__panel" role="tabpanel" id={`${base}-panel`} aria-labelledby={`${base}-tab-${value}`} tabIndex={0}>
          {children}
        </div>
      )}
    </div>
  )
}
