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
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'

import { api } from '@/lib/api'
import { ROLE } from '@/lib/roles'
import { useAuthStore } from '@/stores/auth-store'

import { ADMIN_BASE } from '../api'
import { ExtensionDetail } from '../extension-detail'
import type { AdminExtension, AdminRelease } from '../types'

const extensionUrl = `${ADMIN_BASE}/extensions/ext_demo`

function fixtureExtension(
  status: 'listed' | 'unlisted',
  releases: AdminRelease[] = []
): AdminExtension {
  return {
    extensionId: 'ext_demo',
    kind: 'skill',
    slug: 'demo-skill',
    runtimeKey: 'demo-skill',
    status,
    distribution: 'market',
    displayName: { en: 'Demo skill' },
    summary: { en: 'A demo' },
    publisher: { en: 'CodeY' },
    category: 'productivity',
    icon: 'puzzle',
    editRevision: 5,
    releases,
  } as AdminExtension
}

function mountDetail(data: AdminExtension) {
  useAuthStore.getState().auth.setUser({
    id: 1,
    username: 'root',
    role: ROLE.SUPER_ADMIN,
    group: 'default',
  })
  vi.spyOn(api, 'get').mockImplementation(async (url) => {
    if (url === extensionUrl) {
      return { data: { success: true, data: { extension: data } } }
    }
    throw new Error(`unexpected get ${String(url)}`)
  })
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  })
  const root = createRootRoute({ component: Outlet })
  const detail = createRoute({
    getParentRoute: () => root,
    path: '/codey-extensions/$extensionId',
    component: () => <ExtensionDetail extensionId='ext_demo' />,
  })
  const router = createRouter({
    routeTree: root.addChildren([detail]),
    history: createMemoryHistory({
      initialEntries: ['/codey-extensions/ext_demo'],
    }),
  })
  return render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
}

afterEach(() => {
  useAuthStore.setState(useAuthStore.getInitialState(), true)
  cleanup()
  vi.restoreAllMocks()
})

it('a listed extension confirms with unlist copy and posts to the unlist endpoint', async () => {
  const post = vi.spyOn(api, 'post').mockResolvedValue({
    data: { success: true, data: { extension: fixtureExtension('unlisted') } },
  })
  mountDetail(fixtureExtension('listed'))
  const user = userEvent.setup()
  await user.click(await screen.findByRole('button', { name: 'Unlist' }))
  const dialog = await screen.findByRole('alertdialog')
  expect(within(dialog).getByText('Unlist this extension?')).toBeVisible()
  expect(
    within(dialog).getByText(
      'New installs stop. Existing copies are unaffected.'
    )
  ).toBeVisible()
  await user.click(within(dialog).getByRole('button', { name: 'Unlist' }))
  await waitFor(() =>
    expect(post).toHaveBeenCalledWith(
      `${extensionUrl}/unlist`,
      { expectedRevision: 5 },
      expect.anything()
    )
  )
})

it('an unlisted extension confirms with relist copy and posts to the relist endpoint', async () => {
  const post = vi.spyOn(api, 'post').mockResolvedValue({
    data: { success: true, data: { extension: fixtureExtension('listed') } },
  })
  mountDetail(fixtureExtension('unlisted'))
  const user = userEvent.setup()
  await user.click(await screen.findByRole('button', { name: 'Relist' }))
  const dialog = await screen.findByRole('alertdialog')
  expect(within(dialog).getByText('Relist this extension?')).toBeVisible()
  expect(
    within(dialog).getByText('The extension returns to the public catalog.')
  ).toBeVisible()
  await user.click(within(dialog).getByRole('button', { name: 'Relist' }))
  await waitFor(() =>
    expect(post).toHaveBeenCalledWith(
      `${extensionUrl}/relist`,
      { expectedRevision: 5 },
      expect.anything()
    )
  )
})

it('a published release with validation warnings shows them on the detail page', async () => {
  const release: AdminRelease = {
    releaseId: 'rel_demo',
    version: '1.0.0',
    status: 'published',
    editRevision: 3,
    validation: {
      valid: true,
      errors: [],
      warnings: [
        {
          code: 'internal-url',
          field: 'url',
          message: 'url points at a private address',
        },
      ],
    },
    publishedAt: '2026-12-20T10:00:00Z',
  }
  mountDetail(fixtureExtension('listed', [release]))
  expect(await screen.findByText('internal-url')).toBeInTheDocument()
  expect(screen.getByText('Validation passed')).toBeInTheDocument()
})
