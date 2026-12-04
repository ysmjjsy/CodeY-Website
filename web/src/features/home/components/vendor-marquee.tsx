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
 * 供应方名录带 — the homepage marquee. Content honesty ruling: the only
 * truthful ticker this site can run is the live vendor roster (a fake
 * "recent calls" feed would violate the zero-demo-data doctrine). Names
 * are ordered by how many quotable models each vendor carries, same rule
 * as the market filter chips.
 *
 * Motion contract: a pure-CSS infinite translate loop over a doubled
 * track; hover/focus pauses it (WCAG 2.2.2), reduced motion and sparse
 * catalogs (fewer than 8 entries) render a static centered row instead —
 * a marquee wider than its content would show gaps, not continuity.
 * Screen readers get a single compact summary line; the decorative
 * copies are aria-hidden.
 */
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import type { PricingModel, PricingVendor } from '@/features/pricing/types'

/** Below this many entries the strip cannot fill a seamless loop. */
const MARQUEE_MIN_ENTRIES = 8

interface VendorMarqueeProps {
  vendors: PricingVendor[]
  models: PricingModel[]
}

interface VendorEntry {
  id: number
  name: string
}

export function VendorMarquee(props: VendorMarqueeProps) {
  const { t } = useTranslation()

  const entries = useMemo<VendorEntry[]>(() => {
    const counts = new Map<number, number>()
    for (const model of props.models) {
      if (model.vendor_id) {
        counts.set(model.vendor_id, (counts.get(model.vendor_id) ?? 0) + 1)
      }
    }
    return props.vendors
      .filter((vendor) => counts.has(vendor.id))
      .sort((a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0))
      .map((vendor) => ({ id: vendor.id, name: vendor.name }))
  }, [props.models, props.vendors])

  if (entries.length === 0) return null

  const loopable = entries.length >= MARQUEE_MIN_ENTRIES
  const summary = entries.map((entry) => entry.name).join(' · ')

  const strip = (copyKey: string) => (
    /* Both copies are decorative duplicates of the sr-only summary —
       the roster must reach assistive tech exactly once. */
    <div className='hl-vm-strip' aria-hidden='true'>
      {entries.map((entry) => (
        <span key={`${copyKey}-${entry.id}`} className='hl-vm-item'>
          <span className='hl-vm-glyph' aria-hidden='true'>
            {entry.name.slice(0, 1).toUpperCase()}
          </span>
          {entry.name}
        </span>
      ))}
    </div>
  )

  return (
    <div
      className={loopable ? 'hl-vendor-marquee' : 'hl-vendor-marquee static'}
      aria-label={t('Model providers on sale')}
    >
      {/* Compact text equivalent: assistive tech reads the roster once,
          in the same order the strip shows it. */}
      <p className='sr-only'>{summary}</p>
      {loopable ? (
        <div className='hl-vm-track'>
          {strip('prime')}
          {strip('dup')}
        </div>
      ) : (
        strip('static')
      )}
    </div>
  )
}
