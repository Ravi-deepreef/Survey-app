import { useEffect, useState, type ReactNode } from 'react'
import { ApiError, api, setUnauthorizedHandler } from '@/api/client'
import { AuthContext, type AuthState } from './context'
import { clearToken, getToken, setToken } from './tokenStore'
import type { LoginResponse, User } from './types'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [status, setStatus] = useState<AuthState['status']>(
    getToken() ? 'loading' : 'signed-out',
  )

  useEffect(() => {
    const signOut = () => {
      setUser(null)
      setStatus('signed-out')
    }
    setUnauthorizedHandler(signOut)
    if (getToken()) {
      api<User>('/auth/me')
        .then((me) => {
          setUser(me)
          setStatus('signed-in')
        })
        .catch(() => {
          clearToken()
          signOut()
        })
    }
    return () => setUnauthorizedHandler(null)
  }, [])

  const startSession = (res: LoginResponse, remember: boolean) => {
    if (res.user.role !== 'admin') {
      throw new ApiError(403, 'The admin console is for admins. Surveyors use the mobile app.')
    }
    setToken(res.access_token, remember)
    setUser(res.user)
    setStatus('signed-in')
  }

  const login: AuthState['login'] = async (username, password, remember) => {
    const res = await api<LoginResponse>('/auth/login', {
      method: 'POST',
      body: { username, password, remember },
    })
    startSession(res, remember)
  }

  const loginWithGoogle: AuthState['loginWithGoogle'] = async (idToken) => {
    const res = await api<LoginResponse>('/auth/google', {
      method: 'POST',
      body: { id_token: idToken },
    })
    startSession(res, true)
  }

  const changePassword: AuthState['changePassword'] = async (oldPassword, newPassword) => {
    const me = await api<User>('/auth/change-password', {
      method: 'POST',
      body: { old_password: oldPassword, new_password: newPassword },
    })
    setUser(me)
  }

  const logout = () => {
    clearToken()
    setUser(null)
    setStatus('signed-out')
  }

  return (
    <AuthContext.Provider value={{ status, user, login, loginWithGoogle, changePassword, logout }}>
      {children}
    </AuthContext.Provider>
  )
}
