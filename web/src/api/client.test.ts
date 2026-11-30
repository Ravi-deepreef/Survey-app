import { http, HttpResponse } from 'msw'
import { ApiError, api, setUnauthorizedHandler } from './client'
import { getToken, setToken } from '@/auth/tokenStore'
import { API_URL } from '@/test/msw/handlers'
import { server } from '@/test/msw/server'

describe('api client', () => {
  afterEach(() => setUnauthorizedHandler(null))

  it('sends JSON and the Bearer token', async () => {
    setToken('abc', true)
    let seenAuth: string | null = null
    let seenBody: unknown = null
    server.use(
      http.post(`${API_URL}/echo`, async ({ request }) => {
        seenAuth = request.headers.get('Authorization')
        seenBody = await request.json()
        return HttpResponse.json({ ok: true })
      }),
    )

    const res = await api<{ ok: boolean }>('/echo', {
      method: 'POST',
      body: { a: 1 },
    })

    expect(res).toEqual({ ok: true })
    expect(seenAuth).toBe('Bearer abc')
    expect(seenBody).toEqual({ a: 1 })
  })

  it('throws ApiError with the detail message', async () => {
    server.use(
      http.get(`${API_URL}/thing`, () =>
        HttpResponse.json({ detail: 'Survey not found' }, { status: 404 }),
      ),
    )
    await expect(api('/thing')).rejects.toMatchObject({
      status: 404,
      message: 'Survey not found',
    })
  })

  it('joins FastAPI 422 validation messages', async () => {
    server.use(
      http.get(`${API_URL}/thing`, () =>
        HttpResponse.json(
          { detail: [{ loc: ['body', 'title'], msg: 'Field required', type: 'missing' }] },
          { status: 422 },
        ),
      ),
    )
    const err = await api('/thing').catch((e: unknown) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect((err as ApiError).message).toBe('title: Field required')
  })

  it('clears the token and calls the handler on 401', async () => {
    setToken('expired', false)
    const onUnauthorized = vi.fn()
    setUnauthorizedHandler(onUnauthorized)
    server.use(
      http.get(`${API_URL}/thing`, () =>
        HttpResponse.json({ detail: 'Not authenticated' }, { status: 401 }),
      ),
    )

    await expect(api('/thing')).rejects.toMatchObject({ status: 401 })
    expect(getToken()).toBeNull()
    expect(onUnauthorized).toHaveBeenCalledOnce()
  })
})
