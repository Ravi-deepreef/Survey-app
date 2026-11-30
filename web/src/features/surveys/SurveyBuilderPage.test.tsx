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

const title = (name: RegExp | string) => screen.findByRole('heading', { level: 1, name })

describe('SurveyBuilderPage (W03/W04)', () => {
  it('opens the draft version for editing', async () => {
    renderApp('/surveys/1')
    await title(/NABARD – Financial Knowledge/)
    expect(await screen.findByText(/draft · v2/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/question 1 text/i)).toBeEnabled()
    expect(screen.getByRole('button', { name: /save draft/i })).toBeInTheDocument()
  })

  it('a published version is read-only', async () => {
    renderApp('/surveys/2')
    await title(/PMFBY/)
    expect(await screen.findByText(/published versions can.t be edited/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/question 1 text/i)).toBeDisabled()
    expect(screen.queryByRole('button', { name: /save draft/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /add question/i })).not.toBeInTheDocument()
  })

  it('New version clones the published version into an editable draft', async () => {
    renderApp('/surveys/2')
    const user = userEvent.setup()
    await title(/PMFBY/)
    await user.click(await screen.findByRole('button', { name: /new version/i }))
    expect(await screen.findByText(/draft · v2/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/question 1 text/i)).toBeEnabled()
    expect(db.versions.filter((v) => v.survey_id === 2)).toHaveLength(2)
  })

  it('Save draft sends the edited questions with a new one', async () => {
    renderApp('/surveys/1')
    const user = userEvent.setup()
    await title(/NABARD/)
    const q1 = await screen.findByLabelText(/question 1 text/i)
    await user.clear(q1)
    await user.type(q1, 'Edited question')
    await user.click(screen.getByRole('button', { name: /add question/i }))
    await user.type(screen.getByLabelText(/question 4 text/i), 'Was any loan taken in kind?')
    await user.click(screen.getByRole('button', { name: /save draft/i }))

    expect(await screen.findByText(/draft saved/i)).toBeInTheDocument()
    const draft = db.versions.find((v) => v.id === 2)!
    expect(draft.questions.map((q) => q.text)).toEqual([
      'Edited question',
      expect.stringMatching(/Who organized/),
      expect.stringMatching(/High inflation/),
      'Was any loan taken in kind?',
    ])
    expect(draft.questions[3].id).toBeGreaterThan(0)
  })

  it('blocks saving when a question has no text', async () => {
    renderApp('/surveys/1')
    const user = userEvent.setup()
    await title(/NABARD/)
    await user.clear(await screen.findByLabelText(/question 1 text/i))
    await user.click(screen.getByRole('button', { name: /save draft/i }))
    expect(await screen.findByText(/Q1.*question text/i)).toBeInTheDocument()
    expect(db.versions.find((v) => v.id === 2)!.questions[0].text).toMatch(/financial awareness/)
  })

  it('publishes the draft with a name and becomes read-only', async () => {
    renderApp('/surveys/1')
    const user = userEvent.setup()
    await title(/NABARD/)
    await user.click(await screen.findByRole('button', { name: /^publish$/i }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText(/version name/i), 'v1.1 – demo')
    await user.click(within(dialog).getByRole('button', { name: /^publish/i }))

    expect(await screen.findByText(/published versions can.t be edited/i)).toBeInTheDocument()
    const v2 = db.versions.find((v) => v.id === 2)!
    expect(v2.status).toBe('published')
    expect(v2.version_name).toBe('v1.1 – demo')
  })

  it('shows the version history', async () => {
    renderApp('/surveys/1')
    const user = userEvent.setup()
    await title(/NABARD/)
    await user.click(await screen.findByRole('button', { name: /version history/i }))
    const panel = await screen.findByRole('dialog')
    expect(within(panel).getByText('v1.0 – initial')).toBeInTheDocument()
    expect(within(panel).getByText(/editing now/i)).toBeInTheDocument()
  })
})
