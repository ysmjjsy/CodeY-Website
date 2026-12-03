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
 * Conversion-brand contract for the subscription purchase dialog: the
 * epay pay button is the dialog's single vermilion conversion CTA, the
 * provider-method and balance buttons stay quiet outline, and the amount
 * due never wears the brand primary color.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { expect, test, vi } from 'vitest'

import { SubscriptionPurchaseDialog } from '../components/dialogs/subscription-purchase-dialog'
import type { PlanRecord } from '../types'

const planRecord = {
  plan: {
    id: 3,
    title: 'Starter',
    subtitle: 'For individual builders',
    price_amount: 10,
    currency: 'USD',
    duration_unit: 'month',
    duration_value: 1,
    custom_seconds: 0,
    total_amount: 5000000,
    quota_reset_period: 'monthly',
    quota_reset_custom_seconds: 0,
    max_purchase_per_user: 0,
  },
} as PlanRecord

function renderPurchaseDialog(extraProps: Record<string, unknown> = {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
  return render(
    <SubscriptionPurchaseDialog
      open
      onOpenChange={vi.fn()}
      plan={planRecord}
      enableOnlineTopUp
      epayMethods={[{ type: 'alipay', name: 'Alipay' }]}
      userQuota={0}
      {...extraProps}
    />,
    { wrapper }
  )
}

test('the epay pay button is the purchase dialog conversion CTA', () => {
  renderPurchaseDialog()

  expect(screen.getByRole('button', { name: 'Pay' })).toHaveClass(
    'cg-btn-brand'
  )
  expect(document.querySelectorAll('.cg-btn-brand')).toHaveLength(1)
})

test('provider-method buttons stay quiet outline, never brand', () => {
  renderPurchaseDialog({
    enableStripe: true,
    enableCreem: true,
    enableWaffoPancake: true,
    plan: {
      plan: {
        ...planRecord.plan,
        stripe_price_id: 'price_1',
        creem_product_id: 'prod_1',
        waffo_pancake_product_id: 'wp_1',
      },
    } as PlanRecord,
  })

  for (const name of ['Stripe', 'Creem', 'Waffo Pancake', 'Pay with Balance']) {
    expect(screen.getByRole('button', { name })).not.toHaveClass('cg-btn-brand')
  }
})

test('the amount due renders without the brand primary color', () => {
  renderPurchaseDialog()

  const amount = screen.getByText('$10.00')
  expect(amount).not.toHaveClass('text-primary')
})
