import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '@/test/render'
import { ADMIN_TOKEN } from '@/test/msw/fixtures'

async function signIn(email: string, password: string, remember = true) {
  const user = userEvent.setup()
  await user.type(await screen.findByLabelText(/email/i), email)
  await user.type(screen.getByLabelText(/^password$/i), password)
  const rememberBox = screen.getByRole('checkbox', { name: /remember me/i })
  if (rememberBox.getAttribute('aria-checked') !== String(remember)) {
    await user.click(rememberBox)
  }
  await user.click(screen.getByRole('button', { name: /sign in/i }))
  return user
}

describe('LoginPage (W01)', () => {
  it('shows the API error for wrong credentials', async () => {
    renderApp('/login')
    await signIn('admin@survey.app', 'wrong-password')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Invalid username or password',
    )
  })

  it('validates the form before calling the API', async () => {
    renderApp('/login')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: /sign in/i }))
    expect(await screen.findByText(/enter your email/i)).toBeInTheDocument()
    expect(screen.getByText(/enter your password/i)).toBeInTheDocument()
  })

  it('signs in, remembers the token and opens Surveys', async () => {
    renderApp('/login')
    await signIn('admin@survey.app', 'admin123', true)
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Surveys' }),
    ).toBeInTheDocument()
    expect(localStorage.getItem('survey.token')).toBe(ADMIN_TOKEN)
    expect(sessionStorage.getItem('survey.token')).toBeNull()
  })

  it('keeps the token for this tab only when Remember me is off', async () => {
    renderApp('/login')
    await signIn('admin@survey.app', 'admin123', false)
    await screen.findByRole('heading', { level: 1, name: 'Surveys' })
    expect(sessionStorage.getItem('survey.token')).toBe(ADMIN_TOKEN)
    expect(localStorage.getItem('survey.token')).toBeNull()
  })

  it('rejects surveyor accounts on the admin console', async () => {
    renderApp('/login')
    await signIn('anita.sharma', 'survey123')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /admin console is for admins/i,
    )
    expect(localStorage.getItem('survey.token')).toBeNull()
  })

  it('hides the out-of-scope mockup claims', async () => {
    renderApp('/login')
    await screen.findByRole('heading', { name: /sign in to the admin console/i })
    expect(screen.queryByText(/works offline/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/6 languages/i)).not.toBeInTheDocument()
  })

  it('opens the Forgot password dialog', async () => {
    renderApp('/login')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: /forgot password/i }))
    expect(await screen.findByRole('dialog')).toHaveTextContent(/contact your admin/i)
  })
})
