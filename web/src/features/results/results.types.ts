// Shapes from docs/api-examples.json (results dashboard endpoints).

export type ResultOption = { id: string; label: string; count: number; pct: number }

export type QuestionResult = {
  question_id: number
  position: number
  text: string
  type: string
  section: string | null
  n_asked: number
  n_total: number
  condition: string | null
  options: ResultOption[]
  correct_option_id: string | null
  pct_correct: number | null
  /** open_text only: most recent first, at most 50. */
  text_answers?: string[]
}

export type Kpis = {
  total_responses: number
  completion_rate: number
  avg_duration_seconds: number | null
  ai_captured_pct: number
  surveyor_confirmations: number
  deltas: Partial<Record<
    | 'total_responses'
    | 'completion_rate'
    | 'avg_duration_seconds'
    | 'ai_captured_pct'
    | 'surveyor_confirmations',
    number | null
  >>
}

export type ResultsPayload = {
  survey_id: number
  version_id: number | null
  kpis: Kpis
  questions: QuestionResult[]
}

export type SurveyListItem = {
  id: number
  code: string
  title: string
  status: string
  latest_version: { id: number; version_number: number; version_name: string | null; status: string } | null
  response_count: number
  created_at: string
}

export type SurveyVersion = {
  id: number
  version_number: number
  version_name: string | null
  status: string
  question_count: number
  response_count: number
}

export type SurveyDetail = {
  id: number
  code: string
  title: string
  description?: string | null
  status: string
  versions: SurveyVersion[]
}

export type ResponseRow = {
  id: number
  public_id: string
  respondent_name: string
  respondent_mobile: string
  surveyor: { id: number; name: string } | null
  version_id: number
  version_name: string | null
  status: string
  ai_pct: number | null
  duration_seconds: number | null
  started_at: string | null
  submitted_at: string | null
}

export type ResponsesPage = {
  items: ResponseRow[]
  total: number
  page: number
  page_size: number
}

export type AnswerValue = {
  option_id?: string
  option_ids?: string[]
  text?: string
  number?: number
  [k: string]: unknown
} | null

export type Answer = {
  question_id: number
  value: AnswerValue
  source: string
  transcript: string | null
  confidence: number | null
  attempts: number
  updated_at: string
}

export type ResponseDetail = {
  id: number
  public_id: string
  survey_id: number
  version_id: number
  version_name: string | null
  surveyor: { id: number; name: string } | null
  respondent_name: string
  respondent_mobile: string
  status: string
  started_at: string | null
  submitted_at: string | null
  answers: Answer[]
}
