import { useState, type FormEvent } from 'react'
import { globalLoginUrl, login, nativeLoginSubmit, ssoLoginUrl, type SessionRefusal, type SsoProvider } from '../api'
import Brand from '../components/Brand'

/*
 * The sign-in screen. Nothing else in the app renders until this succeeds.
 *
 * Ported from the BlueStep GitSite LoginGate. FacilIQ staff and contractors use their
 * username (or e-mail) + password: a same-origin form POST to the platform's login
 * handler, then an authoritative re-probe of the session. Below it, a low-key
 * "Staff sign-in" block (Microsoft, Google, global account) for global accounts.
 *
 * The password goes to this BlueStep host and nowhere else; the two `useState` values
 * are gone with the component.
 */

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

export default function LoginGate({ onAuthenticated, onRefused }: {
  onAuthenticated: () => void
  /** The password was right but the platform wants something first: show the refusal gate. */
  onRefused: (refusal: SessionRefusal) => void
}) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    setError('')
    if (!username.trim() || !password) {
      setError('Enter your username or email and your password.')
      return
    }

    setBusy(true)
    const result = await login(username.trim(), password)

    if (result.ok) {
      // Stay busy: the whole screen is about to be replaced.
      onAuthenticated()
      return
    }
    if (result.reason === 'twoFactor') {
      // Global accounts only: the platform's e-mail step needs its own page.
      nativeLoginSubmit(username.trim(), password)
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
    <div className="login">
      <main className="login__card">
        <Brand />

        <h1 className="login__title">Sign in</h1>
        <p className="login__lede">Use your FacilIQ username or email and password.</p>

        {error && <p className="login__err" role="alert">{error}</p>}

        <form className="login__form" onSubmit={submit} noValidate>
          <label className="login__field">
            <span>Username or email</span>
            <input
              type="text"
              name="username"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              autoFocus
              value={username}
              disabled={busy}
              onChange={e => setUsername(e.target.value)}
            />
          </label>

          <label className="login__field">
            <span>Password</span>
            <input
              type="password"
              name="password"
              autoComplete="current-password"
              value={password}
              disabled={busy}
              onChange={e => setPassword(e.target.value)}
            />
          </label>

          <button className="btn btn--primary login__go" type="submit" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        <p className="login__hint">Forgot your password? Contact your FacilIQ administrator.</p>

        <div className="login__or"><span>Staff sign-in</span></div>

        <div className="login__sso">
          {PROVIDERS.map(p => (
            <a className="login__provider" key={p.id} href={ssoLoginUrl(p.id)}>
              <ProviderMark id={p.id} />
              <span>Continue with {p.label}</span>
            </a>
          ))}
        </div>

        <p className="login__hint">
          <a href={globalLoginUrl()}>Sign in with a global account</a>
        </p>
      </main>
    </div>
  )
}
