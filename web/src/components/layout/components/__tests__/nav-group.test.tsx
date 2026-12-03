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
