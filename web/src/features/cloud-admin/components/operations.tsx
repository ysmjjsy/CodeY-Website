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
import type { ColumnDef } from '@tanstack/react-table'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ConfirmDialog } from '@/components/confirm-dialog'
import { DataTableRowActionMenu } from '@/components/data-table/core/row-action-menu'
import { Button } from '@/components/ui/button'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { InstanceStatus } from '@/features/cloud/components/details'
import { deletable, transitioning } from '@/features/cloud/constants'
import { formatQuota, formatTimestampToDate } from '@/lib/format'

import {
  instanceAction,
  listInstances,
  listNodes,
  orderAction,
  pendingOrders,
} from '../api'
import { useAdminAction } from '../hooks/use-admin-action'
import type { AdminInstance, AdminOrder, AdminAction } from '../types'
import { CloudTable } from './cloud-table'

export function ReviewQueue() {
  const { t } = useTranslation()
  const [page, setPage] = useState({ pageIndex: 0, pageSize: 20 })
  const query = useQuery({
    queryKey: ['cloud', 'admin', 'reviews', page],
    queryFn: () => pendingOrders(page),
  })
  const [decision, setDecision] = useState<{
    order: AdminOrder
    action: 'approve' | 'reject'
  }>()
  const [note, setNote] = useState('')
  const review = useAdminAction(
    (target: NonNullable<typeof decision>) =>
      target.action === 'approve'
        ? orderAction(target.order.id, 'approve', note)
        : orderAction(target.order.id, 'reject', note),
    () => {
      setDecision(undefined)
      if (query.data?.items.length === 1 && page.pageIndex > 0) {
        setPage({ ...page, pageIndex: page.pageIndex - 1 })
      }
    }
  )
  const columns: ColumnDef<AdminOrder>[] = [
    {
      accessorKey: 'trade_no',
      header: t('Order'),
      meta: { mobileTitle: true },
      size: 220,
    },
    { accessorKey: 'username', header: t('Username') },
    {
      id: 'plan',
      header: t('Plan'),
      cell: ({ row }) => row.original.plan_name || `#${row.original.plan_id}`,
    },
    {
      id: 'price',
      header: t('Price'),
      cell: ({ row }) => formatQuota(row.original.price_quota),
    },
    {
      id: 'created',
      header: t('Created At'),
      cell: ({ row }) => formatTimestampToDate(row.original.created_at),
      size: 190,
    },
    {
      id: 'actions',
      header: t('Actions'),
      size: 200,
      meta: { pinned: 'right' },
      cell: ({ row }) => (
        <div className='flex gap-1'>
          <Button
            size='sm'
            variant='outline'
            onClick={() => {
              setDecision({ order: row.original, action: 'approve' })
              setNote('')
            }}
          >
            {t('Approve')}
          </Button>
          <Button
            size='sm'
            variant='ghost'
            onClick={() => {
              setDecision({ order: row.original, action: 'reject' })
              setNote('')
            }}
          >
            {t('Reject')}
          </Button>
        </div>
      ),
    },
  ]
  return (
    <>
      <CloudTable
        pagination={page}
        onPaginationChange={setPage}
        total={query.data?.total}
        query={query}
        rows={query.data?.items}
        columns={columns}
      />
      {decision && (
        <ConfirmDialog
          open
          title={decision.action === 'approve' ? t('Approve') : t('Reject')}
          desc={
            <>
              <p>
                {decision.order.username} · {decision.order.trade_no}
              </p>
              {decision.action === 'reject' && (
                <p>
                  {t('Paid orders are automatically refunded on rejection.')}
                </p>
              )}
            </>
          }
          destructive={decision.action === 'reject'}
          isLoading={review.isPending}
          onOpenChange={(open) => {
            if (!open) setDecision(undefined)
          }}
          handleConfirm={() => review.mutate(decision)}
        >
          <Input
            aria-label={t('Note')}
            value={note}
            placeholder={t('Note')}
            onChange={(event) => setNote(event.target.value)}
          />
        </ConfirmDialog>
      )}
    </>
  )
}
export function Instances() {
  const { t } = useTranslation()
  const [page, setPage] = useState({ pageIndex: 0, pageSize: 20 })
  const query = useQuery({
    queryKey: ['cloud', 'admin', 'instances', page],
    queryFn: () => listInstances(page),
    refetchInterval: (q) =>
      q.state.data?.items.some((item) => transitioning.has(item.status))
        ? 4000
        : false,
  })
  const nodes = useQuery({
    queryKey: ['cloud', 'admin', 'nodes'],
    queryFn: listNodes,
  })
  const [confirm, setConfirm] = useState<{
    instance: AdminInstance
    action: 'delete' | 'refund'
  }>()
  const action = useAdminAction(
    async (target: {
      instance: AdminInstance
      action: AdminAction | 'refund'
    }) => {
      if (target.action === 'refund') {
        await orderAction(target.instance.order_id, 'refund')
        return
      }
      await instanceAction(target.instance.id, target.action)
    },
    () => setConfirm(undefined)
  )
  const columns: ColumnDef<AdminInstance>[] = [
    { accessorKey: 'id', header: t('ID'), size: 70 },
    { accessorKey: 'name', header: t('Name'), meta: { mobileTitle: true } },
    { accessorKey: 'username', header: t('Username') },
    { accessorKey: 'plan_name', header: t('Plan') },
    {
      id: 'node',
      header: t('Node'),
      cell: ({ row }) =>
        nodes.data?.find((node) => node.id === row.original.node_id)?.name ||
        `#${row.original.node_id}`,
    },
    {
      id: 'status',
      header: t('Status'),
      meta: { mobileBadge: true },
      cell: ({ row }) => <InstanceStatus status={row.original.status} />,
    },
    {
      id: 'expiry',
      header: t('Expires at'),
      size: 190,
      cell: ({ row }) => formatTimestampToDate(row.original.expires_at),
    },
    {
      id: 'actions',
      header: t('Actions'),
      size: 80,
      meta: { pinned: 'right' },
      cell: ({ row }) => {
        const instance = row.original
        // Retrying is the way out of a stuck queue/provisioning attempt, so
        // that action stays available while those states are in flight.
        const retryable = ['queued', 'provisioning'].includes(instance.status)
        const locked =
          action.isPending || (transitioning.has(instance.status) && !retryable)
        return (
          <DataTableRowActionMenu ariaLabel={t('Actions')}>
            <DropdownMenuItem
              disabled={action.isPending || !retryable}
              onClick={() => action.mutate({ instance, action: 'retry' })}
            >
              {t('Retry provisioning')}
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={locked || instance.status !== 'stopped'}
              onClick={() => action.mutate({ instance, action: 'start' })}
            >
              {t('Start')}
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={locked || instance.status !== 'running'}
              onClick={() => action.mutate({ instance, action: 'stop' })}
            >
              {t('Stop')}
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={locked || instance.is_free}
              onClick={() => setConfirm({ instance, action: 'refund' })}
            >
              {t('Refund')}
            </DropdownMenuItem>
            <DropdownMenuItem
              variant='destructive'
              disabled={locked || !deletable.has(instance.status)}
              onClick={() => setConfirm({ instance, action: 'delete' })}
            >
              {t('Delete')}
            </DropdownMenuItem>
          </DataTableRowActionMenu>
        )
      },
    },
  ]
  return (
    <>
      <CloudTable
        pagination={page}
        onPaginationChange={setPage}
        total={query.data?.total}
        query={query}
        rows={query.data?.items}
        columns={columns}
      />
      {confirm && (
        <ConfirmDialog
          open
          destructive
          title={`${confirm.action === 'delete' ? t('Delete') : t('Refund')} · ${confirm.instance.username} / ${confirm.instance.name}`}
          desc={
            confirm.action === 'delete'
              ? t('This permanently deletes the container and its data volume.')
              : t(
                  'Refund the entire purchase of {{amount}}? This cannot be undone.',
                  { amount: formatQuota(confirm.instance.price_quota) }
                )
          }
          isLoading={action.isPending}
          handleConfirm={() => action.mutate(confirm)}
          onOpenChange={(open) => {
            if (!open) setConfirm(undefined)
          }}
        />
      )}
    </>
  )
}
