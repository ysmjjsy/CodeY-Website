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
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { useSystemConfigStore } from '@/stores/system-config-store'

import { CodeyProduct } from '../codey'

/**
 * The product page leads with the outcome, then shows the CodeY workspace and
 * the ways to continue. The two ways out are the download and the docs.
 */

describe('the CodeY product page', () => {
  it('shows the outcome-led story, product image, and exit links', async () => {
    const root = createRootRoute({ component: CodeyProduct })
    const router = createRouter({
      routeTree: root.addChildren([
        createRoute({ getParentRoute: () => root, path: '/docs/$section' }),
        createRoute({ getParentRoute: () => root, path: '/pricing' }),
        createRoute({
          getParentRoute: () => root,
          path: '/products/codey/market',
        }),
        createRoute({
          getParentRoute: () => root,
          path: '/products/codey/download',
        }),
      ]),
      history: createMemoryHistory({ initialEntries: ['/'] }),
    })
    useSystemConfigStore.getState().setLoading(false)
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}'))
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    await router.load()
    render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    )

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'From idea to delivery, with AI companions all the way',
      })
    ).toBeTruthy()

    expect(
      screen.getAllByRole('img', {
        name: 'CodeY conversation with the artifact stage open',
      })[0]
    ).toHaveAttribute('src', '/images/codey/codey-main.png')

    expect(
      screen.getAllByRole('link', { name: 'Download' })[0]
    ).toHaveAttribute(
      'href',
      '/products/codey/download'
    )
    expect(
      screen.getAllByRole('link', { name: 'Read the CodeY docs' })[0]
    ).toHaveAttribute('href', '/docs/codey')

    const mark = screen
      .getAllByText('CodeY · personal AI companion workspace')[0]
      .parentElement?.querySelector('img')
    expect(mark?.getAttribute('src')).toBe('/codey-mark.svg')
  })
})
