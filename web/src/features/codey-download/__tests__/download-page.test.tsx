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
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { STATUS_QUERY_KEY } from '@/lib/status-query'
import { useSystemConfigStore } from '@/stores/system-config-store'

import { fetchLatestRelease, parseRelease, RELEASES_API_URL } from '../api'
import { CodeyDownloadPage } from '../components/download-page'

vi.mock('../api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api')>()
  return { ...actual, fetchLatestRelease: vi.fn() }
})

const PAYLOAD = {
  tag_name: 'v0.3.2',
  published_at: '2026-08-04T07:12:12Z',
  html_url: 'https://github.com/ysmjjsy/CodeY-Releases/releases/tag/v0.3.2',
  assets: [
    {
      name: 'CodeY_0.3.2_aarch64.dmg',
      size: 630_749_216,
      browser_download_url: 'https://example.test/aarch64.dmg',
    },
    {
      name: 'CodeY_0.3.2_aarch64.dmg.sig',
      size: 404,
      browser_download_url: 'https://example.test/aarch64.dmg.sig',
    },
    {
      name: 'CodeY_0.3.2_x64.dmg',
      size: 660_507_860,
      browser_download_url: 'https://example.test/x64.dmg',
    },
    {
      name: 'CodeY_0.3.2_x64-setup.exe',
      size: 207_810_300,
      browser_download_url: 'https://example.test/x64-setup.exe',
    },
    {
      name: 'CodeY_0.3.2_amd64.AppImage',
      size: 368_790_008,
      browser_download_url: 'https://example.test/amd64.AppImage',
    },
  ],
}

async function renderPage() {
  const root = createRootRoute({ component: CodeyDownloadPage })
  const router = createRouter({
    routeTree: root,
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  useSystemConfigStore.getState().setLoading(false)
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  client.setQueryData(STATUS_QUERY_KEY, { system_name: 'Demo' })
  await router.load()
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
}

describe('the CodeY download page', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('shows the current release and every platform from the release assets', async () => {
    vi.mocked(fetchLatestRelease).mockResolvedValue(parseRelease(PAYLOAD))

    await renderPage()
    await waitFor(() => { expect(vi.mocked(fetchLatestRelease)).toHaveBeenCalled() })

    await screen.findByRole('heading', {
      name: 'CodeY_0.3.2_x64.dmg',
    })
    expect(screen.getByText('v0.3.2')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Download package' })).toHaveAttribute(
      'href',
      'https://example.test/x64.dmg'
    )
    expect(screen.getByRole('heading', { name: 'macOS' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Windows' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Linux' })).toBeTruthy()
    expect(RELEASES_API_URL).toBe(
      'https://api.github.com/repos/ysmjjsy/CodeY-Releases/releases/latest'
    )
  })

  it('keeps the GitHub fallback visible when release details fail', async () => {
    vi.mocked(fetchLatestRelease).mockRejectedValue(new Error('offline'))
    await renderPage()

    expect(
      await screen.findByText(/Release details are unavailable/)
    ).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Open GitHub Releases' })).toHaveAttribute(
      'href',
      'https://github.com/ysmjjsy/CodeY-Releases/releases/latest'
    )
  })
})
