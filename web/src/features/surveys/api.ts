import { api } from '@/api/client'
import type { Question, Survey, SurveyListItem, SurveyStatus, Version, VersionDiff } from './types'

export const surveysApi = {
  list: () => api<SurveyListItem[]>('/surveys'),
  create: (body: { title: string; description?: string | null; intro_script?: string | null }) =>
    api<Survey>('/surveys', { method: 'POST', body }),
  get: (id: number) => api<Survey>(`/surveys/${id}`),
  update: (
    id: number,
    body: Partial<Pick<Survey, 'title' | 'description' | 'intro_script' | 'code'>> & {
      status?: SurveyStatus
    },
  ) => api<Survey>(`/surveys/${id}`, { method: 'PATCH', body }),
  newVersion: (surveyId: number) =>
    api<Version>(`/surveys/${surveyId}/versions`, { method: 'POST' }),
  getVersion: (id: number) => api<Version>(`/versions/${id}`),
  saveQuestions: (versionId: number, questions: Question[]) =>
    api<Version>(`/versions/${versionId}/questions`, { method: 'PUT', body: { questions } }),
  publish: (versionId: number, version_name: string) =>
    api<Version>(`/versions/${versionId}/publish`, { method: 'POST', body: { version_name } }),
  diff: (versionId: number) => api<VersionDiff>(`/versions/${versionId}/diff`),
}
