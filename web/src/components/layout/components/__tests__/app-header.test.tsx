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
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { SidebarProvider } from '@/components/ui/sidebar'
import { SearchProvider } from '@/context/search-provider'
import { STATUS_QUERY_KEY } from '@/lib/status-query'

import { AppHeader } from '../app-header'

vi.mock('@/hooks/use-sidebar-view', () => ({
  useSidebarView: () => ({
    key: 'test',
    view: null,
    navGroups: [
      {
        id: 'general',
        title: 'General',
        items: [
          { title: 'Overview', url: '/dashboard/overview' },
          { title: 'My token packages', url: '/my-packages' },
        ],
      },
    ],
  }),
}))

/**
 * The console header keeps the light, dark, and system switch, and no longer
 * offers the theme settings drawer. That drawer set layout, direction, and
 * content width, which the site no longer exposes.
 */

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('the console header', () => {
  it('uses the console breadcrumb instead of public navigation', async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    client.setQueryData(STATUS_QUERY_KEY, { system_name: 'CodeGuys' })
    const router = createRouter({
      routeTree: createRootRoute({
        component: () => (
          <SearchProvider>
            <SidebarProvider>
              <AppHeader consoleMode />
            </SidebarProvider>
          </SearchProvider>
        ),
      }),
      history: createMemoryHistory({
        initialEntries: ['/dashboard/overview'],
      }),
    })
    await router.load()
    render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    )

    expect(await screen.findByText('Console')).toBeVisible()
    expect(screen.getByText('Overview')).toBeVisible()
    expect(screen.queryByRole('link', { name: 'Home' })).not.toBeInTheDocument()
  })

  it('uses the sidebar title for non-overview console routes', async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    client.setQueryData(STATUS_QUERY_KEY, { system_name: 'CodeGuys' })
    const router = createRouter({
      routeTree: createRootRoute({
        component: () => (
          <SearchProvider>
            <SidebarProvider>
              <AppHeader consoleMode />
            </SidebarProvider>
          </SearchProvider>
        ),
      }),
      history: createMemoryHistory({ initialEntries: ['/my-packages'] }),
    })
    await router.load()
    render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    )

    expect(await screen.findByText('My token packages')).toBeVisible()
  })

  it('localizes account section names in the console breadcrumb', async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    client.setQueryData(STATUS_QUERY_KEY, { system_name: 'CodeGuys' })
    const router = createRouter({
      routeTree: createRootRoute({
        component: () => (
          <SearchProvider>
            <SidebarProvider>
              <AppHeader consoleMode />
            </SidebarProvider>
          </SearchProvider>
        ),
      }),
      history: createMemoryHistory({ initialEntries: ['/account/keys'] }),
    })
    await router.load()
    render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    )

    expect(await screen.findByText('API Keys')).toBeVisible()
    expect(screen.queryByText('keys')).not.toBeInTheDocument()
  })

  it('switches the theme and does not open theme settings', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response())
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    client.setQueryData(STATUS_QUERY_KEY, { system_name: 'CodeGuys' })
    const router = createRouter({
      routeTree: createRootRoute({
        component: () => (
          <SearchProvider>
            <SidebarProvider>
              <AppHeader />
            </SidebarProvider>
          </SearchProvider>
        ),
      }),
      history: createMemoryHistory({ initialEntries: ['/dashboard'] }),
    })
    await router.load()
    render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    )

    expect(
      await screen.findByRole('button', { name: 'Toggle theme' })
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Open theme settings' })
    ).not.toBeInTheDocument()
  })

  it('opens the top navigation from the mobile menu trigger', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response())
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    client.setQueryData(STATUS_QUERY_KEY, {
      system_name: 'CodeGuys',
      HeaderNavModules: JSON.stringify({ home: true }),
    })
    const router = createRouter({
      routeTree: createRootRoute({
        component: () => (
          <SearchProvider>
            <SidebarProvider>
              <AppHeader />
            </SidebarProvider>
          </SearchProvider>
        ),
      }),
      history: createMemoryHistory({ initialEntries: ['/dashboard'] }),
    })
    await router.load()
    render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    )

    await userEvent.click(
      await screen.findByRole('button', { name: 'Open navigation menu' })
    )
    expect(await screen.findByRole('menuitem', { name: 'Home' })).toBeVisible()
  })
})
