import { useQuery } from '@tanstack/react-query'
import { api } from '@/api/client'
import type { WorkspaceSettings } from './settings.utils'

export const SETTINGS_KEY = ['settings']

/** GET /api/settings (admin). Reusable by the shell's workspace label. */
export function useWorkspaceSettings() {
  return useQuery({
    queryKey: SETTINGS_KEY,
    queryFn: () => api<WorkspaceSettings>('/settings'),
  })
}

export const saveSettings = (body: Partial<WorkspaceSettings>) =>
  api<WorkspaceSettings>('/settings', { method: 'PUT', body })
