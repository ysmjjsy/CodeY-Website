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
import { render, screen } from '@testing-library/react'
import { describe, expect, test } from 'vitest'

import { PriceFigure } from '../price-figure'

describe('PriceFigure', () => {
  test('shows the amount, its unit, and what the money buys', () => {
    render(
      <PriceFigure
        items={[
          { label: 'Input', amount: '$0.03', unit: '1M tokens' },
          {
            label: 'From',
            amount: '$1',
            note: '60% of the platform price',
          },
        ]}
        caption='Current period price'
      />
    )

    expect(screen.getByText('Input')).toBeVisible()
    expect(screen.getByText('$0.03').parentElement).toHaveTextContent(
      /\$0\.03\s*\/\s*1M tokens/
    )
    expect(screen.getByText('60% of the platform price')).toBeVisible()
    expect(screen.getByText('Current period price')).toBeVisible()
  })

  test('right-aligns a ledger column', () => {
    const { container } = render(
      <PriceFigure align='end' items={[{ label: 'Output', amount: '$0.15' }]} />
    )

    expect(container.firstChild).toHaveClass('items-end')
  })
})
