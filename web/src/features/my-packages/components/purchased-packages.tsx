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
 * Purchased entitlements — quartz port of the purchase prototype's
 * 我购买的 view: tray groups (生效中 / 已结束), entitlement rows with a
 * usage progress bar and two actions — 用量明细→ (usage logs) and
 * 再购一档 (rebuy). Rebuy carries no risk dialog: it writes the pending
 * purchase intent and lands the buyer on the market, where the trade
 * ticket reopens with the package's lowest tier preselected.
 */
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Store } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { EmptyState } from '@/components/empty-state'
import { ErrorState } from '@/components/error-state'
import { LoadingState } from '@/components/loading-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { toIntlLocale } from '@/i18n/languages'
import dayjs from '@/lib/dayjs'
import { formatNumber, formatQuota, formatTimestampToDate } from '@/lib/format'
import { createServerError } from '@/lib/server-error-message'

import { fetchMyEntitlements } from '../../token-package/api'
import { entitlementStatusLabels } from '../../token-package/status-labels'
import type { PackageEntitlement } from '../../token-package/types'
import { PURCHASED_PACKAGES_QUERY_KEY } from '../lib'

function entitlementVariant(
  status: string
): 'success' | 'warning' | 'secondary' | 'destructive' {
  if (status === 'active') return 'success'
  if (status === 'exhausted') return 'warning'
  if (status === 'expired') return 'secondary'
  return 'destructive'
}

function isActive(item: PackageEntitlement): boolean {
  return item.status === 'active'
}

function PurchasedEntitlementRow(props: { item: PackageEntitlement }) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const percent =
    props.item.amount_total > 0
      ? Math.min(
          100,
          Math.round((props.item.amount_used / props.item.amount_total) * 100)
        )
      : 0
  const daysRemaining =
    props.item.end_time > 0
      ? Math.ceil(dayjs.unix(props.item.end_time).diff(dayjs(), 'day', true))
      : null
  const expiringSoon =
    props.item.status === 'active' &&
    daysRemaining !== null &&
    daysRemaining > 0 &&
    daysRemaining <= 7

  const rebuy = () => {
    try {
      window.sessionStorage.setItem(
        'market-purchase-intent',
        JSON.stringify({ packageId: props.item.package_id, skuKey: '' })
      )
    } catch {
      /* storage blocked — the buyer picks the package again in the market */
    }
  }

  return (
    <div className='cg-ent-card'>
      <div className='cg-ent-head'>
        <span className='cg-ent-title line-clamp-1'>
          {props.item.package_title}
        </span>
        <Badge variant={entitlementVariant(props.item.status)}>
          {t(entitlementStatusLabels[props.item.status] || props.item.status)}
        </Badge>
      </div>

      <div className='cg-ent-meta'>
        <span>
          {t('Credit remaining')}{' '}
          <b className='text-foreground font-medium'>
            {formatQuota(props.item.amount_remaining)}
          </b>
          {' / '}
          {formatQuota(props.item.amount_total)}
        </span>
        <span>
          {props.item.end_time > 0
            ? t('Expires {{date}}', {
                date: formatTimestampToDate(props.item.end_time),
              })
            : t('Never expires')}
        </span>
      </div>

      <div
        className='cg-progress'
        role='progressbar'
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-label={t('Used {{used}} of {{total}}', {
          used: formatQuota(props.item.amount_used),
          total: formatQuota(props.item.amount_total),
        })}
      >
        <i style={{ width: `${Math.max(percent, 1)}%` }} />
      </div>

      <div className='cg-ent-meta'>
        <span>
          {t('Used {{used}} of {{total}}', {
            used: formatQuota(props.item.amount_used),
            total: formatQuota(props.item.amount_total),
          })}
          {' · '}
          {t('Calls only go through keys bound to the package')}
        </span>
        {expiringSoon && (
          <span className='text-warning-strong font-medium'>
            {t('{{count}} days remaining', { count: daysRemaining })}
          </span>
        )}
      </div>

      {(props.item.extended_seconds > 0 || props.item.refunded_quota > 0) && (
        <div className='cg-ent-meta'>
          {props.item.extended_seconds > 0 && (
            <span>
              {t('Extended by {{hours}} hours after outages', {
                hours: formatNumber(props.item.extended_seconds / 3600, locale),
              })}
            </span>
          )}
          {props.item.refunded_quota > 0 && (
            <span>
              {t('Refunded: {{amount}}', {
                amount: formatQuota(props.item.refunded_quota),
              })}
            </span>
          )}
        </div>
      )}

      <div className='flex items-center gap-2'>
        <Button
          variant='link'
          size='sm'
          className='h-auto px-0 text-xs'
          render={<Link to='/usage-logs' />}
        >
          {t('Usage details')}
        </Button>
        <span className='flex-1' />
        <Button
          size='sm'
          className='cg-btn-ink'
          render={<Link to='/market' onClick={rebuy} />}
        >
          {t('Buy another tier')}
        </Button>
      </div>
    </div>
  )
}

export function PurchasedPackages() {
  const { t } = useTranslation()
  const query = useQuery({
    queryKey: PURCHASED_PACKAGES_QUERY_KEY,
    meta: { errorToast: false },
    queryFn: async () => {
      const response = await fetchMyEntitlements()
      if (!response.success) {
        throw createServerError(response, t('Failed to load your packages'))
      }
      return response.data || []
    },
  })

  if (query.isLoading) {
    return <LoadingState message={t('Loading token packages...')} />
  }
  if (query.isError) {
    return (
      <ErrorState
        description={
          query.error instanceof Error ? query.error.message : undefined
        }
        onRetry={() => void query.refetch()}
      />
    )
  }

  const items = query.data || []
  if (items.length === 0) {
    return (
      <EmptyState
        icon={Store}
        title={t('No packages yet')}
        description={t('Buy a package in the token market to start using it.')}
        action={
          <Button render={<Link to='/market' />}>
            {t('Browse the market')}
          </Button>
        }
      />
    )
  }

  const active = items.filter(isActive)
  const ended = items.filter((item) => !isActive(item))

  return (
    <div className='flex flex-col gap-4'>
      {active.length > 0 && (
        <div className='cg-tray'>
          <div className='cg-tray-title'>
            {t('Active · {{count}}', { count: active.length })}
          </div>
          {active.map((item) => (
            <PurchasedEntitlementRow key={item.id} item={item} />
          ))}
        </div>
      )}
      {ended.length > 0 && (
        <div className='cg-tray'>
          <div className='cg-tray-title'>
            {t('Ended · {{count}}', { count: ended.length })}
          </div>
          {ended.map((item) => (
            <PurchasedEntitlementRow key={item.id} item={item} />
          ))}
        </div>
      )}
    </div>
  )
}
