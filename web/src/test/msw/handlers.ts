import { http, HttpResponse } from 'msw'
import {
  ADMIN_TOKEN,
  SURVEYOR_TOKEN,
  adminUser,
  surveyorUser,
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
    return HttpResponse.json({ detail: 'Not authenticated' }, { status: 401 })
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
