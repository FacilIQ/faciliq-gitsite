import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { Link, useLocation } from 'react-router-dom'
import type { AdminLink, Session } from '../api'
import { classicMenu, isActiveItem, settingsChildren, type MenuItem } from '../classicNav'
import { CLASSIC_ORIGIN } from '../lib/classic'
import { maestroGet } from '../lib/useMaestro'
import { contractorNav, isAdmin, isContractor } from '../nav'
import type { CatalogItem } from '../routes/settings/SettingsPages'
import { useLastCompany } from '../lib/contractorCompany'
import { useSession } from '../session'
import Brand from './Brand'
import Icon from './Icon'
import OmniSearch from './OmniSearch'
import { useShellPings } from '../lib/shellPings'

/*
 * The signed-in frame, laid out like the classic manage site: a blue top bar (brand, Omni Search,
 * Tools for supers, the user menu) over a white main menu whose sections drop down the same
 * choices classic does. At 767px and below the main menu collapses behind a menu button.
 */
export default function Shell({ children }: { children: ReactNode }) {
  const { session } = useSession()
  const [navOpen, setNavOpen] = useState(false)
  const location = useLocation()
  const company = useLastCompany()
  const items = useMenu(session, company)

  // The classic site script's per-page pings (login count) and the bug report widget.
  useShellPings(location.pathname)

  // Close the collapsed menu on navigation.
  useEffect(() => { setNavOpen(false) }, [location.pathname, location.search])

  return (
    <div className={`app${navOpen ? ' app--nav-open' : ''}`}>
      <a className="skip-link" href="#main">Skip to content</a>

      <header className="topnav">
        <button
          type="button"
          className="topnav__toggle"
          aria-label={navOpen ? 'Close menu' : 'Open menu'}
          aria-controls="app-mainnav"
          aria-expanded={navOpen}
          onClick={() => setNavOpen(o => !o)}
        >
          <Icon name={navOpen ? 'close' : 'menu'} size={20} />
        </button>
        <Link to="/" className="topnav__brand" aria-label="Home"><Brand compact /></Link>
        <div className="topnav__spacer" />
        <OmniSearch contractor={isContractor(session)} />
        {session?.isSuper && <ToolsMenu links={session.adminLinks || []} />}
        <UserMenu />
      </header>

      <nav className="mainnav" id="app-mainnav" aria-label="Main navigation">
        <MainMenu items={items} pathname={location.pathname} />
      </nav>

      <main className="content" id="main" tabIndex={-1}>
        <div className="cbox">{children}</div>
      </main>
    </div>
  )
}

/** Staff: the classic menu (dashboards and settings filled from the Maestro). Contractors: their own list. */
function useMenu(session: Session | null | undefined, company: string): MenuItem[] {
  const contractor = isContractor(session)
  const admin = isAdmin(session)
  const signedIn = !!session
  const [dashboards, setDashboards] = useState<string[] | null>(null)
  const [settings, setSettings] = useState<MenuItem[]>([])

  useEffect(() => {
    if (!signedIn || contractor) return
    let live = true
    maestroGet<{ dashboards?: unknown }>('otherReports', {})
      .then(d => {
        if (live && Array.isArray(d.dashboards)) setDashboards(d.dashboards.filter((x): x is string => typeof x === 'string'))
      })
      .catch(() => {})
    return () => { live = false }
  }, [signedIn, contractor])

  useEffect(() => {
    if (!signedIn || contractor || !admin) { setSettings([]); return }
    let live = true
    maestroGet<{ items?: CatalogItem[] }>('settings', {})
      .then(d => { if (live) setSettings(settingsChildren(d.items, classicHref)) })
      .catch(() => {})
    return () => { live = false }
  }, [signedIn, contractor, admin])

  if (contractor) return contractorNav(company).map(n => ({ id: n.id, label: n.label, path: n.path }))
  return classicMenu({ admin, dashboards, settings })
}

/** Close a dropdown on an outside click or Escape. */
function useDismiss(open: boolean, close: () => void, root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) close()
    }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, close, root])
}

function MainMenu({ items, pathname }: { items: MenuItem[]; pathname: string }) {
  const [open, setOpen] = useState<string | null>(null)
  const root = useRef<HTMLUListElement>(null)
  const close = useCallback(() => setOpen(null), [])
  useDismiss(open !== null, close, root)
  // A route change closes any open dropdown.
  useEffect(() => { setOpen(null) }, [pathname])

  return (
    <ul className="mainnav__list" ref={root}>
      {items.map(item => {
        const active = isActiveItem(item, pathname)
        if (!item.children?.length) {
          return (
            <li key={item.id} className="mainnav__item">
              <Link
                to={item.path || '/'}
                className={`mainnav__link${active ? ' is-active' : ''}`}
                aria-current={active ? 'page' : undefined}
              >
                {item.label}
              </Link>
            </li>
          )
        }
        const isOpen = open === item.id
        const menuId = `mainnav-${item.id}`
        return (
          <li key={item.id} className={`mainnav__item${isOpen ? ' is-open' : ''}`}>
            <button
              type="button"
              className={`mainnav__link${active ? ' is-active' : ''}`}
              aria-haspopup="true"
              aria-expanded={isOpen}
              aria-controls={menuId}
              onClick={() => setOpen(o => (o === item.id ? null : item.id))}
            >
              {item.label}
            </button>
            {isOpen && <DropMenu id={menuId} items={item.children} onPick={close} />}
          </li>
        )
      })}
    </ul>
  )
}

function DropMenu({ id, items, onPick }: { id: string; items: MenuItem[]; onPick: () => void }) {
  return (
    <ul className="dropmenu" id={id}>
      {items.map(c => (
        <li key={c.id}>
          {c.path
            ? <Link to={c.path} className="dropmenu__item" onClick={onPick}>{c.label}</Link>
            : <a href={c.href} className="dropmenu__item" target="_blank" rel="noopener noreferrer" onClick={onPick}>{c.label}</a>}
        </li>
      ))}
    </ul>
  )
}

/** A classic path only: one leading slash, no scheme or protocol-relative host. */
function classicHref(path: string): string {
  return /^\/(?![\/\\])[^\s\\]*$/.test(path || '') ? CLASSIC_ORIGIN + path : ''
}

/** Supers: classic's Tools menu, the platform admin pages (Relate, Temporary Login, Cache Stats...). */
function ToolsMenu({ links }: { links: AdminLink[] }) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const close = useCallback(() => setOpen(false), [])
  useDismiss(open, close, root)
  const shown = links.filter(l => classicHref(l.path))
  if (shown.length === 0) return null
  return (
    <div className="topnav__menu" ref={root}>
      <button
        type="button"
        className="topnav__link"
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls="tools-menu"
        onClick={() => setOpen(o => !o)}
      >
        Tools <span className="caret" aria-hidden="true" />
      </button>
      {open && (
        <ul className="dropmenu dropmenu--right" id="tools-menu">
          {shown.map(l => {
            // A popup (Temporary Login) opens on this site's own host, as classic opens it on its own:
            // the sign-in it makes is this site's session, and the platform's close step reloads this
            // page through window.opener (same origin, so the opener is kept).
            const href = l.popup ? location.origin + l.path : classicHref(l.path)
            return (
              <li key={l.id}>
                <a
                  className="dropmenu__item"
                  href={href}
                  target="_blank"
                  rel={l.popup ? undefined : 'noopener noreferrer'}
                  onClick={e => {
                    close()
                    if (!l.popup) return
                    e.preventDefault()
                    // The platform's close step (refreshandclose.jsp: genericClose) calls
                    // opener.genericRefresh() before window.close(); without it the popup throws and
                    // stays on "Please Wait". Reload this page so it picks up the new sign-in.
                    ;(window as any).genericRefresh = () => location.reload()
                    window.open(href, 'fiqTempLogin', 'width=560,height=440')
                  }}
                >
                  {l.label}
                </a>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

/** The user menu: classic's My Account (classic page) and Logout. */
function UserMenu() {
  const { session, signOut } = useSession()
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const close = useCallback(() => setOpen(false), [])
  useDismiss(open, close, root)
  const name = session?.name || 'Signed in'
  // Contractors get it too, as on the classic contractor site.
  const account = classicHref('/shared/user/myprofile.jsp')

  return (
    <div className="topnav__menu" ref={root}>
      <button
        type="button"
        className="topnav__link"
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls="user-menu"
        onClick={() => setOpen(o => !o)}
      >
        <span className="topnav__name">{name}</span> <span className="caret" aria-hidden="true" />
      </button>
      {open && (
        <ul className="dropmenu dropmenu--right" id="user-menu">
          {account && (
            <li>
              <a className="dropmenu__item" href={account} target="_blank" rel="noopener noreferrer" onClick={close}>My Account</a>
            </li>
          )}
          <li>
            <button type="button" className="dropmenu__item" onClick={() => { close(); signOut() }}>Logout</button>
          </li>
        </ul>
      )}
    </div>
  )
}
