import { http, HttpResponse } from 'msw'
import {
  ADMIN_TOKEN,
  GOOGLE_ID_TOKEN,
  SURVEYOR_TOKEN,
  TEMP_ADMIN_PASSWORD,
  TEMP_ADMIN_TOKEN,
  adminUser,
  surveyorUser,
  tempAdminUser,
} from './fixtures'

export const API_URL = 'http://localhost:8000/api'

// GET /search sample rows (docs/api-examples.json).
export const searchSurveys = [
  {
    id: 1,
    code: 'SRV-NAB1',
    title: 'NABARD – Financial Knowledge (Section XIII)',
    status: 'active',
  },
]
export const searchSurveyors = [{ id: 2, name: 'Anita Sharma', username: 'anita.sharma' }]

type LoginBody = { username: string; password: string; remember: boolean }

// Default handlers shared by every test. Feature tests override them with
// `server.use(...)`. Response shapes follow docs/api-examples.json.
export const handlers = [
  http.get(`${API_URL}/health`, () => HttpResponse.json({ status: 'ok' })),

  http.post(`${API_URL}/auth/login`, async ({ request }) => {
    const body = (await request.json()) as LoginBody
    if (body.username === adminUser.username && body.password === 'admin123') {
      return HttpResponse.json({
        access_token: ADMIN_TOKEN,
        token_type: 'bearer',
        user: adminUser,
      })
    }
    if (body.username === tempAdminUser.username && body.password === TEMP_ADMIN_PASSWORD) {
      return HttpResponse.json({
        access_token: TEMP_ADMIN_TOKEN,
        token_type: 'bearer',
        user: tempAdminUser,
      })
    }
    if (body.username === surveyorUser.username && body.password === 'survey123') {
      return HttpResponse.json({
        access_token: SURVEYOR_TOKEN,
        token_type: 'bearer',
        user: surveyorUser,
      })
    }
    return HttpResponse.json(
      { detail: 'Invalid username or password' },
      { status: 401 },
    )
  }),

  http.get(`${API_URL}/auth/me`, ({ request }) => {
    const auth = request.headers.get('Authorization')
    if (auth === `Bearer ${ADMIN_TOKEN}`) return HttpResponse.json(adminUser)
    if (auth === `Bearer ${SURVEYOR_TOKEN}`) return HttpResponse.json(surveyorUser)
    if (auth === `Bearer ${TEMP_ADMIN_TOKEN}`) return HttpResponse.json(tempAdminUser)
    return HttpResponse.json({ detail: 'Not authenticated' }, { status: 401 })
  }),

  // X2: change own password. Clears must_change_password, returns the user.
  http.post(`${API_URL}/auth/change-password`, async ({ request }) => {
    const auth = request.headers.get('Authorization')
    const me =
      auth === `Bearer ${ADMIN_TOKEN}`
        ? { user: adminUser, password: 'admin123' }
        : auth === `Bearer ${TEMP_ADMIN_TOKEN}`
          ? { user: tempAdminUser, password: TEMP_ADMIN_PASSWORD }
          : null
    if (!me) return HttpResponse.json({ detail: 'Not authenticated' }, { status: 401 })
    const body = (await request.json()) as { old_password: string; new_password: string }
    if (body.old_password !== me.password) {
      return HttpResponse.json({ detail: 'Old password is incorrect' }, { status: 422 })
    }
    return HttpResponse.json({ ...me.user, must_change_password: false })
  }),

  // X3: public access request from the login page.
  http.post(`${API_URL}/access-requests`, async ({ request }) => {
    const body = (await request.json()) as { name: string; email: string; note?: string | null }
    return HttpResponse.json(
      {
        id: 5,
        name: body.name,
        email: body.email,
        note: body.note ?? null,
        status: 'pending',
        created_at: '2026-11-30T08:12:44Z',
      },
      { status: 201 },
    )
  }),

  // X8: Google SSO for admins. Same response shape as /auth/login.
  http.post(`${API_URL}/auth/google`, async ({ request }) => {
    const body = (await request.json()) as { id_token: string }
    if (body.id_token === GOOGLE_ID_TOKEN) {
      return HttpResponse.json({
        access_token: ADMIN_TOKEN,
        token_type: 'bearer',
        user: adminUser,
      })
    }
    return HttpResponse.json({ detail: 'Invalid Google ID token' }, { status: 401 })
  }),

  // ⌘K search: sample rows filtered by `q` (empty q → empty lists, like the API).
  http.get(`${API_URL}/search`, ({ request }) => {
    const q = (new URL(request.url).searchParams.get('q') ?? '').toLowerCase()
    const hit = (...xs: string[]) =>
      q !== '' && xs.some((x) => x.toLowerCase().includes(q))
    return HttpResponse.json({
      surveys: searchSurveys.filter((s) => hit(s.title, s.code)),
      surveyors: searchSurveyors.filter((u) => hit(u.name, u.username)),
    })
  }),
]
