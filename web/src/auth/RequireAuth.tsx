import { Navigate, Outlet, useLocation } from 'react-router'
import { useAuth } from './context'

const CHANGE_PASSWORD_PATH = '/change-password'

/**
 * Wraps protected routes: waits for /auth/me, then sends signed-out users to /login
 * and users with `must_change_password` to the Change password page (X2).
 */
export function RequireAuth() {
  const { status, user } = useAuth()
  const location = useLocation()
  if (status === 'loading') {
    return <div className="grid min-h-svh place-items-center text-muted-foreground">Loading…</div>
  }
  if (status === 'signed-out') {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }
  if (user?.must_change_password && location.pathname !== CHANGE_PASSWORD_PATH) {
    return <Navigate to={CHANGE_PASSWORD_PATH} replace />
  }
  return <Outlet />
}
