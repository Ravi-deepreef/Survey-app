import { http, HttpResponse } from 'msw'
import { API_URL } from '@/test/msw/handlers'
import type { Analysis, SurveyDetail } from './analysis.utils'

// Shapes from docs/api-examples.json (GET /api/surveys/{id}, …/analysis).
export const surveyFixture: SurveyDetail = {
  id: 1,
  code: 'SRV-NAB1',
  title: 'NABARD – Financial Knowledge (Section XIII)',
  versions: [
    { id: 1, version_number: 1, version_name: 'v1.0 – initial', response_count: 248 },
    { id: 2, version_number: 2, version_name: null, response_count: 0 },
  ],
}

export const analysisFixture: Analysis = {
  id: 3,
  survey_id: 1,
  version_id: null,
  key_findings: [
    '64.1% of respondents attended a financial awareness session in the past 3 years.',
    '69.0% correctly identified that high inflation raises the cost of living.',
  ],
  patterns: [
    'Respondents who attended awareness sessions answered both knowledge questions correctly more often.',
  ],
  quality_flags: [
    {
      title: 'Very fast interviews',
      detail: '9 interviews were completed in under 2 minutes.',
      severity: 'warning',
    },
    { title: 'Duplicate mobile numbers', detail: '2 numbers repeat.', severity: 'info' },
  ],
  content_md: '## Key findings\n- 64.1% of respondents attended...',
  created_by: { id: 1, name: 'Admin' },
  generated_at: new Date(Date.now() - 2 * 60_000).toISOString(),
}

export const surveyHandler = http.get(`${API_URL}/surveys/:id`, () =>
  HttpResponse.json(surveyFixture),
)

export const analysisHandler = http.get(`${API_URL}/surveys/:id/analysis`, () =>
  HttpResponse.json(analysisFixture),
)

export const noAnalysisHandler = http.get(`${API_URL}/surveys/:id/analysis`, () =>
  HttpResponse.json({ detail: 'No analysis yet' }, { status: 404 }),
)

export function generateHandler(result: Analysis = analysisFixture) {
  return http.post(`${API_URL}/surveys/:id/analysis`, () =>
    HttpResponse.json(result, { status: 201 }),
  )
}

export const generateErrorHandler = (status: 422 | 502, detail: string) =>
  http.post(`${API_URL}/surveys/:id/analysis`, () =>
    HttpResponse.json({ detail }, { status }),
  )
