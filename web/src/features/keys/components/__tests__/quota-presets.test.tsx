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
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'

import {
  DEFAULT_CURRENCY_CONFIG,
  useSystemConfigStore,
} from '@/stores/system-config-store'

const { createInstance } = await import('i18next')
const { I18nextProvider, initReactI18next } = await import('react-i18next')
const { QueryClient, QueryClientProvider } =
  await import('@tanstack/react-query')
const { api } = await import('@/lib/api')
const { ApiKeysProvider } = await import('../api-keys-provider')
const { ApiKeysMutateDrawer } = await import('../api-keys-mutate-drawer')

const i18n = createInstance()
await i18n.use(initReactI18next).init({
  lng: 'en',
  resources: { en: { translation: {} } },
})

type ApiMethod = (url: string, data?: unknown) => Promise<{ data: unknown }>
type MockableApi = {
  get: ApiMethod
  post: ApiMethod
}

const apiClient = api as unknown as MockableApi
const originalGet = apiClient.get
const originalPost = apiClient.post
let renderedClient: InstanceType<typeof QueryClient> | null = null

function installApiFixtures(
  createdPayloads: Array<Record<string, unknown>>,
  statusData: Record<string, unknown> = {}
) {
  apiClient.get = async (url) => {
    switch (url) {
      case '/api/status':
        return {
          data: { data: { default_use_auto_group: false, ...statusData } },
        }
      case '/api/user/models':
        return { data: { success: true, data: [] } }
      case '/api/user/self/groups':
        return {
          data: {
            success: true,
            data: {
              default: { desc: 'Standard access', ratio: 1 },
            },
          },
        }
      case '/api/token/auto-groups':
        return {
          data: {
            success: true,
            data: { groups: [], max_count: 3 },
          },
        }
      default:
        throw new Error(`Unexpected GET ${url}`)
    }
  }
  apiClient.post = async (url, data) => {
    expect(url).toBe('/api/token/')
    createdPayloads.push(data as Record<string, unknown>)
    return { data: { success: true, data: {} } }
  }
}

async function renderCreateDrawer(): Promise<void> {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  renderedClient = queryClient

  render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <ApiKeysProvider>
          <ApiKeysMutateDrawer open onOpenChange={() => undefined} />
        </ApiKeysProvider>
      </I18nextProvider>
    </QueryClientProvider>
  )
  await waitFor(
    () => {
      const saveButton = screen
        .queryAllByRole<HTMLButtonElement>('button')
        .find((candidate) => candidate.textContent?.includes('Save changes'))
      expect(saveButton).toBeEnabled()
    },
    { timeout: 1500 }
  )
}

/** Turn off unlimited quota so the amount field and the presets appear. */
async function enableLimitedQuota(): Promise<void> {
  const unlimitedSwitch = await screen.findByRole('switch', {
    name: 'Unlimited Quota',
  })
  expect(unlimitedSwitch).toBeChecked()
  fireEvent.click(unlimitedSwitch)
  expect(unlimitedSwitch).not.toBeChecked()
}

function quotaPresetGroup(): HTMLElement {
  return screen.getByRole('group', { name: 'Quota presets' })
}

function enterName(name: string): void {
  const label = [...document.querySelectorAll<HTMLLabelElement>('label')].find(
    (candidate) => candidate.textContent?.trim() === 'Name'
  )
  if (!label?.control) throw new Error('Expected the Name input')
  fireEvent.input(label.control, { target: { value: name } })
}

function save(): void {
  const saveButton = screen
    .queryAllByRole<HTMLButtonElement>('button')
    .find((candidate) => candidate.textContent?.includes('Save changes'))
  if (!saveButton) throw new Error('Expected the Save changes button')
  fireEvent.click(saveButton)
}

afterEach(() => {
  apiClient.get = originalGet
  apiClient.post = originalPost
  localStorage.clear()
  useSystemConfigStore
    .getState()
    .setConfig({ currency: { ...DEFAULT_CURRENCY_CONFIG } })
  if (renderedClient) {
    renderedClient.clear()
    renderedClient = null
  }
})

describe('API keys mutate drawer quota presets', () => {
  test('currency mode offers display-currency chips whose click writes the amount and marks the exact match', async () => {
    const createdPayloads: Array<Record<string, unknown>> = []
    installApiFixtures(createdPayloads)
    await renderCreateDrawer()
    await enableLimitedQuota()

    const group = quotaPresetGroup()
    expect(within(group).getAllByRole('button')).toHaveLength(3)
    for (const label of ['$10', '$50', '$200']) {
      expect(within(group).getByRole('button', { name: label })).toBeVisible()
    }
    // The create default is 10 display units, so the lowest chip starts pressed.
    expect(within(group).getByRole('button', { name: '$10' })).toHaveAttribute(
      'aria-pressed',
      'true'
    )

    fireEvent.click(within(group).getByRole('button', { name: '$50' }))
    expect(within(group).getByRole('button', { name: '$50' })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
    expect(within(group).getByRole('button', { name: '$10' })).toHaveAttribute(
      'aria-pressed',
      'false'
    )

    enterName('preset-key')
    save()
    await waitFor(() => expect(createdPayloads).toHaveLength(1))
    // 50 USD at 500,000 quota units per USD.
    expect(createdPayloads[0]?.remain_quota).toBe(50 * 500000)
    expect(createdPayloads[0]?.unlimited_quota).toBe(false)
  })

  test('typing a custom amount releases every preset chip', async () => {
    installApiFixtures([])
    await renderCreateDrawer()
    await enableLimitedQuota()

    const group = quotaPresetGroup()
    const amountInput = screen.getByRole('spinbutton', {
      name: /^Quota/,
    }) as HTMLInputElement
    fireEvent.input(amountInput, { target: { value: '13' } })
    for (const button of within(group).getAllByRole('button')) {
      expect(button).toHaveAttribute('aria-pressed', 'false')
    }
  })

  test('token mode presets use token magnitudes and pass through unscaled', async () => {
    useSystemConfigStore.getState().setConfig({
      currency: { ...DEFAULT_CURRENCY_CONFIG, quotaDisplayType: 'TOKENS' },
    })
    const createdPayloads: Array<Record<string, unknown>> = []
    installApiFixtures(createdPayloads, { quota_display_type: 'TOKENS' })
    await renderCreateDrawer()
    await enableLimitedQuota()

    const group = quotaPresetGroup()
    for (const label of ['100K', '500K', '2M']) {
      expect(within(group).getByRole('button', { name: label })).toBeVisible()
    }
    fireEvent.click(within(group).getByRole('button', { name: '500K' }))
    expect(within(group).getByRole('button', { name: '500K' })).toHaveAttribute(
      'aria-pressed',
      'true'
    )

    enterName('token-preset-key')
    save()
    await waitFor(() => expect(createdPayloads).toHaveLength(1))
    // Token mode writes raw quota units: no per-USD scaling.
    expect(createdPayloads[0]?.remain_quota).toBe(500000)
  })

  test('the presets disappear while unlimited quota is on', async () => {
    installApiFixtures([])
    await renderCreateDrawer()
    await enableLimitedQuota()
    expect(
      screen.queryByRole('group', { name: 'Quota presets' })
    ).not.toBeNull()

    fireEvent.click(screen.getByRole('switch', { name: 'Unlimited Quota' }))
    expect(screen.queryByRole('group', { name: 'Quota presets' })).toBeNull()
  })
})
