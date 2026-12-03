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
 * usage-heat-card — the personal usage rhythm of the last 16 weeks.
 *
 * Folds the per-model quota rows of /api/data/self into calendar-day
 * buckets (buildDailyUsageSeries) and hands them to the shared UsageHeat
 * standard component. The rhythm view carries no exact numbers by design;
 * precision belongs to the models section's chart-tabs table view.
 */
import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { UsageHeat } from '@/components/usage-heat'
import { getUserQuotaDates } from '@/features/dashboard/api'
import { buildDailyUsageSeries } from '@/features/dashboard/lib/daily-usage'
import { formatQuota } from '@/lib/format'
import { requireServerSuccess } from '@/lib/server-error-message'

const USAGE_HEAT_WEEKS = 16
const USAGE_HEAT_DAYS = USAGE_HEAT_WEEKS * 7
const DAY_SECONDS = 24 * 60 * 60

const CARD_FRAME_CLASS =
  'bg-card border-border overflow-hidden rounded-lg border shadow-[var(--surface-shadow)]'

function UsageHeatSkeleton() {
  return (
    <div className={CARD_FRAME_CLASS}>
      <div className='cg-uh-card'>
        <div className='cg-uh-head'>
          <Skeleton className='h-4 w-40' />
          <span className='flex-1' />
          <Skeleton className='h-6 w-32 rounded-full' />
        </div>
        <Skeleton className='h-28 w-full' />
        <div className='cg-uh-foot'>
          <Skeleton className='h-3 w-56' />
        </div>
      </div>
    </div>
  )
}

function UsageHeatError(props: { onRetry: () => void }) {
  const { t } = useTranslation()
  return (
    <div className={CARD_FRAME_CLASS}>
      <div className='cg-uh-card'>
        <div className='cg-uh-head'>
          <span className='cg-uh-title'>
            {t('Usage rhythm · last {{count}} weeks', {
              count: USAGE_HEAT_WEEKS,
            })}
          </span>
        </div>
        <div className='flex h-28 flex-col items-center justify-center gap-2'>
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

export function UsageHeatCard() {
  const { t } = useTranslation()

  // The window is fixed at mount, same as the summary sparklines: staleTime
  // refetches refresh the values inside it, not the window itself.
  const windowParams = useMemo(() => {
    const nowSec = Math.floor(Date.now() / 1000)
    return {
      start_timestamp: nowSec - (USAGE_HEAT_DAYS - 1) * DAY_SECONDS,
      end_timestamp: nowSec,
    }
  }, [])

  const heatQuery = useQuery({
    queryKey: [
      'dashboard',
      'overview',
      'usage-heat',
      windowParams.start_timestamp,
      windowParams.end_timestamp,
    ],
    queryFn: async () =>
      requireServerSuccess(
        await getUserQuotaDates({
          ...windowParams,
          default_time: 'day',
        })
      ),
    staleTime: 60 * 1000,
  })

  // Bucketing follows the calendar at aggregation time, so a refresh after
  // midnight re-aligns the grid even though the fetch window is mount-fixed.
  const series = useMemo(
    () => buildDailyUsageSeries(heatQuery.data?.data ?? [], USAGE_HEAT_DAYS),
    [heatQuery.data]
  )

  if (heatQuery.isLoading) return <UsageHeatSkeleton />
  if (heatQuery.isError) {
    return <UsageHeatError onRetry={() => void heatQuery.refetch()} />
  }

  return (
    <div className={CARD_FRAME_CLASS}>
      <UsageHeat
        series={series.values}
        weeks={USAGE_HEAT_WEEKS}
        formatValue={formatQuota}
        tips={{
          day: (date, value) => `${date} · ${value}`,
          week: (monday, value) =>
            t('Week of {{date}} · {{value}}', { date: monday, value }),
          total: (date, value) =>
            t('Up to {{date}}, total {{value}}', { date, value }),
        }}
        dimLabels={{
          day: t('Daily'),
          week: t('Weekly'),
          total: t('Cumulative'),
        }}
        idleDetail={t('Select a day to read its usage')}
        legendLess={t('Less')}
        legendMore={t('More')}
        ariaLabel={t('Usage rhythm · last {{count}} weeks', {
          count: USAGE_HEAT_WEEKS,
        })}
        dimAriaLabel={t('Usage heat dimension')}
      />
    </div>
  )
}
