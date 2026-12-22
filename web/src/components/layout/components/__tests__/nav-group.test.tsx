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
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'

import { SidebarProvider } from '@/components/ui/sidebar'

import type { NavItem } from '../../types'
import { NavGroup } from '../nav-group'

async function renderNavItems(items: NavItem[], path = '/dashboard/overview') {
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => (
        <SidebarProvider>
          <NavGroup title='Admin' items={items} />
        </SidebarProvider>
      ),
    }),
    history: createMemoryHistory({
      initialEntries: [path],
    }),
  })
  await router.load()

  render(<RouterProvider router={router} />)
}

test('marks the current sidebar route with aria-current', async () => {
  await renderNavItems([
    { title: 'Overview', url: '/dashboard/overview' },
    { title: 'Settings', url: '/settings' },
  ])

  expect(await screen.findByRole('link', { name: 'Overview' })).toHaveAttribute(
    'aria-current',
    'page'
  )
  expect(screen.getByRole('link', { name: 'Settings' })).not.toHaveAttribute(
    'aria-current'
  )
})

test('a warning-variant badge is orange: the review-queue meaning of waiting work', async () => {
  await renderNavItems([
    {
      title: 'Package reviews',
      url: '/package-reviews',
      badge: '4',
      badgeVariant: 'warning',
    },
    { title: 'System Settings', url: '/system-settings', badge: '2' },
  ])

  const reviewBadge = (await screen.findByText('4')).closest(
    '[data-slot="badge"]'
  )
  // data-variant is the badge component's own state attribute contract.
  expect(reviewBadge).toHaveAttribute('data-variant', 'warning')
  const neutralBadge = screen.getByText('2').closest('[data-slot="badge"]')
  expect(neutralBadge).not.toHaveAttribute('data-variant', 'warning')
})

test('an item without a badge count renders no badge at all', async () => {
  await renderNavItems([{ title: 'Package reviews', url: '/package-reviews' }])

  await screen.findByRole('link', { name: 'Package reviews' })
  expect(document.querySelector('[data-slot="badge"]')).toBeNull()
})
