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
/*
 * Landing contracts: one conversion red per page, live market proof
 * ordered cheapest-first, the terminal card carrying this deployment's
 * own origin, and the provider steps ending in an ink button — never a
 * second brand button.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'

import { api } from '@/lib/api'
import { STATUS_QUERY_KEY } from '@/lib/status-query'
import { useAuthDialogStore } from '@/stores/auth-dialog-store'
import { useAuthStore } from '@/stores/auth-store'

import { HomeLanding } from '../home-landing'

const PRICING_RESPONSE = {
  data: [
    {
      model_name: 'expensive-model',
      vendor_id: 1,
      quota_type: 0,
      model_ratio: 5,
      completion_ratio: 2,
    },
    {
      model_name: 'cheap-model',
      vendor_id: 1,
      quota_type: 0,
      model_ratio: 1,
      completion_ratio: 3,
    },
  ],
  vendors: [{ id: 1, name: 'CodeGuys', icon: '', description: '' }],
  group_ratio: {},
  usable_group: {},
  supported_endpoint: {},
}

async function renderLanding(options: { signedIn?: boolean } = {}) {
  vi.spyOn(api, 'get').mockImplementation(async (url) => {
    if (url === '/api/pricing') {
      return { data: { success: true, ...PRICING_RESPONSE } }
    }
    if (url === '/api/notice') {
      return { data: { success: true, data: '' } }
    }
    return { data: { success: true, data: null } }
  })

  if (options.signedIn) {
    useAuthStore.getState().auth.setUser({
      id: 1,
      username: 'alice',
      role: 1,
      quota: 5000000,
    })
  }

  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  client.setQueryData(STATUS_QUERY_KEY, {
    system_name: 'CodeGuys',
    price: 1,
    usd_exchange_rate: 1,
  })

  const root = createRootRoute()
  const landing = createRoute({
    getParentRoute: () => root,
    path: '/',
    component: () => (
      <HomeLanding isAuthenticated={options.signedIn === true} />
    ),
  })
  const pricing = createRoute({ getParentRoute: () => root, path: '/pricing' })
  const dashboard = createRoute({
    getParentRoute: () => root,
    path: '/dashboard/$section',
  })
  const router = createRouter({
    routeTree: root.addChildren([landing, pricing, dashboard]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  await router.load()

  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
}

afterEach(() => {
  vi.restoreAllMocks()
  useAuthDialogStore.getState().closeAuthDialog()
  useAuthStore.getState().auth.reset()
})

test('anonymous visitors get exactly one conversion red that opens sign-up', async () => {
  await renderLanding()

  // The hero button is the page's one brand-styled conversion action;
  // the provider section's button carries the structural ink override.
  const heroButton = screen.getAllByRole('button', { name: 'Get started' })[0]
  expect(heroButton.className).not.toContain('cg-btn-ink')
  await userEvent.click(heroButton)
  expect(useAuthDialogStore.getState().view).toBe('sign-up')
})

test('the hero stats reel announces the live model count', async () => {
  await renderLanding()

  await screen.findAllByText('cheap-model')
  expect(screen.getByText('2 models live')).toBeInTheDocument()
})

test('the terminal card carries this origin and a real on-sale model', async () => {
  await renderLanding()

  await screen.findAllByText('cheap-model')
  const snippet = document.querySelector('.cg-term pre')
  expect(snippet).not.toBeNull()
  expect(snippet?.textContent).toContain(
    `curl ${window.location.origin}/v1/chat/completions`
  )
  expect(snippet?.textContent).toContain('cheap-model')
})

test('the market preview lists the cheapest models first and links to pricing', async () => {
  await renderLanding()

  const cheap = (await screen.findAllByText('cheap-model'))[0]
  const expensive = screen.getAllByText('expensive-model')[0]
  expect(
    cheap.compareDocumentPosition(expensive) & Node.DOCUMENT_POSITION_FOLLOWING
  ).toBeTruthy()

  const previewLink = screen.getByRole('link', {
    name: /View all models and prices/,
  })
  expect(previewLink).toHaveAttribute('href', '/pricing')
})

test('the billing receipt is labeled as an example record', async () => {
  await renderLanding()

  expect(await screen.findByText('Example record')).toBeInTheDocument()
  expect(screen.getByText('This call cost')).toBeInTheDocument()
})

test('signed-in visitors see the console link and no provider sign-up button', async () => {
  await renderLanding({ signedIn: true })

  // Button render={<Link>} ships role=button on the anchor, matching
  // every other Button-link in the app.
  expect(
    await screen.findByRole('button', { name: 'Console' })
  ).toBeInTheDocument()
  expect(
    screen.queryByRole('button', { name: 'Get started' })
  ).not.toBeInTheDocument()

  const providers = screen.getByText('Have a model? Open it for calls.')
  expect(providers).toBeInTheDocument()
})

test('anonymous visitors see the provider ink button, not a second brand button', async () => {
  await renderLanding()

  const providersSection = screen
    .getByText('Have a model? Open it for calls.')
    .closest('div')
  expect(providersSection).not.toBeNull()
  const inkButton = within(providersSection as HTMLElement).getByRole(
    'button',
    { name: 'Get started' }
  )
  expect(inkButton.className).toContain('cg-btn-ink')
})
