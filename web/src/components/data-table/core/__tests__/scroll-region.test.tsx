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

import { DataTableView } from '../data-table-view'

type Row = { id: string; name: string }

const columns: ColumnDef<Row, unknown>[] = [
  { accessorKey: 'id', header: 'ID' },
  { accessorKey: 'name', header: 'Name' },
]

const data: Row[] = [{ id: '1', name: 'alpha' }]

function Harness(props: { splitHeader?: boolean }) {
  const table = useReactTable({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
  })
  return <DataTableView table={table} splitHeader={props.splitHeader} />
}

describe('data table scroll region', () => {
  it('split-header tables scroll inside a cg-dt-scroll overflow container so the styled scrollbar applies', () => {
    const { container } = render(<Harness splitHeader />)

    const scroller = container.querySelector('.cg-dt .cg-dt-scroll')
    expect(scroller).not.toBeNull()
    expect(scroller?.className).toContain('overflow-auto')
    expect(scroller?.querySelector('table')).not.toBeNull()
  })

  it('unified tables keep the table-container hook inside the tray so the same scrollbar skin reaches them', () => {
    const { container } = render(<Harness />)

    const tableContainer = container.querySelector(
      '.cg-dt [data-slot="table-container"]'
    )
    expect(tableContainer).not.toBeNull()
    expect(tableContainer?.querySelector('table')).not.toBeNull()
  })
})
