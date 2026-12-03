/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { STATUS_QUERY_KEY } from '@/lib/status-query'

import { ConsoleBottombar } from '../console-bottombar'

/**
 * The console mobile bottombar is the quick-navigation contract of the shell
 * spec: five consumer seats in prototype order when the market is enabled,
 * market seats dropped entirely when it is not.
 */

afterEach(() => {
  vi.restoreAllMocks()
})

async function renderBottombar(path: string, marketEnabled: boolean) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  client.setQueryData(STATUS_QUERY_KEY, {
    system_name: 'CodeGuys',
    token_package_enabled: marketEnabled,
  })
  const router = createRouter({
    routeTree: createRootRoute({ component: () => <ConsoleBottombar /> }),
    history: createMemoryHistory({ initialEntries: [path] }),
  })
  await router.load()
  return render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
}

describe('the console bottombar', () => {
  it('shows the five consumer seats in prototype order when the market is enabled', async () => {
    await renderBottombar('/dashboard/overview', true)

    const nav = screen.getByRole('navigation', { name: 'Quick navigation' })
    const labels = within(nav)
      .getAllByRole('link')
      .map((link) => link.textContent)
    expect(labels).toEqual([
      'Overview',
      'Market',
      'API Keys',
      'Packages',
      'Wallet',
    ])
  })

  it('drops the market seats entirely when the token package market is disabled', async () => {
    await renderBottombar('/dashboard/overview', false)

    const nav = screen.getByRole('navigation', { name: 'Quick navigation' })
    const labels = within(nav)
      .getAllByRole('link')
      .map((link) => link.textContent)
    expect(labels).toEqual(['Overview', 'API Keys', 'Wallet'])
  })

  it('marks the current seat with aria-current page and no other seat', async () => {
    await renderBottombar('/keys', true)

    const nav = screen.getByRole('navigation', { name: 'Quick navigation' })
    const links = within(nav).getAllByRole('link')
    const currents = links.filter(
      (link) => link.getAttribute('aria-current') === 'page'
    )
    expect(currents).toHaveLength(1)
    expect(currents[0]).toHaveTextContent('API Keys')
  })
})
