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
 * 模型报价浮层 — the light glance-modal the approved design draft calls
 * for: vendor glyph, description, input/output prices, a sample cost at
 * the homepage's canonical 20K/4K call, links out to the full detail
 * page. The shared cg-morph contract carries it: centered modal on
 * desktop, bottom sheet with the grab handle on mobile, same DOM.
 */
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { Dialog } from '@/components/dialog'
import { Button } from '@/components/ui/button'
import {
  DEFAULT_TOKEN_UNIT,
  QUOTA_TYPE_VALUES,
} from '@/features/pricing/constants'
import {
  calculateTokenPrice,
  formatPrice,
  formatRequestPrice,
} from '@/features/pricing/lib/price'
import type { PricingModel } from '@/features/pricing/types'
import { formatBillingCurrencyFromUSD } from '@/lib/currency'
import { getLobeIcon } from '@/lib/lobe-icon'

interface ModelQuoteDialogProps {
  model: PricingModel | null
  open: boolean
  onClose: () => void
  priceRate: number
  usdExchangeRate: number
  sampleInputTokens: number
  sampleOutputTokens: number
  /** Called when the visitor picks "Top up then call" — the host decides
      guest gate vs /wallet navigation. */
  onTopup: () => void
}

export function ModelQuoteDialog(props: ModelQuoteDialogProps) {
  const { t } = useTranslation()
  const m = props.model

  function priceFor(type: 'input' | 'output'): string {
    if (!m) return '—'
    if (m.quota_type === QUOTA_TYPE_VALUES.REQUEST) {
      return type === 'input'
        ? formatRequestPrice(m, false, props.priceRate, props.usdExchangeRate)
        : '—'
    }
    return formatPrice(
      m,
      type,
      DEFAULT_TOKEN_UNIT,
      false,
      props.priceRate,
      props.usdExchangeRate
    )
  }

  function sampleCost(): string {
    if (!m || m.quota_type === QUOTA_TYPE_VALUES.REQUEST) return '-'
    const inputPerM = calculateTokenPrice(m, 'input', 1)
    const outputPerM = calculateTokenPrice(m, 'output', 1)
    if (!Number.isFinite(inputPerM) || !Number.isFinite(outputPerM)) return '-'
    const usd =
      (inputPerM * props.sampleInputTokens) / 1_000_000 +
      (outputPerM * props.sampleOutputTokens) / 1_000_000
    return formatBillingCurrencyFromUSD(usd)
  }

  return (
    <Dialog
      open={props.open}
      onOpenChange={(open) => {
        if (!open) props.onClose()
      }}
      title={m?.model_name ?? t('Model detail')}
      description={t('Model quote')}
      contentClassName='cg-morph sm:max-w-md'
      footer={
        <Button
          className='w-full'
          onClick={() => {
            props.onClose()
            props.onTopup()
          }}
        >
          {t('Top up then call')}
        </Button>
      }
    >
      <span className='cg-morph-grab' aria-hidden='true' />
      {m && (
        <div className='flex flex-col gap-4'>
          <div className='hl-detail-head'>
            {(m.icon || m.vendor_icon) && (
              <span className='hl-node-glyph flex-none' aria-hidden='true'>
                {getLobeIcon(m.icon || m.vendor_icon, 15)}
              </span>
            )}
            <div className='dh-text'>
              <h3 className='m-0'>{m.model_name}</h3>
              <p>{m.vendor_name ?? t('Platform')}</p>
            </div>
          </div>
          <p className='hl-detail-desc'>
            {m.description ||
              m.vendor_description ||
              t(
                'A model listed in the CodeGuys market. Call price and capability follow its detail page.'
              )}
          </p>
          <div className='hl-price-grid'>
            <div>
              <span>{t('Input / 1M Token')}</span>
              <strong>{priceFor('input')}</strong>
            </div>
            <div>
              <span>{t('Output / 1M Token')}</span>
              <strong>{priceFor('output')}</strong>
            </div>
          </div>
          <div className='hl-sample-cost'>
            <span>{t('Sample cost at 20K input / 4K output')}</span>
            <b>{sampleCost()}</b>
          </div>
          <Link
            to='/pricing/$modelId'
            params={{ modelId: m.model_name }}
            className='hl-inline-link self-start'
          >
            {t('View full details')}
          </Link>
          <p className='text-muted-foreground text-xs'>
            {t(
              'Live quote from the market. Actual capability, billing, and availability follow the model detail page.'
            )}
          </p>
        </div>
      )}
    </Dialog>
  )
}
