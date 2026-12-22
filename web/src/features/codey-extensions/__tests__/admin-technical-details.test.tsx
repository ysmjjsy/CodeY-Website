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
import { QueryClientProvider, QueryClient } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { api } from '@/lib/api'
import { ROLE } from '@/lib/roles'
import { useAuthStore } from '@/stores/auth-store'

import { ADMIN_BASE } from '../api'
import { CodeyExtensions } from '../index'

const extensionsUrl = `${ADMIN_BASE}/extensions`

afterEach(() => {
  useAuthStore.setState(useAuthStore.getInitialState(), true)
  cleanup()
  vi.restoreAllMocks()
})

it('the admin extensions page renders without the Technical details section or a status request', async () => {
  useAuthStore.getState().auth.setUser({
    id: 1,
    username: 'root',
    role: ROLE.SUPER_ADMIN,
    group: 'default',
  })
  const get = vi.spyOn(api, 'get').mockImplementation(async (url) => {
    if (url === extensionsUrl) {
      return {
        data: {
          success: true,
          data: { items: [], total: 0, page: 1, pageSize: 20 },
        },
      }
    }
    throw new Error(`unexpected get ${String(url)}`)
  })
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const root = createRootRoute({ component: Outlet })
  const list = createRoute({
    getParentRoute: () => root,
    path: '/_authenticated/codey-extensions/',
    component: () => <CodeyExtensions />,
  })
  const router = createRouter({
    routeTree: root.addChildren([list]),
    history: createMemoryHistory({
      initialEntries: ['/_authenticated/codey-extensions/'],
    }),
  })
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )

  await waitFor(() =>
    expect(get).toHaveBeenCalledWith(extensionsUrl, expect.anything())
  )
  expect(screen.queryByText('Technical details')).not.toBeInTheDocument()
  expect(get).not.toHaveBeenCalledWith(
    `${ADMIN_BASE}/status`,
    expect.anything()
  )
})
