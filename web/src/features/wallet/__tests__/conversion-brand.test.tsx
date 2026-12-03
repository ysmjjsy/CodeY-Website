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
 * Conversion-brand contract: each wallet payment surface carries exactly
 * one vermilion conversion CTA (cg-btn-brand), and non-conversion content
 * like prices never wears the brand primary color.
 */
import { render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

import { CreemProductsSection } from '../components/creem-products-section'
import { CreemConfirmDialog } from '../components/dialogs/creem-confirm-dialog'
import { RechargeFormCard } from '../components/recharge-form-card'
import type { CreemProduct } from '../types'

const creemProduct: CreemProduct = {
  name: 'Starter Pack',
  productId: 'prod_1',
  price: 1000,
  quota: 500000,
  currency: 'USD',
}

function renderRechargeForm() {
  return render(
    <RechargeFormCard
      topupInfo={{
        enable_online_topup: true,
        enable_stripe_topup: false,
        stripe_min_topup: 1,
        pay_methods: [{ name: 'Alipay', type: 'alipay', min_topup: 0 }],
        min_topup: 1,
        amount_options: [],
        discount: {},
      }}
      presetAmounts={[]}
      selectedPreset={null}
      topupAmount={10}
      paymentAmount={7.3}
      calculating={false}
      selectedPaymentMethod={{ name: 'Alipay', type: 'alipay', min_topup: 0 }}
      selectedWaffoMethodIndex={null}
      onPaymentMethodSelect={vi.fn()}
      onPay={vi.fn()}
      paying={false}
      redemptionCode=''
      redeeming={false}
      onSelectPreset={vi.fn()}
      onTopupAmountChange={vi.fn()}
      onRedemptionCodeChange={vi.fn()}
      onRedeem={vi.fn()}
    />
  )
}

it('the recharge pay button is the single brand conversion CTA on the form', () => {
  renderRechargeForm()

  const payButton = screen.getByRole('button', { name: /^Pay/ })
  expect(payButton).toHaveClass('cg-btn-brand')
  expect(document.querySelectorAll('.cg-btn-brand')).toHaveLength(1)
})

it('the redeem button next to it stays structural ink, not brand', () => {
  renderRechargeForm()

  expect(screen.getByRole('button', { name: 'Redeem' })).not.toHaveClass(
    'cg-btn-brand'
  )
})

it('the creem confirm payment button is the dialog conversion CTA', () => {
  render(
    <CreemConfirmDialog
      open
      onOpenChange={vi.fn()}
      onConfirm={vi.fn()}
      product={creemProduct}
      processing={false}
    />
  )

  const confirm = screen.getByRole('button', { name: 'Confirm Payment' })
  expect(confirm).toHaveClass('cg-btn-brand')
  expect(screen.getByRole('button', { name: 'Cancel' })).not.toHaveClass(
    'cg-btn-brand'
  )
})

it('creem product prices render in foreground, not the brand primary', () => {
  render(
    <CreemProductsSection products={[creemProduct]} onProductSelect={vi.fn()} />
  )

  const price = screen.getByText('$1000.00')
  expect(price).toHaveClass('text-foreground')
  expect(price).not.toHaveClass('text-primary')
})
