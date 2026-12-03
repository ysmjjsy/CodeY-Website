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
import { render, screen, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'

import { api } from '@/lib/api'

import type {
  PackageChannelTestItem,
  PendingReview,
} from '../../token-package/types'
import { PackageReviews } from '../index'

const baseReview: PendingReview = {
  seller_user_id: 9,
  seller_name: 'qingyou',
  package: {
    id: 3,
    seller_user_id: 9,
    seller_name: 'qingyou',
    billing_mode: 'balance',
    title: 'Claude coding bundle',
    subtitle: '',
    description: '',
    status: 'listed',
    active_version_id: 41,
    degraded: false,
    created_at: 1763424000,
    updated_at: 1763424000,
  },
  version: {
    id: 44,
    package_id: 3,
    version_no: 4,
    status: 'pending_review',
    models: [{ model: 'claude-opus-5-5', multiplier: 0.82 }],
    skus: [],
    submitted_at: 1763424000,
    reviewed_by: 0,
    reviewed_at: 0,
    review_note: '',
    created_at: 1763424000,
  },
}

function reviewWithResults(results: PackageChannelTestItem[]): PendingReview {
  return {
    ...baseReview,
    version: {
      ...baseReview.version,
      test_report: {
        checked_at: 1763424000,
        passed: false,
        results,
        fail_reasons: null,
      },
    },
  }
}

function renderReviews(items: PendingReview[]) {
  vi.spyOn(api, 'get').mockImplementation(async (url) => {
    if (url === '/api/user/package-reviews') {
      return { data: { success: true, data: { items, total: items.length } } }
    }
    throw new Error(`unexpected request ${String(url)}`)
  })
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <PackageReviews />
    </QueryClientProvider>
  )
}

afterEach(() => {
  vi.restoreAllMocks()
})

test('a pending version wears the warning review badge, never the default fill', async () => {
  renderReviews([baseReview])

  const pill = (await screen.findByText('Pending review')).closest(
    '[data-slot="badge"]'
  )
  // data-variant is the badge component's own state attribute contract.
  expect(pill).toHaveAttribute('data-variant', 'warning')
})

test('connectivity rows carry channel, latency and the returned model when the report has them', async () => {
  renderReviews([
    reviewWithResults([
      {
        channel_id: 7,
        channel_name: 'prod-east',
        model: 'claude-opus-5-5',
        success: false,
        model_mismatch: true,
        returned_model: 'gpt-5.1-cheap',
        latency_ms: 412.4,
      },
    ]),
  ])

  const row = (await screen.findByText('claude-opus-5-5')).closest('li')
  expect(row).not.toBeNull()
  const view = within(row as HTMLElement)
  expect(view.getByText('Returned a different model')).toBeVisible()
  expect(view.getByText('gpt-5.1-cheap')).toBeVisible()
  expect(view.getByText(/412ms/)).toBeVisible()
  expect(view.getByText(/prod-east/)).toBeVisible()
})

test('connectivity rows fall back to the channel id when no name is returned', async () => {
  renderReviews([
    reviewWithResults([
      {
        channel_id: 12,
        model: 'claude-sonnet-5-5',
        success: true,
      },
    ]),
  ])

  const row = (await screen.findByText('claude-sonnet-5-5')).closest('li')
  const view = within(row as HTMLElement)
  expect(view.getByText('OK')).toBeVisible()
  expect(view.getByText(/Channel #12/)).toBeVisible()
})

test('rows without mismatch data render no substitution evidence', async () => {
  renderReviews([
    reviewWithResults([
      {
        channel_id: 7,
        channel_name: 'prod-east',
        model: 'claude-sonnet-5-5',
        success: true,
        latency_ms: 96,
      },
    ]),
  ])

  expect(
    screen.queryByText('Returned a different model')
  ).not.toBeInTheDocument()
  const row = (await screen.findByText('claude-sonnet-5-5')).closest('li')
  expect(within(row as HTMLElement).getByText(/96ms/)).toBeVisible()
})

test('substituted models are pinned ahead of passing rows in the same report', async () => {
  renderReviews([
    reviewWithResults([
      {
        channel_id: 7,
        model: 'claude-sonnet-5-5',
        success: true,
      },
      {
        channel_id: 7,
        model: 'claude-opus-5-5',
        success: false,
        model_mismatch: true,
        returned_model: 'cheap-copy',
      },
    ]),
  ])

  await screen.findByText('cheap-copy')
  const checkSection = screen.getByText(/^Connection check/).parentElement
  const rows = within(checkSection as HTMLElement).getAllByRole('listitem')
  expect(rows).toHaveLength(2)
  expect(rows[0]).toHaveTextContent('claude-opus-5-5')
  expect(rows[1]).toHaveTextContent('claude-sonnet-5-5')
})
