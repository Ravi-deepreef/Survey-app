import { http, HttpResponse } from 'msw'
import { API_URL } from '@/test/msw/handlers'
import type { WorkspaceSettings } from './settings.utils'

// Shapes from docs/api-examples.json (GET / PUT /api/settings).
export const settingsFixture: WorkspaceSettings = {
  workspace_name: 'NABARD Field Pilot',
  workspace_region: 'Odisha',
  confidence_threshold: 0.7,
  gemini_model: 'gemini-2.5-flash',
}

export const getSettingsHandler = (body: WorkspaceSettings = settingsFixture) =>
  http.get(`${API_URL}/settings`, () => HttpResponse.json(body))

export const getSettingsErrorHandler = (status: number, detail: string) =>
  http.get(`${API_URL}/settings`, () => HttpResponse.json({ detail }, { status }))

/** PUT that merges the body into the current settings and records each body in `calls`. */
export function putSettingsHandler(calls: Partial<WorkspaceSettings>[] = []) {
  let current = { ...settingsFixture }
  return http.put(`${API_URL}/settings`, async ({ request }) => {
    const body = (await request.json()) as Partial<WorkspaceSettings>
    calls.push(body)
    current = { ...current, ...body }
    return HttpResponse.json(current)
  })
}

export const putSettingsErrorHandler = (status: number, detail: string) =>
  http.put(`${API_URL}/settings`, () => HttpResponse.json({ detail }, { status }))

export const pendingSettingsHandler = http.get(
  `${API_URL}/settings`,
  () => new Promise<never>(() => {}),
)
