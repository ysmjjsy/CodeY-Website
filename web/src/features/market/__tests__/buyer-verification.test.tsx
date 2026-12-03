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
 * Buyer verification flow — the gate comes BEFORE the trade ticket.
 * Anonymous visitors detour through the auth dialog; signed-in buyers get
 * their verification checked when they click buy, and only a verified
 * buyer ever sees the ticket.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'

import { api } from '@/lib/api'
import { STATUS_QUERY_KEY } from '@/lib/status-query'
import { useAuthDialogStore } from '@/stores/auth-dialog-store'
import { useAuthStore } from '@/stores/auth-store'
import { useSystemConfigStore } from '@/stores/system-config-store'

import type {
  PublicTokenPackage,
  VerificationState,
} from '../../token-package/types'
import { Market } from '../index'

const listedPackage: PublicTokenPackage = {
  id: 7,
  seller_name: 'alice',
  title: 'Claude fast lane',
  subtitle: '',
  description: '',
  degraded: false,
  active_version: {
    models: [{ model: 'claude-sonnet-4', multiplier: 0.6 }],
    skus: [
      {
        sku_key: 'starter',
        title: 'Starter',
        price_quota: 500000,
        credit_quota: 2000000,
        valid_days: 30,
      },
    ],
  },
}

type RenderOptions = {
  signedIn?: boolean
  verification?: VerificationState
  purchaseRejectedAsUnverified?: boolean
  quota?: number
}

async function renderMarket(options: RenderOptions = {}) {
  let verificationCalls = 0
  vi.spyOn(api, 'get').mockImplementation(async (url) => {
    if (url === '/api/user/verification') {
      verificationCalls += 1
      const status =
        options.purchaseRejectedAsUnverified && verificationCalls > 1
          ? 'unverified'
          : (options.verification ?? 'unverified')
      return { data: { success: true, data: { status } } }
    }
    if (url === '/api/market/public/packages') {
      return {
        data: {
          success: true,
          data: { items: [listedPackage], total: 1, page: 1, page_size: 12 },
        },
      }
    }
    if (url === '/api/pricing') {
      return { data: { success: true, data: [], vendors: [] } }
    }
    if (url === '/api/user/self') {
      return {
        data: {
          success: true,
          data: {
            id: 1,
            username: 'alice',
            role: 1,
            quota: options.quota ?? 5000000,
          },
        },
      }
    }
    if (url === '/api/notice') {
      return { data: { success: true, data: '' } }
    }
    throw new Error(`unexpected request ${String(url)}`)
  })
  vi.spyOn(api, 'post').mockImplementation(async (url) => {
    if (url === '/api/market/packages/7/purchase') {
      return {
        data: options.purchaseRejectedAsUnverified
          ? {
              success: false,
              code: 'PACKAGE_BUYER_UNVERIFIED',
              message: 'Buyer verification is required',
            }
          : { success: true },
      }
    }
    throw new Error(`unexpected request ${String(url)}`)
  })

  useSystemConfigStore.getState().setLoading(false)
  if (options.signedIn) {
    useAuthStore.getState().auth.setUser({
      id: 1,
      username: 'alice',
      role: 1,
      quota: options.quota ?? 5000000,
    })
  }

  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  client.setQueryData(STATUS_QUERY_KEY, {
    system_name: 'CodeGuys',
    register_enabled: true,
    token_package_enabled: true,
    HeaderNavModules: JSON.stringify({ market: true }),
  })

  const root = createRootRoute()
  const market = createRoute({
    getParentRoute: () => root,
    path: '/market',
    component: Market,
  })
  const account = createRoute({
    getParentRoute: () => root,
    path: '/account/$section',
  })
  const router = createRouter({
    routeTree: root.addChildren([market, account]),
    history: createMemoryHistory({ initialEntries: ['/market'] }),
  })
  await router.load()

  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
  await screen.findByText('Claude fast lane')

  return {
    verificationRequestCount: () => verificationCalls,
  }
}

afterEach(() => {
  vi.restoreAllMocks()
  window.sessionStorage.clear()
  useAuthDialogStore.getState().closeAuthDialog()
  useAuthStore.getState().auth.reset()
})

test('sends anonymous buyers to the auth dialog without requesting verification', async () => {
  const market = await renderMarket()

  expect(market.verificationRequestCount()).toBe(0)

  await userEvent.click(screen.getByRole('button', { name: 'View and buy' }))

  expect(useAuthDialogStore.getState().view).toBe('sign-in')
  expect(useAuthDialogStore.getState().redirectTo).toBe('/market')
  expect(market.verificationRequestCount()).toBe(0)
})

test('opens the verification gate instead of the ticket for an unverified buyer', async () => {
  await renderMarket({ signedIn: true, verification: 'unverified' })

  await userEvent.click(screen.getByRole('button', { name: 'View and buy' }))

  const gate = await screen.findByRole('dialog', {
    name: 'Complete real-name verification first',
  })
  expect(gate).toBeVisible()
  expect(
    within(gate).getByRole('button', { name: 'Submit for review' })
  ).toBeDisabled()
  expect(screen.queryByText('Trade ticket')).not.toBeInTheDocument()
})

test('tells a pending buyer the review is in flight', async () => {
  await renderMarket({ signedIn: true, verification: 'pending' })

  await userEvent.click(screen.getByRole('button', { name: 'View and buy' }))

  const gate = await screen.findByRole('dialog', {
    name: 'Real-name verification is under review',
  })
  expect(gate).toBeVisible()
  expect(
    within(gate).queryByRole('button', { name: 'Submit for review' })
  ).not.toBeInTheDocument()
  expect(screen.queryByText('Trade ticket')).not.toBeInTheDocument()
})

test('opens the trade ticket directly for a verified buyer', async () => {
  await renderMarket({ signedIn: true, verification: 'verified' })

  await userEvent.click(screen.getByRole('button', { name: 'View and buy' }))

  const ticket = await screen.findByRole('dialog', { name: /Claude fast lane/ })
  expect(ticket).toHaveTextContent('Trade ticket')
  expect(
    screen.queryByRole('dialog', {
      name: 'Complete real-name verification first',
    })
  ).not.toBeInTheDocument()
})

test('keeps the payment slide disabled until both consent rules are checked', async () => {
  await renderMarket({ signedIn: true, verification: 'verified' })

  await userEvent.click(screen.getByRole('button', { name: 'View and buy' }))
  const ticket = await screen.findByRole('dialog', { name: /Claude fast lane/ })

  expect(ticket).toHaveTextContent('Check the two rules above first')
  const checkboxes = within(ticket).getAllByRole('checkbox')
  expect(checkboxes).toHaveLength(2)
  await userEvent.click(checkboxes[0])
  expect(ticket).toHaveTextContent('Check the two rules above first')
  await userEvent.click(checkboxes[1])

  expect(ticket).not.toHaveTextContent('Check the two rules above first')
  expect(ticket).toHaveTextContent('Hold and slide right to pay $1')
})

test('preempts a buyer whose balance cannot cover the tier', async () => {
  await renderMarket({ signedIn: true, verification: 'verified', quota: 100 })

  await userEvent.click(screen.getByRole('button', { name: 'View and buy' }))
  const ticket = await screen.findByRole('dialog', { name: /Claude fast lane/ })

  expect(ticket).toHaveTextContent(
    'Insufficient balance — top up before paying'
  )
  expect(ticket).toHaveTextContent('Insufficient balance — top up first')
  expect(ticket).not.toHaveTextContent('Check the two rules above first')
})

test('completes a purchase through the slide and shows the success dialog', async () => {
  await renderMarket({ signedIn: true, verification: 'verified' })

  await userEvent.click(screen.getByRole('button', { name: 'View and buy' }))
  const ticket = await screen.findByRole('dialog', { name: /Claude fast lane/ })
  for (const checkbox of within(ticket).getAllByRole('checkbox')) {
    await userEvent.click(checkbox)
  }

  /* The slider thumb carries full keyboard equivalence: End confirms. */
  const thumb = within(ticket).getByRole('slider', {
    name: 'Slide to confirm payment',
  })
  thumb.focus()
  await userEvent.keyboard('{End}')

  expect(
    await screen.findByRole('dialog', { name: 'Package purchased' })
  ).toBeVisible()
})

test('reopens the verification gate when the server rejects an unverified purchase', async () => {
  await renderMarket({
    signedIn: true,
    verification: 'verified',
    purchaseRejectedAsUnverified: true,
  })

  await userEvent.click(screen.getByRole('button', { name: 'View and buy' }))
  const ticket = await screen.findByRole('dialog', { name: /Claude fast lane/ })
  for (const checkbox of within(ticket).getAllByRole('checkbox')) {
    await userEvent.click(checkbox)
  }
  const thumb = within(ticket).getByRole('slider', {
    name: 'Slide to confirm payment',
  })
  thumb.focus()
  await userEvent.keyboard('{End}')

  await waitFor(() => {
    expect(
      screen.getByRole('dialog', {
        name: 'Complete real-name verification first',
      })
    ).toBeVisible()
  })
})
