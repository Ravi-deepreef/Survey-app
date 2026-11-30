import { clearToken, getToken } from '@/auth/tokenStore'

export const API_URL: string =
  import.meta.env.VITE_API_URL ?? 'http://localhost:8000/api'

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

let onUnauthorized: (() => void) | null = null
/** AuthProvider registers this so a 401 anywhere signs the user out. */
export function setUnauthorizedHandler(fn: (() => void) | null) {
  onUnauthorized = fn
}

type Options = { method?: string; body?: unknown; signal?: AbortSignal }

/** fetch wrapper: JSON in/out, Bearer token, `{detail}` errors → ApiError. */
export async function api<T = unknown>(path: string, opts: Options = {}): Promise<T> {
  const headers: Record<string, string> = {}
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json'

  const res = await fetch(`${API_URL}${path}`, {
    method: opts.method ?? 'GET',
    headers,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    signal: opts.signal,
  })

  if (res.status === 401) {
    clearToken()
    onUnauthorized?.()
  }
  if (!res.ok) throw new ApiError(res.status, await errorMessage(res))
  if (res.status === 204) return undefined as T
  return (await res.json()) as T
}

async function errorMessage(res: Response): Promise<string> {
  try {
    const { detail } = (await res.json()) as { detail?: unknown }
    if (typeof detail === 'string') return detail
    if (Array.isArray(detail)) {
      return detail
        .map((d: { loc?: unknown[]; msg?: string }) => `${d.loc?.at(-1) ?? 'error'}: ${d.msg}`)
        .join(', ')
    }
  } catch {
    // not JSON
  }
  return `Request failed (${res.status})`
}
