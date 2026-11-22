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
      <PublicCatalogLayout title='Model Square' description='Compare models'>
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
  const header = screen.getByRole('heading', {
    level: 1,
    name: 'Model Square',
  }).parentElement?.parentElement
  expect(main.closest('.codey-public')).toBeNull()
  expect(main).toHaveClass('max-w-[1440px]', 'px-4', 'pt-24', 'sm:pt-28')
  expect(header).toHaveClass(
    'grid',
    'lg:grid-cols-[minmax(0,1fr)_minmax(320px,520px)]'
  )
  expect(screen.getByRole('textbox', { name: 'Search models' })).toBeVisible()
  expect(screen.getByText('Catalog content')).toBeVisible()
})
