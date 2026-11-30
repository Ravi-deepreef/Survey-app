// Shapes copied from docs/api-examples.json.
export const adminUser = {
  id: 1,
  name: 'Admin',
  username: 'admin@survey.app',
  role: 'admin' as const,
  must_change_password: false,
}

export const surveyorUser = {
  id: 2,
  name: 'Anita Sharma',
  username: 'anita.sharma',
  role: 'surveyor' as const,
  must_change_password: false,
}

export const ADMIN_TOKEN = 'admin-token'
export const SURVEYOR_TOKEN = 'surveyor-token'
