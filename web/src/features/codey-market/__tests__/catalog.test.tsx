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
import { render, screen, waitFor, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'

import { api } from '@/lib/api'
import { STATUS_QUERY_KEY } from '@/lib/status-query'
import { Route as list } from '@/routes/products/codey_.market'
import { Route as detail } from '@/routes/products/codey_.market_.$slug'
import { useSystemConfigStore } from '@/stores/system-config-store'

import { marketIcon } from '../lib/market-icons'
import { resolveMarketText } from '../lib/market-localized-text'

const entry = {
  kind: 'mcp',
  extensionId: 'ext_demo',
  slug: 'demo',
  displayName: { en: 'Search documents' },
  summary: { en: 'Search notes' },
  publisher: { en: 'Demo' },
  category: 'dev',
  latestVersion: '1.0.0',
  distribution: 'market',
  targets: ['linux-x64'],
}
const release = {
  releaseId: 'rel_demo',
  version: '1.0.0',
  minCodeYVersion: '0.1.0',
  targets: entry.targets,
  changelog: { en: 'Added filters' },
  payload: {
    format: 'mcp-json',
    url: 'https://example.test/path?hidden=1',
    authMethod: 'header',
    headerNames: ['Authorization'],
    secretNames: ['API_KEY'],
  },
}
const page = { catalogRevision: '8', total: 40, items: [entry] }
const response = (data: unknown) => ({ data: { success: true, data } })
async function openCatalog(path: string) {
  const root = createRootRoute()
  const routes = root.addChildren([
    list.update({
      id: '/products/codey_/market',
      path: '/products/codey/market',
      getParentRoute: () => root,
    } as Parameters<typeof list.update>[0]),
    detail.update({
      id: '/products/codey_/market_/$slug',
      path: '/products/codey/market/$slug',
      getParentRoute: () => root,
    } as Parameters<typeof detail.update>[0]),
  ])
  const router = createRouter({
    routeTree: routes,
    history: createMemoryHistory({ initialEntries: [path] }),
  })
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  })
  client.setQueryData(STATUS_QUERY_KEY, { system_name: 'Demo' })
  useSystemConfigStore.getState().setLoading(false)
  await router.load()
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
  return router
}
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})
it('resolves exact languages, regional variants, English, Chinese, then ID', () => {
  for (const lang of ['zhCN', 'zhTW', 'en', 'ja', 'vi', 'fr', 'ru']) {
    expect(
      resolveMarketText(
        {
          'zh-CN': 'zhCN',
          'zh-TW': 'zhTW',
          en: 'en',
          ja: 'ja',
          vi: 'vi',
          fr: 'fr',
          ru: 'ru',
        },
        lang
      )
    ).toBe(lang)
  }
  expect(resolveMarketText({ en: 'Hello' }, 'invalid locale')).toBe('Hello')
  expect(resolveMarketText({ 'zh-TW': '台灣', zh: '中文' }, 'zhTW')).toBe(
    '台灣'
  )
  expect(resolveMarketText({ 'fr-FR': 'Bonjour', en: 'Hello' }, 'fr-CA')).toBe(
    'Bonjour'
  )
  expect(
    resolveMarketText({ ja: ' ', en: 'Hello', 'zh-CN': '你好' }, 'ja')
  ).toBe('Hello')
  expect(resolveMarketText({ 'zh-CN': '你好' }, 'vi')).toBe('你好')
  expect(resolveMarketText({ ru: 'Привет' }, 'ja', 'ext_demo')).toBe('ext_demo')
  expect(marketIcon('constructor')).toBe(marketIcon())
})
it('resets pagination and sends updated filters from a shareable URL', async () => {
  const get = vi
    .spyOn(api, 'get')
    .mockImplementation(async (url) =>
      response(url.includes('/codey/') ? page : '')
    )
  const router = await openCatalog(
    '/products/codey/market?type=skill&sort=newest&page=2'
  )
  const user = userEvent.setup()
  await user.click(await screen.findByRole('tab', { name: 'MCP' }))
  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Category' }),
    'dev'
  )
  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Sort' }),
    'updated'
  )
  await user.click(screen.getByRole('button', { name: 'Search' }))
  await user.type(
    screen.getByRole('searchbox', { name: 'Search extensions' }),
    'notes'
  )
  await waitFor(() =>
    expect(router.state.location.search).toMatchObject({
      type: 'mcp',
      q: 'notes',
      category: 'dev',
      sort: 'updated',
      page: 1,
    })
  )
  expect(get).toHaveBeenCalledWith('/api/codey/market/v1/extensions', {
    params: expect.objectContaining({
      kind: 'mcp',
      q: 'notes',
      category: 'dev',
      sort: 'updated',
      page: 1,
    }),
  })
  expect(
    await screen.findByRole('link', { name: /Search documents/ })
  ).toHaveAttribute('href', expect.stringContaining('q=notes'))
})
it('restarts page one on a revision conflict without leaving old rows on the new page', async () => {
  const get = vi.spyOn(api, 'get').mockImplementation(async (url, config) => {
    if (!url.includes('/codey/')) return response('')
    if ((config?.params as { page?: number })?.page === 2) {
      throw {
        isAxiosError: true,
        response: { status: 409, data: { code: 'revision-conflict' } },
      }
    }
    return response(page)
  })
  const router = await openCatalog('/products/codey/market')
  await userEvent.click(
    await screen.findByRole('button', { name: 'Go to page 2' })
  )
  await waitFor(() =>
    expect(get).toHaveBeenCalledWith('/api/codey/market/v1/extensions', {
      params: expect.objectContaining({ page: 2, revision: '8' }),
    })
  )
  await waitFor(() =>
    expect(router.state.location.search).toMatchObject({ page: 1 })
  )
  await waitFor(() =>
    expect(
      get.mock.calls.filter(
        ([url, config]) =>
          url.includes('/codey/') &&
          (config?.params as { page?: number })?.page === 1
      )
    ).toHaveLength(2)
  )
})
it('shows only MCP host and names, hides internal IDs, and preserves the return filters', async () => {
  vi.spyOn(api, 'get').mockImplementation(async (url) =>
    response(
      url.includes('/codey/') ? { extension: entry, releases: [release] } : ''
    )
  )
  await openCatalog('/products/codey/market/demo?q=search&type=mcp&page=2')
  expect(
    await screen.findByText('CodeY → Settings → Skills & MCP → Market')
  ).toBeVisible()
  expect(screen.getByText('example.test')).toBeVisible()
  expect(screen.getByText('API_KEY')).toBeVisible()
  expect(screen.queryByText(/hidden=|Installed/i)).toBeNull()
  expect(screen.queryByText(/ext_demo|rel_demo/)).toBeNull()
  expect(screen.getByText('Added filters')).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Download package' })).toBeNull()
  expect(
    screen.getByRole('link', { name: 'Back to the marketplace' })
  ).toHaveAttribute('href', expect.stringContaining('q=search'))
})
it('offers a desktop update for a bundled plugin without a package download', async () => {
  vi.spyOn(api, 'get').mockImplementation(async (url) =>
    response(
      url.includes('/codey/')
        ? {
            extension: { ...entry, distribution: 'bundled', kind: 'plugin' },
            releases: [release],
          }
        : ''
    )
  )
  await openCatalog('/products/codey/market/demo')
  expect(
    await screen.findByText('CodeY → Settings → Plugins → Explore')
  ).toBeVisible()
  expect(screen.getByText(/Update CodeY/)).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Download package' })).toBeNull()
})

it('keeps a keyboard-accessible retry after a failed detail load and hides downloads when revoked', async () => {
  let available = false
  vi.spyOn(api, 'get').mockImplementation(async (url) => {
    if (!url.includes('/codey/')) return response('')
    if (!available) throw new Error('offline')
    return response({
      extension: { ...entry, kind: 'skill' },
      releases: [{ ...release, payload: { format: 'skill-zip' } }],
    })
  })
  const post = vi.spyOn(api, 'post').mockResolvedValue({
    data: { success: false, code: 'release-revoked', message: 'revoked' },
  })
  const user = userEvent.setup()
  await openCatalog('/products/codey/market/demo')
  const retry = await screen.findByRole(
    'button',
    { name: /retry|try again/i },
    { timeout: 3000 }
  )
  available = true
  retry.focus()
  await user.keyboard('{Enter}')
  await user.click(
    await screen.findByRole('button', { name: 'Download package' })
  )
  expect(
    await screen.findByText('This release has been revoked.')
  ).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Download package' })).toBeNull()
  expect(post).toHaveBeenCalledWith(
    '/api/codey/market/v1/releases/rel_demo/download',
    {},
    expect.anything()
  )
})
it('clears an empty filtered result using the keyboard and returns to the first page', async () => {
  vi.spyOn(api, 'get').mockImplementation(async (url, config) => {
    if (!url.includes('/codey/')) return response('')
    return response(
      !(config?.params as { q?: string })?.q
        ? page
        : { ...page, total: 0, items: [] }
    )
  })
  const router = await openCatalog(
    '/products/codey/market?type=mcp&q=missing&page=2'
  )
  const clear = await screen.findByRole('button', { name: 'Clear filters' })
  clear.focus()
  await userEvent.keyboard('{Enter}')
  expect(
    await screen.findByRole('link', { name: /Search documents/ })
  ).toBeVisible()
  expect(router.state.location.search.q).toBeUndefined()
  expect(router.state.location.search.page).toBe(1)
})
it('explains that the marketplace is offline instead of blaming the network', async () => {
  vi.spyOn(api, 'get').mockImplementation(async (url) => {
    if (!url.includes('/codey/')) return response('')
    throw {
      isAxiosError: true,
      response: {
        status: 503,
        data: {
          success: false,
          code: 'market-offline',
          message: 'marketplace is not configured',
        },
      },
    }
  })
  await openCatalog('/products/codey/market')
  expect(
    await screen.findByText('The extension marketplace is offline')
  ).toBeVisible()
  expect(screen.queryByText('The marketplace could not be loaded')).toBeNull()
})
it('shows a not-found message when a listing has been unlisted or removed', async () => {
  vi.spyOn(api, 'get').mockImplementation(async (url) => {
    if (!url.includes('/codey/')) return response('')
    throw {
      isAxiosError: true,
      response: {
        status: 404,
        data: { success: false, code: 'not-found', message: 'missing' },
      },
    }
  })
  await openCatalog('/products/codey/market/gone')
  expect(await screen.findByText('Extension not found')).toBeVisible()
  expect(
    screen.getByText('It may have been unpublished or removed.')
  ).toBeVisible()
  expect(screen.queryByText('This extension could not be loaded')).toBeNull()
})
