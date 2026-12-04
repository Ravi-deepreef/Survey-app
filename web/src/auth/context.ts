import { createContext, useContext } from 'react'
import type { User } from './types'

export type AuthState = {
  status: 'loading' | 'signed-in' | 'signed-out'
  user: User | null
  login: (username: string, password: string, remember: boolean) => Promise<void>
  /** X8: exchange a Google ID token for our session (admins only). */
  loginWithGoogle: (idToken: string) => Promise<void>
  /** X2: change own password; refreshes `user` (clears must_change_password). */
  changePassword: (oldPassword: string, newPassword: string) => Promise<void>
  logout: () => void
}

export const AuthContext = createContext<AuthState | null>(null)

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
