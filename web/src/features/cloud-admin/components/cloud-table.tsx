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
import type {
  ColumnDef,
  OnChangeFn,
  PaginationState,
} from '@tanstack/react-table'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { DataTablePage, useDataTable } from '@/components/data-table'
import { ErrorState } from '@/components/error-state'

interface CloudTableProps<T> {
  columns: ColumnDef<T>[]
  rows?: T[]
  query: {
    isPending: boolean
    isError: boolean
    refetch: () => Promise<unknown>
  }
  toolbar?: ReactNode
  pagination?: PaginationState
  onPaginationChange?: OnChangeFn<PaginationState>
  total?: number
}
const empty: never[] = []
export function CloudTable<T extends { id: number }>(
  props: CloudTableProps<T>
) {
  const { t } = useTranslation()
  const { table } = useDataTable({
    data: props.rows ?? empty,
    columns: props.columns,
    getRowId: (item) => String(item.id),
    manualPagination: !!props.pagination,
    pagination: props.pagination,
    onPaginationChange: props.onPaginationChange,
    totalCount: props.total,
    withFacetedRowModel: false,
  })
  if (props.query.isError) {
    return <ErrorState onRetry={() => void props.query.refetch()} />
  }
  return (
    <DataTablePage
      table={table}
      columns={props.columns}
      toolbar={props.toolbar}
      emptyTitle={t('No Data')}
      isLoading={props.query.isPending}
      skeletonKeyPrefix='cloud-admin'
      applyHeaderSize
    />
  )
}
