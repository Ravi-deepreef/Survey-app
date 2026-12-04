import { api } from '@/api/client'
import type {
  AccessRequest,
  AccessRequestStatus,
  Assignments,
  PasswordReset,
  Surveyor,
  SurveyorCreate,
} from './types'

export const surveyorsApi = {
  list: () => api<Surveyor[]>('/users'),
  create: (body: SurveyorCreate) => api<Surveyor>('/users', { method: 'POST', body }),
  setAssignments: (id: number, survey_ids: number[]) =>
    api<Assignments>(`/users/${id}/assignments`, { method: 'PUT', body: { survey_ids } }),
  resetPassword: (id: number) =>
    api<PasswordReset>(`/users/${id}/reset-password`, { method: 'POST' }),
  listRequests: () => api<AccessRequest[]>('/access-requests'),
  decideRequest: (id: number, status: Exclude<AccessRequestStatus, 'pending'>) =>
    api<AccessRequest>(`/access-requests/${id}`, { method: 'PATCH', body: { status } }),
}
