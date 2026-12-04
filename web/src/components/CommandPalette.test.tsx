import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useLocation } from 'react-router'
import { setToken } from '@/auth/tokenStore'
import { CommandPalette } from '@/components/CommandPalette'
import { ADMIN_TOKEN } from '@/test/msw/fixtures'
import { renderApp, renderWithProviders } from '@/test/render'

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>
}

const palette = () => screen.findByRole('dialog', { name: /command palette/i })

function renderPalette(onOpenChange: (open: boolean) => void = () => {}) {
  return renderWithProviders(
    <>
      <CommandPalette open onOpenChange={onOpenChange} />
      <Where />
    </>,
  )
}

describe('⌘K command palette', () => {
  beforeEach(() => setToken(ADMIN_TOKEN, true))

  it('opens on Ctrl+K', async () => {
    renderApp('/surveys')
    await screen.findByRole('heading', { level: 1, name: 'Surveys' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await userEvent.setup().keyboard('{Control>}k{/Control}')
    expect(await palette()).toBeInTheDocument()
  })

  it('opens from the header search box', async () => {
    renderApp('/surveys')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: /search/i }))
    expect(await palette()).toBeInTheDocument()
  })

  it('navigates to a page and closes', async () => {
    renderApp('/surveys')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: /search/i }))
    await user.click(within(await palette()).getByRole('option', { name: /surveyors/i }))
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Surveyors' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('lists search results and navigates to a survey', async () => {
    const onOpenChange = vi.fn()
    renderPalette(onOpenChange)
    const user = userEvent.setup()
    await user.type(await screen.findByRole('combobox'), 'nab')
    await user.click(await screen.findByRole('option', { name: /NABARD/ }))
    expect(screen.getByTestId('where')).toHaveTextContent('/surveys/1')
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('navigates to surveyors from a surveyor hit with Enter', async () => {
    renderPalette()
    const user = userEvent.setup()
    await user.type(await screen.findByRole('combobox'), 'anita')
    expect(await screen.findByRole('option', { name: /Anita Sharma/ })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: /NABARD/ })).not.toBeInTheDocument()
    await user.keyboard('{Enter}')
    expect(screen.getByTestId('where')).toHaveTextContent('/surveyors')
  })
})
