import { http, HttpResponse } from 'msw'
import type {
  AccessRequest,
  Surveyor,
  SurveyorCreate,
} from '@/features/surveyors/types'
import { API_URL } from './handlers'

// In-memory fake of /users and /access-requests (docs/api-examples.json shapes).
// Call `resetUsersDb()` + `server.use(...userHandlers())` in a test.

type Db = { users: Surveyor[]; requests: AccessRequest[]; nextId: number }
export let usersDb: Db

export function resetUsersDb() {
  usersDb = {
    nextId: 100,
    users: [
      { id: 2, name: 'Anita Sharma', username: 'anita.sharma', role: 'surveyor', must_change_password: false, region: 'Khordha', response_count: 112, last_active_at: '2026-11-30T10:42:18Z', survey_ids: [1], created_at: '2026-11-19T11:10:00Z' },
      { id: 3, name: 'Rahul Verma', username: 'rahul.verma', role: 'surveyor', must_change_password: false, region: 'Cuttack', response_count: 97, last_active_at: '2026-11-30T09:58:41Z', survey_ids: [1], created_at: '2026-11-19T11:12:00Z' },
      { id: 4, name: 'Priya Nair', username: 'priya.nair', role: 'surveyor', must_change_password: true, region: 'Puri', response_count: 39, last_active_at: '2026-11-29T15:20:03Z', survey_ids: [1], created_at: '2026-11-21T08:40:00Z' },
    ],
    requests: [
      { id: 5, name: 'Sunita Das', email: 'sunita.das@example.org', note: 'Field coordinator for the Puri block, need access to the results dashboard.', status: 'pending', created_at: '2026-11-30T08:12:44Z' },
      { id: 4, name: 'Mohan Patra', email: 'mohan.patra@example.org', note: null, status: 'rejected', created_at: '2026-11-28T14:02:10Z' },
    ],
  }
}
resetUsersDb()

const notFound = (what: string) => HttpResponse.json({ detail: `${what} not found` }, { status: 404 })

export const userHandlers = () => [
  http.get(`${API_URL}/users`, () => HttpResponse.json(usersDb.users)),

  http.post(`${API_URL}/users`, async ({ request }) => {
    const body = (await request.json()) as SurveyorCreate
    if (usersDb.users.some((u) => u.username === body.username)) {
      return HttpResponse.json({ detail: 'Username already exists' }, { status: 409 })
    }
    const u: Surveyor = {
      id: usersDb.nextId++, name: body.name, username: body.username, role: 'surveyor',
      must_change_password: body.must_change_password, region: body.region, response_count: 0,
      last_active_at: null, survey_ids: body.survey_ids, created_at: '2026-11-30T10:00:00Z',
    }
    usersDb.users.push(u)
    return HttpResponse.json(u, { status: 201 })
  }),

  http.put(`${API_URL}/users/:id/assignments`, async ({ params, request }) => {
    const u = usersDb.users.find((x) => x.id === Number(params.id))
    if (!u) return notFound('User')
    const { survey_ids } = (await request.json()) as { survey_ids: number[] }
    u.survey_ids = survey_ids
    return HttpResponse.json({ user_id: u.id, survey_ids })
  }),

  http.post(`${API_URL}/users/:id/reset-password`, ({ params }) => {
    const u = usersDb.users.find((x) => x.id === Number(params.id))
    if (!u) return notFound('User')
    u.must_change_password = true
    return HttpResponse.json({ user_id: u.id, temporary_password: 'Tmp-7Kq2-xP9', must_change_password: true })
  }),

  http.get(`${API_URL}/access-requests`, () => HttpResponse.json(usersDb.requests)),

  http.patch(`${API_URL}/access-requests/:id`, async ({ params, request }) => {
    const r = usersDb.requests.find((x) => x.id === Number(params.id))
    if (!r) return notFound('Access request')
    if (r.status !== 'pending') {
      return HttpResponse.json({ detail: 'Access request already processed' }, { status: 409 })
    }
    const { status } = (await request.json()) as { status: AccessRequest['status'] }
    r.status = status
    return HttpResponse.json(r)
  }),
]
