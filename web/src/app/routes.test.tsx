import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { setToken } from '@/auth/tokenStore'
import { ADMIN_TOKEN } from '@/test/msw/fixtures'
import { renderApp } from '@/test/render'

const loginHeading = () =>
  screen.findByRole('heading', { name: /sign in to the admin console/i })

describe('routes + protection', () => {
  it('redirects unauthenticated users to /login', async () => {
    renderApp('/surveys')
    expect(await loginHeading()).toBeInTheDocument()
  })

  it('redirects to /login when the stored token is rejected', async () => {
    setToken('stale-token', true)
    renderApp('/surveys')
    expect(await loginHeading()).toBeInTheDocument()
    expect(localStorage.getItem('survey.token')).toBeNull()
  })

  it('shows the app shell for a signed-in admin', async () => {
    setToken(ADMIN_TOKEN, true)
    renderApp('/surveys')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Surveys' }),
    ).toBeInTheDocument()
    const nav = screen.getByRole('navigation', { name: /main/i })
    expect(within(nav).getByRole('link', { name: /surveys/i })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(within(nav).getByRole('link', { name: /surveyors/i })).toBeInTheDocument()
    expect(within(nav).getByRole('link', { name: /results/i })).toBeInTheDocument()
    const sidebar = screen.getByRole('complementary')
    expect(within(sidebar).getByText('NABARD Field Pilot')).toBeInTheDocument()
  })

  it('sends / to /surveys', async () => {
    setToken(ADMIN_TOKEN, true)
    renderApp('/')
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Surveys' }),
    ).toBeInTheDocument()
  })

  it.each([
    ['/surveyors', 'Surveyors'],
    ['/results', 'Results'],
    ['/settings', 'Settings'],
  ])('renders the %s placeholder page', async (route, title) => {
    setToken(ADMIN_TOKEN, true)
    renderApp(route)
    expect(
      await screen.findByRole('heading', { level: 1, name: title }),
    ).toBeInTheDocument()
  })

  it('signs out from the user menu', async () => {
    setToken(ADMIN_TOKEN, true)
    renderApp('/surveys')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: /admin/i }))
    await user.click(await screen.findByRole('menuitem', { name: /sign out/i }))
    expect(await loginHeading()).toBeInTheDocument()
    expect(localStorage.getItem('survey.token')).toBeNull()
  })
})
