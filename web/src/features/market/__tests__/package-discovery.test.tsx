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
 * Market discovery — one card grid (the Terminal-Ledger ledger/grid split
 * is gone), elastic search, model filter chips, swim pagination, and the
 * pending-intent resume after the auth or wallet detour.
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
import { useAuthStore } from '@/stores/auth-store'
import { useSystemConfigStore } from '@/stores/system-config-store'

import type { PublicTokenPackage } from '../../token-package/types'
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
        sku_key: 'large',
        title: 'Large',
        price_quota: 5000000,
        credit_quota: 20000000,
        valid_days: 90,
      },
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

type CapturedParams = { p?: number; model?: string; keyword?: string }

async function renderMarket(options?: {
  packages?: PublicTokenPackage[]
  total?: number
  failFirstRequest?: boolean
  signedInVerified?: boolean
  signedInUnverified?: boolean
}) {
  let packageRequests = 0
  let verificationRequests = 0
  const requestedParams: CapturedParams[] = []
  vi.spyOn(api, 'get').mockImplementation(async (url, config) => {
    if (url === '/api/market/public/packages/7') {
      return { data: { success: true, data: listedPackage } }
    }
    if (url === '/api/market/public/packages') {
      packageRequests += 1
      const params = (config?.params ?? {}) as CapturedParams
      requestedParams.push(params)
      if (options?.failFirstRequest && packageRequests === 1) {
        return { data: { success: false, message: 'Network unavailable' } }
      }
      return {
        data: {
          success: true,
          data: {
            items: options?.packages ?? [listedPackage],
            total: options?.total ?? options?.packages?.length ?? 1,
            page: 1,
            page_size: 12,
          },
        },
      }
    }
    if (url === '/api/pricing') {
      return {
        data: {
          success: true,
          data: [
            { model_name: 'claude-sonnet-4' },
            { model_name: 'gpt-5.2' },
            { model_name: 'gemini-3-pro' },
            { model_name: 'o3' },
          ],
          vendors: [],
        },
      }
    }
    if (url === '/api/user/verification') {
      verificationRequests += 1
      return {
        data: {
          success: true,
          data: {
            status: options?.signedInVerified ? 'verified' : 'unverified',
          },
        },
      }
    }
    if (url === '/api/notice') {
      return { data: { success: true, data: '' } }
    }
    throw new Error(`unexpected request ${String(url)}`)
  })

  useSystemConfigStore.getState().setLoading(false)
  if (options?.signedInVerified || options?.signedInUnverified) {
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
    token_package_enabled: true,
    HeaderNavModules: JSON.stringify({ market: true }),
  })
  const root = createRootRoute()
  const market = createRoute({
    getParentRoute: () => root,
    path: '/market',
    component: Market,
  })
  const router = createRouter({
    routeTree: root.addChildren([market]),
    history: createMemoryHistory({ initialEntries: ['/market'] }),
  })
  await router.load()
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
  await waitFor(() => expect(packageRequests).toBeGreaterThan(0))
  await waitFor(() => {
    expect(
      screen.queryByLabelText('Loading token packages...')
    ).not.toBeInTheDocument()
  })
  return {
    packageRequestCount: () => packageRequests,
    verificationRequestCount: () => verificationRequests,
    requestedParams: () => requestedParams,
  }
}

afterEach(() => {
  vi.restoreAllMocks()
  window.sessionStorage.clear()
  useAuthStore.getState().auth.reset()
})

test('shows the lowest package price when the catalog SKUs cost more', async () => {
  await renderMarket()

  expect(screen.getByText('$1')).toBeInTheDocument()
  expect(screen.queryByText('$10')).not.toBeInTheDocument()
})

test('the ticket opens on the lowest-priced tier and lets the buyer switch', async () => {
  await renderMarket({ signedInVerified: true })

  await userEvent.click(screen.getByRole('button', { name: 'View and buy' }))
  const ticket = await screen.findByRole('dialog', { name: /Claude fast lane/ })

  expect(
    within(ticket).getByRole('radio', { name: /Starter/ })
  ).toHaveAttribute('aria-checked', 'true')
  expect(within(ticket).getByText('Total').parentElement).toHaveTextContent(
    '$1'
  )

  await userEvent.click(within(ticket).getByRole('radio', { name: /Large/ }))
  expect(within(ticket).getByText('Total').parentElement).toHaveTextContent(
    '$10'
  )
})

test('searches through the elastic search input', async () => {
  const market = await renderMarket()

  await userEvent.click(screen.getByRole('button', { name: 'Search' }))
  const input = screen.getByRole('searchbox', { name: 'Search packages' })
  await userEvent.type(input, 'fast')

  await waitFor(() => {
    expect(
      market.requestedParams().some((params) => params.keyword === 'fast')
    ).toBe(true)
  })
})

test('applies a model filter from the catalog chips', async () => {
  const market = await renderMarket()

  const chip = await screen.findByRole('button', { name: 'gpt-5.2' })
  await userEvent.click(chip)

  expect(chip).toHaveAttribute('aria-pressed', 'true')
  await waitFor(() => {
    expect(
      market.requestedParams().some((params) => params.model === 'gpt-5.2')
    ).toBe(true)
  })
})

test('offers the rest of the catalog behind the More dialog', async () => {
  await renderMarket()

  await userEvent.click(await screen.findByRole('button', { name: 'More…' }))
  const dialog = await screen.findByRole('dialog', { name: 'Filter by model' })
  const o3 = within(dialog).getByRole('button', { name: 'o3' })
  await userEvent.click(o3)

  expect(
    screen.getByRole('button', { name: 'o3', pressed: true })
  ).toBeInTheDocument()
})

test('clears the keyword filter when no packages match', async () => {
  await renderMarket({ packages: [] })

  await userEvent.click(screen.getByRole('button', { name: 'Search' }))
  const input = screen.getByRole('searchbox', { name: 'Search packages' })
  await userEvent.type(input, 'gpt')
  await screen.findByText('No matching packages')

  await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }))

  expect(input).toHaveValue('')
  expect(await screen.findByText('No packages on sale')).toBeVisible()
})

test('retries a failed marketplace request and restores its package cards', async () => {
  const market = await renderMarket({ failFirstRequest: true })
  expect(
    await screen.findByText('Failed to load the marketplace')
  ).toBeVisible()

  await userEvent.click(screen.getByRole('button', { name: 'Retry' }))

  expect(await screen.findByText('Claude fast lane')).toBeVisible()
  expect(market.packageRequestCount()).toBe(2)
})

test('pages through the catalog with the swim pagination', async () => {
  const market = await renderMarket({ total: 25 })

  const pagination = () =>
    screen.getByRole('navigation', { name: 'Pagination' })
  expect(
    within(pagination()).getByRole('button', { name: 'Go to previous page' })
  ).toBeDisabled()
  expect(
    within(pagination()).getByRole('button', { name: 'Go to page 1' })
  ).toHaveAttribute('aria-current', 'page')

  await userEvent.click(
    within(pagination()).getByRole('button', { name: 'Go to page 2' })
  )
  await waitFor(() =>
    expect(
      within(pagination()).getByRole('button', { name: 'Go to page 2' })
    ).toHaveAttribute('aria-current', 'page')
  )

  await userEvent.click(
    within(pagination()).getByRole('button', { name: 'Go to page 3' })
  )
  await waitFor(() => expect(market.packageRequestCount()).toBe(3))
  expect(
    within(pagination()).getByRole('button', { name: 'Go to next page' })
  ).toBeDisabled()
  expect(market.requestedParams().map((params) => params.p)).toEqual([1, 2, 3])
})

test('resumes the pending purchase intent for a signed-in verified buyer', async () => {
  window.sessionStorage.setItem(
    'market-purchase-intent',
    JSON.stringify({ packageId: 7, skuKey: 'large' })
  )
  await renderMarket({ signedInVerified: true })

  const ticket = await screen.findByRole('dialog', { name: /Claude fast lane/ })
  expect(within(ticket).getByRole('radio', { name: /Large/ })).toHaveAttribute(
    'aria-checked',
    'true'
  )
  expect(window.sessionStorage.getItem('market-purchase-intent')).toBeNull()
})

test('an unverified buyer can close the gate once; the intent survives for the return', async () => {
  const market = await renderMarket({ signedInUnverified: true })

  await userEvent.click(screen.getByRole('button', { name: 'View and buy' }))
  const gate = await screen.findByRole('dialog', {
    name: /Complete real-name verification first/,
  })

  /* The pending intent must not resume in place while the gate it opened is
     still up, or closing becomes impossible and the intent flickers out of
     storage (lost on reload mid-review). */
  expect(window.sessionStorage.getItem('market-purchase-intent')).not.toBeNull()

  await userEvent.click(within(gate).getByRole('button', { name: 'Close' }))
  await waitFor(() =>
    expect(
      screen.queryByRole('dialog', {
        name: /Complete real-name verification first/,
      })
    ).not.toBeInTheDocument()
  )
  /* The gate must stay closed and verification checks must stop: a resume
     loop would reopen the gate on the next render and keep re-fetching —
     it ran at several requests per second before the fix. (The count at
     open is not asserted exactly: the gate's own observer legitimately
     refreshes the shared query on mount.) */
  const countAtClose = market.verificationRequestCount()
  await new Promise((resolve) => setTimeout(resolve, 250))
  expect(
    screen.queryByRole('dialog', {
      name: /Complete real-name verification first/,
    })
  ).not.toBeInTheDocument()
  expect(market.verificationRequestCount()).toBe(countAtClose)
  /* The intent survives dismissal on purpose: review is asynchronous, so
     the approved buyer's next visit must resume the purchase — the keyed
     resume only fires once per mount, never in place. */
  expect(window.sessionStorage.getItem('market-purchase-intent')).not.toBeNull()
})
