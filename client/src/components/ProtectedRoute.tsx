import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { FullPageSpinner } from './Feedback'

/**
 * Wraps every page except login and sign-up. Signed-out visitors are sent to /login and returned to the page
 * they asked for afterwards. Someone who chose Log out is not: the next sign-in starts at the overview. This is only the polite half: the server checks every request again.
 */
export function ProtectedRoute() {
  const { user, loading, leftOnPurpose } = useAuth()
  const location = useLocation()

  if (loading) return <FullPageSpinner label="Checking your session…" />
  if (!user) return <Navigate to="/login" replace state={leftOnPurpose() ? null : { from: location }} />
  return <Outlet />
}
