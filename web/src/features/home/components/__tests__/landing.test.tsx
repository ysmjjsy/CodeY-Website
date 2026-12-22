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
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

/*
 * Landing contracts for the restored pre-redesign homepage: the buyer
 * conversion path is real in both auth states (market entry, wallet or
 * sign-up gate), the embedded market keeps its full interaction (vendor
 * chips, search, row → quote dialog), the exchange scene carries exactly
 * one active route, publishing stays structural ink, and the receipt is
 * labeled as an example record.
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
    {
      model_name: 'other-vendor-model',
      vendor_id: 2,
      quota_type: 0,
      model_ratio: 3,
      completion_ratio: 1,
    },
  ],
  vendors: [
    { id: 1, name: 'Anthropic', icon: '', description: '' },
    { id: 2, name: 'OpenAI', icon: '', description: '' },
  ],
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
  const pricingModel = createRoute({
    getParentRoute: () => root,
    path: '/pricing/$modelId/',
  })
  const wallet = createRoute({ getParentRoute: () => root, path: '/wallet' })
  const myChannels = createRoute({
    getParentRoute: () => root,
    path: '/my-channels',
  })
  const docs = createRoute({ getParentRoute: () => root, path: '/docs' })
  const router = createRouter({
    routeTree: root.addChildren([
      landing,
      pricing,
      pricingModel,
      wallet,
      myChannels,
      docs,
    ]),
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

test('the hero market entry is the buyer conversion and links to pricing', async () => {
  await renderLanding()

  const entries = screen.getAllByRole('button', {
    name: /Enter the model market/,
  })
  expect(entries.length).toBeGreaterThan(0)
  expect(entries[0]).toHaveAttribute('href', '/pricing')
})

test('guest top-up opens the sign-up gate with the wallet redirect', async () => {
  await renderLanding()

  await screen.findAllByText('cheap-model')
  const topup = screen.getAllByRole('button', { name: /Top up credit/ })[0]
  await userEvent.click(topup)
  expect(useAuthDialogStore.getState().view).toBe('sign-up')
  expect(useAuthDialogStore.getState().redirectTo).toBe('/wallet')
})

test('signed-in visitors get the wallet link instead of the gate', async () => {
  await renderLanding({ signedIn: true })

  await screen.findAllByText('cheap-model')
  const topups = screen.getAllByRole('button', { name: /Top up credit/ })
  expect(topups[0]).toHaveAttribute('href', '/wallet')
})

test('the hero stats reel announces the live model count', async () => {
  await renderLanding()

  await screen.findAllByText('cheap-model')
  expect(screen.getByText('3 models live')).toBeInTheDocument()
})

test('the exchange scene renders its nodes with exactly one active route', async () => {
  await renderLanding()

  const scene = document.querySelector('.hl-stage')
  expect(scene).not.toBeNull()
  expect(within(scene as HTMLElement).getByText('CLAUDE')).toBeInTheDocument()
  expect(
    within(scene as HTMLElement).getByText('UNIFIED API')
  ).toBeInTheDocument()
  expect(
    within(scene as HTMLElement).getByText('USAGE LEDGER')
  ).toBeInTheDocument()
  const activePaths = document.querySelectorAll('.hl-path.active')
  expect(activePaths.length).toBe(1)
})

test('the exchange core shows a single brand logo with routes stopping at the boundary', async () => {
  await renderLanding()

  const core = document.querySelector('.hl-core')
  expect(core).not.toBeNull()
  expect(core?.querySelector('.hl-core-hex')).toBeNull()
  expect(core?.querySelectorAll('img')).toHaveLength(1)
  expect(core?.querySelector('img.hl-core-mark')).toHaveAttribute(
    'src',
    '/codeguys.png'
  )
  expect(within(core as HTMLElement).queryByText('CODEGUYS')).toBeNull()
  expect(document.querySelectorAll('.hl-port')).toHaveLength(5)

  const homeStyles = await readFile(
    resolve(process.cwd(), 'src/styles/home-landing.css'),
    'utf8'
  )
  expect(homeStyles).toContain('isolation: isolate')
  expect(homeStyles).toContain('.hl-core-mark')
  expect(homeStyles).toContain('object-fit: cover')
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

test('the market lists the cheapest models first and links to pricing', async () => {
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

test('vendor chips are driven by the live vendor list and narrow the rows', async () => {
  await renderLanding()

  await screen.findAllByText('cheap-model')
  const chip = screen.getByRole('button', { name: 'OpenAI' })
  expect(chip).toHaveAttribute('aria-pressed', 'false')
  await userEvent.click(chip)
  expect(chip).toHaveAttribute('aria-pressed', 'true')

  expect(screen.getByText('other-vendor-model')).toBeInTheDocument()
  expect(screen.queryByText('expensive-model')).not.toBeInTheDocument()
})

test('searching a term with no matches shows the empty state, clearing restores rows', async () => {
  await renderLanding()

  await screen.findAllByText('cheap-model')
  await userEvent.click(screen.getByRole('button', { name: 'Search' }))
  const input = screen.getByRole('searchbox', {
    name: 'Search a model or provider',
  })
  await userEvent.type(input, 'nothing-matches-this')

  expect(await screen.findByText('No matching models')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
  expect(await screen.findAllByText('cheap-model')).not.toHaveLength(0)
})

test('a market row opens the quote dialog, and its top-up gates guests to sign-up', async () => {
  await renderLanding()

  const row = (await screen.findAllByText('cheap-model'))[0].closest('tr')
  expect(row).not.toBeNull()
  await userEvent.click(row as HTMLElement)

  const dialog = await screen.findByRole('dialog')
  expect(within(dialog).getByText('Model quote')).toBeInTheDocument()
  expect(
    within(dialog).getByText('Sample cost at 20K input / 4K output')
  ).toBeInTheDocument()

  await userEvent.click(
    within(dialog).getByRole('button', { name: 'Top up then call' })
  )
  expect(useAuthDialogStore.getState().view).toBe('sign-up')
})

test('the billing receipt is labeled as an example record', async () => {
  await renderLanding()

  await screen.findAllByText('cheap-model')
  const ledger = document.querySelector('.hl-ledger')
  expect(ledger).not.toBeNull()
  expect(
    within(ledger as HTMLElement).getByText('Example record')
  ).toBeInTheDocument()
  expect(
    within(ledger as HTMLElement).getByText('This call cost')
  ).toBeInTheDocument()
})

test('guests see the sign-in guidance inside the wallet card', async () => {
  await renderLanding()

  expect(
    await screen.findByText('Sign in to see your balance and top up for real.')
  ).toBeInTheDocument()
  await userEvent.click(
    screen.getByRole('button', { name: 'Sign in and top up' })
  )
  expect(useAuthDialogStore.getState().view).toBe('sign-up')
})

test('the provider stepper switches the linked story and listing state', async () => {
  await renderLanding()

  await userEvent.click(screen.getByRole('button', { name: /Set pricing/ }))
  expect(screen.getByText('Make every call’s cost clear.')).toBeInTheDocument()
  expect(screen.getByText('Awaiting review')).toBeInTheDocument()
})

test('publish actions are structural ink and never brand conversion red', async () => {
  await renderLanding()

  const publishButtons = screen.getAllByRole('button', {
    name: /Publish model/,
  })
  expect(publishButtons.length).toBeGreaterThan(0)
  for (const button of publishButtons) {
    expect(button.className).toContain('cg-btn-ink')
  }
})

test('signed-in providers reach my-channels from the publish actions', async () => {
  await renderLanding({ signedIn: true })

  const publish = screen.getAllByRole('button', { name: /Publish model/ })[0]
  expect(publish).toHaveAttribute('href', '/my-channels')
})
