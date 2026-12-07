import { useState, type FormEvent } from 'react'
import { globalLoginUrl, login, nativeLoginSubmit, ssoLoginUrl, type SessionRefusal, type SsoProvider } from '../api'
import Brand from '../components/Brand'

/*
 * The sign-in screen. Nothing else in the app renders until this succeeds.
 *
 * Ported from the BlueStep GitSite LoginGate. FacilIQ staff and contractors use their
 * username (or e-mail) + password: a same-origin form POST to the platform's login
 * handler, then an authoritative re-probe of the session. Below it, the other ways in
 * (Microsoft, Google, global account) for global accounts.
 *
 * Layout: a navy product panel on the left (hidden on narrow screens), the form on the right.
 *
 * The password goes to this BlueStep host and nowhere else; it lives only in this
 * component's state. "Remember my username" keeps the username (never the password) in
 * this browser's localStorage, as the platform's own login page does.
 */

const REMEMBER_KEY = 'faciliq.rememberedUsername'

function readRemembered(): string {
  try {
    return localStorage.getItem(REMEMBER_KEY) || ''
  } catch {
    return ''
  }
}

function writeRemembered(username: string | null) {
  try {
    if (username) localStorage.setItem(REMEMBER_KEY, username)
    else localStorage.removeItem(REMEMBER_KEY)
  } catch {
    /* storage blocked: nothing to remember */
  }
}

/** Provider buttons. Inline marks, so the sign-in screen makes no third-party requests. */
const PROVIDERS: { id: SsoProvider; label: string }[] = [
  { id: 'microsoft', label: 'Microsoft' },
  { id: 'google', label: 'Google' },
]

/* Third-party brand marks keep their own brand colors (not FacilIQ palette). */
function ProviderMark({ id }: { id: SsoProvider }) {
  if (id === 'microsoft') {
    return (
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
        <rect x="0" y="0" width="7.5" height="7.5" fill="#F25022" />
        <rect x="8.5" y="0" width="7.5" height="7.5" fill="#7FBA00" />
        <rect x="0" y="8.5" width="7.5" height="7.5" fill="#00A4EF" />
        <rect x="8.5" y="8.5" width="7.5" height="7.5" fill="#FFB900" />
      </svg>
    )
  }
  return (
    <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.2l7.9 6.1C12.5 13.6 17.8 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.7 6c4.5-4.2 6.9-10.3 6.9-17.7z" />
      <path fill="#FBBC05" d="M10.6 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C1 16.6 0 20.2 0 24s1 7.4 2.7 10.8l7.9-6.1z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.5-5 2.3-8.2 2.3-6.2 0-11.5-4.1-13.4-9.8l-7.9 6.1C6.6 42.6 14.6 48 24 48z" />
    </svg>
  )
}

/** Outline icons (Lucide shapes), inline so the sign-in screen loads nothing else. */
const ICON_PATHS: Record<string, string[]> = {
  projects: ['M9 2h6v4H9z', 'M15 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2', 'M12 11h4', 'M12 16h4', 'M8 11h.01', 'M8 16h.01'],
  invoices: ['M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z', 'M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8', 'M12 17.5v-11'],
  insights: ['M3 3v16a2 2 0 0 0 2 2h16', 'm19 9-5 5-4-4-3 3'],
  user: ['M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2', 'M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z'],
  lock: ['M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2Z', 'M7 11V7a5 5 0 0 1 10 0v4'],
  arrow: ['M5 12h14', 'm12 5 7 7-7 7'],
  globe: ['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Z', 'M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20', 'M2 12h20'],
}

function Icon({ name, size = 16 }: { name: keyof typeof ICON_PATHS; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICON_PATHS[name].map(d => <path key={d} d={d} />)}
    </svg>
  )
}

const FEATURES = [
  { icon: 'projects', title: 'Projects', text: 'Plan, bid, and track CapEx and R&M work from request to completion.' },
  { icon: 'invoices', title: 'Invoices', text: 'Approve vendor spend against contracts and budget.' },
  { icon: 'insights', title: 'Insights', text: 'Portfolio-wide dashboards and reporting.' },
]

export default function LoginGate({ onAuthenticated, onRefused }: {
  onAuthenticated: () => void
  /** The password was right but the platform wants something first: show the refusal gate. */
  onRefused: (refusal: SessionRefusal) => void
}) {
  const [username, setUsername] = useState(readRemembered)
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(() => readRemembered() !== '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    setError('')
    const user = username.trim()
    if (!user || !password) {
      setError('Enter your username or email and your password.')
      return
    }

    writeRemembered(remember ? user : null)
    setBusy(true)
    const result = await login(user, password)

    if (result.ok) {
      // Stay busy: the whole screen is about to be replaced.
      onAuthenticated()
      return
    }
    if (result.reason === 'twoFactor') {
      // Global accounts only: the platform's e-mail step needs its own page.
      nativeLoginSubmit(user, password)
      return
    }
    if (result.reason === 'refused') {
      onRefused(result.refusal)
      return
    }
    setError(result.error)
    setBusy(false)
  }

  return (
    <div className="signin">
      <aside className="signin__hero" aria-hidden="true">
        <Brand />
        <div className="signin__pitch">
          <h2 className="signin__headline">Smarter facilities.<br />Fewer surprises.</h2>
          <p className="signin__sub">
            One platform for projects, preventive maintenance, vendors, and invoices, so every
            property runs at its best.
          </p>
          <ul className="signin__features">
            {FEATURES.map(({ icon, title, text }) => (
              <li className="signin__feature" key={title}>
                <Icon name={icon} size={20} />
                <strong>{title}</strong>
                <span>{text}</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="signin__copy">© {new Date().getFullYear()} FacilIQ. Facility management, simplified.</p>
      </aside>

      <main className="signin__panel">
        <p className="signin__top">New to FacilIQ? Contact your administrator.</p>

        <div className="signin__form-wrap">
          <div className="signin__mobile-brand"><Brand /></div>
          <h1 className="signin__title">Welcome back</h1>
          <p className="signin__lede">Sign in to your FacilIQ workspace to continue.</p>

          {error && <p className="login__err" role="alert">{error}</p>}

          <form className="signin__form" onSubmit={submit} noValidate>
            <label className="signin__field">
              <span>Username or email</span>
              <span className="signin__input">
                <Icon name="user" />
                <input
                  type="text"
                  name="username"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  autoFocus={!username}
                  placeholder="you@company.com"
                  value={username}
                  disabled={busy}
                  onChange={e => setUsername(e.target.value)}
                />
              </span>
            </label>

            <label className="signin__field">
              <span>Password</span>
              <span className="signin__input">
                <Icon name="lock" />
                <input
                  type="password"
                  name="password"
                  autoComplete="current-password"
                  autoFocus={!!username}
                  value={password}
                  disabled={busy}
                  onChange={e => setPassword(e.target.value)}
                />
              </span>
            </label>

            <label className="signin__check">
              <input
                type="checkbox"
                checked={remember}
                disabled={busy}
                onChange={e => {
                  const on = e.target.checked
                  setRemember(on)
                  if (!on) writeRemembered(null)
                }}
              />
              <span>Remember my username</span>
            </label>

            <button className="btn btn--primary signin__go" type="submit" disabled={busy}>
              {busy ? 'Signing in…' : <>Continue <Icon name="arrow" /></>}
            </button>
          </form>

          <div className="signin__or"><span>Or</span></div>

          <div className="signin__sso">
            {PROVIDERS.map(p => (
              <a className="signin__alt" key={p.id} href={ssoLoginUrl(p.id)}>
                <ProviderMark id={p.id} />
                <span>Continue with {p.label}</span>
              </a>
            ))}
            <a className="signin__alt" href={globalLoginUrl()}>
              <Icon name="globe" />
              <span>Sign in with a global account</span>
            </a>
          </div>

          <p className="signin__help">Trouble signing in? Contact your FacilIQ administrator.</p>
        </div>
      </main>
    </div>
  )
}
