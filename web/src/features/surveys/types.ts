// Mirrors backend/app/schemas/surveys.py and docs/api-examples.json.
export type SurveyStatus = 'draft' | 'active' | 'closed'
export type QuestionType = 'single_choice' | 'multi_choice'

export type Option = { id: string; label: string }

export type Condition = {
  question_id: number
  operator: 'equals' | 'includes'
  option_id: string
}

export type Question = {
  /** Real id, or a negative temp id for questions not saved yet. */
  id: number
  position: number
  text: string
  type: QuestionType
  required: boolean
  options: Option[]
  condition: Condition | null
  help_text: string | null
  section: string | null
  correct_option_id: string | null
}

export type VersionSummary = {
  id: number
  survey_id: number
  version_number: number
  version_name: string | null
  status: 'draft' | 'published'
  published_at: string | null
  created_at: string
  question_count?: number
  response_count?: number
}

export type Version = VersionSummary & { questions: Question[] }

export type Survey = {
  id: number
  code: string
  title: string
  description: string | null
  intro_script: string | null
  status: SurveyStatus
  created_at: string
  assigned_surveyor_ids: number[]
  versions: VersionSummary[]
}

export type SurveyListItem = {
  id: number
  code: string
  title: string
  status: SurveyStatus
  latest_version: {
    id: number
    version_number: number
    version_name: string | null
    status: 'draft' | 'published'
  } | null
  has_draft: boolean
  response_count: number
  created_at: string
}
