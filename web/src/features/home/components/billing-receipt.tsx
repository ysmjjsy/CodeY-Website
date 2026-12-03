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
 * 记账票据 — the landing's billing proof: one example call receipt in
 * the trade-ticket visual language. The figures are an explicit sample
 * (labeled 示例记录), scaled against the cheapest live model so the
 * receipt is plausible without pretending to be a real call.
 */
import { useTranslation } from 'react-i18next'

import { toIntlLocale } from '@/i18n/languages'
import { formatBillingCurrencyFromUSD } from '@/lib/currency'
import { formatNumber } from '@/lib/format'

interface BillingReceiptProps {
  model: string
  /** USD cost of the sample call, already at display precision inputs */
  costUsd: number
  inputTokens: number
  outputTokens: number
}

export function BillingReceipt(props: BillingReceiptProps) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)

  const rows: { key: string; value: string }[] = [
    { key: t('Model called'), value: props.model },
    {
      key: t('Input usage'),
      value: t('{{count}} tokens', {
        count: formatNumber(props.inputTokens, locale),
      }),
    },
    {
      key: t('Output usage'),
      value: t('{{count}} tokens', {
        count: formatNumber(props.outputTokens, locale),
      }),
    },
  ]

  return (
    <div className='max-w-xl'>
      <div className='cg-ticket'>
        <div className='cg-tk-row'>
          <span className='k'>{t('Example record')}</span>
          <span className='v text-muted-foreground text-xs font-normal'>
            {t('Billing follows the model detail and actual returned usage')}
          </span>
        </div>
        {rows.map((row) => (
          <div key={row.key} className='cg-tk-row'>
            <span className='k'>{row.key}</span>
            <span className='v'>{row.value}</span>
          </div>
        ))}
        <div className='cg-tk-row total'>
          <span className='k'>{t('This call cost')}</span>
          <span className='v'>
            {formatBillingCurrencyFromUSD(props.costUsd)}
          </span>
        </div>
      </div>
      <p className='text-muted-foreground mt-3 text-xs'>
        {t('Top up once,')} {t('use by the amount.')}
      </p>
    </div>
  )
}
