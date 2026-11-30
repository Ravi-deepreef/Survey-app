import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { ADMIN_TOKEN, GOOGLE_ID_TOKEN } from '@/test/msw/fixtures'
import { API_URL } from '@/test/msw/handlers'
import { server } from '@/test/msw/server'
import { renderApp } from '@/test/render'

const mocks = vi.hoisted(() => ({
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
  getGoogleIdToken: vi.fn<(clientId: string) => Promise<string>>(),
}))

vi.mock('sonner', async (importOriginal) => ({
  ...(await importOriginal<typeof import('sonner')>()),
  toast: mocks.toast,
}))
vi.mock('./google', () => ({ getGoogleIdToken: mocks.getGoogleIdToken }))

afterEach(() => {
  vi.unstubAllEnvs()
  vi.clearAllMocks()
})

describe('Request access (X3)', () => {
  async function openDialog() {
    renderApp('/login')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: /request access/i }))
    return { user, dialog: await screen.findByRole('dialog') }
  }

  it('validates name and email before calling the API', async () => {
    let called = false
    server.use(
      http.post(`${API_URL}/access-requests`, () => {
        called = true
        return HttpResponse.json({}, { status: 201 })
      }),
    )
    const { user, dialog } = await openDialog()
    await user.type(within(dialog).getByLabelText(/work email/i), 'not-an-email')
    await user.click(within(dialog).getByRole('button', { name: /send request/i }))
    expect(await within(dialog).findByText(/enter your name/i)).toBeInTheDocument()
    expect(within(dialog).getByText(/enter a valid email/i)).toBeInTheDocument()
    expect(called).toBe(false)
  })

  it('sends the request and shows a success message', async () => {
    let body: unknown
    server.use(
      http.post(`${API_URL}/access-requests`, async ({ request }) => {
        body = await request.json()
        return HttpResponse.json({ id: 5, status: 'pending' }, { status: 201 })
      }),
    )
    const { user, dialog } = await openDialog()
    await user.type(within(dialog).getByLabelText(/full name/i), 'Sunita Das')
    await user.type(within(dialog).getByLabelText(/work email/i), 'sunita.das@example.org')
    await user.type(within(dialog).getByLabelText(/note/i), 'Puri block coordinator')
    await user.click(within(dialog).getByRole('button', { name: /send request/i }))

    expect(await within(dialog).findByText(/request sent/i)).toBeInTheDocument()
    expect(body).toEqual({
      name: 'Sunita Das',
      email: 'sunita.das@example.org',
      note: 'Puri block coordinator',
    })
    expect(mocks.toast.success).toHaveBeenCalled()
  })
})

describe('Continue with SSO (X8)', () => {
  it('shows "SSO coming soon" when no Google client id is configured', async () => {
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', '')
    renderApp('/login')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: /continue with sso/i }))
    expect(mocks.toast).toHaveBeenCalledWith('SSO coming soon')
    expect(mocks.getGoogleIdToken).not.toHaveBeenCalled()
  })

  it('posts the Google ID token and signs the admin in', async () => {
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'test-client.apps.googleusercontent.com')
    mocks.getGoogleIdToken.mockResolvedValue(GOOGLE_ID_TOKEN)
    renderApp('/login')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: /continue with sso/i }))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Surveys' }),
    ).toBeInTheDocument()
    expect(mocks.getGoogleIdToken).toHaveBeenCalledWith('test-client.apps.googleusercontent.com')
    expect(localStorage.getItem('survey.token')).toBe(ADMIN_TOKEN)
  })

  it('shows the API error when the backend rejects the Google account', async () => {
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'test-client.apps.googleusercontent.com')
    mocks.getGoogleIdToken.mockResolvedValue('someone-else')
    renderApp('/login')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: /continue with sso/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/invalid google id token/i)
    expect(localStorage.getItem('survey.token')).toBeNull()
  })
})
