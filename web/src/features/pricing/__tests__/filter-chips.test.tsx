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
import { render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { PricingSidebar } from '../components/pricing-sidebar'
import type { PricingModel } from '../types'

function sidebarProps() {
  return {
    quotaTypeFilter: 'all',
    endpointTypeFilter: 'all',
    vendorFilter: 'all',
    groupFilter: 'all',
    tagFilter: 'all',
    onQuotaTypeChange: vi.fn(),
    onEndpointTypeChange: vi.fn(),
    onVendorChange: vi.fn(),
    onGroupChange: vi.fn(),
    onTagChange: vi.fn(),
    vendors: [{ id: 1, name: 'OpenAI', icon: 'OpenAI' }],
    groups: ['default'],
    groupRatios: { default: 1 },
    tags: [],
    hasActiveFilters: false,
    onClearFilters: vi.fn(),
  }
}

const openAiModel: PricingModel = {
  id: 1,
  model_name: 'gpt-test',
  vendor_name: 'OpenAI',
  quota_type: 0,
  model_ratio: 1,
  completion_ratio: 1,
  enable_groups: ['default'],
}

describe('pricing filter chips', () => {
  it('announces the vendor name once even when the vendor icon carries its own title', async () => {
    render(<PricingSidebar {...sidebarProps()} models={[openAiModel]} />)

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^OpenAI\s*1$/ })).toBeVisible()
    })
  })

  it('keeps chip counts at full opacity so they read as clearly as the label', async () => {
    render(<PricingSidebar {...sidebarProps()} models={[openAiModel]} />)

    const chip = await screen.findByRole('button', { name: /OpenAI/ })
    const count = chip.querySelector('span:last-child')
    expect(count?.className ?? '').not.toContain('opacity-')
  })

  it('titles the vendor section distinctly from its all-inclusive chip', () => {
    render(<PricingSidebar {...sidebarProps()} models={[openAiModel]} />)

    expect(screen.getByText('Vendors')).toBeVisible()
  })
})
