import { logoutUrl } from './api'
import Brand from './components/Brand'
import Shell from './components/Shell'
import AppRoutes from './routes'
import LoginGate from './routes/LoginGate'
import NoAccess from './routes/NoAccess'
import RefusalGate from './routes/RefusalGate'
import { useSession } from './session'
import Spinner from './ui/Spinner'

/*
 * Whole-screen states come first, ahead of the frame rather than inside it: a signed-out
 * visitor sees the sign-in card and nothing else. No nav, no data, no shell implying
 * there is something behind it. Checking `loading` first stops a signed-in user from
 * seeing the sign-in form flash before their session arrives.
 *
 * Order: loading → refused → signed out → error → no access → shell.
 */
export default function App() {
  const { session, loading, error, signedOut, refusal, reload, setRefusal } = useSession()

  if (loading) {
    return (
      <div className="boot">
        <Brand />
        <Spinner label="Loading" />
      </div>
    )
  }

  if (refusal) return <RefusalGate refusal={refusal} />

  if (signedOut) return <LoginGate onAuthenticated={reload} onRefused={setRefusal} />

  if (error) {
    return (
      <div className="boot">
        <Brand />
        <h1 className="boot__title">Something went wrong</h1>
        <p className="boot__text">{error}</p>
        <p><a className="btn btn--primary" href={logoutUrl()}>Sign out and start again</a></p>
      </div>
    )
  }

  // Signed in, but the Maestro says this account has no FacilIQ audience. Absent audience
  // (today's Maestro) is NOT 'none': it falls through to the shell.
  if (session?.audience === 'none') return <NoAccess />

  return (
    <Shell>
      <AppRoutes session={session} />
    </Shell>
  )
}
