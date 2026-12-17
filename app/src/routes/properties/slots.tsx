/*
 * Slots: the classic edit page draws each merge report where its field sits in the form, so the
 * ported panels (notes, documents, RFPs, change orders, invoices, Complete / Cancel…) render into
 * the form row of their report. ClassicForm leaves a <SlotTarget name> in that row; a panel
 * wraps its section in <InSlot name>, which portals it there, or renders its fallback (the
 * stand-alone card) when the form has no such row (the report is hidden on this org, or the form
 * has no manifest).
 */
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

type SetSlot = (name: string, el: HTMLElement | null) => void

/** Stable: registration never changes identity, so a SlotTarget's ref is not re-run. */
const RegisterCtx = createContext<{ set: SetSlot; setReady: (v: boolean) => void } | null>(null)
/** The registered slot elements and whether the form has drawn. */
const SlotsCtx = createContext<{ els: Record<string, HTMLElement>; ready: boolean } | null>(null)

/** The slot above the form's Save bar, where a panel without a row of its own draws. */
export const FORM_END = 'formEnd'

export function SlotHost({ children }: { children: ReactNode }) {
  const [els, setEls] = useState<Record<string, HTMLElement>>({})
  const [ready, setReady] = useState(false)
  const set = useCallback<SetSlot>((name, el) => {
    setEls(prev => {
      if (el ? prev[name] === el : !prev[name]) return prev
      const next = { ...prev }
      if (el) next[name] = el
      else delete next[name]
      return next
    })
  }, [])
  const reg = useMemo(() => ({ set, setReady }), [set])
  const slots = useMemo(() => ({ els, ready }), [els, ready])
  return (
    <RegisterCtx.Provider value={reg}>
      <SlotsCtx.Provider value={slots}>{children}</SlotsCtx.Provider>
    </RegisterCtx.Provider>
  )
}

/** Whether a slot's content shows anything: text, or a control or image that is not hidden. */
function hasContent(el: HTMLElement): boolean {
  if ((el.innerText || '').trim()) return true
  return Array.from(el.querySelectorAll<HTMLElement>('button, input:not([type=hidden]), select, textarea, img, svg')).some(x => x.offsetParent !== null)
}

/**
 * The place in the form where slot `name` renders. Classic prints nothing in a report's row when
 * the report has nothing to show (change orders before approval, Complete / Cancel with no
 * buttons): the row is hidden while its panel draws nothing.
 */
export function SlotTarget({ name }: { name: string }) {
  const reg = useContext(RegisterCtx)
  const set = reg?.set
  const watch = useEmptyRowRef()
  const ref = useCallback((el: HTMLDivElement | null) => {
    set?.(name, el)
    watch(el)
  }, [set, name, watch])
  return <div className="rform__slotbody" data-slot={name} ref={ref} />
}

/** A report row's content: the row hides while this draws nothing. */
export function AutoHide({ children }: { children: ReactNode }) {
  const watch = useEmptyRowRef()
  return <div className="rform__mergebody" ref={watch}>{children}</div>
}

/** A ref callback that marks the element's table row data-empty while it shows nothing. */
function useEmptyRowRef(): (el: HTMLElement | null) => void {
  const obs = useRef<MutationObserver | null>(null)
  return useCallback((el: HTMLElement | null) => {
    obs.current?.disconnect()
    obs.current = null
    if (!el) return
    const row = el.closest('tr')
    // Measured with the row shown (a hidden row's content does not render).
    const check = () => {
      if (!row) return
      row.removeAttribute('data-empty')
      if (!hasContent(el)) row.setAttribute('data-empty', '')
    }
    check()
    obs.current = new MutationObserver(check)
    obs.current.observe(el, { childList: true, subtree: true, attributes: true, characterData: true })
  }, [])
}

/** Tell the host the form has drawn (or will not): panels outside a slot render only after this. */
export function useSetSlotsReady(): (v: boolean) => void {
  return useContext(RegisterCtx)?.setReady ?? noop
}
function noop() {}

/** Whether the form has drawn, so panels mount once into their final place. */
export function useSlotsReady(): boolean {
  return useContext(SlotsCtx)?.ready ?? true
}

/**
 * Render `children` in the form's slot `name` when there is one; otherwise `fallback` (default:
 * the children in place). Waits for the form to draw, so nothing jumps.
 */
/** Children render in place, not in the page's classic slots (a dialog on a page that has slots). */
export function NoSlots({ children }: { children: ReactNode }) {
  return <SlotsCtx.Provider value={null}>{children}</SlotsCtx.Provider>
}

export function InSlot({ name, children, fallback }: { name: string; children: ReactNode; fallback?: ReactNode }) {
  const slots = useContext(SlotsCtx)
  const alt = fallback === undefined ? children : fallback
  if (!slots) return <>{alt}</>
  if (!slots.ready) return null
  const el = slots.els[name]
  if (el) return createPortal(children, el)
  // No row for it: the end of the form, above Save and Cancel.
  return slots.els[FORM_END] ? createPortal(alt, slots.els[FORM_END]) : <>{alt}</>
}

/** Classic's twisty (btn_twisty_minus / plus), drawn so it carries no text. */
function Twisty({ open }: { open: boolean }) {
  return (
    <svg className="rform__twisty" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      <rect x="2.5" y="2.5" width="11" height="11" rx="1.5" fill="#fff" stroke="#6cace4" />
      <path d="M5 8h6" stroke="#6cace4" strokeWidth="1.6" />
      {!open && <path d="M8 5v6" stroke="#6cace4" strokeWidth="1.6" />}
    </svg>
  )
}

/**
 * A list section inside the form, in classic's markup (sectionHeader sectionRuleB → sectionTitle
 * with the twisty and an uppercase label, sectionBtn with the add buttons), so the ported widgets'
 * own headers and these share one stylesheet (classic-form.css).
 */
export function ClassicSection({ title, actions, children, collapsible = true }: { title: string; actions?: ReactNode; children: ReactNode; collapsible?: boolean }) {
  const [open, setOpen] = useState(true)
  return (
    <div className="rform__list">
      <div className="sectionHeader sectionRuleB">
        <div className="sectionTitle" role={collapsible ? 'button' : undefined} tabIndex={collapsible ? 0 : undefined} aria-expanded={collapsible ? open : undefined}
          onClick={collapsible ? () => setOpen(o => !o) : undefined}
          onKeyDown={collapsible ? e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen(o => !o) } } : undefined}>
          {collapsible && <Twisty open={open} />}
          <label>{title}</label>
        </div>
        {actions && <div className="sectionBtn">{actions}</div>}
      </div>
      <div className="groupedRow" hidden={!open}>{children}</div>
    </div>
  )
}
