import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { setToken } from '@/auth/tokenStore'
import { ADMIN_TOKEN } from '@/test/msw/fixtures'
import { server } from '@/test/msw/server'
import { db, resetSurveysDb, surveyHandlers } from '@/test/msw/surveysDb'
import { renderApp } from '@/test/render'

beforeEach(() => {
  resetSurveysDb()
  server.use(...surveyHandlers())
  setToken(ADMIN_TOKEN, true)
})

describe('SurveysPage (W02)', () => {
  it('lists surveys with code, status, latest version and responses', async () => {
    renderApp('/surveys')
    const row = (await screen.findByText(/NABARD – Financial Knowledge/)).closest('tr')!
    expect(within(row).getByText('SRV-NAB1')).toBeInTheDocument()
    expect(within(row).getByText('Active')).toBeInTheDocument()
    expect(within(row).getByText('248')).toBeInTheDocument()
    expect(screen.getByTestId('surveys-count')).toHaveTextContent('Showing 3 of 3 surveys')
  })

  it('filters by status tab and search', async () => {
    renderApp('/surveys')
    const user = userEvent.setup()
    await screen.findByText(/NABARD – Financial Knowledge/)

    await user.click(screen.getByRole('tab', { name: /draft/i }))
    expect(screen.getByText('SHG Credit Linkage Baseline')).toBeInTheDocument()
    expect(screen.queryByText(/NABARD – Financial Knowledge/)).not.toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: /all/i }))
    await user.type(screen.getByPlaceholderText(/search by title or code/i), 'pmf2')
    expect(screen.getByText('PMFBY Crop Insurance Awareness')).toBeInTheDocument()
    expect(screen.queryByText('SHG Credit Linkage Baseline')).not.toBeInTheDocument()
  })

  it('creates a survey and opens the builder', async () => {
    renderApp('/surveys')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: /new survey/i }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: /create/i }))
    expect(await within(dialog).findByText(/enter a title/i)).toBeInTheDocument()

    await user.type(within(dialog).getByLabelText(/title/i), 'Digital Payments Adoption')
    await user.click(within(dialog).getByRole('button', { name: /create/i }))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Digital Payments Adoption' }),
    ).toBeInTheDocument()
    expect(db.surveys.at(-1)?.title).toBe('Digital Payments Adoption')
  })
})
