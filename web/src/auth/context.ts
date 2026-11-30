import { createContext, useContext } from 'react'
import type { User } from './types'

export type AuthState = {
  status: 'loading' | 'signed-in' | 'signed-out'
  user: User | null
  login: (username: string, password: string, remember: boolean) => Promise<void>
  logout: () => void
}

export const AuthContext = createContext<AuthState | null>(null)

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
