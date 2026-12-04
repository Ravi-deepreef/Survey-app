// Mirrors backend/app/schemas/users.py, access_requests.py and docs/api-examples.json.
export type Surveyor = {
  id: number
  name: string
  username: string
  role: 'surveyor' | 'admin'
  must_change_password: boolean
  region: string | null
  response_count: number
  last_active_at: string | null
  survey_ids: number[]
  created_at: string
}

export type SurveyorCreate = {
  name: string
  username: string
  password: string
  region: string | null
  survey_ids: number[]
  must_change_password: boolean
}

export type Assignments = { user_id: number; survey_ids: number[] }

export type PasswordReset = {
  user_id: number
  temporary_password: string
  must_change_password: boolean
}

export type AccessRequestStatus = 'pending' | 'approved' | 'rejected'

export type AccessRequest = {
  id: number
  name: string
  email: string
  note: string | null
  status: AccessRequestStatus
  created_at: string
}
