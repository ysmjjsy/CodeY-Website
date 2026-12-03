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
 * Landing market preview — live prices in the soft-table tray, capped
 * at six rows of the cheapest quotable models. No filters, no search,
 * no detail modal: the preview's job is proof, and the pricing page
 * one link away does the real work.
 */
import { Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Skeleton } from '@/components/ui/skeleton'
import {
  DEFAULT_TOKEN_UNIT,
  QUOTA_TYPE_VALUES,
} from '@/features/pricing/constants'
import { formatPrice, formatRequestPrice } from '@/features/pricing/lib/price'
import type { PricingModel } from '@/features/pricing/types'

const PREVIEW_ROWS = 6
const SKELETON_ROWS = ['r1', 'r2', 'r3', 'r4']

function unitPrice(
  model: PricingModel,
  type: 'input' | 'output',
  priceRate: number,
  usdExchangeRate: number
): string {
  if (model.quota_type === QUOTA_TYPE_VALUES.REQUEST) {
    return type === 'input'
      ? formatRequestPrice(model, false, priceRate, usdExchangeRate)
      : '—'
  }
  return formatPrice(
    model,
    type,
    DEFAULT_TOKEN_UNIT,
    false,
    priceRate,
    usdExchangeRate
  )
}

interface MarketPreviewProps {
  models: PricingModel[]
  isLoading: boolean
  priceRate: number
  usdExchangeRate: number
}

export function MarketPreview(props: MarketPreviewProps) {
  const { t } = useTranslation()
  const rows = props.models.slice(0, PREVIEW_ROWS)

  return (
    <div>
      <div className='cg-table-soft overflow-x-auto'>
        <table>
          <thead>
            <tr>
              <th scope='col'>{t('Model')}</th>
              <th scope='col' className='num'>
                {t('Input / 1M Token')}
              </th>
              <th scope='col' className='num'>
                {t('Output / 1M Token')}
              </th>
            </tr>
          </thead>
          <tbody>
            {props.isLoading &&
              SKELETON_ROWS.map((key) => (
                <tr key={key} aria-hidden='true'>
                  <td colSpan={3}>
                    <Skeleton className='h-6 w-full' />
                  </td>
                </tr>
              ))}
            {!props.isLoading &&
              rows.map((model) => (
                <tr key={model.id ?? model.model_name}>
                  <td>
                    <div className='flex min-w-32 flex-col'>
                      <strong className='font-medium'>
                        {model.model_name}
                      </strong>
                      <span className='text-muted-foreground text-xs'>
                        {model.vendor_name ?? t('Platform')}
                      </span>
                    </div>
                  </td>
                  <td className='num'>
                    {unitPrice(
                      model,
                      'input',
                      props.priceRate,
                      props.usdExchangeRate
                    )}
                  </td>
                  <td className='num'>
                    {unitPrice(
                      model,
                      'output',
                      props.priceRate,
                      props.usdExchangeRate
                    )}
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      <div className='mt-3 flex items-center justify-between gap-3'>
        <span className='text-muted-foreground text-xs'>
          {t('Showing a preview of the live model market.')}
        </span>
        <Link
          to='/pricing'
          className='text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-xs font-medium transition-colors'
        >
          {t('View all models and prices')}
          <ArrowRight aria-hidden='true' className='size-3.5' />
        </Link>
      </div>
    </div>
  )
}
