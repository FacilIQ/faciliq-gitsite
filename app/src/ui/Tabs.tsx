import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'

export interface TabItem {
  id: string
  label: ReactNode
  /** Optional count shown after the label. */
  count?: number
  /**
   * Menu name: consecutive tabs with the same group show as one menu button (the classic record
   * tab bar's folders, e.g. Contracts and EOM).
   */
  group?: string
}

type Slot =
  | { kind: 'tab'; tab: TabItem; index: number }
  | { kind: 'group'; name: string; items: Array<{ tab: TabItem; index: number }> }

function slotsOf(tabs: TabItem[]): Slot[] {
  const out: Slot[] = []
  tabs.forEach((tab, index) => {
    const last = out[out.length - 1]
    if (tab.group && last && last.kind === 'group' && last.name === tab.group) last.items.push({ tab, index })
    else if (tab.group) out.push({ kind: 'group', name: tab.group, items: [{ tab, index }] })
    else out.push({ kind: 'tab', tab, index })
  })
  return out
}

/**
 * Controlled tabs (WAI-ARIA tablist, arrow-key navigation). Render the active panel as
 * `children`; it is wired to the selected tab with aria-labelledby. Consecutive tabs with the same
 * `group` show as one menu button; picking a menu item opens it like any tab.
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
  const groupRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const menuRef = useRef<HTMLDivElement | null>(null)
  const [open, setOpen] = useState<{ name: string; left: number; top: number } | null>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: Event) => {
      const t = e.target as Node | null
      if (t && (menuRef.current?.contains(t) || groupRefs.current[open.name]?.contains(t))) return
      setOpen(null)
    }
    const onEsc = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return
      groupRefs.current[open.name]?.focus()
      setOpen(null)
    }
    const shut = () => setOpen(null)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onEsc)
    window.addEventListener('resize', shut)
    window.addEventListener('scroll', shut, true)
    menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus()
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onEsc)
      window.removeEventListener('resize', shut)
      window.removeEventListener('scroll', shut, true)
    }
  }, [open])

  function focusTab(index: number) {
    const t = tabs[index]
    if (t?.group) groupRefs.current[t.group]?.focus()
    else refs.current[index]?.focus()
  }

  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    if (open) return
    const i = tabs.findIndex(t => t.id === value)
    let next = -1
    if (e.key === 'ArrowRight') next = (i + 1) % tabs.length
    else if (e.key === 'ArrowLeft') next = (i - 1 + tabs.length) % tabs.length
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = tabs.length - 1
    if (next < 0) return
    e.preventDefault()
    onChange(tabs[next].id)
    focusTab(next)
  }

  function toggleMenu(name: string) {
    if (open?.name === name) return setOpen(null)
    const r = groupRefs.current[name]?.getBoundingClientRect()
    if (!r) return
    setOpen({ name, left: Math.max(8, Math.min(r.left, window.innerWidth - 228)), top: r.bottom + 4 })
  }

  function onMenuKey(e: KeyboardEvent<HTMLDivElement>) {
    const items = [...(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])]
    const i = items.findIndex(b => b === document.activeElement)
    if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length]?.focus() }
    else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length]?.focus() }
    else if (e.key === 'Tab') setOpen(null)
  }

  const slots = slotsOf(tabs)
  const openSlot = open ? slots.find(s => s.kind === 'group' && s.name === open.name) : undefined
  // No tab selected (a page below the record tabs): the first tab takes keyboard focus instead.
  const noneSelected = !tabs.some(t => t.id === value)

  return (
    <div className="tabs">
      <div className="tabs__list" role="tablist" aria-label={label} onKeyDown={onKey}>
        {slots.map(slot => {
          if (slot.kind === 'tab') {
            const t = slot.tab
            const selected = t.id === value
            return (
              <button
                key={t.id}
                ref={el => { refs.current[slot.index] = el }}
                type="button"
                role="tab"
                id={`${base}-tab-${t.id}`}
                aria-selected={selected}
                aria-controls={`${base}-panel`}
                tabIndex={selected || (noneSelected && slot.index === 0) ? 0 : -1}
                className={`tabs__tab${selected ? ' is-active' : ''}`}
                onClick={() => onChange(t.id)}
              >
                {t.label}
                {t.count !== undefined && <span className="tabs__count">{t.count}</span>}
              </button>
            )
          }
          const current = slot.items.find(x => x.tab.id === value)
          const expanded = open?.name === slot.name
          return (
            <button
              key={`group-${slot.name}`}
              ref={el => { groupRefs.current[slot.name] = el }}
              type="button"
              role="tab"
              id={current ? `${base}-tab-${current.tab.id}` : undefined}
              aria-selected={!!current}
              aria-controls={current ? `${base}-panel` : undefined}
              aria-haspopup="menu"
              aria-expanded={expanded}
              tabIndex={current ? 0 : -1}
              className={`tabs__tab tabs__tab--menu${current ? ' is-active' : ''}`}
              onClick={() => toggleMenu(slot.name)}
              onKeyDown={e => {
                if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  e.stopPropagation()
                  if (!expanded) toggleMenu(slot.name)
                }
              }}
            >
              <span>{slot.name}{current && <>: <span className="tabs__sub">{current.tab.label}</span></>}</span>
              <svg className="tabs__caret" viewBox="0 0 12 12" width="10" height="10" aria-hidden="true">
                <path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          )
        })}
      </div>
      {open && openSlot && openSlot.kind === 'group' && (
        <div
          ref={menuRef}
          className="tabs__menu"
          role="menu"
          aria-label={openSlot.name}
          style={{ left: open.left, top: open.top }}
          onKeyDown={onMenuKey}
        >
          {openSlot.items.map(({ tab }) => (
            <button
              key={tab.id}
              type="button"
              role="menuitem"
              className={`tabs__menuitem${tab.id === value ? ' is-active' : ''}`}
              onClick={() => {
                setOpen(null)
                onChange(tab.id)
                groupRefs.current[openSlot.name]?.focus()
              }}
            >
              {tab.label}
              {tab.count !== undefined && <span className="tabs__count">{tab.count}</span>}
            </button>
          ))}
        </div>
      )}
      {children !== undefined && (
        <div className="tabs__panel" role="tabpanel" id={`${base}-panel`} aria-labelledby={`${base}-tab-${value}`} tabIndex={0}>
          {children}
        </div>
      )}
    </div>
  )
}
