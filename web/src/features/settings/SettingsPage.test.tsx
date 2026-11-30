import { fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { server } from '@/test/msw/server'
import { renderApp } from '@/test/render'
import { ADMIN_TOKEN } from '@/test/msw/fixtures'
import type { WorkspaceSettings } from './settings.utils'
import {
  getSettingsErrorHandler,
  getSettingsHandler,
  pendingSettingsHandler,
  putSettingsErrorHandler,
  putSettingsHandler,
} from './settings.mocks'

function open() {
  localStorage.setItem('survey.token', ADMIN_TOKEN)
  renderApp('/settings')
}

const saveButton = () => screen.getByRole('button', { name: /save changes/i })

describe('SettingsPage (X5)', () => {
  it('shows a loading skeleton while settings load', async () => {
    server.use(pendingSettingsHandler)
    open()
    expect(await screen.findByLabelText('Loading settings')).toBeInTheDocument()
  })

  it('renders workspace and AI cards with the saved values', async () => {
    server.use(getSettingsHandler())
    open()
    expect(await screen.findByLabelText('Workspace name')).toHaveValue('NABARD Field Pilot')
    expect(screen.getByLabelText('Region')).toHaveValue('Odisha')
    expect(screen.getByLabelText('Gemini model')).toHaveValue('gemini-2.5-flash')
    expect(screen.getByLabelText('Confidence threshold')).toHaveValue(0.7)
    expect(screen.getByLabelText('Confidence threshold slider')).toHaveValue('0.7')
    expect(
      screen.getByText(
        'Answers below this confidence are re-asked, then confirmed by the surveyor',
      ),
    ).toBeInTheDocument()
    expect(screen.getByText('Workspace', { selector: '[data-slot="card-title"]' })).toBeInTheDocument()
    expect(screen.getByText('AI', { selector: '[data-slot="card-title"]' })).toBeInTheDocument()
    expect(saveButton()).toBeDisabled()
  })

  it('saves only changed fields and shows success', async () => {
    const calls: Partial<WorkspaceSettings>[] = []
    server.use(getSettingsHandler(), putSettingsHandler(calls))
    open()
    const user = userEvent.setup()
    const name = await screen.findByLabelText('Workspace name')
    await user.clear(name)
    await user.type(name, 'Pilot B')
    const threshold = screen.getByLabelText('Confidence threshold')
    await user.clear(threshold)
    await user.type(threshold, '0.8')
    expect(screen.getByLabelText('Confidence threshold slider')).toHaveValue('0.8')
    await user.click(saveButton())
    expect(await screen.findByRole('status')).toHaveTextContent('Settings saved')
    expect(calls).toEqual([{ workspace_name: 'Pilot B', confidence_threshold: 0.8 }])
    expect(saveButton()).toBeDisabled()
  })

  it('blocks saving on client-side validation errors', async () => {
    const calls: Partial<WorkspaceSettings>[] = []
    server.use(getSettingsHandler(), putSettingsHandler(calls))
    open()
    const user = userEvent.setup()
    const threshold = await screen.findByLabelText('Confidence threshold')
    await user.clear(threshold)
    await user.type(threshold, '1.5')
    await user.clear(screen.getByLabelText('Gemini model'))
    await user.click(saveButton())
    expect(screen.getByText('Enter a number between 0 and 1')).toBeInTheDocument()
    expect(screen.getByText('Gemini model is required')).toBeInTheDocument()
    expect(screen.getByLabelText('Confidence threshold')).toHaveAttribute('aria-invalid', 'true')
    expect(calls).toEqual([])
  })

  it('shows the API 422 detail when saving fails', async () => {
    server.use(
      getSettingsHandler(),
      putSettingsErrorHandler(422, 'confidence_threshold must be between 0 and 1'),
    )
    open()
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText('Region'), ' East')
    await user.click(saveButton())
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'confidence_threshold must be between 0 and 1',
    )
  })

  it('moving the slider updates the number', async () => {
    server.use(getSettingsHandler())
    open()
    const slider = await screen.findByLabelText('Confidence threshold slider')
    fireEvent.change(slider, { target: { value: '0.55' } })
    expect(screen.getByLabelText('Confidence threshold')).toHaveValue(0.55)
    expect(saveButton()).toBeEnabled()
  })

  it('shows an error when settings fail to load', async () => {
    server.use(getSettingsErrorHandler(403, 'Admin role required'))
    open()
    expect(await screen.findByRole('alert')).toHaveTextContent('Admin role required')
  })
})
