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

import { Dialog } from '@/components/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { formatTimestampToDate } from '@/lib/format'

import { listEvents } from '../api'
import type { CloudEvent } from '../types'
import { CloudTable } from './cloud-table'

export function Events() {
  const { t } = useTranslation()
  const [page, setPage] = useState({ pageIndex: 0, pageSize: 20 })
  const [filters, setFilters] = useState({})
  const [selected, setSelected] = useState<CloudEvent>()
  const query = useQuery({
    queryKey: ['cloud', 'admin', 'events', page, filters],
    queryFn: () => listEvents(page, filters),
  })
  const columns: ColumnDef<CloudEvent>[] = [
    {
      accessorKey: 'type',
      header: t('Event'),
      meta: { mobileTitle: true },
      size: 200,
    },
    { accessorKey: 'instance_id', header: t('Instance ID') },
    { accessorKey: 'order_id', header: t('Order ID') },
    {
      id: 'actor',
      header: t('Operator'),
      cell: ({ row }) => `${row.original.actor_type} #${row.original.actor_id}`,
    },
    {
      id: 'time',
      header: t('Time'),
      cell: ({ row }) => formatTimestampToDate(row.original.created_at),
      size: 190,
    },
    {
      id: 'actions',
      header: 'JSON',
      cell: ({ row }) => (
        <Button
          variant='outline'
          size='sm'
          onClick={() => setSelected(row.original)}
        >
          JSON
        </Button>
      ),
    },
  ]
  const toolbar = (
    <form
      className='flex flex-wrap gap-2'
      onSubmit={(event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        setFilters(
          Object.fromEntries(
            [...data.entries()].filter(([, value]) => String(value).trim())
          )
        )
        setPage({ ...page, pageIndex: 0 })
      }}
    >
      {Object.entries({
        instance_id: t('Instance ID'),
        order_id: t('Order ID'),
        type: t('Type'),
      }).map(([name, label]) => (
        <Input
          key={name}
          name={name}
          aria-label={label}
          placeholder={label}
          type={name === 'type' ? 'text' : 'number'}
          min={1}
          className='w-36 flex-auto'
        />
      ))}
      <Button type='submit'>{t('Search')}</Button>
    </form>
  )
  const payload = selected?.payload
    ? JSON.stringify(selected.payload, null, 2)
    : ''
  return (
    <>
      <CloudTable
        query={query}
        columns={columns}
        rows={query.data?.items}
        pagination={page}
        total={query.data?.total}
        onPaginationChange={setPage}
        toolbar={toolbar}
      />
      {selected && (
        <Dialog
          open
          title={selected.type}
          onOpenChange={(open) => {
            if (!open) setSelected(undefined)
          }}
        >
          <pre className='text-sm wrap-anywhere whitespace-pre-wrap'>
            {payload}
          </pre>
        </Dialog>
      )}
    </>
  )
}
