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
import { StatusBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu'
import { Duration, Specifications } from '@/features/cloud/components/details'
import type { CloudPlan } from '@/features/cloud/types'
import { toIntlLocale } from '@/i18n/languages'
import { formatQuota, formatNumber, formatTimestampToDate } from '@/lib/format'

import { listNodes, listPlans, publish, archivePlan, removeNode } from '../api'
import { nodeStatuses, planStatuses } from '../constants'
import { useAdminAction } from '../hooks/use-admin-action'
import type { CloudNode } from '../types'
import { CloudTable } from './cloud-table'
import { PlanEditor, NodeEditor } from './editors'

export function Plans() {
  const { t } = useTranslation()
  const query = useQuery({
    queryKey: ['cloud', 'admin', 'plans'],
    queryFn: listPlans,
  })
  const [editor, edit] = useState<CloudPlan | 'create' | null>(null)
  const [target, remove] = useState<CloudPlan | null>(null)
  const listing = useAdminAction((plan: CloudPlan) =>
    publish(plan.id, plan.status === 'listed' ? 'delisted' : 'listed')
  )
  const archive = useAdminAction(archivePlan, () => remove(null))
  const columns: ColumnDef<CloudPlan>[] = [
    { accessorKey: 'id', header: t('ID'), size: 70 },
    {
      accessorKey: 'name',
      header: t('Plan'),
      meta: { mobileTitle: true },
      size: 200,
    },
    {
      id: 'spec',
      header: t('Cloud computer'),
      size: 300,
      cell: ({ row }) => (
        <div className='max-w-xs whitespace-normal'>
          <Specifications spec={row.original.spec} />
        </div>
      ),
    },
    {
      id: 'price',
      header: t('Price'),
      cell: ({ row }) =>
        row.original.billing_type === 'free'
          ? t('Free')
          : formatQuota(row.original.price_quota),
    },
    {
      id: 'duration',
      header: t('Duration'),
      cell: ({ row }) => <Duration seconds={row.original.duration_seconds} />,
    },
    {
      id: 'status',
      header: t('Status'),
      meta: { mobileBadge: true },
      cell: ({ row }) => t(planStatuses[row.original.status]),
    },
    {
      id: 'actions',
      header: t('Actions'),
      size: 80,
      meta: { pinned: 'right' },
      cell: ({ row }) => (
        <DataTableRowActionMenu ariaLabel={t('Actions')}>
          <DropdownMenuItem onClick={() => edit(row.original)}>
            {t('Edit')}
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={listing.isPending}
            onClick={() => listing.mutate(row.original)}
          >
            {row.original.status === 'listed' ? t('Delist') : t('Publish')}
          </DropdownMenuItem>
          <DropdownMenuItem
            variant='destructive'
            onClick={() => remove(row.original)}
          >
            {t('Delete')}
          </DropdownMenuItem>
        </DataTableRowActionMenu>
      ),
    },
  ]
  return (
    <>
      <CloudTable
        query={query}
        rows={query.data}
        columns={columns}
        toolbar={
          <Button className='self-start' onClick={() => edit('create')}>
            {t('Create Plan')}
          </Button>
        }
      />
      {editor && (
        <PlanEditor
          plan={editor === 'create' ? undefined : editor}
          close={() => edit(null)}
        />
      )}
      {target && (
        <ConfirmDialog
          open
          title={`${t('Delete')} · ${target.name}`}
          desc={t(
            'Remove this plan from sale? Existing instances will not change.'
          )}
          destructive
          handleConfirm={() => archive.mutate(target.id)}
          isLoading={archive.isPending}
          onOpenChange={(open) => {
            if (!open) remove(null)
          }}
        />
      )}
    </>
  )
}
export function Nodes() {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const query = useQuery({
    queryKey: ['cloud', 'admin', 'nodes'],
    queryFn: listNodes,
    refetchInterval: 30000,
  })
  const [editor, edit] = useState<CloudNode | 'create' | null>(null)
  const [target, remove] = useState<CloudNode | null>(null)
  const deletion = useAdminAction(removeNode, () => remove(null))
  const columns: ColumnDef<CloudNode>[] = [
    { accessorKey: 'id', header: t('ID'), size: 70 },
    { accessorKey: 'name', header: t('Name'), meta: { mobileTitle: true } },
    { accessorKey: 'api_url', header: t('API URL'), size: 240 },
    {
      id: 'capacity',
      header: t('Capacity'),
      cell: ({ row }) =>
        `${formatNumber(row.original.usage, locale)} / ${formatNumber(row.original.capacity, locale)}`,
    },
    {
      id: 'status',
      header: t('Status'),
      cell: ({ row }) => t(nodeStatuses[row.original.status]),
    },
    {
      id: 'online',
      header: t('Heartbeat'),
      meta: { mobileBadge: true },
      cell: ({ row }) => (
        <StatusBadge
          label={row.original.online ? t('Online') : t('Offline')}
          variant={row.original.online ? 'success' : 'danger'}
          copyable={false}
        />
      ),
    },
    {
      id: 'time',
      header: t('Time'),
      size: 190,
      cell: ({ row }) => formatTimestampToDate(row.original.heartbeat_at),
    },
    {
      id: 'actions',
      header: t('Actions'),
      size: 80,
      meta: { pinned: 'right' },
      cell: ({ row }) => (
        <DataTableRowActionMenu ariaLabel={t('Actions')}>
          <DropdownMenuItem onClick={() => edit(row.original)}>
            {t('Edit')}
          </DropdownMenuItem>
          <DropdownMenuItem
            variant='destructive'
            disabled={row.original.usage > 0}
            onClick={() => remove(row.original)}
          >
            {t('Delete')}
          </DropdownMenuItem>
        </DataTableRowActionMenu>
      ),
    },
  ]
  return (
    <>
      <CloudTable
        query={query}
        rows={query.data}
        columns={columns}
        toolbar={
          <Button className='self-start' onClick={() => edit('create')}>
            {t('Add node')}
          </Button>
        }
      />
      {editor && (
        <NodeEditor
          node={editor === 'create' ? undefined : editor}
          close={() => edit(null)}
        />
      )}
      {target && (
        <ConfirmDialog
          open
          title={t('Delete')}
          desc={target.name}
          destructive
          handleConfirm={() => deletion.mutate(target.id)}
          isLoading={deletion.isPending}
          onOpenChange={(open) => {
            if (!open) remove(null)
          }}
        />
      )}
    </>
  )
}
