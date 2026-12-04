import { clearToken, getToken } from '../auth/token';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

let onUnauthorized: (() => void) | null = null;

/** Called after any 401 (the token has already been cleared). */
export function setOnUnauthorized(handler: (() => void) | null) {
  onUnauthorized = handler;
}

type ValidationError = { loc: (string | number)[]; msg: string };

function errorMessage(data: unknown, status: number): string {
  const detail = (data as { detail?: unknown } | null)?.detail;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail)) {
    return (detail as ValidationError[]).map((d) => `${d.loc.at(-1)}: ${d.msg}`).join(', ');
  }
  return `Request failed (${status})`;
}

export async function api<T>(
  path: string,
  { method = 'GET', body }: { method?: string; body?: unknown } = {},
): Promise<T> {
  // FormData (multipart upload, e.g. /ai/interpret) goes as-is; fetch sets the boundary header.
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  const token = await getToken();
  const headers: Record<string, string> = isForm ? {} : { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${process.env.EXPO_PUBLIC_API_URL}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);

  if (!res.ok) {
    if (res.status === 401) {
      await clearToken();
      onUnauthorized?.();
    }
    throw new ApiError(res.status, errorMessage(data, res.status));
  }
  return data as T;
}
