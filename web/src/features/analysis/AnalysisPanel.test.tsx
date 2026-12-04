import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { server } from '@/test/msw/server'
import { renderApp } from '@/test/render'
import { ADMIN_TOKEN } from '@/test/msw/fixtures'
import {
  analysisFixture,
  analysisHandler,
  generateErrorHandler,
  generateHandler,
  noAnalysisHandler,
  surveyHandler,
} from './analysis.mocks'

function open() {
  localStorage.setItem('survey.token', ADMIN_TOKEN)
  renderApp('/results/1/analysis')
}

describe('AnalysisPanel (W06)', () => {
  it('renders findings, patterns and quality flags', async () => {
    server.use(surveyHandler, analysisHandler)
    open()
    expect(await screen.findByText(/financial awareness session/)).toBeInTheDocument()
    expect(screen.getByText('64.1%').tagName).toBe('STRONG')
    expect(screen.getByText(/answered both knowledge questions/)).toBeInTheDocument()
    expect(screen.getByText('Very fast interviews')).toBeInTheDocument()
    expect(screen.getByTestId('flag-count')).toHaveTextContent('2')
    expect(screen.getByText(/Generated 2 min ago/)).toBeInTheDocument()
    expect(
      await screen.findByText(/248 responses · v1.0 – initial/),
    ).toBeInTheDocument()
    expect(screen.getByText(/AI-generated from 248 responses/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /back to results/i })).toHaveAttribute(
      'href',
      '/results/1',
    )
  })

  it('shows an empty state and generates on click', async () => {
    server.use(surveyHandler, noAnalysisHandler, generateHandler())
    open()
    const user = userEvent.setup()
    expect(await screen.findByText('No analysis yet')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /generate analysis/i }))
    expect(await screen.findByText(/financial awareness session/)).toBeInTheDocument()
    expect(screen.queryByText('No analysis yet')).not.toBeInTheDocument()
  })

  it('shows the API detail when generation fails with 502', async () => {
    server.use(
      surveyHandler,
      noAnalysisHandler,
      generateErrorHandler(502, 'AI service unavailable, try again'),
    )
    open()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: /generate analysis/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'AI service unavailable, try again',
    )
  })

  it('regenerate replaces the content', async () => {
    server.use(
      surveyHandler,
      analysisHandler,
      generateHandler({ ...analysisFixture, key_findings: ['Brand new 12% finding'] }),
    )
    open()
    const user = userEvent.setup()
    await screen.findByText(/financial awareness session/)
    await user.click(screen.getByRole('button', { name: /regenerate/i }))
    const list = await screen.findByRole('list', { name: /key findings/i })
    expect(await within(list).findByText(/Brand new/)).toBeInTheDocument()
    expect(screen.queryByText(/financial awareness session/)).not.toBeInTheDocument()
  })
})
