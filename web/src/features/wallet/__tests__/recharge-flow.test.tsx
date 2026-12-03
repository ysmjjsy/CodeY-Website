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
 * Integration coverage for the wireframe recharge flow: method chips
 * select (never pay), the brand pay button dispatches directly without
 * a confirmation dialog, and minimum-amount rules disable the button —
 * including when the amount is edited AFTER a method was selected.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { beforeEach, expect, it, vi } from 'vitest'

import { api } from '@/lib/api'

import { Wallet } from '../index'

const TOPUP_INFO = {
  enable_online_topup: true,
  enable_stripe_topup: true,
  enable_waffo_topup: false,
  enable_waffo_pancake_topup: false,
  enable_creem_topup: false,
  pay_methods: [
    { name: 'Alipay', type: 'alipay', min_topup: 0 },
    { name: 'Stripe', type: 'stripe', min_topup: 50 },
  ],
  min_topup: 10,
  stripe_min_topup: 1,
  amount_options: [10, 50, 100],
  discount: {},
  payment_compliance_confirmed: true,
}

const USER = {
  quota: 5000000,
  used_quota: 0,
  request_count: 0,
  aff_quota: 0,
}

function getSpy() {
  return vi.spyOn(api, 'get').mockImplementation((url: string) => {
    if (url === '/api/user/topup/info') {
      return Promise.resolve({ data: { success: true, data: TOPUP_INFO } })
    }
    if (url === '/api/user/self') {
      return Promise.resolve({ data: { success: true, data: USER } })
    }
    return Promise.resolve({ data: { success: true, data: null } })
  })
}

function postSpy() {
  return vi.spyOn(api, 'post').mockImplementation((url: string) => {
    if (
      url === '/api/user/amount' ||
      url === '/api/user/stripe/amount' ||
      url === '/api/user/waffo/amount'
    ) {
      return Promise.resolve({ data: { success: true, data: '7.30' } })
    }
    // Deliberately no url/pay_link: the dispatch assertion targets the
    // request payload, not the provider redirect handoff.
    return Promise.resolve({ data: { success: true, data: {} } })
  })
}

function renderWallet() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  return render(<Wallet embedded />, { wrapper })
}

function postsTo(spy: ReturnType<typeof postSpy>, url: string) {
  return spy.mock.calls.filter((call) => call[0] === url)
}

beforeEach(() => {
  vi.restoreAllMocks()
  window.localStorage.clear()
})

it('selecting a payment chip only recalculates and never fires a payment request', async () => {
  const get = getSpy()
  const post = postSpy()
  const user = userEvent.setup()
  renderWallet()

  // The server's default (first) method starts pressed.
  const alipay = await screen.findByRole('button', { name: 'Alipay' })
  expect(alipay).toHaveAttribute('aria-pressed', 'true')
  await screen.findByRole('button', { name: /^Pay 7.3/ })

  // Raise the amount past Stripe's per-method minimum so it can be picked.
  await user.click(screen.getByRole('button', { name: /^50 / }))
  await user.click(screen.getByRole('button', { name: 'Stripe' }))

  const stripe = screen.getByRole('button', { name: 'Stripe' })
  expect(stripe).toHaveAttribute('aria-pressed', 'true')
  expect(alipay).toHaveAttribute('aria-pressed', 'false')

  // Selection recalculates against Stripe's own endpoint…
  expect(postsTo(post, '/api/user/stripe/amount').length).toBeGreaterThan(0)
  // …but no payment request of any kind has fired.
  expect(postsTo(post, '/api/user/pay')).toHaveLength(0)
  expect(postsTo(post, '/api/user/stripe/pay')).toHaveLength(0)
  expect(get).toHaveBeenCalled()
})

it('the pay button dispatches the selected method without a confirmation dialog', async () => {
  const post = postSpy()
  getSpy()
  const user = userEvent.setup()
  renderWallet()

  const payButton = await screen.findByRole('button', { name: /^Pay 7.3/ })
  await user.click(payButton)

  await vi.waitFor(() => {
    expect(postsTo(post, '/api/user/pay')).toHaveLength(1)
  })
  expect(postsTo(post, '/api/user/pay')[0][1]).toMatchObject({
    amount: 10,
    payment_method: 'alipay',
  })
  // The old flow's review step is gone: nothing asks for confirmation.
  expect(screen.queryByText('Confirm Payment')).toBeNull()
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('disables payment when a custom amount drops below the selected method minimum', async () => {
  getSpy()
  postSpy()
  const user = userEvent.setup()
  renderWallet()

  // Raise the amount above Stripe's 50 minimum, select Stripe, then drop
  // the amount back down — the selection survives but paying must not.
  await screen.findByRole('button', { name: /^Pay 7.3/ })
  await user.click(screen.getByRole('button', { name: /^50 / }))
  await user.click(screen.getByRole('button', { name: 'Stripe' }))

  const amountInput = screen.getByLabelText('Custom Amount')
  await user.clear(amountInput)
  await user.type(amountInput, '10')

  await vi.waitFor(() => {
    expect(screen.getByRole('button', { name: /^Pay/ })).toBeDisabled()
  })
  expect(screen.getByRole('button', { name: /Stripe/ })).toHaveAttribute(
    'aria-disabled',
    'true'
  )
})

it('disables payment below the global minimum and never dispatches', async () => {
  const post = postSpy()
  getSpy()
  const user = userEvent.setup()
  renderWallet()

  await screen.findByRole('button', { name: /^Pay 7.3/ })
  const amountInput = screen.getByLabelText('Custom Amount')
  await user.clear(amountInput)
  await user.type(amountInput, '5')

  await vi.waitFor(() => {
    expect(screen.getByRole('button', { name: /^Pay/ })).toBeDisabled()
  })
  expect(postsTo(post, '/api/user/pay')).toHaveLength(0)
})

it('unpresses every tier chip once the amount is edited by hand', async () => {
  getSpy()
  postSpy()
  const user = userEvent.setup()
  renderWallet()

  const tier = await screen.findByRole('button', { name: /^50 / })
  await user.click(tier)
  expect(tier).toHaveAttribute('aria-pressed', 'true')

  const amountInput = screen.getByLabelText('Custom Amount')
  await user.type(amountInput, '7')

  expect(screen.getByRole('button', { name: /^50 / })).toHaveAttribute(
    'aria-pressed',
    'false'
  )
})
