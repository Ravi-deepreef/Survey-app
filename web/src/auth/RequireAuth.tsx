import { Navigate, Outlet, useLocation } from 'react-router'
import { useAuth } from './context'

/** Wraps protected routes: waits for /auth/me, then sends signed-out users to /login. */
export function RequireAuth() {
  const { status } = useAuth()
  const location = useLocation()
  if (status === 'loading') {
    return <div className="grid min-h-svh place-items-center text-muted-foreground">Loading…</div>
  }
  if (status === 'signed-out') {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }
  return <Outlet />
}
