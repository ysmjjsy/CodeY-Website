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
import { render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'

import { api } from '@/lib/api'

import { VerificationReviews } from '../index'

const pendingSubmission = {
  user_id: 5,
  username: 'jiangzhou',
  status: 'pending',
  masked_name: '江*舟',
  provider: 'alipay',
  provider_trace_id: '20261126ab8f2a',
  consent_version: 'v2026-11-18.3',
  seller_group: true,
  updated_at: 1763424000,
}

function renderReviews(
  items: (typeof pendingSubmission)[],
  status: string = 'pending'
) {
  vi.spyOn(api, 'get').mockImplementation(async (url, config) => {
    if (url === '/api/user/verifications') {
      const wanted = (config?.params as { status?: string } | undefined)?.status
      return {
        data: {
          success: true,
          data: { items: wanted === status ? items : [], total: items.length },
        },
      }
    }
    throw new Error(`unexpected request ${String(url)}`)
  })
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <VerificationReviews />
    </QueryClientProvider>
  )
}

afterEach(() => {
  vi.restoreAllMocks()
})

test('a pending submission wears the warning review badge, never the default fill', async () => {
  renderReviews([pendingSubmission])

  const pill = (await screen.findByText('Pending')).closest(
    '[data-slot="badge"]'
  )
  // data-variant is the badge component's own state attribute contract.
  expect(pill).toHaveAttribute('data-variant', 'warning')
})

test('the card shows masked name, provider and trace id in that order', async () => {
  renderReviews([pendingSubmission])

  const card = (await screen.findByText('jiangzhou')).closest(
    '[data-slot="card"]'
  ) as HTMLElement
  expect(card).not.toBeNull()
  expect(card).toHaveTextContent('江*舟')
  expect(card).toHaveTextContent('alipay')
  expect(card).toHaveTextContent('20261126ab8f2a')
  const description = screen
    .getByText('江*舟')
    .closest('[data-slot="card-description"]') as HTMLElement
  expect(description).not.toBeNull()
  const text = description.textContent ?? ''
  const maskedAt = text.indexOf('江*舟')
  const providerAt = text.indexOf('alipay')
  const traceAt = text.indexOf('20261126ab8f2a')
  expect(maskedAt).toBeGreaterThanOrEqual(0)
  expect(maskedAt).toBeLessThan(providerAt)
  expect(providerAt).toBeLessThan(traceAt)
  expect(traceAt).toBeLessThan(text.indexOf('Submitted at'))
})

test('a submission without provider fields renders no dangling separators', async () => {
  renderReviews([
    {
      ...pendingSubmission,
      user_id: 6,
      username: 'guest_chen',
      masked_name: '',
      provider: '',
      provider_trace_id: '',
    },
  ])

  const description = (await screen.findByText('Name hidden')).closest(
    '[data-slot="card-description"]'
  ) as HTMLElement
  expect(description.textContent).toMatch(/^Name hidden · Submitted at /)
})
