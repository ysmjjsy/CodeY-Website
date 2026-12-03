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
import { expect, test } from 'vitest'

import { STATUS_QUERY_KEY } from '@/lib/status-query'
import { useSystemConfigStore } from '@/stores/system-config-store'

import { PublicCatalogLayout } from '../public-catalog-layout'

test('keeps the catalog heading, search and content in one responsive main landmark', async () => {
  useSystemConfigStore.getState().setLoading(false)
  const client = new QueryClient()
  client.setQueryData(STATUS_QUERY_KEY, { system_name: 'CodeGuys' })
  const root = createRootRoute()
  const route = createRoute({
    getParentRoute: () => root,
    path: '/',
    component: () => (
      <PublicCatalogLayout
        eyebrow='Catalog'
        title='Model Square'
        description='Compare models'
      >
        <input aria-label='Search models' />
        <div>Catalog content</div>
      </PublicCatalogLayout>
    ),
  })
  const router = createRouter({
    routeTree: root.addChildren([route]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  await router.load()
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )

  const main = await screen.findByRole('main')
  const heading = screen.getByRole('heading', {
    level: 1,
    name: 'Model Square',
  })
  const header = heading.closest('header')
  // The memory-history route is `/`, so PublicLayout treats this as the
  // home page and skips the codey-public scope class, exactly as before.
  expect(main.closest('.codey-public')).toBeNull()
  // Public density: the cg-pub measure, the quiet kicker, the clamped
  // display title — the directory frame never spends brand hue on the
  // eyebrow of a page with no conversion action.
  expect(main).toHaveClass('cg-pub')
  expect(heading).toHaveClass('cg-pub-display')
  expect(screen.getByText('Catalog')).toHaveClass('cg-pub-kicker-quiet')
  expect(header).not.toBeNull()
  expect(header).toHaveClass(
    'grid',
    'lg:grid-cols-[minmax(0,1fr)_minmax(320px,520px)]'
  )
  expect(screen.getByRole('textbox', { name: 'Search models' })).toBeVisible()
  expect(screen.getByText('Catalog content')).toBeVisible()
})
