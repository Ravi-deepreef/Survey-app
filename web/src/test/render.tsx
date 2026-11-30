import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router'
import { TooltipProvider } from '@/components/ui/tooltip'
import { AuthProvider } from '@/auth/AuthProvider'
import { AppRoutes } from '@/app/routes'

/** Render the whole app (auth + routes) at `route`, like the browser would. */
export function renderApp(route = '/') {
  return renderWithProviders(<AppRoutes />, { route })
}

export function renderWithProviders(
  ui: ReactElement,
  { route = '/' }: { route?: string } = {},
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[route]}>
        <TooltipProvider>
          <AuthProvider>{ui}</AuthProvider>
        </TooltipProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}
