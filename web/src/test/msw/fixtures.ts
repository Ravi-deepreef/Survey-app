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

// Admin whose password was reset: must change it before using the console (X2).
export const tempAdminUser = {
  id: 3,
  name: 'Temp Admin',
  username: 'temp.admin@survey.app',
  role: 'admin' as const,
  must_change_password: true,
}
export const TEMP_ADMIN_TOKEN = 'temp-admin-token'
export const TEMP_ADMIN_PASSWORD = 'Tmp-7Kq2-xP9'

// X8: the ID token our mocked Google sign-in hands back.
export const GOOGLE_ID_TOKEN = 'google-id-token'
