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
 * Wallet stats — quartz cg-stat tiles (the purchase prototype's
 * wallet-stats row): quiet caption, tabular value, muted footnote.
 * No icons and no hue accents: the wireframe keeps this row silent.
 */
import { useTranslation } from 'react-i18next'

import { Skeleton } from '@/components/ui/skeleton'
import { toIntlLocale } from '@/i18n/languages'
import { formatNumber, formatQuota } from '@/lib/format'

import type { UserWalletData } from '../types'

interface WalletStatsCardProps {
  user: UserWalletData | null
  loading?: boolean
}

export function WalletStatsCard(props: WalletStatsCardProps) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)

  if (props.loading) {
    return (
      <div className='grid grid-cols-1 gap-2 sm:grid-cols-3 sm:gap-3'>
        {['balance', 'usage', 'requests'].map((key) => (
          <div key={key} className='cg-stat' aria-hidden='true'>
            <Skeleton className='h-3.5 w-20' />
            <Skeleton className='h-7 w-28' />
            <Skeleton className='h-3.5 w-24' />
          </div>
        ))}
      </div>
    )
  }

  const stats: { label: string; value: string; foot: string }[] = [
    {
      label: t('Current Balance'),
      value: formatQuota(props.user?.quota ?? 0),
      foot: t('Remaining quota'),
    },
    {
      label: t('Total Usage'),
      value: formatQuota(props.user?.used_quota ?? 0),
      foot: t('Total consumed quota'),
    },
    {
      label: t('API Requests'),
      value: formatNumber(props.user?.request_count ?? 0, locale),
      foot: t('Total requests made'),
    },
  ]

  return (
    <div className='grid grid-cols-1 gap-2 sm:grid-cols-3 sm:gap-3'>
      {stats.map((item) => (
        <div key={item.label} className='cg-stat'>
          <span className='cg-stat-label'>{item.label}</span>
          <span className='cg-stat-value'>{item.value}</span>
          <span className='cg-stat-foot'>{item.foot}</span>
        </div>
      ))}
    </div>
  )
}
