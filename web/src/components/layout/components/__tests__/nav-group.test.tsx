import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'

import { SidebarProvider } from '@/components/ui/sidebar'

import { NavGroup } from '../nav-group'

test('marks the current sidebar route with aria-current', async () => {
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => (
        <SidebarProvider>
          <NavGroup
            title='General'
            items={[
              { title: 'Overview', url: '/dashboard/overview' },
              { title: 'Settings', url: '/settings' },
            ]}
          />
        </SidebarProvider>
      ),
    }),
    history: createMemoryHistory({
      initialEntries: ['/dashboard/overview'],
    }),
  })
  await router.load()

  render(<RouterProvider router={router} />)

  expect(await screen.findByRole('link', { name: 'Overview' })).toHaveAttribute(
    'aria-current',
    'page'
  )
  expect(screen.getByRole('link', { name: 'Settings' })).not.toHaveAttribute(
    'aria-current'
  )
})
