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
import {
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from '@tanstack/react-table'
import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { DataTableView, type DataTableViewProps } from '../data-table-view'

/**
 * The tray contract: a table must fit its container. TanStack defaults every
 * unsized column to 150px, so summing column sizes as a pixel min-width
 * inflates dense tables past the tray and strands trailing columns behind an
 * undiscoverable horizontal scroll. Only user-resizable tables — where a
 * widened column is a deliberate pixel budget — may exceed the container.
 */

type Row = { id: number; name: string }

const rows: Row[] = [
  { id: 1, name: 'alpha' },
  { id: 2, name: 'beta' },
]

function makeColumns(count: number): ColumnDef<Row, unknown>[] {
  // Ten unsized columns reproduce the dense usage-logs layout: TanStack's
  // 150px defaults alone sum to 1500px, wider than any content column.
  return Array.from({ length: count }, (_, i) => ({
    accessorKey: i === 0 ? 'id' : 'name',
    header: `col${i}`,
    id: `col${i}`,
  }))
}

function Fixture(
  props: Omit<DataTableViewProps<Row>, 'table' | 'rows'> & {
    columnCount?: number
    enableColumnResizing?: boolean
  }
) {
  const { columnCount = 10, enableColumnResizing, ...viewProps } = props
  const table = useReactTable({
    data: rows,
    columns: makeColumns(columnCount),
    getCoreRowModel: getCoreRowModel(),
    enableColumnResizing,
  })
  return <DataTableView {...viewProps} table={table} applyHeaderSize />
}

describe('table width contract', () => {
  it('does not force a pixel min-width on non-resizable tables', () => {
    render(<Fixture columnCount={10} />)

    const table = document.querySelector('[data-slot="table"]')
    expect(table).toHaveStyle({ width: '100%' })
    expect((table as HTMLElement).style.minWidth).toBe('')
  })

  it('keeps the summed pixel budget only for user-resizable tables', () => {
    render(<Fixture columnCount={10} enableColumnResizing />)

    const table = document.querySelector('[data-slot="table"]')
    expect((table as HTMLElement).style.minWidth).toContain('px')
  })
})
