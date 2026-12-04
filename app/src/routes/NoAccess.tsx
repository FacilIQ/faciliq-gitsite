import Brand from '../components/Brand'
import { useSession } from '../session'

/*
 * Signed in, but the Maestro says this account has no FacilIQ audience (audience 'none').
 * The endpoint refuses their data calls regardless; this screen says so plainly instead of
 * showing an empty app or an error.
 */
export default function NoAccess() {
  const { session, signOut } = useSession()
  const name = session?.name

  return (
    <div className="login">
      <main className="login__card">
        <Brand />
        <h1 className="login__title">{name ? `Hi ${name}` : 'Signed in'}</h1>
        <p className="login__lede">Your account is signed in but does not have access to FacilIQ yet.</p>
        <p className="login__lede">If you think that is a mistake, contact your FacilIQ administrator.</p>
        <button className="btn btn--primary login__go" type="button" onClick={signOut}>Sign out</button>
      </main>
    </div>
  )
}
