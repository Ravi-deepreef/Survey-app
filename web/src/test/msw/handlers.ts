import { http, HttpResponse } from 'msw'

export const API_URL = 'http://localhost:8000/api'

// Default handlers shared by every test. Feature tests add their own with
// `server.use(...)`. Response shapes follow docs/api-examples.json.
export const handlers = [
  http.get(`${API_URL}/health`, () => HttpResponse.json({ status: 'ok' })),
]
