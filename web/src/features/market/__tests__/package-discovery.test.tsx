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
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'

import { api } from '@/lib/api'
import { STATUS_QUERY_KEY } from '@/lib/status-query'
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

async function renderMarket(options?: {
  packages?: PublicTokenPackage[]
  total?: number
  failFirstRequest?: boolean
}) {
  let packageRequests = 0
  const requestedPages: number[] = []
  vi.spyOn(api, 'get').mockImplementation(async (url, config) => {
    if (url === '/api/market/public/packages') {
      packageRequests += 1
      const params = config?.params as { p?: number } | undefined
      requestedPages.push(params?.p ?? 1)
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
    if (url === '/api/notice') {
      return { data: { success: true, data: '' } }
    }
    throw new Error(`unexpected request ${String(url)}`)
  })

  useSystemConfigStore.getState().setLoading(false)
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
    requestedPages: () => requestedPages,
  }
}

afterEach(() => {
  vi.restoreAllMocks()
})

test('shows the lowest package price when the first SKU costs more', async () => {
  await renderMarket()

  expect(screen.getByText('$1')).toBeInTheDocument()
  expect(screen.queryByText('$10')).not.toBeInTheDocument()
})

test('shows the selected SKU price with the Continue action', async () => {
  await renderMarket()
  await userEvent.click(screen.getByRole('button', { name: 'View and buy' }))

  const dialog = await screen.findByRole('dialog', {
    name: 'Claude fast lane',
  })
  expect(dialog).toHaveTextContent('Included credit $40')
  expect(dialog).toHaveTextContent('90 days')
  expect(
    screen.getByRole('button', { name: 'Sign in to buy $10' })
  ).toHaveTextContent('Sign in to buy')

  await userEvent.click(screen.getByRole('radio', { name: /Starter/ }))
  expect(
    screen.getByRole('button', { name: 'Sign in to buy $1' })
  ).toBeEnabled()
})

test('clears the model filter when no packages match', async () => {
  await renderMarket({ packages: [] })
  await userEvent.type(
    screen.getByRole('textbox', { name: 'Filter by model' }),
    'gpt'
  )
  const emptyState = (await screen.findByText('No matching packages'))
    .parentElement?.parentElement as HTMLElement
  await userEvent.click(
    within(emptyState).getByRole('button', { name: 'Clear filters' })
  )

  expect(screen.getByRole('textbox', { name: 'Filter by model' })).toHaveValue(
    ''
  )
  expect(screen.getByText('No packages on sale')).toBeVisible()
  expect(
    screen.queryByRole('button', { name: 'Clear filters' })
  ).not.toBeInTheDocument()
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

test('pages through the catalog the server returns', async () => {
  const market = await renderMarket({ total: 25 })

  // Each page change replaces the pager, so every query has to happen
  // after the previous change has rendered.
  const pagination = () =>
    screen.getByRole('navigation', { name: 'Pagination' })
  expect(pagination()).toHaveTextContent('Showing 1–12 of 25')
  expect(
    within(pagination()).getByRole('button', { name: 'Go to previous page' })
  ).toBeDisabled()
  expect(
    within(pagination()).getByRole('button', { name: 'Go to page 1' })
  ).toHaveAttribute('aria-current', 'page')

  const user = userEvent.setup()
  await user.click(
    within(pagination()).getByRole('button', { name: 'Go to page 2' })
  )

  await waitFor(() =>
    expect(
      within(pagination()).getByRole('button', { name: 'Go to page 2' })
    ).toHaveAttribute('aria-current', 'page')
  )
  expect(pagination()).toHaveTextContent('Showing 13–24 of 25')

  await user.click(
    within(pagination()).getByRole('button', { name: 'Go to page 3' })
  )

  await waitFor(() => expect(market.packageRequestCount()).toBe(3))
  expect(pagination()).toHaveTextContent('Showing 25–25 of 25')
  expect(
    within(pagination()).getByRole('button', { name: 'Go to next page' })
  ).toBeDisabled()
  expect(
    within(pagination()).getByRole('button', { name: 'Go to last page' })
  ).toBeDisabled()
  expect(market.requestedPages()).toEqual([1, 2, 3])
})

test('switches from package cards to a ledger table', async () => {
  await renderMarket()

  expect(screen.queryByRole('table')).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Ledger' }))

  const table = screen.getByRole('table')
  expect(table).toBeVisible()
  expect(
    within(table).getByRole('columnheader', { name: 'Package' })
  ).toBeVisible()
  expect(within(table).getByText('Claude fast lane')).toBeVisible()
  expect(
    within(table).getByRole('button', { name: 'View and buy' })
  ).toBeVisible()
})

test('applies a model filter from the filter dialog', async () => {
  await renderMarket()

  await userEvent.click(screen.getByRole('button', { name: 'Filters' }))
  const dialog = await screen.findByRole('dialog', {
    name: 'Filter token packages',
  })
  const modelInput = within(dialog).getByRole('textbox', {
    name: 'Filter by model',
  })
  await userEvent.type(modelInput, 'claude')

  expect(modelInput).toHaveValue('claude')
  expect(
    within(dialog).getByRole('button', { name: 'Clear filters' })
  ).toBeEnabled()

  await userEvent.click(
    within(dialog).getByRole('button', { name: 'View results' })
  )

  expect(screen.getByRole('textbox', { name: 'Filter by model' })).toHaveValue(
    'claude'
  )
  expect(screen.getByText('Model: claude')).toBeVisible()
})
