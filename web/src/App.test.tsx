import { screen } from '@testing-library/react'
import { renderApp } from '@/test/render'

describe('App', () => {
  it('opens on the admin login when signed out', async () => {
    renderApp('/')
    expect(
      await screen.findByRole('heading', { name: /sign in to the admin console/i }),
    ).toBeInTheDocument()
  })
})
