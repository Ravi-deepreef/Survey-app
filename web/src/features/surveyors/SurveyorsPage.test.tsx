import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { setToken } from '@/auth/tokenStore'
import { ADMIN_TOKEN } from '@/test/msw/fixtures'
import { server } from '@/test/msw/server'
import { resetSurveysDb, surveyHandlers } from '@/test/msw/surveysDb'
import { resetUsersDb, userHandlers, usersDb } from '@/test/msw/usersDb'
import { renderApp } from '@/test/render'

beforeEach(() => {
  resetSurveysDb()
  resetUsersDb()
  server.use(...surveyHandlers(), ...userHandlers())
  setToken(ADMIN_TOKEN, true)
})

// Generous timeout: the first render lazy-loads the route, which is slow on a busy CI box.
const rowOf = async (name: string) =>
  (await screen.findByText(name, {}, { timeout: 4000 })).closest('tr')!

describe('SurveyorsPage (W07)', () => {
  it('lists surveyors with username, region, assigned surveys and responses', async () => {
    renderApp('/surveyors')
    const row = await rowOf('Anita Sharma')
    expect(within(row).getByText('anita.sharma')).toBeInTheDocument()
    expect(within(row).getByText(/Khordha/)).toBeInTheDocument()
    expect(await within(row).findByText('SRV-NAB1')).toBeInTheDocument()
    expect(within(row).getByText('112')).toBeInTheDocument()
    expect(screen.getByText('Rahul Verma')).toBeInTheDocument()
    expect(screen.getByTestId('surveyors-count')).toHaveTextContent('3 surveyors · 248 responses')
  })

  it('validates the add dialog, then POSTs the new surveyor', async () => {
    renderApp('/surveyors')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: /add surveyor/i }))
    const dialog = await screen.findByRole('dialog')
    const submit = () => user.click(within(dialog).getByRole('button', { name: /^add surveyor$/i }))

    await submit()
    expect(within(dialog).getByText(/enter a name/i)).toBeInTheDocument()
    expect(within(dialog).getByText(/enter a username/i)).toBeInTheDocument()
    expect(within(dialog).getByText(/at least 8 characters/i)).toBeInTheDocument()

    await user.type(within(dialog).getByLabelText(/full name/i), 'Deepak Mishra')
    await user.type(within(dialog).getByLabelText(/username/i), 'Deepak Mishra')
    await user.type(within(dialog).getByLabelText(/temporary password/i), 'Welcome@123')
    await submit()
    expect(within(dialog).getByText(/only lowercase english or hindi letters/i)).toBeInTheDocument()
    expect(usersDb.users).toHaveLength(3)

    await user.clear(within(dialog).getByLabelText(/username/i))
    await user.type(within(dialog).getByLabelText(/username/i), 'deepak.mishra')
    await user.type(within(dialog).getByLabelText(/region/i), 'Puri')
    await user.click(await within(dialog).findByRole('checkbox', { name: /NABARD/ }))
    await submit()

    expect(await screen.findByText('Deepak Mishra')).toBeInTheDocument()
    expect(usersDb.users.at(-1)).toMatchObject({
      name: 'Deepak Mishra',
      username: 'deepak.mishra',
      region: 'Puri',
      survey_ids: [1],
      must_change_password: true,
    })
  }, 15_000)

  it('generates a temporary password', async () => {
    renderApp('/surveyors')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: /add surveyor/i }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: /generate/i }))
    expect((within(dialog).getByLabelText(/temporary password/i) as HTMLInputElement).value).toHaveLength(12)
  })

  it('edits assignments with PUT', async () => {
    renderApp('/surveyors')
    const user = userEvent.setup()
    const row = await rowOf('Rahul Verma')
    await user.click(within(row).getByRole('button', { name: /edit assignments/i }))
    const dialog = await screen.findByRole('dialog')
    await user.click(await within(dialog).findByRole('checkbox', { name: /NABARD/ }))
    await user.click(within(dialog).getByRole('checkbox', { name: /SHG Credit/ }))
    await user.click(within(dialog).getByRole('button', { name: /save/i }))
    await waitFor(() => expect(usersDb.users.find((u) => u.id === 3)!.survey_ids).toEqual([3]))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(await within(await rowOf('Rahul Verma')).findByText('SRV-SHG3')).toBeInTheDocument()
  })

  it('resets a password and shows the temporary password', async () => {
    renderApp('/surveyors')
    const user = userEvent.setup()
    const row = await rowOf('Priya Nair')
    await user.click(within(row).getByRole('button', { name: /reset password/i }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: /reset password/i }))
    expect(await within(dialog).findByText('Tmp-7Kq2-xP9')).toBeInTheDocument()
  })

  it('lists access requests and approves one with PATCH', async () => {
    renderApp('/surveyors')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('tab', { name: /requests/i }))
    const row = await rowOf('Sunita Das')
    expect(within(row).getByText('sunita.das@example.org')).toBeInTheDocument()
    expect(within(await rowOf('Mohan Patra')).getByText(/rejected/i)).toBeInTheDocument()
    await user.click(within(row).getByRole('button', { name: /approve/i }))
    await waitFor(() => expect(usersDb.requests.find((r) => r.id === 5)!.status).toBe('approved'))
    expect(await within(await rowOf('Sunita Das')).findByText(/approved/i)).toBeInTheDocument()
  })

  it('rejects an access request with PATCH', async () => {
    renderApp('/surveyors')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('tab', { name: /requests/i }))
    const row = await rowOf('Sunita Das')
    await user.click(within(row).getByRole('button', { name: /reject/i }))
    await waitFor(() => expect(usersDb.requests.find((r) => r.id === 5)!.status).toBe('rejected'))
  })
})
