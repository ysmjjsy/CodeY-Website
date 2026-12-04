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
import { describe, expect, it } from 'vitest'

import type { PricingModel, PricingVendor } from '@/features/pricing/types'

import { VendorMarquee } from '../vendor-marquee'

function vendor(id: number, name: string): PricingVendor {
  return { id, name }
}

function model(name: string, vendorId: number): PricingModel {
  return { model_name: name, vendor_id: vendorId } as PricingModel
}

describe('VendorMarquee roster honesty', () => {
  it('orders vendor names by carried model count, most first', () => {
    render(
      <VendorMarquee
        vendors={[vendor(1, 'Alpha'), vendor(2, 'Beta'), vendor(3, 'Gamma')]}
        models={[
          model('a1', 1),
          model('b1', 2),
          model('b2', 2),
          model('b3', 2),
          model('g1', 3),
          model('g2', 3),
        ]}
      />
    )

    // The assistive-tech summary is the roster read exactly once,
    // most-models-first — the same ordering rule as the market chips.
    const summary = document.querySelector('.sr-only')
    expect(summary?.textContent).toBe('Beta · Gamma · Alpha')
  })

  it('renders the static non-looping strip when the catalog is too sparse to loop seamlessly', () => {
    const { container } = render(
      <VendorMarquee
        vendors={[vendor(1, 'Alpha'), vendor(2, 'Beta')]}
        models={[model('a1', 1), model('b1', 2)]}
      />
    )

    // Fewer than 8 entries cannot fill a seamless loop; the strip must
    // degrade to a single static row rather than scroll gaps past the reader.
    expect(container.querySelector('.hl-vendor-marquee.static')).not.toBeNull()
    expect(container.querySelector('.hl-vm-track')).toBeNull()
    expect(container.querySelectorAll('.hl-vm-strip')).toHaveLength(1)
  })

  it('duplicates the track for the seamless loop when the catalog is wide enough, marking every copy aria-hidden', () => {
    const vendors = Array.from({ length: 9 }, (_, i) =>
      vendor(i + 1, `Vendor${i + 1}`)
    )
    const models = vendors.map((v) => model(`m${v.id}`, v.id))
    const { container } = render(
      <VendorMarquee vendors={vendors} models={models} />
    )

    const track = container.querySelector('.hl-vm-track')
    expect(track).not.toBeNull()
    const strips = container.querySelectorAll('.hl-vm-strip')
    expect(strips).toHaveLength(2)
    for (const strip of strips) {
      expect(strip.getAttribute('aria-hidden')).toBe('true')
    }
    expect(container.querySelector('.hl-vendor-marquee.static')).toBeNull()
  })

  it('drops vendors that carry no quotable models rather than listing empty names', () => {
    render(
      <VendorMarquee
        vendors={[vendor(1, 'Alpha'), vendor(2, 'Empty')]}
        models={[model('a1', 1)]}
      />
    )

    expect(screen.queryByText('Empty')).toBeNull()
    expect(document.querySelector('.sr-only')?.textContent).toBe('Alpha')
  })

  it('renders nothing at all when no vendor carries models', () => {
    const { container } = render(
      <VendorMarquee vendors={[vendor(1, 'Alpha')]} models={[]} />
    )
    expect(container.firstChild).toBeNull()
  })
})
