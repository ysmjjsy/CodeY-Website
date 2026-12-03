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
 * usage-over-time-card — the models section's exact-numbers companion to
 * the overview's usage-heat: one ChartTabs card over the last 29 days.
 * Bars carry the vermilion primary series, the trend is the same-scale
 * moving average, and the transposed table is where exact daily quota and
 * request counts live. Scope follows the section: admins see all users,
 * matching the stat cards and vchart arrays below.
 */
import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { ChartTabs } from '@/components/chart-tabs'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { getUserQuotaDates } from '@/features/dashboard/api'
import { buildDailyUsageSeries } from '@/features/dashboard/lib/daily-usage'
import { toIntlLocale } from '@/i18n/languages'
import { formatNumber, formatQuota } from '@/lib/format'
import { ROLE } from '@/lib/roles'
import { requireServerSuccess } from '@/lib/server-error-message'
import { formatChartTime } from '@/lib/time'
import { useAuthStore } from '@/stores/auth-store'

const USAGE_OVER_TIME_DAYS = 29
const DAY_SECONDS = 24 * 60 * 60

const CARD_FRAME_CLASS =
  'bg-card border-border overflow-hidden rounded-lg border shadow-[var(--surface-shadow)]'

function UsageOverTimeSkeleton() {
  return (
    <div className={CARD_FRAME_CLASS}>
      <div className='cg-ct-card'>
        <div className='cg-ct-head'>
          <Skeleton className='h-4 w-32' />
          <Skeleton className='h-6 w-36 rounded-full' />
        </div>
        <Skeleton className='h-32 w-full' />
      </div>
    </div>
  )
}

function UsageOverTimeError(props: { onRetry: () => void }) {
  const { t } = useTranslation()
  return (
    <div className={CARD_FRAME_CLASS}>
      <div className='cg-ct-card'>
        <div className='cg-ct-head'>
          <span className='cg-ct-title'>{t('Usage over time')}</span>
        </div>
        <div className='flex h-32 flex-col items-center justify-center gap-2'>
          <span className='text-muted-foreground text-sm'>
            {t('Failed to load usage data')}
          </span>
          <Button variant='outline' size='sm' onClick={props.onRetry}>
            {t('Retry')}
          </Button>
        </div>
      </div>
    </div>
  )
}

export function UsageOverTimeCard() {
  const { t, i18n } = useTranslation()
  const userRole = useAuthStore((state) => state.auth.user?.role)
  const isAdmin = Boolean(userRole && userRole >= ROLE.ADMIN)

  const windowParams = useMemo(() => {
    const nowSec = Math.floor(Date.now() / 1000)
    return {
      start_timestamp: nowSec - (USAGE_OVER_TIME_DAYS - 1) * DAY_SECONDS,
      end_timestamp: nowSec,
    }
  }, [])

  const usageQuery = useQuery({
    queryKey: [
      'dashboard',
      'models',
      'usage-over-time',
      isAdmin,
      windowParams.start_timestamp,
      windowParams.end_timestamp,
    ],
    queryFn: async () =>
      requireServerSuccess(
        await getUserQuotaDates(
          {
            ...windowParams,
            default_time: 'day',
          },
          isAdmin
        )
      ),
    staleTime: 60 * 1000,
  })

  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)

  const series = useMemo(
    () =>
      buildDailyUsageSeries(usageQuery.data?.data ?? [], USAGE_OVER_TIME_DAYS),
    [usageQuery.data]
  )

  const labels = useMemo(
    () => series.dayStarts.map((start) => formatChartTime(start, 'day')),
    [series]
  )
  const meta = useMemo(
    () =>
      series.counts.map((count) =>
        t('{{count}} requests', { count: formatNumber(count, locale) })
      ),
    [series, t, locale]
  )

  if (usageQuery.isLoading) return <UsageOverTimeSkeleton />
  if (usageQuery.isError) {
    return <UsageOverTimeError onRetry={() => void usageQuery.refetch()} />
  }

  return (
    <div className={CARD_FRAME_CLASS}>
      <ChartTabs
        labels={labels}
        values={series.values}
        meta={meta}
        headers={[t('Date'), t('Quota'), t('Requests')]}
        formatValue={formatQuota}
        title={t('Usage over time')}
        viewLabels={{
          bar: t('Bars'),
          trend: t('Trend'),
          table: t('Table'),
        }}
        panelLabel={t('Daily usage chart')}
        segmentLabel={t('Usage data view')}
      />
    </div>
  )
}
