import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { Route, Routes } from 'react-router'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import ResultsPage from './ResultsPage'
import { resultsHandlers } from './results.mocks'

function renderAt(route: string) {
  return renderWithProviders(
    <Routes>
      <Route path="/results" element={<ResultsPage />} />
      <Route path="/results/:surveyId" element={<ResultsPage />} />
    </Routes>,
    { route },
  )
}

beforeEach(() => server.use(...resultsHandlers))

describe('ResultsPage (W05)', () => {
  it('lists surveys when no survey is selected', async () => {
    renderAt('/results')
    const link = await screen.findByRole('link', { name: /NABARD – Financial Knowledge/ })
    expect(link).toHaveAttribute('href', '/results/1')
  })

  it('shows header, KPIs and question cards', async () => {
    renderAt('/results/1')
    expect(
      await screen.findByRole('heading', { level: 1, name: /NABARD – Financial Knowledge/ }),
    ).toBeInTheDocument()
    expect(screen.getByText('SRV-NAB1')).toBeInTheDocument()

    const kpis = await screen.findByTestId('kpi-row')
    expect(within(kpis).getByText('248')).toBeInTheDocument()
    expect(within(kpis).getByText('94.7%')).toBeInTheDocument()
    expect(within(kpis).getByText('6m 52s')).toBeInTheDocument()
    expect(within(kpis).getByText('81.6%')).toBeInTheDocument()
    expect(within(kpis).getByText('37')).toBeInTheDocument()
    expect(within(kpis).getByText('+32')).toBeInTheDocument()

    expect(
      screen.getByText(/Have you been exposed to any financial awareness sessions/),
    ).toBeInTheDocument()
    expect(screen.getByText('Asked to 159 of 248 (Q1 = Yes)')).toBeInTheDocument()
    expect(screen.getAllByText(/Multiple answers allowed/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Correct: True/).length).toBe(2)

    const open = screen.getByRole('article', { name: 'Q9' })
    expect(within(open).getByText('2 answers')).toBeInTheDocument()
    expect(within(open).getByText('Training on mobile banking')).toBeInTheDocument()

    expect(screen.getByRole('link', { name: /AI Analysis/ })).toHaveAttribute(
      'href',
      '/results/1/analysis',
    )
  })

  it('filters question cards by section', async () => {
    renderAt('/results/1')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: /Credit in kind/ }))
    expect(screen.queryByText(/Have you been exposed/)).not.toBeInTheDocument()
    expect(screen.getByText(/Was any loan taken in kind/)).toBeInTheDocument()
  })

  it('opens the response drawer with answers and source badges', async () => {
    renderAt('/results/1')
    const user = userEvent.setup()
    const row = await screen.findByRole('row', { name: /Ramesh Kumar/ })
    expect(within(row).getByText('98•••••210')).toBeInTheDocument()
    expect(within(row).getByText('Complete')).toBeInTheDocument()
    await user.click(row)

    const drawer = await screen.findByRole('dialog')
    expect(await within(drawer).findByText(/yes, some NGO people came once/)).toBeInTheDocument()
    expect(within(drawer).getByText('NGOs, Banks / co-ops / MFIs')).toBeInTheDocument()
    expect(within(drawer).getByText('AI-confirmed')).toBeInTheDocument()
    expect(within(drawer).getByText('Manual')).toBeInTheDocument()
  })

  it('shows an error state when results fail', async () => {
    server.use(
      http.get('http://localhost:8000/api/surveys/:id/results', () =>
        HttpResponse.json({ detail: 'Survey not found' }, { status: 404 }),
      ),
    )
    renderAt('/results/1')
    expect(await screen.findByRole('alert')).toHaveTextContent('Survey not found')
  })
})
