import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { setToken } from '@/auth/tokenStore'
import {
  ADMIN_TOKEN,
  TEMP_ADMIN_PASSWORD,
  TEMP_ADMIN_TOKEN,
  tempAdminUser,
} from '@/test/msw/fixtures'
import { API_URL } from '@/test/msw/handlers'
import { server } from '@/test/msw/server'
import { renderApp } from '@/test/render'

const changeHeading = () =>
  screen.findByRole('heading', { level: 1, name: /change password/i })

async function fill(current: string, next: string, confirm: string) {
  const user = userEvent.setup()
  await user.type(await screen.findByLabelText(/current password/i), current)
  await user.type(screen.getByLabelText(/^new password$/i), next)
  await user.type(screen.getByLabelText(/confirm new password/i), confirm)
  await user.click(screen.getByRole('button', { name: /update password/i }))
}

function trackChangePasswordCalls() {
  const calls = { count: 0 }
  server.use(
    http.post(`${API_URL}/auth/change-password`, () => {
      calls.count += 1
      return HttpResponse.json({})
    }),
  )
  return calls
}

describe('ChangePasswordPage (X2)', () => {
  it('sends a user who must change their password there after login', async () => {
    renderApp('/login')
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText(/email/i), tempAdminUser.username)
    await user.type(screen.getByLabelText(/^password$/i), TEMP_ADMIN_PASSWORD)
    await user.click(screen.getByRole('button', { name: /sign in/i }))
    expect(await changeHeading()).toBeInTheDocument()
  })

  it('redirects on reload (/auth/me) while the flag is set', async () => {
    setToken(TEMP_ADMIN_TOKEN, true)
    renderApp('/surveys')
    expect(await changeHeading()).toBeInTheDocument()
    expect(screen.getByText(/choose a new password/i)).toBeInTheDocument()
  })

  it('requires at least 8 characters', async () => {
    const calls = trackChangePasswordCalls()
    setToken(TEMP_ADMIN_TOKEN, true)
    renderApp('/change-password')
    await fill(TEMP_ADMIN_PASSWORD, 'short', 'short')
    expect(await screen.findByText(/at least 8 characters/i)).toBeInTheDocument()
    expect(calls.count).toBe(0)
  })

  it('requires the confirmation to match', async () => {
    const calls = trackChangePasswordCalls()
    setToken(TEMP_ADMIN_TOKEN, true)
    renderApp('/change-password')
    await fill(TEMP_ADMIN_PASSWORD, 'long-enough-1', 'different-2')
    expect(await screen.findByText(/passwords do not match/i)).toBeInTheDocument()
    expect(calls.count).toBe(0)
  })

  it('shows the API error for a wrong current password', async () => {
    setToken(TEMP_ADMIN_TOKEN, true)
    renderApp('/change-password')
    await fill('wrong-old', 'brand-new-pass', 'brand-new-pass')
    expect(await screen.findByRole('alert')).toHaveTextContent(/old password is incorrect/i)
  })

  it('changes the password, clears the flag and opens Surveys', async () => {
    setToken(TEMP_ADMIN_TOKEN, true)
    renderApp('/surveys')
    await changeHeading()
    await fill(TEMP_ADMIN_PASSWORD, 'brand-new-pass', 'brand-new-pass')
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Surveys' }),
    ).toBeInTheDocument()
  })

  it('is reachable voluntarily by a normal admin', async () => {
    setToken(ADMIN_TOKEN, true)
    renderApp('/change-password')
    expect(await changeHeading()).toBeInTheDocument()
    expect(screen.queryByText(/choose a new password/i)).not.toBeInTheDocument()
    await fill('admin123', 'brand-new-pass', 'brand-new-pass')
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Surveys' }),
    ).toBeInTheDocument()
  })
})
