import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { api, setOnUnauthorized } from '../api/client';
import { clearToken, getToken, setToken } from './token';

export type User = {
  id: number;
  name: string;
  username: string;
  role: 'admin' | 'surveyor';
  must_change_password: boolean;
};

type AuthState =
  | { status: 'loading'; user: null }
  | { status: 'signed-in'; user: User }
  | { status: 'signed-out'; user: null };

type AuthContextValue = AuthState & {
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  changePassword: (oldPassword: string, newPassword: string) => Promise<void>;
};

const SIGNED_OUT: AuthState = { status: 'signed-out', user: null };
const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading', user: null });

  useEffect(() => {
    setOnUnauthorized(() => setState(SIGNED_OUT));

    (async () => {
      if (!(await getToken())) return setState(SIGNED_OUT);
      try {
        const user = await api<User>('/auth/me');
        setState(user.role === 'surveyor' ? { status: 'signed-in', user } : SIGNED_OUT);
      } catch {
        setState(SIGNED_OUT);
      }
    })();

    return () => setOnUnauthorized(null);
  }, []);

  async function login(username: string, password: string) {
    const res = await api<{ access_token: string; user: User }>('/auth/login', {
      method: 'POST',
      body: { username, password, remember: true },
    });
    if (res.user.role !== 'surveyor') {
      throw new Error('This app is for surveyors. Use the web console.');
    }
    await setToken(res.access_token);
    setState({ status: 'signed-in', user: res.user });
  }

  async function changePassword(oldPassword: string, newPassword: string) {
    const user = await api<User>('/auth/change-password', {
      method: 'POST',
      body: { old_password: oldPassword, new_password: newPassword },
    });
    setState({ status: 'signed-in', user });
  }

  async function logout() {
    await clearToken();
    setState(SIGNED_OUT);
  }

  return (
    <AuthContext.Provider value={{ ...state, login, logout, changePassword }}>{children}</AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
