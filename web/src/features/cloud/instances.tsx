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
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Monitor } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { EmptyState } from '@/components/empty-state'
import { ErrorState } from '@/components/error-state'
import { GooeyNav } from '@/components/gooey-nav'
import { SectionPageLayout } from '@/components/layout'
import { LoadingState } from '@/components/loading-state'
import { SwimPagination } from '@/components/swim-pagination'
import { Button } from '@/components/ui/button'
import { formatQuota, formatTimestampToDate } from '@/lib/format'
import { useAuthStore } from '@/stores/auth-store'

import { orders } from './api'
import { CancelOrder } from './components/cancel-order'
import { InstanceCard } from './components/instance-card'
import { orderPageSize, orderStates } from './constants'
import { useInstances } from './hooks/use-instances'
import type { CloudInstance } from './types'

function BrowsePlans() {
  const { t } = useTranslation()
  return (
    <Button size='sm' className='cg-btn-ink' render={<Link to='/cloud' />}>
      {t('Cloud plans')}
    </Button>
  )
}
function OrderHistory(props: { instances: CloudInstance[] }) {
  const { t } = useTranslation()
  const userId = useAuthStore((s) => s.auth.user?.id)
  const [page, setPage] = useState(1)
  const result = useQuery({
    queryKey: ['cloud', 'orders', userId, page],
    queryFn: () => orders(page),
  })
  if (result.isPending) return <LoadingState />
  if (result.isError) {
    return <ErrorState onRetry={() => void result.refetch()} />
  }
  if (!result.data.total) return <EmptyState action={<BrowsePlans />} />
  const count = Math.ceil(result.data.total / orderPageSize)
  return (
    <div className='cg-tray'>
      {result.data.items.map((order) => {
        const queued =
          order.status === 'approved' &&
          props.instances.some(
            (item) => item.order_id === order.id && item.status === 'queued'
          )
        return (
          <article className='cg-ent-card wrap-anywhere' key={order.id}>
            <div className='cg-ent-head flex-wrap'>
              <h2 className='cg-ent-title'>
                {order.plan_name || `#${order.plan_id}`}
              </h2>
              <span>{formatQuota(order.price_quota)}</span>
              <span>{t(orderStates[order.status])}</span>
            </div>
            <div className='cg-ent-meta'>
              <span>
                {order.kind === 'renewal' ? t('Renewal') : t('Purchase')}
              </span>
              <span>{order.trade_no}</span>
              <time>{formatTimestampToDate(order.created_at)}</time>
            </div>
            {order.review_note && (
              <p className='text-sm'>{order.review_note}</p>
            )}
            {queued && (
              <div>
                <CancelOrder id={order.id} />
              </div>
            )}
          </article>
        )
      })}
      {count > 1 && (
        <SwimPagination
          className='mt-4'
          page={page}
          pageCount={count}
          onPageChange={setPage}
          ariaLabel={t('Pagination')}
          prevLabel={t('Go to previous page')}
          nextLabel={t('Go to next page')}
          pageLabel={(target) => t('Go to page {{page}}', { page: target })}
        />
      )}
    </div>
  )
}
function Computers(props: { items: CloudInstance[] }) {
  const { t } = useTranslation()
  const [now, setNow] = useState(() => Date.now() / 1000)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now() / 1000), 30000)
    return () => clearInterval(timer)
  }, [])
  if (!props.items.length) {
    return (
      <EmptyState
        icon={Monitor}
        title={t('No cloud computers yet')}
        action={<BrowsePlans />}
      />
    )
  }
  return (
    <div className='cg-tray'>
      {props.items.map((instance) => (
        <InstanceCard key={instance.id} instance={instance} now={now} />
      ))}
    </div>
  )
}
export function CloudInstances() {
  const { t } = useTranslation()
  const [view, setView] = useState('instances')
  const result = useInstances()
  let content
  if (result.isPending) content = <LoadingState />
  else if (result.isError) {
    content = (
      <ErrorState
        title={t('Instances could not be loaded')}
        onRetry={() => void result.refetch()}
      />
    )
  } else if (view === 'orders') {
    content = <OrderHistory instances={result.data} />
  } else {
    content = (
      <Computers
        items={result.data.filter(
          (item) => !['deleted', 'canceled'].includes(item.status)
        )}
      />
    )
  }
  return (
    <SectionPageLayout stackActionsOnMobile>
      <SectionPageLayout.Title>
        {t('My cloud computers')}
      </SectionPageLayout.Title>
      <SectionPageLayout.Actions>
        <GooeyNav
          mode='tablist'
          ariaLabel={t('View')}
          items={[
            { key: 'instances', label: t('Instances') },
            { key: 'orders', label: t('Order History') },
          ]}
          activeKey={view}
          onChange={setView}
        />
        <BrowsePlans />
      </SectionPageLayout.Actions>
      <SectionPageLayout.Content>
        <div role='tabpanel'>{content}</div>
      </SectionPageLayout.Content>
    </SectionPageLayout>
  )
}
