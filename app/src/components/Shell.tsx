import { useEffect, useRef, useState, type ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import type { AdminLink, NavItem } from '../api'
import { CLASSIC_ORIGIN } from '../lib/classic'
import { isContractor, navFor } from '../nav'
import { useLastCompany } from '../lib/contractorCompany'
import { useSession } from '../session'
import Brand from './Brand'
import Icon from './Icon'
import OmniSearch from './OmniSearch'
import { useShellPings } from '../lib/shellPings'

/*
 * The signed-in frame: left sidebar (an off-canvas drawer at 767px and below) and a top
 * bar with Omni Search and the user menu.
 */
export default function Shell({ children }: { children: ReactNode }) {
  const { session } = useSession()
  const [navOpen, setNavOpen] = useState(false)
  const location = useLocation()
  const company = useLastCompany()
  const items = navFor(session, company)

  // The classic site script's per-page pings (login count) and the bug report widget.
  useShellPings(location.pathname)

  // Close the drawer on navigation.
  useEffect(() => { setNavOpen(false) }, [location.pathname])

  // Escape closes the drawer.
  useEffect(() => {
    if (!navOpen) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setNavOpen(false) }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [navOpen])

  return (
    <div className={`app${navOpen ? ' app--nav-open' : ''}`}>
      <a className="skip-link" href="#main">Skip to content</a>

      <aside className="sidebar" id="app-sidebar" aria-label="Main navigation">
        <div className="sidebar__brand">
          <Brand />
          <button
            type="button"
            className="iconbtn sidebar__close"
            aria-label="Close navigation"
            onClick={() => setNavOpen(false)}
          >
            <Icon name="close" />
          </button>
        </div>
        <nav className="sidebar__nav">
          <NavList items={items} />
          {session?.isSuper && <AdminLinks links={session.adminLinks || []} />}
        </nav>
      </aside>

      {navOpen && <div className="sidebar__scrim" aria-hidden="true" onClick={() => setNavOpen(false)} />}

      <div className="app__main">
        <header className="topbar">
          <button
            type="button"
            className="iconbtn topbar__menu"
            aria-label="Open navigation"
            aria-controls="app-sidebar"
            aria-expanded={navOpen}
            onClick={() => setNavOpen(true)}
          >
            <Icon name="menu" />
          </button>

          <OmniSearch contractor={isContractor(session)} />

          <UserMenu />
        </header>

        <main className="content" id="main" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  )
}

function NavList({ items, depth = 0 }: { items: NavItem[]; depth?: number }) {
  return (
    <ul className={`navlist${depth ? ' navlist--sub' : ''}`}>
      {items.map(item => (
        <li key={item.id}>
          <NavLink
            to={item.path}
            end={item.path === '/'}
            className={({ isActive }) => `navlist__link${isActive ? ' is-active' : ''}`}
          >
            {depth === 0 && <Icon name={item.icon} />}
            <span>{item.label}</span>
          </NavLink>
          {item.children && item.children.length > 0 && <NavList items={item.children} depth={depth + 1} />}
        </li>
      ))}
    </ul>
  )
}

/** A classic path only: one leading slash, no scheme or protocol-relative host. */
function classicHref(path: string): string {
  return /^\/(?![\/\\])[^\s\\]*$/.test(path || '') ? CLASSIC_ORIGIN + path : ''
}

/** Supers: the classic super menu's platform admin pages (Relate, Temporary Login, Cache Stats...). */
function AdminLinks({ links }: { links: AdminLink[] }) {
  const shown = links.filter(l => classicHref(l.path))
  if (shown.length === 0) return null
  return (
    <div className="navadmin">
      <p className="navadmin__title">Platform admin</p>
      <ul className="navlist navlist--sub">
        {shown.map(l => {
          // A popup (Temporary Login) opens on this site's own host, as classic opens it on its own:
          // the sign-in it makes is this site's session, and the platform's close step reloads this
          // page through window.opener (same origin, so the opener is kept).
          const href = l.popup ? location.origin + l.path : classicHref(l.path)
          return (
            <li key={l.id}>
              <a
                className="navlist__link"
                href={href}
                target="_blank"
                rel={l.popup ? undefined : 'noopener noreferrer'}
                onClick={l.popup ? (e => {
                  e.preventDefault()
                  // The platform's close step (refreshandclose.jsp: genericClose) calls
                  // opener.genericRefresh() before window.close(); without it the popup throws and
                  // stays on "Please Wait". Reload this page so it picks up the new sign-in.
                  ;(window as any).genericRefresh = () => location.reload()
                  window.open(href, 'fiqTempLogin', 'width=560,height=440')
                }) : undefined}
              >
                <span>{l.label}</span>
                <Icon name="external" />
              </a>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  return ((parts[0][0] || '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
}

function UserMenu() {
  const { session, signOut } = useSession()
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const name = session?.name || 'Signed in'

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div className="usermenu" ref={root}>
      <button
        type="button"
        className="usermenu__button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls="user-menu"
        onClick={() => setOpen(o => !o)}
      >
        <span className="avatar" aria-hidden="true">{initials(session?.name || '')}</span>
        <span className="usermenu__name">{name}</span>
        <Icon name="chevronDown" size={14} />
      </button>
      {open && (
        <div className="usermenu__panel" id="user-menu" role="menu">
          <div className="usermenu__who">
            <span className="usermenu__who-name">{name}</span>
            {session?.isSuper && <span className="pill pill--info">Super</span>}
          </div>
          <button type="button" role="menuitem" className="usermenu__item" onClick={signOut}>
            <Icon name="logout" size={16} />
            Sign out
          </button>
        </div>
      )}
    </div>
  )
}
